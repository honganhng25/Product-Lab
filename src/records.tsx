// One list-and-editor screen reused by assignments, projects, teardowns, decisions,
// journal entries, resources, flashcards and explain-backs. A screen is a Config.
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, Plus, Search, Trash2 } from 'lucide-react';
import { all, get, patch, put, remove, uid, Coll, Doc } from './store';
import { useApp } from './lib';
import { COMPETENCIES, timeAgo } from './model';
import { RichTextEditor, type RichTextEditorHandle } from './components/RichTextEditor';
import { formatSaveStatus, toEditorHtml, type EditorVariant, type SaveStatus } from './richText';

export type Field = {
  key: string; label: string;
  type: 'text' | 'area' | 'select' | 'date' | 'number' | 'tags' | 'url' | 'comps' | 'rating';
  options?: string[] | (() => string[]); rows?: number; hint?: string; placeholder?: string;
  richMode?: EditorVariant; richKey?: string; initialHtml?: (d: Doc) => string;
  editorRef?: React.RefObject<RichTextEditorHandle>;
};
export type Config = {
  coll: Coll; view: string; tab?: string; noun: string; heading: string; intro?: string;
  titleKey?: string; titleLabel?: string;
  sections: Field[] | ((d: Doc) => Field[]);   // long-form fields in the main column
  meta: Field[];                               // short fields in the side column
  defaults?: () => Record<string, any>;
  filters?: { label: string; test: (d: Doc) => boolean }[];
  summary?: (d: Doc) => string;                // second line in the list
  badge?: (d: Doc) => string | null;
  top?: (d: Doc, helpers: { setFields: (fields: Record<string, any>, now?: boolean) => void }) => any;
  bottom?: (d: Doc) => any;                    // custom panel below the sections
  onCreate?: (d: Doc) => void;
  emptyHint?: string;
};

export function Records({ cfg, tabs }: { cfg: Config; tabs?: any }) {
  const app = useApp();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState(0);
  const tk = cfg.titleKey || 'title';
  const docs = all(cfg.coll);
  const selected = get(cfg.coll, app.route.id);
  const open = (id?: string) => app.go({ view: cfg.view, tab: cfg.tab, id });
  const shown = useMemo(() => {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    const f = cfg.filters?.[filter];
    return docs
      .filter((d) => !f || f.test(d))
      .filter((d) => terms.every((t) => JSON.stringify(d).toLowerCase().includes(t)))
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  }, [docs, q, filter]);
  const create = () => {
    const now = Date.now();
    const d = put(cfg.coll, { id: uid(), [tk]: `New ${cfg.noun}`, createdAt: now, updatedAt: now, ...(cfg.defaults?.() || {}) });
    cfg.onCreate?.(d);
    open(d.id);
  };
  useEffect(() => { if (app.route.id === 'new') create(); }, [app.route.id]);
  return (
    <div className={`notes ${selected ? 'has-note' : ''}`}>
      <div className="notes-list">
        <div className="notes-head">
          <div className="row between">
            <h1 className="serif h2">{cfg.heading}</h1>
            <button className="btn primary sm" onClick={create}><Plus size={14} /> New</button>
          </div>
          {tabs}
          <label className="search-field"><Search size={14} /><input id={`${cfg.coll}-search`} placeholder={`Search ${cfg.heading.toLowerCase()}`} aria-label="Search" value={q} onChange={(e) => setQ(e.target.value)} /></label>
          {cfg.filters && (
            <select id={`${cfg.coll}-filter`} className="input select" aria-label="Filter" value={filter} onChange={(e) => setFilter(Number(e.target.value))}>
              {cfg.filters.map((f, i) => <option key={i} value={i}>{f.label} ({docs.filter(f.test).length})</option>)}
            </select>
          )}
        </div>
        <ul className="note-items">
          {shown.map((d) => (
            <li key={d.id}>
              <button className={`note-item ${selected?.id === d.id ? 'active' : ''}`} onClick={() => open(d.id)}>
                <span className="row between">
                  <span className="row-title">{d[tk] || `Untitled ${cfg.noun}`}</span>
                  <span className="row">{cfg.badge?.(d) && <span className="tag">{cfg.badge(d)}</span>}{d.demo && <span className="tag">Demo</span>}</span>
                </span>
                {cfg.summary && <span className="muted small clamp">{cfg.summary(d)}</span>}
                <span className="muted small">Updated {timeAgo(d.updatedAt || d.createdAt || Date.now())}</span>
              </button>
            </li>
          ))}
          {!shown.length && <li className="empty small">{q ? `Nothing matches “${q}”.` : docs.length ? 'Nothing under this filter. Choose another above.' : cfg.emptyHint || `No ${cfg.noun}s yet.`}</li>}
        </ul>
      </div>
      {selected ? <Detail key={selected.id} cfg={cfg} doc={selected} onBack={() => open(undefined)} /> : (
        <div className="note-empty"><div className="empty">
          <p className="serif h2">{cfg.heading}</p>
          {cfg.intro && <p className="muted measure">{cfg.intro}</p>}
          <button className="btn primary" onClick={create}><Plus size={15} /> New {cfg.noun}</button>
        </div></div>
      )}
    </div>
  );
}

