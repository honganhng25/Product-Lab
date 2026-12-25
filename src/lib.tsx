// Shared UI pieces: app context, markdown rendering, file export, small controls.
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { marked } from 'marked';
import DOMPurify from 'dompurify';
import { noteByTitle } from './model';

export type Route = { view: string; lessonId?: string; highlightId?: string; jumpNonce?: number; scrollToTop?: boolean; noteId?: string; tab?: string; id?: string };
export type Confirm = { title: string; body?: string; action: string; danger?: boolean; onYes: () => void };
export type ToastAction = { label: string; run: () => void };
export type AppApi = {
  route: Route;
  go: (r: Route) => void;
  confirm: (c: Confirm) => void;
  toast: (msg: string, action?: ToastAction) => void;
  openPalette: () => void;
  openCapture: () => void;
  exportText: (filename: string, text: string, mime?: string) => void;
};
export const Ctx = createContext<AppApi>(null as any);
export const useApp = () => useContext(Ctx);

// ----- markdown -----
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
DOMPurify.addHook('afterSanitizeAttributes', (node: any) => {
  if (node.tagName === 'A' && /^https?:/i.test(node.getAttribute('href') || '')) {
    node.setAttribute('target', '_blank');
    node.setAttribute('rel', 'noopener noreferrer');
  }
});
export function renderMd(src: string) {
  const linked = (src || '').replace(/\[\[([^\[\]\n]+?)\]\]/g, (_, t) => `<a href="#" data-wiki="${esc(t.trim())}">${esc(t.trim())}</a>`);
  const html = marked.parse(linked, { gfm: true, async: false }) as string;
  return DOMPurify.sanitize(html, { ADD_ATTR: ['target', 'data-wiki'], FORBID_TAGS: ['style', 'form', 'button', 'textarea', 'select', 'iframe'] });
}
export function Markdown({ src, onWiki, className = '' }: { src: string; onWiki?: (title: string) => void; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelectorAll('a[data-wiki]').forEach((a) => {
      a.classList.add('wikilink');
      a.classList.toggle('missing', !noteByTitle(a.getAttribute('data-wiki') || ''));
    });
  });
  return (
    <div
      ref={ref}
      className={`md ${className}`}
      dangerouslySetInnerHTML={{ __html: renderMd(src) }}
      onClick={(e) => {
        const a = (e.target as HTMLElement).closest('a');
        if (!a) return;
        const wiki = a.getAttribute('data-wiki');
        if (wiki) { e.preventDefault(); onWiki?.(wiki); }
        else if (!/^https?:/i.test(a.getAttribute('href') || '')) e.preventDefault();
      }}
    />
  );
}

/** True when the page runs as the owner's artifact on claude.ai, where the AI features work. */
export const hasClaude = typeof window !== 'undefined' && !!(window as any).claude?.use;

// ----- export -----
/** Save a generated file. Returns 'manual' when the page has no way to download. */
export async function saveFile(filename: string, text: string, mime = 'text/plain'): Promise<'saved' | 'declined' | 'manual'> {
  const c = (window as any).claude;
  if (c?.use) {
    const d = await Promise.race([c.use('downloads'), new Promise((r) => setTimeout(() => r(null), 4000))]).catch(() => null) as any;
    if (!d) return 'manual';
    try { await d.save({ filename, data: new Blob([text], { type: mime }) }); return 'saved'; }
    catch (e: any) { return e?.code === 'declined' || e?.code === 'user_declined' ? 'declined' : 'manual'; }
  }
  try {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: mime }));
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    return 'saved';
  } catch { return 'manual'; }
}

// ----- small controls -----
export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: any; wide?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <h2 className="modal-title">{title}</h2>
        {children}
      </div>
    </div>
  );
}

/** Text that commits on blur or Enter; Escape restores. */
export function InlineEdit({ value, onCommit, className = '', label }: { value: string; onCommit: (v: string) => void; className?: string; label: string }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  return (
    <input
      className={`inline-edit ${className}`}
      aria-label={label}
      value={v}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => { if (v.trim() && v !== value) onCommit(v.trim()); else setV(value); }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        if (e.key === 'Escape') { setV(value); setTimeout(() => (e.target as HTMLInputElement).blur()); }
      }}
    />
  );
}

export function Bar({ value, label }: { value: number; label?: string }) {
  return (
    <div className="bar" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <div className="bar-fill" style={{ width: `${Math.min(100, value)}%` }} />
    </div>
  );
}

/** Debounced callback that also fires when the component unmounts. */
export function useDebounced<T extends any[]>(fn: (...a: T) => void, ms: number) {
  const t = useRef<any>(null);
  const last = useRef<T | null>(null);
  const f = useRef(fn);
  f.current = fn;
  const flush = () => { clearTimeout(t.current); if (last.current) { const a = last.current; last.current = null; f.current(...a); } };
  useEffect(() => flush, []);
  const call = (...a: T) => { last.current = a; clearTimeout(t.current); t.current = setTimeout(flush, ms); };
  return [call, flush] as const;
}

// ----- Claude, asked from the page on the owner's account -----
let samplePromise: Promise<any> | null = null;
export function getSample(): Promise<any> {
  const c = (window as any).claude;
  if (!c?.use) return Promise.resolve(null);
  return (samplePromise ||= Promise.race([c.use('sample'), new Promise((r) => setTimeout(() => r(null), 12000))]).catch(() => null));
}
export function useSample() {
  const [s, setS] = useState<any>(undefined);
  useEffect(() => { let on = true; getSample().then((v) => on && setS(() => v)); return () => { on = false; }; }, []);
  return s; // undefined: checking, null: unavailable, function: ready
}
export function aiMessage(e: any) {
  switch (e?.code) {
    case 'cancelled': return '';
    case 'not_granted': return 'Claude wasn’t allowed for this page, so the AI features are off for this visit.';
    case 'sampling_disabled': case 'not_declared': case 'capability_disabled': case 'capability_removed': return 'Claude isn’t available in this view.';
    case 'rate_limited': return e.reason === 'usage_limit' ? 'You’ve reached your Claude usage limit. Try again later.' : 'Too many requests. Wait a moment and try again.';
    case 'session_expired': return 'Your Claude session expired. Sign in again and retry.';
    case 'refused': return 'Claude declined this request. Change what you’re asking and try again.';
    case 'prompt_too_large': return 'That was too much text to send at once. Shorten it and try again.';
    case 'invalid_json': return 'The answer came back in an unexpected format. Try again.';
    default: return 'The answer was interrupted. Try again.';
  }
}
