import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Highlighter } from 'lucide-react';
import { Doc } from '../store';
import { renderMd, useApp } from '../lib';
import { noteByTitle } from '../model';
import {
  computeToolbarPosition,
  findHighlightForSelection,
  highlightsForLesson,
  removeLessonHighlight,
  resolveLessonHighlights,
  restoreHighlight,
  saveLessonHighlight,
  splitTextIntoSegments,
  trimSelectionRange,
  type RectLike,
  type ResolvedHighlight,
} from '../highlights';

type ToolbarState =
  | {
      mode: 'selection';
      start: number;
      end: number;
      isHighlighted: boolean;
      highlightId: string | null;
      rect: RectLike;
    }
  | {
      mode: 'existing';
      highlightId: string;
      isHighlighted: true;
      rect: RectLike;
    };

function collectTextNodes(root: HTMLElement): { nodes: Text[]; fullText: string } {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  let fullText = '';
  let node: Node | null;
  while ((node = walker.nextNode())) {
    const t = node as Text;
    nodes.push(t);
    fullText += t.nodeValue || '';
  }
  return { nodes, fullText };
}

/**
 * Convert a DOM Range inside `root` into exact character offsets against the
 * concatenated text nodes of `root`. Works for both Text and Element endpoints.
 */
function getRangeOffsets(root: HTMLElement, range: Range): { start: number; end: number } | null {
  if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) return null;

  const boundaryOffset = (container: Node, offset: number): number => {
    const pre = document.createRange();
    pre.setStart(root, 0);
    pre.setEnd(container, offset);
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let total = 0;
    let cur: Node | null;
    while ((cur = walker.nextNode())) {
      const t = cur as Text;
      const len = (t.nodeValue || '').length;
      if (t === container) {
        return total + Math.min(offset, len);
      }
      // Compare text node against boundary point
      const nodeRange = document.createRange();
      nodeRange.selectNodeContents(t);
      const endCmp = nodeRange.compareBoundaryPoints(Range.END_TO_END, pre);
      if (endCmp <= 0) {
        total += len;
      } else {
        const startCmp = nodeRange.compareBoundaryPoints(Range.START_TO_END, pre);
        if (startCmp >= 0) break;
      }
    }
    return total;
  };

  const start = boundaryOffset(range.startContainer, range.startOffset);
  const end = boundaryOffset(range.endContainer, range.endOffset);
  return end > start ? { start, end } : null;
}

function getSelectionAnchorRect(range: Range): RectLike | null {
  const rects = Array.from(range.getClientRects()).filter((r) => r.width > 0 && r.height > 0);
  if (rects.length > 0) {
    // Anchor directly above the first line of the selection for natural reading ergonomics
    const first = rects[0];
    return {
      top: first.top,
      bottom: first.bottom,
      left: first.left,
      right: first.right,
      width: first.width,
      height: first.height,
    };
  }
  const rect = range.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return null;
  return {
    top: rect.top,
    bottom: rect.bottom,
    left: rect.left,
    right: rect.right,
    width: rect.width,
    height: rect.height,
  };
}

function getMarkAnchorRect(root: HTMLElement, highlightId: string, clickedEl?: HTMLElement | null): RectLike | null {
  const target = clickedEl || root.querySelector<HTMLElement>(`mark[data-highlight-id="${highlightId}"]`);
  if (!target) return null;
  const rects = Array.from(target.getClientRects()).filter((r) => r.width > 0 && r.height > 0);
  const r = rects[0] || target.getBoundingClientRect();
  if (r.width === 0 && r.height === 0) return null;
  return {
    top: r.top,
    bottom: r.bottom,
    left: r.left,
    right: r.right,
    width: r.width,
    height: r.height,
  };
}