function Detail({ cfg, doc, onBack }: { cfg: Config; doc: Doc; onBack: () => void }) {
  const app = useApp();
  const tk = cfg.titleKey || 'title';
  const [draft, setDraft] = useState<Record<string, any>>({});
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const dirty = useRef<Record<string, any>>({});
  const timer = useRef<any>(null);
  const flush = () => {
    clearTimeout(timer.current);
    if (Object.keys(dirty.current).length && get(cfg.coll, doc.id)) {
      patch(cfg.coll, doc.id, { ...dirty.current, updatedAt: Date.now() });
      dirty.current = {};
      setDraft({});
      setSaveStatus('saved');
    }
  };
  const setFields = (fields: Record<string, any>, now = false) => {
    Object.assign(dirty.current, fields);
    setDraft((d) => ({ ...d, ...fields }));
    setSaveStatus('saving');
    clearTimeout(timer.current);
    if (now) flush(); else timer.current = setTimeout(flush, 550);
  };
  const set = (key: string, value: any, now = false) => setFields({ [key]: value }, now);
  const flushRef = useRef(flush); flushRef.current = flush;
  useEffect(() => () => flushRef.current(), []);
  const val = (k: string) => (k in draft ? draft[k] : doc[k]);
  const merged = { ...doc, ...draft };
  const sections = typeof cfg.sections === 'function' ? cfg.sections(merged) : cfg.sections;
  const saveLabel = formatSaveStatus(saveStatus);

  return (
    <div className="note-editor rec" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) flush(); }}>
      <div className="note-main rec-main">
        <div className="note-bar">
          <button className="icon-btn only-mobile" aria-label="Back to list" onClick={onBack}><ArrowLeft size={17} /></button>
          <span className="eyebrow">{cfg.noun}</span>
          <span className="grow" />
          {saveLabel && (
            <span className={`rte-save-status is-${saveStatus}`} aria-live="polite" data-testid="record-save-status">
              {saveStatus === 'saved' && <Check size={12} aria-hidden="true" />}
              <span>{saveLabel}</span>
            </span>
          )}
          <button className="icon-btn" aria-label={`Delete ${cfg.noun}`} title="Delete" onClick={() => app.confirm({ title: `Delete “${val(tk)}”?`, body: 'This can’t be undone.', action: `Delete ${cfg.noun}`, danger: true, onYes: () => { dirty.current = {}; remove(cfg.coll, doc.id); onBack(); } })}><Trash2 size={16} /></button>
        </div>
        <input id={`${cfg.coll}-title`} className="note-title serif" aria-label={cfg.titleLabel || 'Title'} placeholder={cfg.titleLabel || 'Title'} value={val(tk) || ''} onChange={(e) => set(tk, e.target.value)} />
        <div className="rec-scroll">
          {cfg.top?.(merged, { setFields })}
          {sections.map((f) => (
            <FieldView
              key={`${doc.id}-${f.key}`}
              f={f}
              doc={merged}
              value={val(f.key)}
              set={set}
              setFields={setFields}
              id={`${cfg.coll}-${f.key}`}
            />
          ))}
          {cfg.bottom?.(merged)}
        </div>
      </div>
      <aside className="note-side" aria-label="Details">
        {cfg.meta.map((f) => <FieldView key={f.key} f={f} doc={merged} value={val(f.key)} set={set} setFields={setFields} id={`${cfg.coll}-${f.key}`} />)}
        <p className="muted small">
          {saveLabel ? `${saveLabel} · ` : 'Saved automatically · '}
          Created {new Date(doc.createdAt || Date.now()).toLocaleDateString()}.
        </p>
      </aside>
    </div>
  );
}

