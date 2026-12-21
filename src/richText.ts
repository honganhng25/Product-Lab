// Pure rich-text editor utilities: cross-platform shortcuts, undo/redo history,
// HTML sanitization, Markdown <-> WYSIWYG conversion, and URL validation.
import { marked } from 'marked';
import DOMPurify from 'dompurify';

export type EditorCommand =
  | 'undo'
  | 'redo'
  | 'bold'
  | 'italic'
  | 'underline'
  | 'strikethrough'
  | 'link'
  | 'clearFormatting'
  | 'bulletList'
  | 'orderedList'
  | 'checklist'
  | 'alignLeft'
  | 'alignCenter'
  | 'alignRight'
  | 'indent'
  | 'outdent'
  | 'normalText'
  | 'heading1'
  | 'heading2'
  | 'heading3';

export type ShortcutSpec = {
  key: string;
  shift?: boolean;
  alt?: boolean;
  /** Displayed key label (e.g. 'B', 'X', '\\', 'Z') */
  displayKey: string;
};

export const SHORTCUT_SPECS: Record<EditorCommand, ShortcutSpec> = {
  undo: { key: 'z', displayKey: 'Z' },
  redo: { key: 'z', shift: true, displayKey: 'Z' },
  bold: { key: 'b', displayKey: 'B' },
  italic: { key: 'i', displayKey: 'I' },
  underline: { key: 'u', displayKey: 'U' },
  strikethrough: { key: 'x', shift: true, displayKey: 'X' },
  link: { key: 'k', displayKey: 'K' },
  clearFormatting: { key: '\\', displayKey: '\\' },
  bulletList: { key: '8', shift: true, displayKey: '8' },
  orderedList: { key: '7', shift: true, displayKey: '7' },
  checklist: { key: '9', shift: true, displayKey: '9' },
  alignLeft: { key: 'l', shift: true, displayKey: 'L' },
  alignCenter: { key: 'e', shift: true, displayKey: 'E' },
  alignRight: { key: 'r', shift: true, displayKey: 'R' },
  indent: { key: ']', displayKey: ']' },
  outdent: { key: '[', displayKey: '[' },
  normalText: { key: '0', alt: true, displayKey: '0' },
  heading1: { key: '1', alt: true, displayKey: '1' },
  heading2: { key: '2', alt: true, displayKey: '2' },
  heading3: { key: '3', alt: true, displayKey: '3' },
};

export const FONT_SIZES = [12, 13, 14, 15, 16, 18, 20, 24, 28, 32] as const;
export const DEFAULT_FONT_SIZE = 15;

export const TEXT_COLORS: { name: string; value: string }[] = [
  { name: 'Default', value: '' },
  { name: 'Charcoal', value: '#20211F' },
  { name: 'Slate', value: '#4B5563' },
  { name: 'Forest', value: '#2B5B47' },
  { name: 'Ocean', value: '#1D4ED8' },
  { name: 'Indigo', value: '#5B21B6' },
  { name: 'Crimson', value: '#B91C1C' },
  { name: 'Amber', value: '#B45309' },
  { name: 'Teal', value: '#0F766E' },
];

export const HIGHLIGHT_COLORS: { name: string; value: string }[] = [
  { name: 'None', value: '' },
  { name: 'Yellow', value: '#FEF08A' },
  { name: 'Sage', value: '#DCFCE7' },
  { name: 'Sky', value: '#DBEAFE' },
  { name: 'Lavender', value: '#EDE9FE' },
  { name: 'Peach', value: '#FFEDD5' },
  { name: 'Rose', value: '#FFE4E6' },
  { name: 'Sand', value: '#F3F4F6' },
];

/**
 * Detect whether the user is on macOS/iOS for Cmd vs Ctrl shortcut display.
 */
export function detectIsMac(nav?: { platform?: string; userAgent?: string }): boolean {
  const source = nav || (typeof navigator !== 'undefined' ? navigator : undefined);
  const p = `${source?.platform || ''} ${source?.userAgent || ''}`;
  return /Mac|iPhone|iPad|iPod/i.test(p);
}

/**
 * Format an OS-specific shortcut string, e.g. "⌘B" on macOS or "Ctrl+B" on Windows/Linux.
 */
