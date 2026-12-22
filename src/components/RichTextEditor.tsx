import { forwardRef, useCallback, useEffect, useId, useImperativeHandle, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Baseline,
  Bold,
  Check,
  ChevronDown,
  ExternalLink,
  Highlighter,
  IndentDecrease,
  IndentIncrease,
  Italic,
  Link2,
  List,
  ListChecks,
  ListOrdered,
  MoreHorizontal,
  Redo2,
  RemoveFormatting,
  Strikethrough,
  Underline,
  Undo2,
  Unlink,
} from 'lucide-react';
import {
  DEFAULT_FONT_SIZE,
  FONT_SIZES,
  HIGHLIGHT_COLORS,
  TEXT_COLORS,
  canRedo,
  canUndo,
  computeCompactOverflow,
  computeOverflowTier,
  createHistory,
  detectIsMac,
  formatSaveStatus,
  formatShortcut,
  formatTooltip,
  htmlToPlainText,
  isHtmlEmpty,
  matchEditorShortcut,
  normalizeLinkUrl,
  pushHistory,
  redoHistory,
  sanitizeRichHtml,
  undoHistory,
  type EditorCommand,
  type EditorVariant,
  type HistoryState,
  type SaveStatus,
  type ToolbarDock,
} from '../richText';

export type RichTextEditorHandle = {
  focus: () => void;
  setHtml: (html: string, resetHistory?: boolean) => void;
  appendHtml: (html: string) => void;
};

export type RichTextEditorProps = {
  initialHtml: string;
  variant?: EditorVariant;
  toolbarDock?: ToolbarDock;
  bordered?: boolean;
  id?: string;
  ariaLabel?: string;
  placeholder?: string;
  minHeight?: number | string;
  autoFocus?: boolean;
  saveStatus?: SaveStatus;
  onChange: (richHtml: string, plainText: string) => void;
  onBlur?: () => void;
  onWiki?: (title: string) => void;
  onSubmitShortcut?: () => void;
  className?: string;
};

type BlockStyle = 'p' | 'h1' | 'h2' | 'h3';
type AlignType = 'left' | 'center' | 'right';
type OpenMenu = null | 'style' | 'size' | 'textColor' | 'highlightColor' | 'align' | 'link' | 'more';

type ActiveFormats = {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strikethrough: boolean;
  block: BlockStyle;
  fontSize: number;
  textColor: string;
  highlightColor: string;
  bulletList: boolean;
  orderedList: boolean;
  checklist: boolean;
  align: AlignType;
  linkHref: string | null;
};

const DEFAULT_FORMATS: ActiveFormats = {
  bold: false,
  italic: false,
  underline: false,
  strikethrough: false,
  block: 'p',
  fontSize: DEFAULT_FONT_SIZE,
  textColor: '',
  highlightColor: '',
  bulletList: false,
  orderedList: false,
  checklist: false,
  align: 'left',
  linkHref: null,
};

const BLOCK_STYLES: { id: BlockStyle; label: string; command: EditorCommand }[] = [
  { id: 'p', label: 'Normal text', command: 'normalText' },
  { id: 'h1', label: 'Heading 1', command: 'heading1' },
  { id: 'h2', label: 'Heading 2', command: 'heading2' },
  { id: 'h3', label: 'Heading 3', command: 'heading3' },
];