export function FieldView({
  f,
  doc,
  value,
  set,
  setFields,
  id,
}: {
  f: Field;
  doc?: Doc;
  value: any;
  set: (k: string, v: any, now?: boolean) => void;
  setFields?: (fields: Record<string, any>, now?: boolean) => void;
  id: string;
}) {
  const opts = typeof f.options === 'function' ? f.options() : f.options || [];
  const richKey = f.richKey || `${f.key}Html`;
  const initialAreaHtml = useMemo(() => {
    if (f.type !== 'area') return '';
    if (f.initialHtml && doc) return f.initialHtml(doc);
    return toEditorHtml(doc?.[richKey], typeof value === 'string' ? value : '');
  }, [f.key, doc?.id]);

  let control: any;
  if (f.type === 'area') {
    const mode: EditorVariant = f.richMode || 'compact';
    const minH = mode === 'full' ? 260 : Math.max(72, (f.rows || 3) * 26);
    control = (
      <RichTextEditor
        ref={f.editorRef}
        id={id}
        variant={mode}
        toolbarDock={mode === 'full' ? 'top' : 'bottom'}
        bordered={mode === 'full'}
        ariaLabel={f.label}
        initialHtml={initialAreaHtml}
        minHeight={minH}
        placeholder={f.placeholder || (mode === 'full' ? 'Start writing, or use the formatting toolbar and keyboard shortcuts…' : 'Write here…')}
        onChange={(nextHtml, nextPlain) => {
          if (setFields) setFields({ [f.key]: nextPlain, [richKey]: nextHtml });
          else set(f.key, nextPlain);
        }}
      />
    );
  } else if (f.type === 'select') control = (
    <select id={id} className="input select" value={value ?? ''} onChange={(e) => set(f.key, e.target.value, true)}>
      {!opts.includes(value ?? '') && <option value={value ?? ''}>{value || 'Choose…'}</option>}
      {opts.map((o) => <option key={o}>{o}</option>)}
    </select>
  );
  else if (f.type === 'tags') control = <TagsInput id={id} value={value || []} onChange={(v) => set(f.key, v, true)} />;
  else if (f.type === 'comps') control = (
    <div className="chips" role="group" aria-label={f.label}>
      {COMPETENCIES.map((c) => {
        const on = (value || []).includes(c);
        return <button key={c} type="button" aria-pressed={on} className={`chip sm ${on ? 'on' : ''}`} onClick={() => set(f.key, on ? value.filter((x: string) => x !== c) : [...(value || []), c], true)}>{c}</button>;
      })}
    </div>
  );
  else if (f.type === 'rating') control = (
    <div className="rating" role="radiogroup" aria-label={f.label}>
      {[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" role="radio" aria-checked={value === n} className={`rate ${value >= n ? 'on' : ''}`} onClick={() => set(f.key, value === n ? 0 : n, true)}>{n}</button>)}
    </div>
  );
  else control = (
    <input id={id} className="input" type={f.type === 'date' ? 'date' : f.type === 'number' ? 'number' : f.type === 'url' ? 'url' : 'text'} placeholder={f.placeholder} value={value ?? ''}
      onChange={(e) => set(f.key, f.type === 'number' ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value)} />
  );
  const linkable = f.type === 'url' && /^https?:\/\//i.test(value || '');
  return (
    <div className="field">
      {f.label && <label htmlFor={id}>{f.label}</label>}
      {control}
      {linkable && <a className="link small" href={value} target="_blank" rel="noopener noreferrer">Open link</a>}
      {f.hint && <span className="hint">{f.hint}</span>}
    </div>
  );
}

function TagsInput({ id, value, onChange }: { id: string; value: string[]; onChange: (v: string[]) => void }) {
  const [text, setText] = useState(value.join(', '));
  return <input id={id} className="input" value={text} placeholder="comma, separated" onChange={(e) => setText(e.target.value)} onBlur={() => onChange([...new Set(text.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean))])} />;
}

export function Tabs({ view, tabs, current }: { view: string; tabs: [string, string][]; current: string }) {
  const app = useApp();
  return (
    <div className="seg wrap" role="tablist">
      {tabs.map(([key, label]) => <button key={key} role="tab" aria-selected={current === key} className={current === key ? 'on' : ''} onClick={() => app.go({ view, tab: key })}>{label}</button>)}
    </div>
  );
}
