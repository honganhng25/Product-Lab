// Pure text-highlighting engine + store persistence helpers.
// Strictly single-color (yellow) highlight model for key takeaways.
import { all, get, put, remove, uid, Doc } from './store';

export type HighlightColor = 'yellow';

export type Highlight = {
  id: string;
  lessonId: string;
  lessonTitle: string;
  stageTitle: string;
  moduleTitle: string;
  text: string;
  start: number;
  end: number;
  prefix: string;
  suffix: string;
  color: HighlightColor;
  createdAt: number;
  updatedAt: number;
};

export type ResolvedHighlight = {
  id: string;
  start: number;
  end: number;
  text: string;
};

export type TextSegment = {
  text: string;
  highlightId?: string;
};

export type RectLike = {
  top: number;
  bottom: number;
  left: number;
  right: number;
  width: number;
  height: number;
};

export type ToolbarPlacement = {
  left: number;
  top: number;
  placement: 'above' | 'below';
  arrowOffset: number;
};

const CONTEXT_LEN = 32;

/**
 * Trim leading/trailing whitespace from a character offset range while keeping
 * offsets aligned with `fullText`. Returns null if the selection is empty.
 */
export function trimSelectionRange(
  fullText: string,
  rawStart: number,
  rawEnd: number,
): { start: number; end: number; text: string } | null {
  const s0 = Math.max(0, Math.min(rawStart, rawEnd));
  const e0 = Math.min(fullText.length, Math.max(rawStart, rawEnd));
  if (e0 <= s0) return null;
  const slice = fullText.slice(s0, e0);
  const lead = slice.length - slice.trimStart().length;
  const trail = slice.length - slice.trimEnd().length;
  const start = s0 + lead;
  const end = e0 - trail;
  if (end <= start) return null;
  const text = fullText.slice(start, end);
  if (!text.trim()) return null;
  return { start, end, text };
}

/**
 * Resolve a stored highlight back onto the current lesson plain text.
 * Uses exact offset first, then prefix+text+suffix context, then nearest text match.
 */
export function resolveHighlightRange(
  fullText: string,
  hl: Pick<Highlight, 'start' | 'end' | 'text' | 'prefix' | 'suffix'>,
): { start: number; end: number } | null {
  if (!hl.text || !fullText) return null;

  // 1. Exact offset match
  if (
    typeof hl.start === 'number' &&
    typeof hl.end === 'number' &&
    hl.start >= 0 &&
    hl.end <= fullText.length &&
    fullText.slice(hl.start, hl.end) === hl.text
  ) {
    return { start: hl.start, end: hl.end };
  }

  // 2. Context-anchored match (prefix + text + suffix)
  const prefix = hl.prefix || '';
  const suffix = hl.suffix || '';
  if (prefix || suffix) {
    const anchor = `${prefix}${hl.text}${suffix}`;
    const idx = fullText.indexOf(anchor);
    if (idx !== -1) {
      const start = idx + prefix.length;
      return { start, end: start + hl.text.length };
    }
  }

  // 3. Nearest exact text match to original start offset
  let bestIdx = -1;
  let bestDist = Infinity;
  let pos = fullText.indexOf(hl.text, 0);
  while (pos !== -1) {
    const dist = Math.abs(pos - (hl.start || 0));
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = pos;
    }
    pos = fullText.indexOf(hl.text, pos + 1);
  }
  if (bestIdx !== -1) return { start: bestIdx, end: bestIdx + hl.text.length };

  return null;
}

/**
 * Resolve and sort non-overlapping highlights for rendering inside a lesson.
 */
export function resolveLessonHighlights(
  fullText: string,
  highlights: Highlight[],
): ResolvedHighlight[] {
  const out: ResolvedHighlight[] = [];
  for (const hl of highlights) {
    const r = resolveHighlightRange(fullText, hl);
    if (r && r.end > r.start) {
      out.push({ id: hl.id, start: r.start, end: r.end, text: fullText.slice(r.start, r.end) });
    }
  }
  out.sort((a, b) => a.start - b.start || b.end - a.end);

  // Guard against any legacy overlapping ranges during render
  const clean: ResolvedHighlight[] = [];
  for (const item of out) {
    const prev = clean[clean.length - 1];
    if (!prev || item.start >= prev.end) {
      clean.push(item);
    } else if (item.end > prev.end) {
      clean.push({ ...item, start: prev.end, text: fullText.slice(prev.end, item.end) });
    }
  }
  return clean;
}

/**
 * Check if a selection lies completely within an existing highlight (toggle ON state).
 */
export function findHighlightForSelection(
  resolved: ResolvedHighlight[],
  start: number,
  end: number,
): ResolvedHighlight | null {
  if (end <= start) return null;
  return resolved.find((r) => start >= r.start && end <= r.end) || null;
}

/**
 * Compute a merged range when adding a new highlight that overlaps or touches existing ones.
 */