function rgbToHex(color: string): string {
  if (!color || color === 'transparent' || color === 'rgba(0, 0, 0, 0)') return '';
  if (color.startsWith('#')) return color.toUpperCase();
  const m = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
  if (!m) return '';
  const hex = [m[1], m[2], m[3]]
    .map((n) => Number(n).toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
  return `#${hex}`;
}

function findBlockAncestor(node: Node | null, root: HTMLElement): HTMLElement | null {
  let cur: Node | null = node;
  while (cur && cur !== root) {
    if (cur instanceof HTMLElement && /^(P|DIV|H1|H2|H3|LI|BLOCKQUOTE)$/.test(cur.tagName)) {
      return cur;
    }
    cur = cur.parentNode;
  }
  return null;
}

function findTagAncestor(node: Node | null, root: HTMLElement, regex: RegExp): HTMLElement | null {
  let cur: Node | null = node;
  while (cur && cur !== root) {
    if (cur instanceof HTMLElement && regex.test(cur.tagName)) {
      return cur;
    }
    cur = cur.parentNode;
  }
  return null;
}

function placeCaretAtEnd(el: HTMLElement) {
  const range = document.createRange();
  range.selectNodeContents(el);
  range.collapse(false);
  const sel = window.getSelection();
  sel?.removeAllRanges();
  sel?.addRange(range);
}

type ToolBtnProps = {
  label: string;
  command?: EditorCommand;
  isMac: boolean;
  active?: boolean;
  disabled?: boolean;
  tipAlign?: 'left' | 'center' | 'right';
  className?: string;
  onClick: () => void;
  children: React.ReactNode;
};

function ToolBtn({
  label,
  command,
  isMac,
  active,
  disabled,
  tipAlign = 'center',
  className = '',
  onClick,
  children,
}: ToolBtnProps) {
  const shortcut = command ? formatShortcut(command, isMac) : '';
  const fullLabel = formatTooltip(label, command, isMac);
  return (
    <span className="rte-tool-wrap">
      <button
        type="button"
        className={`rte-btn ${active ? 'is-active' : ''} ${className}`}
        aria-label={fullLabel}
        aria-pressed={typeof active === 'boolean' ? active : undefined}
        disabled={disabled}
        onMouseDown={(e) => e.preventDefault()}
        onClick={onClick}
      >
        {children}
      </button>
      {!disabled && (
        <span className={`rte-tip align-${tipAlign}`} role="tooltip" aria-hidden="true">
          <span className="rte-tip-label">{label}</span>
          {shortcut && <kbd className="rte-tip-key">{shortcut}</kbd>}
        </span>
      )}
    </span>
  );
}

export const RichTextEditor = forwardRef<RichTextEditorHandle, RichTextEditorProps>(function RichTextEditor(
  {
    initialHtml,
    variant = 'full',
    toolbarDock,
    bordered = false,
    id,
    ariaLabel = 'Rich text editor',
    placeholder = 'Start writing, or use the formatting toolbar and keyboard shortcuts…',
    minHeight,
    autoFocus = false,
    saveStatus = 'idle',
    onChange,
    onBlur,
    onWiki,
    onSubmitShortcut,
    className = '',
  },
  ref,
) {
  const autoId = useId();
  const canvasId = id || `rte-${autoId}`;
  const isCompact = variant === 'compact';
  const effectiveDock: ToolbarDock = toolbarDock || (isCompact ? 'bottom' : 'top');
  const isMac = useMemo(() => detectIsMac(), []);

  const rootRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<HTMLDivElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const lastEmittedHtmlRef = useRef<string | null>(null);

  const initialClean = useMemo(() => sanitizeRichHtml(initialHtml), [initialHtml]);
  const [history, setHistory] = useState<HistoryState>(() => createHistory(initialClean));
  const historyRef = useRef(history);
  historyRef.current = history;

  const [empty, setEmpty] = useState(() => isHtmlEmpty(initialClean));
  const [formats, setFormats] = useState<ActiveFormats>(DEFAULT_FORMATS);
  const [openMenu, setOpenMenu] = useState<OpenMenu>(null);
  const [isFocused, setIsFocused] = useState(false);
  const [overflowTier, setOverflowTier] = useState<'full' | 'compact' | 'minimal'>('full');
  const [compactTier, setCompactTier] = useState<'compact-full' | 'compact-tight'>('compact-full');

  // Link popover form state
  const [linkText, setLinkText] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkError, setLinkError] = useState('');
  const [editingAnchor, setEditingAnchor] = useState<HTMLAnchorElement | null>(null);

  useImperativeHandle(ref, () => ({
    focus: () => {
      editorRef.current?.focus();
    },
    setHtml: (html: string, resetHistory = false) => {
      const el = editorRef.current;
      if (!el) return;
      const clean = sanitizeRichHtml(html);
      lastEmittedHtmlRef.current = clean;
      el.innerHTML = clean;
      setEmpty(isHtmlEmpty(clean));
      if (resetHistory) {
        const nextH = createHistory(clean);
        historyRef.current = nextH;
        setHistory(nextH);
      } else {
        const nextH = pushHistory(historyRef.current, clean);
        historyRef.current = nextH;
        setHistory(nextH);
      }
      onChangeRef.current(clean, htmlToPlainText(clean));
    },
    appendHtml: (html: string) => {
      const el = editorRef.current;
      if (!el) return;
      const cleanFragment = sanitizeRichHtml(html);
      if (!cleanFragment) return;
      const cur = sanitizeRichHtml(el.innerHTML);
      const merged = isHtmlEmpty(cur) ? cleanFragment : `${cur}${cleanFragment}`;
      lastEmittedHtmlRef.current = merged;
      el.innerHTML = merged;
      setEmpty(isHtmlEmpty(merged));
      const nextH = pushHistory(historyRef.current, merged);
      historyRef.current = nextH;
      setHistory(nextH);
      onChangeRef.current(merged, htmlToPlainText(merged));
      placeCaretAtEnd(el);
    },
  }));

  // Mount initial sanitized HTML once per note/record instance (skip echoing our own emitted HTML)
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (lastEmittedHtmlRef.current !== null && initialClean === lastEmittedHtmlRef.current) return;
    lastEmittedHtmlRef.current = initialClean;
    el.innerHTML = initialClean;
    setEmpty(isHtmlEmpty(initialClean));
    const freshH = createHistory(initialClean);
    historyRef.current = freshH;
    setHistory(freshH);
    try {
      document.execCommand('defaultParagraphSeparator', false, 'p');
    } catch { /* ignore unsupported browsers */ }
  }, [initialClean]);

  useEffect(() => {
    if (!autoFocus) return;
    const raf = requestAnimationFrame(() => editorRef.current?.focus());
    return () => cancelAnimationFrame(raf);
  }, [autoFocus]);

  // Measure container width to gracefully tuck secondary tools into "..." overflow menu
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const update = () => {
      const w = el.getBoundingClientRect().width;
      if (w > 0) {
        setOverflowTier(computeOverflowTier(w));
        setCompactTier(computeCompactOverflow(w));
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Dismiss open dropdowns/popovers on outside click or Escape
  useEffect(() => {
    if (!openMenu) return;
    const onPointerDown = (e: PointerEvent) => {
      if (e.target instanceof Node && toolbarRef.current?.contains(e.target)) return;
      setOpenMenu(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu(null);
        editorRef.current?.focus();
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openMenu]);

  const saveSelection = useCallback(() => {
    const el = editorRef.current;
    const sel = window.getSelection();
    if (!el || !sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    if (el.contains(range.startContainer) && el.contains(range.endContainer)) {
      savedRangeRef.current = range.cloneRange();
    }
  }, []);

  const restoreSelection = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    const sel = window.getSelection();
    // If the editor already has an active selection inside it, do NOT remove/re-add ranges
    // (doing so clears browser pending inline formatting flags like consecutive Ctrl+B then Ctrl+I).
    if (
      document.activeElement === el &&
      sel &&
      sel.rangeCount > 0 &&
      el.contains(sel.getRangeAt(0).startContainer)
    ) {
      return;
    }
    el.focus();
    const saved = savedRangeRef.current;
    if (saved && el.contains(saved.startContainer) && el.contains(saved.endContainer)) {
      sel?.removeAllRanges();
      sel?.addRange(saved);
    }
  }, []);

  const syncActiveFormats = useCallback(() => {
    const el = editorRef.current;
    const sel = window.getSelection();
    if (!el || !sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    if (!el.contains(range.startContainer)) return;

    saveSelection();

    const anchorEl =
      range.startContainer instanceof HTMLElement
        ? range.startContainer
        : range.startContainer.parentElement;

    const safeQuery = (cmd: string) => {
      try {
        return document.queryCommandState(cmd);
      } catch {
        return false;
      }
    };

    const h1 = findTagAncestor(range.startContainer, el, /^H1$/);
    const h2 = findTagAncestor(range.startContainer, el, /^H2$/);
    const h3 = findTagAncestor(range.startContainer, el, /^H3$/);
    const block: BlockStyle = h1 ? 'h1' : h2 ? 'h2' : h3 ? 'h3' : 'p';

    const listUl = findTagAncestor(range.startContainer, el, /^UL$/);
    const checklist = !!listUl?.classList.contains('rte-checklist');
    const bulletList = !!listUl && !checklist;
    const orderedList = !!findTagAncestor(range.startContainer, el, /^OL$/);

    const anchorTag = findTagAncestor(range.startContainer, el, /^A$/) as HTMLAnchorElement | null;

    let align: AlignType = 'left';
    let fontSize = DEFAULT_FONT_SIZE;
    let textColor = '';
    let highlightColor = '';

    if (anchorEl && el.contains(anchorEl)) {
      const cs = getComputedStyle(anchorEl);
      const parsedSize = Math.round(parseFloat(cs.fontSize || String(DEFAULT_FONT_SIZE)));
      if (!Number.isNaN(parsedSize) && parsedSize >= 10 && parsedSize <= 64) {
        fontSize = parsedSize;
      }
      const ta = cs.textAlign;
      if (ta === 'center') align = 'center';
      else if (ta === 'right' || ta === 'end') align = 'right';
      else align = 'left';

      // Walk up for explicit inline text/highlight colors
      let cur: HTMLElement | null = anchorEl;
      while (cur && cur !== el) {
        if (!textColor && cur.style.color) {
          textColor = rgbToHex(cur.style.color);
        }
        if (!highlightColor && cur.style.backgroundColor && cur.style.backgroundColor !== 'transparent') {
          highlightColor = rgbToHex(cur.style.backgroundColor);
        }
        cur = cur.parentElement;
      }
    }

    setFormats({
      bold: safeQuery('bold') || !!findTagAncestor(range.startContainer, el, /^(B|STRONG)$/),
      italic: safeQuery('italic') || !!findTagAncestor(range.startContainer, el, /^(I|EM)$/),
      underline: safeQuery('underline') || !!findTagAncestor(range.startContainer, el, /^U$/),
      strikethrough: safeQuery('strikeThrough') || !!findTagAncestor(range.startContainer, el, /^(S|STRIKE|DEL)$/),
      block,
      fontSize,
      textColor,
      highlightColor,
      bulletList,
      orderedList,
      checklist,
      align,
      linkHref: anchorTag ? anchorTag.getAttribute('href') : null,
    });
  }, [saveSelection]);

  useEffect(() => {
    const onSel = () => syncActiveFormats();
    document.addEventListener('selectionchange', onSel);
    return () => document.removeEventListener('selectionchange', onSel);
  }, [syncActiveFormats]);

  const emitChange = useCallback((pushImmediate: boolean) => {
    const el = editorRef.current;
    if (!el) return;
    // Sync checkbox checked attributes into DOM so innerHTML serialization preserves them
    el.querySelectorAll<HTMLInputElement>('input[type="checkbox"]').forEach((cb) => {
      if (cb.checked) cb.setAttribute('checked', '');
      else cb.removeAttribute('checked');
      const li = cb.closest('li');
      if (li) li.setAttribute('data-checked', cb.checked ? 'true' : 'false');
    });

    const html = sanitizeRichHtml(el.innerHTML);
    lastEmittedHtmlRef.current = html;
    setEmpty(isHtmlEmpty(html));
    onChangeRef.current(html, htmlToPlainText(html));

    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    if (pushImmediate) {
      setHistory((prev) => pushHistory(prev, html));
    } else {
      typingTimerRef.current = setTimeout(() => {
        setHistory((prev) => pushHistory(prev, html));
      }, 320);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    };
  }, []);

  const applyUndo = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    if (typingTimerRef.current) {
      clearTimeout(typingTimerRef.current);
      typingTimerRef.current = null;
      const curHtml = sanitizeRichHtml(el.innerHTML);
      if (curHtml !== historyRef.current.entries[historyRef.current.index]) {
        const pushed = pushHistory(historyRef.current, curHtml);
        const res = undoHistory(pushed);
        if (res.html !== null) {
          historyRef.current = res.state;
          setHistory(res.state);
          lastEmittedHtmlRef.current = res.html;
          el.innerHTML = res.html;
          setEmpty(isHtmlEmpty(res.html));
          onChangeRef.current(res.html, htmlToPlainText(res.html));
          el.focus();
          placeCaretAtEnd(el);
          syncActiveFormats();
        }
        return;
      }
    }
    const res = undoHistory(historyRef.current);
    if (res.html === null) return;
    historyRef.current = res.state;
    setHistory(res.state);
    lastEmittedHtmlRef.current = res.html;
    el.innerHTML = res.html;
    setEmpty(isHtmlEmpty(res.html));
    onChangeRef.current(res.html, htmlToPlainText(res.html));
    el.focus();
    placeCaretAtEnd(el);
    syncActiveFormats();
  }, [syncActiveFormats]);

  const applyRedo = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    const res = redoHistory(historyRef.current);
    if (res.html === null) return;
    historyRef.current = res.state;
    setHistory(res.state);
    lastEmittedHtmlRef.current = res.html;
    el.innerHTML = res.html;
    setEmpty(isHtmlEmpty(res.html));
    onChangeRef.current(res.html, htmlToPlainText(res.html));
    el.focus();
    placeCaretAtEnd(el);
    syncActiveFormats();
  }, [syncActiveFormats]);

  const applyBlockStyle = useCallback(
    (style: BlockStyle) => {
      restoreSelection();
      const tag = style === 'p' ? 'P' : style.toUpperCase();
      document.execCommand('formatBlock', false, `<${tag}>`);
      setOpenMenu(null);
      emitChange(true);
      syncActiveFormats();
    },
    [restoreSelection, emitChange, syncActiveFormats],
  );

  const applyFontSize = useCallback(
    (size: number) => {
      restoreSelection();
      const el = editorRef.current;
      const sel = window.getSelection();
      if (!el || !sel || sel.rangeCount === 0) return;

      const range = sel.getRangeAt(0);
      if (range.collapsed) {
        const span = document.createElement('span');
        span.style.fontSize = `${size}px`;
        span.appendChild(document.createTextNode('\u200B'));
        range.insertNode(span);
        const next = document.createRange();
        next.setStart(span.firstChild!, 1);
        next.collapse(true);
        sel.removeAllRanges();
        sel.addRange(next);
      } else {
        const frag = range.extractContents();
        // Clear nested inline fontSize inside extracted selection
        frag.querySelectorAll<HTMLElement>('[style*="font-size"]').forEach((node) => {
          node.style.fontSize = '';
        });
        const span = document.createElement('span');
        span.style.fontSize = `${size}px`;
        span.appendChild(frag);
        range.insertNode(span);
        const next = document.createRange();
        next.selectNodeContents(span);
        sel.removeAllRanges();
        sel.addRange(next);
      }
      setOpenMenu(null);
      emitChange(true);
      syncActiveFormats();
    },
    [restoreSelection, emitChange, syncActiveFormats],
  );

  const applyInlineStyle = useCallback(
    (prop: 'color' | 'backgroundColor', value: string) => {
      restoreSelection();
      const el = editorRef.current;
      const sel = window.getSelection();
      if (!el || !sel || sel.rangeCount === 0) return;

      const range = sel.getRangeAt(0);
      if (!value) {
        if (!range.collapsed) {
          const frag = range.extractContents();
          frag.querySelectorAll<HTMLElement>('span, mark, font').forEach((n) => {
            n.style[prop] = '';
          });
          range.insertNode(frag);
        } else {
          const parent = range.startContainer instanceof HTMLElement ? range.startContainer : range.startContainer.parentElement;
          let cur = parent;
          while (cur && cur !== el) {
            if (cur.style[prop]) cur.style[prop] = '';
            cur = cur.parentElement;
          }
        }
      } else if (range.collapsed) {
        const span = document.createElement('span');
        span.style[prop] = value;
        if (prop === 'backgroundColor') {
          span.style.color = '#1C1917';
          span.style.borderRadius = '3px';
          span.style.padding = '0 2px';
        }
        span.appendChild(document.createTextNode('\u200B'));
        range.insertNode(span);
        const next = document.createRange();
        next.setStart(span.firstChild!, 1);
        next.collapse(true);
        sel.removeAllRanges();
        sel.addRange(next);
      } else {
        const frag = range.extractContents();
        frag.querySelectorAll<HTMLElement>('span, mark').forEach((n) => {
          n.style[prop] = '';
        });
        const span = document.createElement('span');
        span.style[prop] = value;
        if (prop === 'backgroundColor') {
          span.style.color = '#1C1917';
          span.style.borderRadius = '3px';
          span.style.padding = '0 2px';
        }
        span.appendChild(frag);
        range.insertNode(span);
        const next = document.createRange();
        next.selectNodeContents(span);
        sel.removeAllRanges();
        sel.addRange(next);
      }

      setOpenMenu(null);
      emitChange(true);
      syncActiveFormats();
    },
    [restoreSelection, emitChange, syncActiveFormats],
  );

  const toggleChecklist = useCallback(() => {
    restoreSelection();
    const el = editorRef.current;
    const sel = window.getSelection();
    if (!el || !sel || sel.rangeCount === 0) return;

    const range = sel.getRangeAt(0);
    const existingUl = findTagAncestor(range.startContainer, el, /^UL$/);
    if (existingUl && existingUl.classList.contains('rte-checklist')) {
      // Unwrap checklist back into normal paragraphs
      const frag = document.createDocumentFragment();
      let lastP: HTMLParagraphElement | null = null;
      existingUl.querySelectorAll(':scope > li').forEach((li) => {
        const p = document.createElement('p');
        const txt = li.querySelector('.rte-check-text');
        p.innerHTML = txt ? txt.innerHTML : li.textContent || '<br>';
        frag.appendChild(p);
        lastP = p;
      });
      existingUl.parentNode?.replaceChild(frag, existingUl);
      if (lastP) placeCaretAtEnd(lastP);
    } else {
      const block = findBlockAncestor(range.startContainer, el);
      const textHtml = block && block.tagName !== 'UL' && block.tagName !== 'OL'
        ? block.innerHTML.replace(/^<br>$/i, '')
        : !range.collapsed
          ? range.toString()
          : '';
      const ul = document.createElement('ul');
      ul.className = 'rte-checklist';
      ul.setAttribute('data-checklist', 'true');
      const li = document.createElement('li');
      li.setAttribute('data-checked', 'false');
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      const span = document.createElement('span');
      span.className = 'rte-check-text';
      span.innerHTML = textHtml || '<br>';
      li.appendChild(cb);
      li.appendChild(span);
      ul.appendChild(li);

      if (block && block.parentNode === el) {
        el.replaceChild(ul, block);
      } else {
        range.deleteContents();
        range.insertNode(ul);
      }
      placeCaretAtEnd(span);
    }
    emitChange(true);
    syncActiveFormats();
  }, [restoreSelection, emitChange, syncActiveFormats]);

  const applyAlignment = useCallback(
    (align: AlignType) => {
      restoreSelection();
      const cmd = align === 'center' ? 'justifyCenter' : align === 'right' ? 'justifyRight' : 'justifyLeft';
      document.execCommand(cmd, false);
      const el = editorRef.current;
      const sel = window.getSelection();
      if (el && sel && sel.rangeCount > 0) {
        const block = findBlockAncestor(sel.getRangeAt(0).startContainer, el);
        if (block) block.style.textAlign = align === 'left' ? '' : align;
      }
      emitChange(true);
      syncActiveFormats();
    },
    [restoreSelection, emitChange, syncActiveFormats],
  );

  const applyIndent = useCallback(
    (delta: 1 | -1) => {
      restoreSelection();
      const el = editorRef.current;
      const sel = window.getSelection();
      if (!el || !sel || sel.rangeCount === 0) return;

      const listAncestor = findTagAncestor(sel.getRangeAt(0).startContainer, el, /^(UL|OL)$/);
      if (listAncestor && !listAncestor.classList.contains('rte-checklist')) {
        document.execCommand(delta > 0 ? 'indent' : 'outdent', false);
      } else {
        const block = findBlockAncestor(sel.getRangeAt(0).startContainer, el);
        if (block) {
          const cur = parseInt(block.style.marginLeft || '0', 10) || 0;
          const next = Math.max(0, Math.min(144, cur + delta * 24));
          block.style.marginLeft = next ? `${next}px` : '';
        }
      }
      emitChange(true);
      syncActiveFormats();
    },
    [restoreSelection, emitChange, syncActiveFormats],
  );

  const applyClearFormatting = useCallback(() => {
    restoreSelection();
    const el = editorRef.current;
    const sel = window.getSelection();
    if (!el || !sel || sel.rangeCount === 0) return;

    document.execCommand('removeFormat', false);
    document.execCommand('hiliteColor', false, 'transparent');
    const range = sel.getRangeAt(0);

    // Strip custom inline style spans inside selection
    if (!range.collapsed) {
      const frag = range.extractContents();
      const plain = document.createTextNode(frag.textContent || '');
      range.insertNode(plain);
      const next = document.createRange();
      next.selectNodeContents(plain);
      sel.removeAllRanges();
      sel.addRange(next);
    }

    // Reset heading, alignment, indent, and empty-line inline style wrappers back to clean Normal text
    const block = findBlockAncestor(sel.getRangeAt(0).startContainer, el);
    if (block) {
      block.style.textAlign = '';
      block.style.marginLeft = '';
      if (/^H[1-3]$/.test(block.tagName)) {
        document.execCommand('formatBlock', false, '<P>');
      } else if (range.collapsed && !(block.textContent || '').trim()) {
        block.innerHTML = '<br>';
        placeCaretAtEnd(block);
      }
    }
    emitChange(true);
    syncActiveFormats();
  }, [restoreSelection, emitChange, syncActiveFormats]);

  const openLinkDialog = useCallback(() => {
    saveSelection();
    const el = editorRef.current;
    const sel = window.getSelection();
    let existing: HTMLAnchorElement | null = null;
    let selectedText = '';
    if (el && sel && sel.rangeCount > 0) {
      const range = sel.getRangeAt(0);
      if (el.contains(range.startContainer)) {
        existing = findTagAncestor(range.startContainer, el, /^A$/) as HTMLAnchorElement | null;
        selectedText = existing ? existing.textContent || '' : range.toString();
      }
    }
    setEditingAnchor(existing);
    setLinkText(selectedText);
    setLinkUrl(existing?.getAttribute('href') || '');
    setLinkError('');
    setOpenMenu('link');
  }, [saveSelection]);

  const submitLink = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeLinkUrl(linkUrl);
    if (!normalized) {
      setLinkError('Enter a valid URL (e.g. https://example.com)');
      return;
    }

    restoreSelection();
    const el = editorRef.current;
    const sel = window.getSelection();
    if (!el || !sel) return;

    if (editingAnchor && el.contains(editingAnchor)) {
      editingAnchor.setAttribute('href', normalized);
      editingAnchor.setAttribute('target', '_blank');
      editingAnchor.setAttribute('rel', 'noopener noreferrer');
      if (linkText.trim()) editingAnchor.textContent = linkText.trim();
    } else if (sel.rangeCount > 0) {
      const range = sel.getRangeAt(0);
      const a = document.createElement('a');
      a.href = normalized;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = linkText.trim() || normalized;
      range.deleteContents();
      range.insertNode(a);
      const after = document.createRange();
      after.setStartAfter(a);
      after.collapse(true);
      sel.removeAllRanges();
      sel.addRange(after);
    }

    setOpenMenu(null);
    setEditingAnchor(null);
    emitChange(true);
    syncActiveFormats();
  };

  const removeLink = () => {
    const el = editorRef.current;
    if (editingAnchor && el?.contains(editingAnchor)) {
      const txt = document.createTextNode(editingAnchor.textContent || '');
      editingAnchor.parentNode?.replaceChild(txt, editingAnchor);
      setOpenMenu(null);
      setEditingAnchor(null);
      emitChange(true);
      syncActiveFormats();
    }
  };

  const runCommand = useCallback(
    (cmd: EditorCommand) => {
      switch (cmd) {
        case 'undo':
          applyUndo();
          return;
        case 'redo':
          applyRedo();
          return;
        case 'bold':
          restoreSelection();
          document.execCommand('bold', false);
          break;
        case 'italic':
          restoreSelection();
          document.execCommand('italic', false);
          break;
        case 'underline':
          restoreSelection();
          document.execCommand('underline', false);
          break;
        case 'strikethrough':
          restoreSelection();
          document.execCommand('strikeThrough', false);
          break;
        case 'bulletList':
          restoreSelection();
          document.execCommand('insertUnorderedList', false);
          break;
        case 'orderedList':
          restoreSelection();
          document.execCommand('insertOrderedList', false);
          break;
        case 'checklist':
          toggleChecklist();
          return;
        case 'alignLeft':
          applyAlignment('left');
          return;
        case 'alignCenter':
          applyAlignment('center');
          return;
        case 'alignRight':
          applyAlignment('right');
          return;
        case 'indent':
          applyIndent(1);
          return;
        case 'outdent':
          applyIndent(-1);
          return;
        case 'link':
          openLinkDialog();
          return;
        case 'clearFormatting':
          applyClearFormatting();
          return;
        case 'normalText':
          applyBlockStyle('p');
          return;
        case 'heading1':
          applyBlockStyle('h1');
          return;
        case 'heading2':
          applyBlockStyle('h2');
          return;
        case 'heading3':
          applyBlockStyle('h3');
          return;
      }
      emitChange(true);
      syncActiveFormats();
    },
    [
      applyUndo,
      applyRedo,
      restoreSelection,
      toggleChecklist,
      applyAlignment,
      applyIndent,
      openLinkDialog,
      applyClearFormatting,
      applyBlockStyle,
      emitChange,
      syncActiveFormats,
    ],
  );

  const onEditorKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    // Support Cmd/Ctrl + Enter for quick-submit composers (Daily Question, Quick Capture, Mentor)
    if (onSubmitShortcut && (e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      onSubmitShortcut();
      return;
    }

    const matched = matchEditorShortcut(e.nativeEvent, isMac);
    if (matched) {
      e.preventDefault();
      e.stopPropagation();
      runCommand(matched);
      return;
    }

    // Handle Enter inside a checklist item cleanly
    if (e.key === 'Enter' && !e.shiftKey) {
      const el = editorRef.current;
      const sel = window.getSelection();
      if (el && sel && sel.rangeCount > 0) {
        const li = findTagAncestor(sel.getRangeAt(0).startContainer, el, /^LI$/);
        const ul = li?.closest('ul.rte-checklist');
        if (li && ul) {
          e.preventDefault();
          const textSpan = li.querySelector('.rte-check-text');
          const txt = (textSpan?.textContent || '').replace(/\u200B/g, '').trim();
          if (!txt) {
            // Exit checklist on empty item Enter
            const p = document.createElement('p');
            p.innerHTML = '<br>';
            ul.after(p);
            li.remove();
            if (!ul.querySelector('li')) ul.remove();
            placeCaretAtEnd(p);
          } else {
            const nextLi = document.createElement('li');
            nextLi.setAttribute('data-checked', 'false');
            const cb = document.createElement('input');
            cb.type = 'checkbox';
            const span = document.createElement('span');
            span.className = 'rte-check-text';
            span.innerHTML = '<br>';
            nextLi.appendChild(cb);
            nextLi.appendChild(span);
            li.after(nextLi);
            placeCaretAtEnd(span);
          }
          emitChange(true);
          syncActiveFormats();
          return;
        }
      }
    }

    // Tab / Shift+Tab for clean indent/outdent
    if (e.key === 'Tab') {
      e.preventDefault();
      applyIndent(e.shiftKey ? -1 : 1);
    }
  };

  const onEditorClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target instanceof HTMLInputElement && target.type === 'checkbox') {
      const li = target.closest('li');
      if (li) li.setAttribute('data-checked', target.checked ? 'true' : 'false');
      emitChange(true);
      return;
    }
    const a = target.closest('a');
    if (a && (e.metaKey || e.ctrlKey)) {
      const wiki = a.getAttribute('data-wiki');
      if (wiki && onWiki) {
        e.preventDefault();
        onWiki(wiki);
      } else if (a.href && /^https?:/i.test(a.href)) {
        // Native browser ctrl/cmd-click opens external links safely
      }
    }
    syncActiveFormats();
  };

  const onPaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const html = e.clipboardData.getData('text/html');
    if (html) {
      e.preventDefault();
      const clean = sanitizeRichHtml(html);
      document.execCommand('insertHTML', false, clean);
      emitChange(true);
      syncActiveFormats();
    }
  };

  const activeStyleLabel = BLOCK_STYLES.find((s) => s.id === formats.block)?.label || 'Normal text';
  const showOverflowBtn = overflowTier !== 'full';
  const compactToolbarVisible = !isCompact || isFocused || openMenu !== null;
  const saveStatusLabel = formatSaveStatus(saveStatus);

  const handleRootFocus = () => {
    setIsFocused(true);
  };

  const handleRootBlur = (e: React.FocusEvent<HTMLDivElement>) => {
    const nextTarget = e.relatedTarget as Node | null;
    if (nextTarget && rootRef.current?.contains(nextTarget)) return;
    setIsFocused(false);
    setOpenMenu(null);
    onBlur?.();
  };

  const linkPopoverNode = openMenu === 'link' && (
    <form className="rte-link-popover" onSubmit={submitLink} role="dialog" aria-label="Insert link" data-testid="rte-link-popover">
      <div className="rte-link-fields">
        <label className="field">
          <span>Text</span>
          <input
            id={`${canvasId}-link-text`}
            className="input"
            value={linkText}
            onChange={(e) => setLinkText(e.target.value)}
            placeholder="Link text"
          />
        </label>
        <label className="field">
          <span>URL</span>
          <input
            id={`${canvasId}-link-url`}
            className="input"
            autoFocus
            value={linkUrl}
            onChange={(e) => {
              setLinkUrl(e.target.value);
              if (linkError) setLinkError('');
            }}
            placeholder="https://example.com"
          />
        </label>
      </div>
      {linkError && <p className="err small">{linkError}</p>}
      <div className="row between wrap">
        <div className="row">
          {editingAnchor && (
            <>
              <button type="button" className="btn sm danger-text" onClick={removeLink}>
                <Unlink size={13} /> Remove link
              </button>
              {formats.linkHref && (
                <a className="btn sm ghost" href={formats.linkHref} target="_blank" rel="noopener noreferrer">
                  <ExternalLink size={13} /> Open
                </a>
              )}
            </>
          )}
        </div>
        <div className="row">
          <button
            type="button"
            className="btn sm"
            onClick={() => {
              setOpenMenu(null);
              editorRef.current?.focus();
            }}
          >
            Cancel
          </button>
          <button type="submit" className="btn primary sm">
            Apply link
          </button>
        </div>
      </div>
    </form>
  );

  const compactToolbarNode = (
    <div
      className={`rte-compact-dock ${compactToolbarVisible ? 'is-open' : ''} dock-${effectiveDock}`}
      ref={toolbarRef}
      aria-hidden={!compactToolbarVisible}
      data-testid="rte-compact-toolbar"
    >
      <div className="rte-compact-dock-inner">
        <div className="rte-toolbar rte-toolbar-compact" role="toolbar" aria-label="Formatting toolbar">
          <div className="rte-group" role="group" aria-label="Text formatting">
            <ToolBtn label="Bold" command="bold" isMac={isMac} active={formats.bold} tipAlign="left" onClick={() => runCommand('bold')}>
              <Bold size={14} />
            </ToolBtn>
            <ToolBtn label="Italic" command="italic" isMac={isMac} active={formats.italic} onClick={() => runCommand('italic')}>
              <Italic size={14} />
            </ToolBtn>
            <ToolBtn label="Underline" command="underline" isMac={isMac} active={formats.underline} onClick={() => runCommand('underline')}>
              <Underline size={14} />
            </ToolBtn>
          </div>

          <span className="rte-sep sm" aria-hidden="true" />

          <div className="rte-group" role="group" aria-label="Lists">
            <ToolBtn label="Bulleted list" command="bulletList" isMac={isMac} active={formats.bulletList} onClick={() => runCommand('bulletList')}>
              <List size={14} />
            </ToolBtn>
            {compactTier === 'compact-full' && (
              <ToolBtn label="Numbered list" command="orderedList" isMac={isMac} active={formats.orderedList} onClick={() => runCommand('orderedList')}>
                <ListOrdered size={14} />
              </ToolBtn>
            )}
          </div>

          <span className="rte-sep sm" aria-hidden="true" />

          <div className="rte-group" role="group" aria-label="Utilities">
            <ToolBtn
              label="Insert link"
              command="link"
              isMac={isMac}
              active={!!formats.linkHref || openMenu === 'link'}
              onClick={() => runCommand('link')}
            >
              <Link2 size={14} />
            </ToolBtn>
          </div>

          {/* Overflow "..." menu for secondary formatting tools in Compact Mode */}
          <span className="rte-tool-wrap">
            <button
              type="button"
              className={`rte-btn ${openMenu === 'more' ? 'is-active' : ''}`}
              aria-label="More formatting options"
              aria-haspopup="menu"
              aria-expanded={openMenu === 'more'}
              data-testid="rte-overflow-btn"
              onMouseDown={(e) => {
                e.preventDefault();
                saveSelection();
              }}
              onClick={() => setOpenMenu((m) => (m === 'more' ? null : 'more'))}
            >
              <MoreHorizontal size={15} />
            </button>
            {openMenu !== 'more' && (
              <span className="rte-tip align-right" role="tooltip" aria-hidden="true">
                <span className="rte-tip-label">More formatting</span>
              </span>
            )}
          </span>

          {saveStatusLabel && (
            <span className={`rte-save-status is-${saveStatus}`} aria-live="polite" data-testid="rte-save-status">
              {saveStatus === 'saved' && <Check size={12} aria-hidden="true" />}
              <span>{saveStatusLabel}</span>
            </span>
          )}
        </div>

        {openMenu === 'more' && (
          <div className="rte-menu rte-more-menu rte-compact-more-menu" role="menu" aria-label="More formatting options" data-testid="rte-overflow-menu">
            <div className="rte-menu-section">History & Formatting</div>
            <div className="rte-more-row">
              <button
                type="button"
                role="menuitem"
                className="rte-btn"
                disabled={!canUndo(history)}
                aria-label={formatTooltip('Undo', 'undo', isMac)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => { runCommand('undo'); setOpenMenu(null); }}
              >
                <Undo2 size={14} />
              </button>
              <button
                type="button"
                role="menuitem"
                className="rte-btn"
                disabled={!canRedo(history)}
                aria-label={formatTooltip('Redo', 'redo', isMac)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => { runCommand('redo'); setOpenMenu(null); }}
              >
                <Redo2 size={14} />
              </button>
              <span className="rte-sep sm" aria-hidden="true" />
              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={formats.strikethrough}
                className={`rte-btn ${formats.strikethrough ? 'is-active' : ''}`}
                aria-label={formatTooltip('Strikethrough', 'strikethrough', isMac)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => { runCommand('strikethrough'); setOpenMenu(null); }}
              >
                <Strikethrough size={14} />
              </button>
              {compactTier === 'compact-tight' && (
                <button
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={formats.orderedList}
                  className={`rte-btn ${formats.orderedList ? 'is-active' : ''}`}
                  aria-label={formatTooltip('Numbered list', 'orderedList', isMac)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => { runCommand('orderedList'); setOpenMenu(null); }}
                >
                  <ListOrdered size={14} />
                </button>
              )}
              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={formats.checklist}
                className={`rte-btn ${formats.checklist ? 'is-active' : ''}`}
                aria-label={formatTooltip('Checklist', 'checklist', isMac)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => { runCommand('checklist'); setOpenMenu(null); }}
              >
                <ListChecks size={14} />
              </button>
            </div>

            <div className="rte-menu-section">Highlight</div>
            <div className="rte-swatches rte-more-swatches">
              {HIGHLIGHT_COLORS.slice(0, 5).map((c) => {
                const selected = formats.highlightColor.toUpperCase() === c.value.toUpperCase();
                return (
                  <button
                    key={c.name}
                    type="button"
                    role="menuitemradio"
                    aria-checked={selected}
                    aria-label={`Highlight color: ${c.name}`}
                    title={c.name}
                    className={`rte-swatch rte-swatch-light ${!c.value ? 'is-reset' : ''} ${selected ? 'is-selected' : ''}`}
                    style={c.value ? { background: c.value } : undefined}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applyInlineStyle('backgroundColor', c.value)}
                  >
                    {selected && <Check size={12} />}
                  </button>
                );
              })}
            </div>

            <div className="rte-menu-section">Utilities</div>
            <button
              type="button"
              role="menuitem"
              className="rte-menu-item"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => { runCommand('clearFormatting'); setOpenMenu(null); }}
            >
              <RemoveFormatting size={14} />
              <span>Clear formatting</span>
              <kbd className="rte-menu-kbd">{formatShortcut('clearFormatting', isMac)}</kbd>
            </button>
          </div>
        )}

        {linkPopoverNode}
      </div>
    </div>
  );

  const fullToolbarNode = (
    <div className="rte-toolbar-wrap" ref={toolbarRef}>
      <div className="rte-toolbar" role="toolbar" aria-label="Rich text formatting">
        {/* Group 1: History */}
        <div className="rte-group" role="group" aria-label="History">
          <ToolBtn
            label="Undo"
            command="undo"
            isMac={isMac}
            disabled={!canUndo(history)}
            tipAlign="left"
            onClick={() => runCommand('undo')}
          >
            <Undo2 size={15} />
          </ToolBtn>
          <ToolBtn
            label="Redo"
            command="redo"
            isMac={isMac}
            disabled={!canRedo(history)}
            tipAlign="left"
            onClick={() => runCommand('redo')}
          >
            <Redo2 size={15} />
          </ToolBtn>
        </div>

        <span className="rte-sep" aria-hidden="true" />

        {/* Group 2: Text Hierarchy */}
        <div className="rte-group" role="group" aria-label="Text hierarchy">
          <span className="rte-tool-wrap">
            <button
              type="button"
              className={`rte-select-btn rte-style-btn ${openMenu === 'style' ? 'is-active' : ''}`}
              aria-label="Text style"
              aria-haspopup="menu"
              aria-expanded={openMenu === 'style'}
              onMouseDown={(e) => {
                e.preventDefault();
                saveSelection();
              }}
              onClick={() => setOpenMenu((m) => (m === 'style' ? null : 'style'))}
            >
              <span className="rte-style-text">{activeStyleLabel}</span>
              <ChevronDown size={13} aria-hidden="true" />
            </button>
            {openMenu !== 'style' && (
              <span className="rte-tip align-center" role="tooltip" aria-hidden="true">
                <span className="rte-tip-label">Text styles</span>
              </span>
            )}
            {openMenu === 'style' && (
              <div className="rte-menu rte-style-menu" role="menu" aria-label="Text styles">
                {BLOCK_STYLES.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={formats.block === st.id}
                    className={`rte-menu-item ${formats.block === st.id ? 'is-selected' : ''}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applyBlockStyle(st.id)}
                  >
                    <span className="rte-menu-check">{formats.block === st.id && <Check size={13} />}</span>
                    <span className={`rte-preview-${st.id}`}>{st.label}</span>
                    <kbd className="rte-menu-kbd">{formatShortcut(st.command, isMac)}</kbd>
                  </button>
                ))}
              </div>
            )}
          </span>

          {overflowTier !== 'minimal' && (
            <span className="rte-tool-wrap">
              <button
                type="button"
                className={`rte-select-btn rte-size-btn num ${openMenu === 'size' ? 'is-active' : ''}`}
                aria-label={`Font size (${formats.fontSize})`}
                aria-haspopup="menu"
                aria-expanded={openMenu === 'size'}
                onMouseDown={(e) => {
                  e.preventDefault();
                  saveSelection();
                }}
                onClick={() => setOpenMenu((m) => (m === 'size' ? null : 'size'))}
              >
                <span>{formats.fontSize}</span>
                <ChevronDown size={13} aria-hidden="true" />
              </button>
              {openMenu !== 'size' && (
                <span className="rte-tip align-center" role="tooltip" aria-hidden="true">
                  <span className="rte-tip-label">Font size</span>
                </span>
              )}
              {openMenu === 'size' && (
                <div className="rte-menu rte-size-menu" role="menu" aria-label="Font size">
                  {FONT_SIZES.map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      role="menuitemradio"
                      aria-checked={formats.fontSize === sz}
                      className={`rte-menu-item num ${formats.fontSize === sz ? 'is-selected' : ''}`}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => applyFontSize(sz)}
                    >
                      <span className="rte-menu-check">{formats.fontSize === sz && <Check size={13} />}</span>
                      <span>{sz}</span>
                    </button>
                  ))}
                </div>
              )}
            </span>
          )}
        </div>

        <span className="rte-sep" aria-hidden="true" />

        {/* Group 3: Inline Text Formatting */}
        <div className="rte-group" role="group" aria-label="Text formatting">
          <ToolBtn label="Bold" command="bold" isMac={isMac} active={formats.bold} onClick={() => runCommand('bold')}>
            <Bold size={15} />
          </ToolBtn>
          <ToolBtn label="Italic" command="italic" isMac={isMac} active={formats.italic} onClick={() => runCommand('italic')}>
            <Italic size={15} />
          </ToolBtn>
          <ToolBtn label="Underline" command="underline" isMac={isMac} active={formats.underline} onClick={() => runCommand('underline')}>
            <Underline size={15} />
          </ToolBtn>
          {overflowTier !== 'minimal' && (
            <ToolBtn
              label="Strikethrough"
              command="strikethrough"
              isMac={isMac}
              active={formats.strikethrough}
              onClick={() => runCommand('strikethrough')}
            >
              <Strikethrough size={15} />
            </ToolBtn>
          )}

          {/* Text Color */}
          <span className="rte-tool-wrap">
            <button
              type="button"
              className={`rte-btn rte-color-btn ${openMenu === 'textColor' || formats.textColor ? 'is-active' : ''}`}
              aria-label="Text color"
              aria-haspopup="menu"
              aria-expanded={openMenu === 'textColor'}
              onMouseDown={(e) => {
                e.preventDefault();
                saveSelection();
              }}
              onClick={() => setOpenMenu((m) => (m === 'textColor' ? null : 'textColor'))}
            >
              <Baseline size={15} />
              <span
                className="rte-color-bar"
                style={{ background: formats.textColor || 'var(--text)' }}
                aria-hidden="true"
              />
            </button>
            {openMenu !== 'textColor' && (
              <span className="rte-tip align-center" role="tooltip" aria-hidden="true">
                <span className="rte-tip-label">Text color</span>
              </span>
            )}
            {openMenu === 'textColor' && (
              <div className="rte-menu rte-swatch-menu" role="menu" aria-label="Text color palette">
                <div className="rte-menu-title">Text color</div>
                <div className="rte-swatches">
                  {TEXT_COLORS.map((c) => {
                    const selected = formats.textColor.toUpperCase() === c.value.toUpperCase();
                    return (
                      <button
                        key={c.name}
                        type="button"
                        role="menuitemradio"
                        aria-checked={selected}
                        aria-label={`Text color: ${c.name}`}
                        title={c.name}
                        className={`rte-swatch ${!c.value ? 'is-reset' : ''} ${selected ? 'is-selected' : ''}`}
                        style={c.value ? { background: c.value } : undefined}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => applyInlineStyle('color', c.value)}
                      >
                        {selected && <Check size={12} />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </span>

          {/* Highlight Color */}
          <span className="rte-tool-wrap">
            <button
              type="button"
              className={`rte-btn rte-color-btn ${openMenu === 'highlightColor' || formats.highlightColor ? 'is-active' : ''}`}
              aria-label="Highlight color"
              aria-haspopup="menu"
              aria-expanded={openMenu === 'highlightColor'}
              onMouseDown={(e) => {
                e.preventDefault();
                saveSelection();
              }}
              onClick={() => setOpenMenu((m) => (m === 'highlightColor' ? null : 'highlightColor'))}
            >
              <Highlighter size={15} />
              <span
                className="rte-color-bar"
                style={{ background: formats.highlightColor || '#FEF08A' }}
                aria-hidden="true"
              />
            </button>
            {openMenu !== 'highlightColor' && (
              <span className="rte-tip align-center" role="tooltip" aria-hidden="true">
                <span className="rte-tip-label">Highlight color</span>
              </span>
            )}
            {openMenu === 'highlightColor' && (
              <div className="rte-menu rte-swatch-menu" role="menu" aria-label="Highlight color palette">
                <div className="rte-menu-title">Highlight color</div>
                <div className="rte-swatches">
                  {HIGHLIGHT_COLORS.map((c) => {
                    const selected = formats.highlightColor.toUpperCase() === c.value.toUpperCase();
                    return (
                      <button
                        key={c.name}
                        type="button"
                        role="menuitemradio"
                        aria-checked={selected}
                        aria-label={`Highlight color: ${c.name}`}
                        title={c.name}
                        className={`rte-swatch rte-swatch-light ${!c.value ? 'is-reset' : ''} ${selected ? 'is-selected' : ''}`}
                        style={c.value ? { background: c.value } : undefined}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => applyInlineStyle('backgroundColor', c.value)}
                      >
                        {selected && <Check size={12} />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </span>
        </div>

        {/* Group 4: Structure & Layout (lists inline on compact & full; align/indent inline on full) */}
        {overflowTier !== 'minimal' && (
          <>
            <span className="rte-sep" aria-hidden="true" />
            <div className="rte-group" role="group" aria-label="Lists">
              <ToolBtn
                label="Bulleted list"
                command="bulletList"
                isMac={isMac}
                active={formats.bulletList}
                onClick={() => runCommand('bulletList')}
              >
                <List size={15} />
              </ToolBtn>
              <ToolBtn
                label="Numbered list"
                command="orderedList"
                isMac={isMac}
                active={formats.orderedList}
                onClick={() => runCommand('orderedList')}
              >
                <ListOrdered size={15} />
              </ToolBtn>
              <ToolBtn
                label="Checklist"
                command="checklist"
                isMac={isMac}
                active={formats.checklist}
                onClick={() => runCommand('checklist')}
              >
                <ListChecks size={15} />
              </ToolBtn>
            </div>
          </>
        )}

        {overflowTier === 'full' && (
          <>
            <span className="rte-sep" aria-hidden="true" />
            <div className="rte-group" role="group" aria-label="Alignment and indentation">
              <span className="rte-tool-wrap">
                <button
                  type="button"
                  className={`rte-select-btn rte-align-btn ${openMenu === 'align' || formats.align !== 'left' ? 'is-active' : ''}`}
                  aria-label={`Text alignment (${formats.align})`}
                  aria-haspopup="menu"
                  aria-expanded={openMenu === 'align'}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    saveSelection();
                  }}
                  onClick={() => setOpenMenu((m) => (m === 'align' ? null : 'align'))}
                >
                  {formats.align === 'center' ? <AlignCenter size={15} /> : formats.align === 'right' ? <AlignRight size={15} /> : <AlignLeft size={15} />}
                  <ChevronDown size={12} aria-hidden="true" />
                </button>
                {openMenu !== 'align' && (
                  <span className="rte-tip align-center" role="tooltip" aria-hidden="true">
                    <span className="rte-tip-label">Alignment</span>
                  </span>
                )}
                {openMenu === 'align' && (
                  <div className="rte-menu rte-align-menu" role="menu" aria-label="Text alignment">
                    <button
                      type="button"
                      role="menuitemradio"
                      aria-checked={formats.align === 'left'}
                      className={`rte-menu-item ${formats.align === 'left' ? 'is-selected' : ''}`}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => { runCommand('alignLeft'); setOpenMenu(null); }}
                    >
                      <AlignLeft size={14} />
                      <span>Align left</span>
                      <kbd className="rte-menu-kbd">{formatShortcut('alignLeft', isMac)}</kbd>
                    </button>
                    <button
                      type="button"
                      role="menuitemradio"
                      aria-checked={formats.align === 'center'}
                      className={`rte-menu-item ${formats.align === 'center' ? 'is-selected' : ''}`}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => { runCommand('alignCenter'); setOpenMenu(null); }}
                    >
                      <AlignCenter size={14} />
                      <span>Align center</span>
                      <kbd className="rte-menu-kbd">{formatShortcut('alignCenter', isMac)}</kbd>
                    </button>
                    <button
                      type="button"
                      role="menuitemradio"
                      aria-checked={formats.align === 'right'}
                      className={`rte-menu-item ${formats.align === 'right' ? 'is-selected' : ''}`}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => { runCommand('alignRight'); setOpenMenu(null); }}
                    >
                      <AlignRight size={14} />
                      <span>Align right</span>
                      <kbd className="rte-menu-kbd">{formatShortcut('alignRight', isMac)}</kbd>
                    </button>
                  </div>
                )}
              </span>
              <ToolBtn
                label="Decrease indent"
                command="outdent"
                isMac={isMac}
                onClick={() => runCommand('outdent')}
              >
                <IndentDecrease size={15} />
              </ToolBtn>
              <ToolBtn
                label="Increase indent"
                command="indent"
                isMac={isMac}
                onClick={() => runCommand('indent')}
              >
                <IndentIncrease size={15} />
              </ToolBtn>
            </div>

            <span className="rte-sep" aria-hidden="true" />

            {/* Group 5: Utilities */}
            <div className="rte-group" role="group" aria-label="Utilities">
              <ToolBtn
                label="Insert link"
                command="link"
                isMac={isMac}
                active={!!formats.linkHref || openMenu === 'link'}
                tipAlign="right"
                onClick={() => runCommand('link')}
              >
                <Link2 size={15} />
              </ToolBtn>
              <ToolBtn
                label="Clear formatting"
                command="clearFormatting"
                isMac={isMac}
                tipAlign="right"
                onClick={() => runCommand('clearFormatting')}
              >
                <RemoveFormatting size={15} />
              </ToolBtn>
            </div>
          </>
        )}

        {/* Compact Overflow "..." Menu for smaller viewports / narrow panes */}
        {showOverflowBtn && (
          <>
            <span className="rte-sep" aria-hidden="true" />
            <span className="rte-tool-wrap rte-overflow-wrap">
              <button
                type="button"
                className={`rte-btn ${openMenu === 'more' ? 'is-active' : ''}`}
                aria-label="More formatting options"
                aria-haspopup="menu"
                aria-expanded={openMenu === 'more'}
                data-testid="rte-overflow-btn"
                onMouseDown={(e) => {
                  e.preventDefault();
                  saveSelection();
                }}
                onClick={() => setOpenMenu((m) => (m === 'more' ? null : 'more'))}
              >
                <MoreHorizontal size={16} />
              </button>
              {openMenu !== 'more' && (
                <span className="rte-tip align-right" role="tooltip" aria-hidden="true">
                  <span className="rte-tip-label">More formatting</span>
                </span>
              )}
              {openMenu === 'more' && (
                <div className="rte-menu rte-more-menu" role="menu" aria-label="More formatting options" data-testid="rte-overflow-menu">
                  {overflowTier === 'minimal' && (
                    <>
                      <div className="rte-menu-section">Text & Lists</div>
                      <div className="rte-more-row">
                        <label className="rte-more-size">
                          <span className="small muted">Size</span>
                          <select
                            className="input select sm"
                            aria-label="Font size"
                            value={formats.fontSize}
                            onChange={(e) => applyFontSize(Number(e.target.value))}
                          >
                            {FONT_SIZES.map((sz) => (
                              <option key={sz} value={sz}>{sz}px</option>
                            ))}
                          </select>
                        </label>
                        <button
                          type="button"
                          role="menuitemcheckbox"
                          aria-checked={formats.strikethrough}
                          className={`rte-btn ${formats.strikethrough ? 'is-active' : ''}`}
                          aria-label={formatTooltip('Strikethrough', 'strikethrough', isMac)}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => { runCommand('strikethrough'); setOpenMenu(null); }}
                        >
                          <Strikethrough size={15} />
                        </button>
                      </div>
                      <div className="rte-more-row">
                        <button
                          type="button"
                          role="menuitemcheckbox"
                          aria-checked={formats.bulletList}
                          className={`rte-btn ${formats.bulletList ? 'is-active' : ''}`}
                          aria-label={formatTooltip('Bulleted list', 'bulletList', isMac)}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => { runCommand('bulletList'); setOpenMenu(null); }}
                        >
                          <List size={15} />
                        </button>
                        <button
                          type="button"
                          role="menuitemcheckbox"
                          aria-checked={formats.orderedList}
                          className={`rte-btn ${formats.orderedList ? 'is-active' : ''}`}
                          aria-label={formatTooltip('Numbered list', 'orderedList', isMac)}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => { runCommand('orderedList'); setOpenMenu(null); }}
                        >
                          <ListOrdered size={15} />
                        </button>
                        <button
                          type="button"
                          role="menuitemcheckbox"
                          aria-checked={formats.checklist}
                          className={`rte-btn ${formats.checklist ? 'is-active' : ''}`}
                          aria-label={formatTooltip('Checklist', 'checklist', isMac)}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => { runCommand('checklist'); setOpenMenu(null); }}
                        >
                          <ListChecks size={15} />
                        </button>
                      </div>
                    </>
                  )}

                  <div className="rte-menu-section">Alignment & Indent</div>
                  <div className="rte-more-row">
                    <button
                      type="button"
                      role="menuitemradio"
                      aria-checked={formats.align === 'left'}
                      className={`rte-btn ${formats.align === 'left' ? 'is-active' : ''}`}
                      aria-label={formatTooltip('Align left', 'alignLeft', isMac)}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => { runCommand('alignLeft'); setOpenMenu(null); }}
                    >
                      <AlignLeft size={15} />
                    </button>
                    <button
                      type="button"
                      role="menuitemradio"
                      aria-checked={formats.align === 'center'}
                      className={`rte-btn ${formats.align === 'center' ? 'is-active' : ''}`}
                      aria-label={formatTooltip('Align center', 'alignCenter', isMac)}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => { runCommand('alignCenter'); setOpenMenu(null); }}
                    >
                      <AlignCenter size={15} />
                    </button>
                    <button
                      type="button"
                      role="menuitemradio"
                      aria-checked={formats.align === 'right'}
                      className={`rte-btn ${formats.align === 'right' ? 'is-active' : ''}`}
                      aria-label={formatTooltip('Align right', 'alignRight', isMac)}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => { runCommand('alignRight'); setOpenMenu(null); }}
                    >
                      <AlignRight size={15} />
                    </button>
                    <span className="rte-sep sm" aria-hidden="true" />
                    <button
                      type="button"
                      role="menuitem"
                      className="rte-btn"
                      aria-label={formatTooltip('Decrease indent', 'outdent', isMac)}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => { runCommand('outdent'); setOpenMenu(null); }}
                    >
                      <IndentDecrease size={15} />
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className="rte-btn"
                      aria-label={formatTooltip('Increase indent', 'indent', isMac)}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => { runCommand('indent'); setOpenMenu(null); }}
                    >
                      <IndentIncrease size={15} />
                    </button>
                  </div>

                  <div className="rte-menu-section">Utilities</div>
                  <button
                    type="button"
                    role="menuitem"
                    className={`rte-menu-item ${formats.linkHref ? 'is-selected' : ''}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => openLinkDialog()}
                  >
                    <Link2 size={14} />
                    <span>Insert link</span>
                    <kbd className="rte-menu-kbd">{formatShortcut('link', isMac)}</kbd>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="rte-menu-item"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => { runCommand('clearFormatting'); setOpenMenu(null); }}
                  >
                    <RemoveFormatting size={14} />
                    <span>Clear formatting</span>
                    <kbd className="rte-menu-kbd">{formatShortcut('clearFormatting', isMac)}</kbd>
                  </button>
                </div>
              )}
            </span>
          </>
        )}
      </div>

      {linkPopoverNode}
    </div>
  );

  const canvasNode = (
    <div
      ref={editorRef}
      id={canvasId}
      className={`rte-canvas prose ${isCompact ? 'rte-canvas-compact' : ''} ${empty ? 'is-empty' : ''}`}
      style={minHeight ? { minHeight } : undefined}
      contentEditable
      suppressContentEditableWarning
      role="textbox"
      aria-multiline="true"
      aria-label={ariaLabel}
      data-placeholder={placeholder}
      data-testid="rich-editor-canvas"
      onInput={() => {
        emitChange(false);
        syncActiveFormats();
      }}
      onKeyDown={onEditorKeyDown}
      onKeyUp={syncActiveFormats}
      onMouseUp={syncActiveFormats}
      onClick={onEditorClick}
      onPaste={onPaste}
    />
  );

  return (
    <div
      ref={rootRef}
      className={`rte rte-${variant} ${bordered || isCompact ? 'rte-bordered' : ''} ${isFocused ? 'is-focused' : ''} dock-${effectiveDock} ${className}`.trim()}
      data-rich-editor="true"
      data-rte-variant={variant}
      onFocus={handleRootFocus}
      onBlur={handleRootBlur}
    >
      {!isCompact && fullToolbarNode}
      {isCompact && effectiveDock === 'top' && compactToolbarNode}
      {canvasNode}
      {isCompact && effectiveDock === 'bottom' && compactToolbarNode}
      {!isCompact && saveStatusLabel && (
        <div className="rte-full-footer">
          <span className={`rte-save-status is-${saveStatus}`} aria-live="polite" data-testid="rte-save-status">
            {saveStatus === 'saved' && <Check size={12} aria-hidden="true" />}
            <span>{saveStatusLabel}</span>
          </span>
        </div>
      )}
    </div>
  );
});