export function formatShortcut(command: EditorCommand, isMac: boolean): string {
  if (command === 'redo' && !isMac) {
    return 'Ctrl+Y';
  }
  const spec = SHORTCUT_SPECS[command];
  if (isMac) {
    return `${'⌘'}${spec.alt ? '⌥' : ''}${spec.shift ? '⇧' : ''}${spec.displayKey}`;
  }
  const parts = ['Ctrl'];
  if (spec.alt) parts.push('Alt');
  if (spec.shift) parts.push('Shift');
  parts.push(spec.displayKey);
  return parts.join('+');
}

/**
 * Format full accessible tooltip string, e.g. "Bold (⌘B)" or "Bold (Ctrl+B)".
 */
export function formatTooltip(label: string, command: EditorCommand | undefined, isMac: boolean): string {
  if (!command) return label;
  return `${label} (${formatShortcut(command, isMac)})`;
}

export type KeyEventLike = {
  key: string;
  code?: string;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
};

/**
 * Match a keyboard event against supported cross-platform rich text shortcuts.
 */
export function matchEditorShortcut(e: KeyEventLike, isMac: boolean): EditorCommand | null {
  const mod = isMac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey;
  if (!mod) return null;

  const k = (e.key || '').toLowerCase();
  const code = e.code || '';

  // Redo: Cmd+Shift+Z (Mac) or Ctrl+Y / Ctrl+Shift+Z (Windows/Linux)
  if (k === 'z' && e.shiftKey && !e.altKey) return 'redo';
  if (!isMac && k === 'y' && !e.shiftKey && !e.altKey) return 'redo';
  if (k === 'z' && !e.shiftKey && !e.altKey) return 'undo';

  // Inline formatting
  if (k === 'b' && !e.shiftKey && !e.altKey) return 'bold';
  if (k === 'i' && !e.shiftKey && !e.altKey) return 'italic';
  if (k === 'u' && !e.shiftKey && !e.altKey) return 'underline';
  if (k === 'x' && e.shiftKey && !e.altKey) return 'strikethrough';

  // Utilities
  if (k === 'k' && !e.shiftKey && !e.altKey) return 'link';
  if ((k === '\\' || code === 'Backslash') && !e.shiftKey && !e.altKey) return 'clearFormatting';

  // Lists & checklists
  if ((k === '8' || code === 'Digit8') && e.shiftKey && !e.altKey) return 'bulletList';
  if ((k === '7' || code === 'Digit7') && e.shiftKey && !e.altKey) return 'orderedList';
  if ((k === '9' || code === 'Digit9') && e.shiftKey && !e.altKey) return 'checklist';

  // Alignment
  if (k === 'l' && e.shiftKey && !e.altKey) return 'alignLeft';
  if (k === 'e' && e.shiftKey && !e.altKey) return 'alignCenter';
  if (k === 'r' && e.shiftKey && !e.altKey) return 'alignRight';

  // Indent / Outdent
  if ((k === ']' || code === 'BracketRight') && !e.shiftKey && !e.altKey) return 'indent';
  if ((k === '[' || code === 'BracketLeft') && !e.shiftKey && !e.altKey) return 'outdent';

  // Text hierarchy (Cmd/Ctrl + Alt + 0..3)
  if (e.altKey && !e.shiftKey) {
    if (k === '0' || code === 'Digit0') return 'normalText';
    if (k === '1' || code === 'Digit1') return 'heading1';
    if (k === '2' || code === 'Digit2') return 'heading2';
    if (k === '3' || code === 'Digit3') return 'heading3';
  }

  return null;
}

// ---------- Deterministic Undo / Redo History Stack ----------

export type HistoryState = {
  entries: string[];
  index: number;
  limit: number;
};

export function createHistory(initialHtml: string, limit = 100): HistoryState {
  return { entries: [initialHtml], index: 0, limit };
}

export function canUndo(h: HistoryState): boolean {
  return h.index > 0;
}

export function canRedo(h: HistoryState): boolean {
  return h.index < h.entries.length - 1;
}

export function pushHistory(h: HistoryState, html: string): HistoryState {
  if (h.entries[h.index] === html) return h;
  const next = h.entries.slice(0, h.index + 1);
  next.push(html);
  const trimmed = next.length > h.limit ? next.slice(next.length - h.limit) : next;
  return { entries: trimmed, index: trimmed.length - 1, limit: h.limit };
}