export function computeMergedHighlight(
  resolved: ResolvedHighlight[],
  start: number,
  end: number,
): { start: number; end: number; replacedIds: string[] } {
  let mergedStart = start;
  let mergedEnd = end;
  const replacedIds: string[] = [];
  for (const r of resolved) {
    if (r.start <= mergedEnd && r.end >= mergedStart) {
      mergedStart = Math.min(mergedStart, r.start);
      mergedEnd = Math.max(mergedEnd, r.end);
      replacedIds.push(r.id);
    }
  }
  return { start: mergedStart, end: mergedEnd, replacedIds };
}

/**
 * Split a text node into plain and highlighted segments based on resolved ranges.
 */
export function splitTextIntoSegments(
  nodeStart: number,
  nodeText: string,
  resolved: ResolvedHighlight[],
): TextSegment[] {
  const nodeEnd = nodeStart + nodeText.length;
  if (!nodeText || !resolved.length) return [{ text: nodeText }];

  const segments: TextSegment[] = [];
  let cursor = nodeStart;

  for (const r of resolved) {
    if (r.end <= cursor) continue;
    if (r.start >= nodeEnd) break;

    const segStart = Math.max(cursor, r.start);
    const segEnd = Math.min(nodeEnd, r.end);

    if (segStart > cursor) {
      segments.push({ text: nodeText.slice(cursor - nodeStart, segStart - nodeStart) });
    }
    if (segEnd > segStart) {
      segments.push({
        text: nodeText.slice(segStart - nodeStart, segEnd - nodeStart),
        highlightId: r.id,
      });
    }
    cursor = segEnd;
  }

  if (cursor < nodeEnd) {
    segments.push({ text: nodeText.slice(cursor - nodeStart) });
  }

  return segments;
}

/**
 * Compute fixed viewport coordinates for the minimal floating contextual toolbar,
 * directly above the text selection (or flipped below if near the top edge).
 */
export function computeToolbarPosition(
  rect: RectLike,
  toolbarSize: { width: number; height: number },
  viewport: { width: number; height: number },
  gap = 10,
  margin = 12,
  topSafeZone = 62,
): ToolbarPlacement {
  const centerX = rect.left + rect.width / 2;
  const halfW = toolbarSize.width / 2;
  const clampedCenter = Math.max(margin + halfW, Math.min(viewport.width - margin - halfW, centerX));
  const left = Math.round(clampedCenter - halfW);

  const aboveTop = rect.top - toolbarSize.height - gap;
  const belowTop = rect.bottom + gap;

  let placement: 'above' | 'below' = 'above';
  let top = aboveTop;

  if (aboveTop < topSafeZone && belowTop + toolbarSize.height <= viewport.height - margin) {
    placement = 'below';
    top = belowTop;
  } else {
    top = Math.max(margin, Math.min(viewport.height - toolbarSize.height - margin, aboveTop));
  }

  const arrowOffset = Math.max(16, Math.min(toolbarSize.width - 16, Math.round(centerX - left)));
  return { left, top: Math.round(top), placement, arrowOffset };
}

/**
 * Build context prefix/suffix slices around a character range.
 */
export function extractContext(fullText: string, start: number, end: number) {
  return {
    prefix: fullText.slice(Math.max(0, start - CONTEXT_LEN), start),
    suffix: fullText.slice(end, Math.min(fullText.length, end + CONTEXT_LEN)),
  };
}

// ---------- store helpers ----------

export function allHighlights(): Highlight[] {
  return (all('highlights') as Highlight[]).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

export function highlightsForLesson(lessonId: string): Highlight[] {
  return allHighlights()
    .filter((h) => h.lessonId === lessonId)
    .sort((a, b) => a.start - b.start);
}

export function saveLessonHighlight(input: {
  lessonId: string;
  lessonTitle: string;
  stageTitle: string;
  moduleTitle: string;
  fullText: string;
  start: number;
  end: number;
}): Highlight | null {
  const trimmed = trimSelectionRange(input.fullText, input.start, input.end);
  if (!trimmed) return null;

  const existing = highlightsForLesson(input.lessonId);
  const resolved = resolveLessonHighlights(input.fullText, existing);
  const merged = computeMergedHighlight(resolved, trimmed.start, trimmed.end);

  for (const oldId of merged.replacedIds) {
    remove('highlights', oldId);
  }

  const text = input.fullText.slice(merged.start, merged.end);
  const { prefix, suffix } = extractContext(input.fullText, merged.start, merged.end);
  const now = Date.now();

  const doc: Highlight = {
    id: uid(),
    lessonId: input.lessonId,
    lessonTitle: input.lessonTitle,
    stageTitle: input.stageTitle,
    moduleTitle: input.moduleTitle,
    text,
    start: merged.start,
    end: merged.end,
    prefix,
    suffix,
    color: 'yellow',
    createdAt: now,
    updatedAt: now,
  };
  return put('highlights', doc as Doc) as Highlight;
}

export function restoreHighlight(doc: Highlight): Highlight {
  return put('highlights', doc as Doc) as Highlight;
}

export function removeLessonHighlight(id: string): Highlight | undefined {
  const existing = get('highlights', id) as Highlight | undefined;
  if (existing) remove('highlights', id);
  return existing;
}