export function HighlightableLesson({
  lesson,
  stageTitle,
  moduleTitle,
  onWiki,
  paneRef,
  jumpHighlightId,
  jumpNonce,
}: {
  lesson: Doc;
  stageTitle: string;
  moduleTitle: string;
  onWiki: (title: string) => void;
  paneRef: React.RefObject<HTMLDivElement>;
  jumpHighlightId?: string;
  jumpNonce?: number;
}) {
  const app = useApp();
  const containerRef = useRef<HTMLDivElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const fullTextRef = useRef('');
  const resolvedRef = useRef<ResolvedHighlight[]>([]);
  const clickedMarkRef = useRef<HTMLElement | null>(null);
  const [toolbar, setToolbar] = useState<ToolbarState | null>(null);
  const [toolbarSize, setToolbarSize] = useState({ width: 146, height: 38 });

  const baseHtml = useMemo(() => renderMd(lesson.content || ''), [lesson.content]);
  const lessonHighlights = highlightsForLesson(lesson.id);
  const hlKey = useMemo(
    () => lessonHighlights.map((h) => `${h.id}:${h.start}:${h.end}`).join('|'),
    [lessonHighlights],
  );

  // Render memoized markdown and inject accessible yellow <mark> highlights cleanly.
  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    el.innerHTML = baseHtml;

    el.querySelectorAll('a[data-wiki]').forEach((a) => {
      a.classList.add('wikilink');
      a.classList.toggle('missing', !noteByTitle(a.getAttribute('data-wiki') || ''));
    });

    const { nodes, fullText } = collectTextNodes(el);
    fullTextRef.current = fullText;

    const resolved = resolveLessonHighlights(fullText, lessonHighlights);
    resolvedRef.current = resolved;

    if (!resolved.length) return;

    let offset = 0;
    for (const textNode of nodes) {
      const value = textNode.nodeValue || '';
      const nodeStart = offset;
      offset += value.length;
      if (!value) continue;

      const segments = splitTextIntoSegments(nodeStart, value, resolved);
      if (segments.length === 1 && !segments[0].highlightId) continue;

      const frag = document.createDocumentFragment();
      for (const seg of segments) {
        if (!seg.highlightId) {
          frag.appendChild(document.createTextNode(seg.text));
        } else {
          const mark = document.createElement('mark');
          mark.className = 'hl-mark';
          mark.dataset.highlightId = seg.highlightId;
          mark.textContent = seg.text;
          frag.appendChild(mark);
        }
      }
      textNode.parentNode?.replaceChild(frag, textNode);
    }
  }, [baseHtml, hlKey]);

  // Apply selected state class to active highlight without rebuilding prose DOM.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const activeId = toolbar?.mode === 'existing' ? toolbar.highlightId : null;
    el.querySelectorAll<HTMLElement>('mark.hl-mark').forEach((m) => {
      m.classList.toggle('is-active', !!activeId && m.dataset.highlightId === activeId);
    });
  }, [toolbar, hlKey]);

  // Jump back to exact highlight position when linked from Learning Journal.
  useEffect(() => {
    if (!jumpHighlightId) return;
    let clearTimer: ReturnType<typeof setTimeout> | null = null;
    const raf = requestAnimationFrame(() => {
      const el = containerRef.current;
      if (!el) return;
      const marks = Array.from(el.querySelectorAll<HTMLElement>(`mark[data-highlight-id="${jumpHighlightId}"]`));
      if (!marks.length) return;
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      marks[0].scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
      marks.forEach((m) => m.classList.add('is-pulsing'));
      clearTimer = setTimeout(() => {
        marks.forEach((m) => m.classList.remove('is-pulsing'));
      }, 2000);
    });
    return () => {
      cancelAnimationFrame(raf);
      if (clearTimer) clearTimeout(clearTimer);
    };
  }, [jumpHighlightId, jumpNonce, hlKey]);

  // Measure rendered toolbar width/height once mounted for exact centering.
  useLayoutEffect(() => {
    if (!toolbar || !toolbarRef.current) return;
    const r = toolbarRef.current.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && (Math.abs(r.width - toolbarSize.width) > 2 || Math.abs(r.height - toolbarSize.height) > 2)) {
      setToolbarSize({ width: Math.round(r.width), height: Math.round(r.height) });
    }
  }, [toolbar]);

  const inspectSelection = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) return;

    const range = sel.getRangeAt(0);
    if (!el.contains(range.startContainer) || !el.contains(range.endContainer)) {
      setToolbar((cur) => (cur?.mode === 'selection' ? null : cur));
      return;
    }

    const offsets = getRangeOffsets(el, range);
    if (!offsets) return;

    const trimmed = trimSelectionRange(fullTextRef.current, offsets.start, offsets.end);
    if (!trimmed) return;

    const rect = getSelectionAnchorRect(range);
    if (!rect) return;

    const existing = findHighlightForSelection(resolvedRef.current, trimmed.start, trimmed.end);
    clickedMarkRef.current = null;
    setToolbar({
      mode: 'selection',
      start: trimmed.start,
      end: trimmed.end,
      isHighlighted: !!existing,
      highlightId: existing?.id || null,
      rect,
    });
  }, []);

  // Support click-and-drag, click-and-hold (touch), keyboard selection, and outside dismissal.
  useEffect(() => {
    let selTimer: ReturnType<typeof setTimeout> | null = null;

    const onSelectionChange = () => {
      if (selTimer) clearTimeout(selTimer);
      selTimer = setTimeout(() => {
        const el = containerRef.current;
        const sel = window.getSelection();
        if (!el || !sel || sel.isCollapsed || sel.rangeCount === 0) {
          setToolbar((cur) => (cur?.mode === 'selection' ? null : cur));
          return;
        }
        const range = sel.getRangeAt(0);
        if (el.contains(range.startContainer) && el.contains(range.endContainer)) {
          inspectSelection();
        } else {
          setToolbar((cur) => (cur?.mode === 'selection' ? null : cur));
        }
      }, 85);
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.target instanceof Node && toolbarRef.current?.contains(e.target)) return;
      requestAnimationFrame(() => inspectSelection());
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setToolbar(null);
        return;
      }
      if (e.shiftKey || e.key.startsWith('Arrow')) {
        requestAnimationFrame(() => inspectSelection());
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (!(e.target instanceof Element)) {
        setToolbar(null);
        return;
      }
      if (toolbarRef.current?.contains(e.target)) return;
      if (e.target.closest('mark.hl-mark')) return;
      setToolbar(null);
    };

    document.addEventListener('selectionchange', onSelectionChange);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      if (selTimer) clearTimeout(selTimer);
      document.removeEventListener('selectionchange', onSelectionChange);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [inspectSelection]);

  // Keep floating toolbar anchored cleanly while scrolling or resizing.
  useEffect(() => {
    if (!toolbar) return;
    const syncRect = () => {
      const el = containerRef.current;
      if (!el) return;
      const paneRect = paneRef.current?.getBoundingClientRect();
      let nextRect: RectLike | null = null;
      if (toolbar.mode === 'existing') {
        nextRect = getMarkAnchorRect(el, toolbar.highlightId, clickedMarkRef.current);
      } else {
        const sel = window.getSelection();
        if (sel && !sel.isCollapsed && sel.rangeCount > 0) {
          nextRect = getSelectionAnchorRect(sel.getRangeAt(0));
        }
      }
      if (!nextRect) {
        setToolbar(null);
        return;
      }
      if (paneRect && (nextRect.bottom < paneRect.top + 8 || nextRect.top > paneRect.bottom - 8)) {
        setToolbar(null);
        return;
      }
      setToolbar((cur) => (cur ? { ...cur, rect: nextRect! } : null));
    };

    const pane = paneRef.current;
    pane?.addEventListener('scroll', syncRect, { passive: true });
    window.addEventListener('scroll', syncRect, { capture: true, passive: true });
    window.addEventListener('resize', syncRect, { passive: true });
    return () => {
      pane?.removeEventListener('scroll', syncRect);
      window.removeEventListener('scroll', syncRect, { capture: true } as any);
      window.removeEventListener('resize', syncRect);
    };
  }, [toolbar?.mode, toolbar?.highlightId, paneRef]);

  const onProseClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;

    // Preserve wikilink and external link behavior
    const a = target.closest('a');
    if (a) {
      const wiki = a.getAttribute('data-wiki');
      if (wiki) {
        e.preventDefault();
        onWiki(wiki);
        return;
      } else if (!/^https?:/i.test(a.getAttribute('href') || '')) {
        e.preventDefault();
      }
    }

    // Ignore clicks that ended a drag-selection
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed && sel.toString().trim().length > 0) return;

    // Clicking an already-highlighted line reopens the toolbar to toggle it off
    const mark = target.closest<HTMLElement>('mark.hl-mark');
    if (mark && mark.dataset.highlightId && containerRef.current) {
      const id = mark.dataset.highlightId;
      const rect = getMarkAnchorRect(containerRef.current, id, mark);
      if (rect) {
        clickedMarkRef.current = mark;
        setToolbar({
          mode: 'existing',
          highlightId: id,
          isHighlighted: true,
          rect,
        });
      }
      return;
    }

    setToolbar(null);
  };

  const onToggleHighlight = () => {
    if (!toolbar) return;

    if (toolbar.isHighlighted && toolbar.highlightId) {
      const removed = removeLessonHighlight(toolbar.highlightId);
      window.getSelection()?.removeAllRanges();
      setToolbar(null);
      if (removed) {
        app.toast('Highlight removed', {
          label: 'Undo',
          run: () => restoreHighlight(removed),
        });
      }
      return;
    }

    if (toolbar.mode === 'selection') {
      const created = saveLessonHighlight({
        lessonId: lesson.id,
        lessonTitle: lesson.title,
        stageTitle,
        moduleTitle,
        fullText: fullTextRef.current,
        start: toolbar.start,
        end: toolbar.end,
      });
      window.getSelection()?.removeAllRanges();
      setToolbar(null);
      if (created) {
        app.toast('Saved to Learning Journal', {
          label: 'View',
          run: () => app.go({ view: 'journal', tab: 'highlights' }),
        });
      }
    }
  };

  const pos = toolbar
    ? computeToolbarPosition(toolbar.rect, toolbarSize, {
        width: window.innerWidth,
        height: window.innerHeight,
      })
    : null;

  return (
    <>
      <div
        ref={containerRef}
        className="md prose hl-prose"
        onClick={onProseClick}
        data-testid="lesson-prose"
      />
      {toolbar && pos &&
        createPortal(
          <div
            ref={toolbarRef}
            className={`hl-toolbar ${pos.placement}`}
            role="toolbar"
            aria-label="Highlight selection"
            data-testid="highlight-toolbar"
            style={{
              left: `${pos.left}px`,
              top: `${pos.top}px`,
              ['--hl-arrow-x' as any]: `${pos.arrowOffset}px`,
            }}
            onMouseDown={(e) => e.preventDefault()}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className={`hl-toggle ${toolbar.isHighlighted ? 'on' : ''}`}
              aria-pressed={toolbar.isHighlighted}
              title={toolbar.isHighlighted ? 'Turn off yellow highlight' : 'Highlight in yellow'}
              onMouseDown={(e) => e.preventDefault()}
              onClick={onToggleHighlight}
            >
              <Highlighter size={15} className="hl-icon" aria-hidden="true" />
              <span className="hl-label">Highlight</span>
              <span className="hl-switch" aria-hidden="true">
                <span className="hl-knob" />
              </span>
            </button>
          </div>,
          document.body,
        )}
    </>
  );
}