export function undoHistory(h: HistoryState): { state: HistoryState; html: string | null } {
  if (!canUndo(h)) return { state: h, html: null };
  const index = h.index - 1;
  return { state: { ...h, index }, html: h.entries[index] };
}

export function redoHistory(h: HistoryState): { state: HistoryState; html: string | null } {
  if (!canRedo(h)) return { state: h, html: null };
  const index = h.index + 1;
  return { state: { ...h, index }, html: h.entries[index] };
}

// ---------- URL Validation ----------

/**
 * Validate and normalize user-entered link URLs. Blocks javascript:/data:/vbscript:.
 */
export function normalizeLinkUrl(raw: string): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return null;
  if (/^(https?:\/\/|mailto:|tel:|#)/i.test(trimmed)) return trimmed;
  if (/^[^\s]+\.[^\s]+/.test(trimmed)) return `https://${trimmed}`;
  return null;
}

// ---------- HTML Sanitization & Markdown Conversion ----------

const ALLOWED_TAGS = [
  'p', 'div', 'br', 'h1', 'h2', 'h3', 'strong', 'b', 'em', 'i', 'u', 's', 'strike', 'del',
  'span', 'mark', 'ul', 'ol', 'li', 'input', 'label', 'a', 'blockquote', 'code', 'pre', 'hr',
  'table', 'thead', 'tbody', 'tr', 'th', 'td',
];

const ALLOWED_ATTR = [
  'href', 'target', 'rel', 'style', 'class', 'type', 'checked', 'data-checklist', 'data-checked', 'data-wiki',
];

export function sanitizeRichHtml(html: string): string {
  if (!html) return '';
  if (typeof window === 'undefined' || !DOMPurify?.sanitize) {
    // Pure Node fallback (used in unit tests) — strips scripts and event handlers
    return html
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/\son\w+="[^"]*"/gi, '')
      .replace(/\son\w+='[^']*'/gi, '');
  }
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOW_DATA_ATTR: false,
    ADD_ATTR: ['data-checklist', 'data-checked', 'data-wiki', 'target', 'rel'],
    FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form'],
  });
}

/**
 * Convert legacy Markdown note bodies into clean WYSIWYG HTML on first open.
 * Preserves [[Note title]] tokens so backlinks and knowledge graph remain intact.
 */
export function markdownToEditorHtml(md: string): string {
  const src = (md || '').trim();
  if (!src) return '';
  const rawHtml = marked.parse(src, { gfm: true, async: false }) as string;

  // Convert GFM task list items into our interactive checklist structure
  const withChecklists = rawHtml.replace(
    /<ul>\s*((?:<li>\s*<input[^>]*type="checkbox"[^>]*>[\s\S]*?<\/li>\s*)+)<\/ul>/gi,
    (_, inner: string) => {
      const items = inner.replace(
        /<li>\s*<input([^>]*)type="checkbox"([^>]*)>\s*([\s\S]*?)<\/li>/gi,
        (__, before: string, after: string, content: string) => {
          const isChecked = /checked/i.test(`${before} ${after}`);
          return `<li data-checked="${isChecked ? 'true' : 'false'}"><input type="checkbox"${isChecked ? ' checked' : ''}><span class="rte-check-text">${content.trim()}</span></li>`;
        },
      );
      return `<ul class="rte-checklist" data-checklist="true">${items}</ul>`;
    },
  );

  return sanitizeRichHtml(withChecklists);
}

/**
 * Extract readable plain text (with preserved [[wikilinks]] and line breaks)
 * from WYSIWYG HTML so word counts, search, snippets, and knowledge graph links stay synced.
 */
export function htmlToPlainText(html: string): string {
  if (!html) return '';
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h1|h2|h3|li|blockquote|pre|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Determine if editor HTML is visually empty so the placeholder renders cleanly.
 */
export function isHtmlEmpty(html: string): boolean {
  if (!html) return true;
  if (/<input[^>]*type="checkbox"/i.test(html)) return false;
  const text = htmlToPlainText(html).replace(/\u200B/g, '').trim();
  return text.length === 0;
}

/**
 * Determine which toolbar groups stay inline vs collapse into the compact "..." overflow menu
 * based on available toolbar width.
 */
export function computeOverflowTier(toolbarWidth: number): 'full' | 'compact' | 'minimal' {
  if (toolbarWidth >= 560) return 'full';
  if (toolbarWidth >= 420) return 'compact';
  return 'minimal';
}
