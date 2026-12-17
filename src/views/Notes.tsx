import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft, Bold, CheckSquare, Code, Copy, Download, Heading2, Inbox, Italic, Link2, List, Network, Plus, Quote, Search, Star, Trash2,
} from 'lucide-react';
import { all, get, put, remove, Doc } from '../store';
import { Markdown, useApp, useDebounced } from '../lib';
import { NOTE_CATEGORIES, backlinks, createNote, linksIn, locate, noteByTitle, noteMarkdown, renameNote, settings, timeAgo, wordCount } from '../model';

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'note';

export function Notes() {
  const app = useApp();
  const tab = app.route.tab === 'graph' ? 'graph' : 'list';
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState(app.route.tab === 'inbox' ? 'inbox' : 'all');
  const notes = all('notes');
  const selected = get('notes', app.route.noteId);
  const inboxCount = notes.filter((n) => n.inbox).length;

  const shown = useMemo(() => {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    return notes
      .filter((n) => filter === 'all' ? !n.inbox : filter === 'inbox' ? n.inbox : filter === 'favorites' ? n.favorite : !n.inbox && n.category === filter)
      .filter((n) => terms.every((t) => `${n.title} ${n.body} ${(n.tags || []).join(' ')}`.toLowerCase().includes(t)))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }, [notes, q, filter]);

  const open = (id?: string) => app.go({ view: 'notes', noteId: id });
  const newNote = () => open(createNote(NOTE_CATEGORIES.includes(filter) ? { category: filter } : {}).id);
  const openWiki = (title: string) => open((noteByTitle(title) || createNote({ title })).id);

  return (
    <div className={`notes ${selected ? 'has-note' : ''} ${tab === 'graph' ? 'graph-mode' : ''}`}>
      <div className="notes-list">
        <div className="notes-head">
          <div className="row between">
            <h1 className="serif h2">Notes & Knowledge</h1>
            <button className="btn primary sm" onClick={newNote}><Plus size={14} /> New note</button>
          </div>
          <div className="seg" role="tablist">
            <button role="tab" aria-selected={tab === 'list'} className={tab === 'list' ? 'on' : ''} onClick={() => app.go({ view: 'notes', noteId: app.route.noteId })}><List size={14} /> Notes</button>
            <button role="tab" aria-selected={tab === 'graph'} className={tab === 'graph' ? 'on' : ''} onClick={() => app.go({ view: 'notes', tab: 'graph' })}><Network size={14} /> Knowledge graph</button>
          </div>
          <label className="search-field"><Search size={14} /><input id="notes-search" placeholder="Search notes" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search notes" /></label>
          <select id="notes-filter" className="input select" aria-label="Filter notes" value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="all">All notes ({notes.filter((n) => !n.inbox).length})</option>
            <option value="inbox">Inbox ({inboxCount})</option>
            <option value="favorites">Favorites</option>
            {NOTE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <ul className="note-items">
          {shown.map((n) => (
            <li key={n.id}>
              <button className={`note-item ${selected?.id === n.id ? 'active' : ''}`} onClick={() => open(n.id)}>
                <span className="row between">
                  <span className="row-title">{n.favorite && <Star size={12} className="fav" />} {n.title}</span>
                  {n.demo && <span className="tag">Demo</span>}
                </span>
                <span className="muted small clamp">{n.body.replace(/[#>*_\[\]`]/g, '').slice(0, 110) || 'Empty note'}</span>
                <span className="muted small">{n.inbox ? <><Inbox size={11} /> Inbox</> : n.category} · {timeAgo(n.updatedAt)}</span>
              </button>
            </li>
          ))}
          {!shown.length && (
            <li className="empty small">
              {q ? `No notes match “${q}”.` : filter === 'inbox' ? 'Inbox is empty. Use Quick capture to save a thought from anywhere.' : 'No notes here yet.'}
            </li>
          )}
        </ul>
      </div>

      {tab === 'graph' ? (
        <Graph onOpen={(n) => open(n.id)} onCreate={(t) => open(createNote({ title: t }).id)} />
      ) : selected ? (
        <Editor key={selected.id} note={selected} onWiki={openWiki} onBack={() => open(undefined)} />
      ) : (
        <div className="note-empty">
          <div className="empty">
            <p className="serif h2">Pick a note, or start one.</p>
            <p className="muted measure">Write <code>[[Note title]]</code> inside any note to link it to another. Links and backlinks build your knowledge graph.</p>
            <button className="btn primary" onClick={newNote}><Plus size={15} /> New note</button>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------- editor ----------
function Editor({ note, onWiki, onBack }: { note: Doc; onWiki: (t: string) => void; onBack: () => void }) {
  const app = useApp();
  const [title, setTitle] = useState(note.title);
  const [body, setBody] = useState(note.body);
  const [tags, setTags] = useState((note.tags || []).join(', '));
  const [mode, setMode] = useState<'write' | 'preview'>(note.body ? 'preview' : 'write');
  const ta = useRef<HTMLTextAreaElement>(null);
  const [saveBody] = useDebounced((b: string) => { const n = get('notes', note.id); if (n && n.body !== b) put('notes', { ...n, body: b, updatedAt: Date.now() }); }, 600);
  const change = (b: string) => { setBody(b); saveBody(b); };
  const update = (fields: Record<string, any>) => put('notes', { ...get('notes', note.id)!, ...fields, updatedAt: Date.now() });

  const wrap = (before: string, after = before, placeholder = 'text') => {
    const el = ta.current; if (!el) return;
    const { selectionStart: s, selectionEnd: e } = el;
    const sel = body.slice(s, e) || placeholder;
    change(body.slice(0, s) + before + sel + after + body.slice(e));
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(s + before.length, s + before.length + sel.length); });
  };
  const linePrefix = (prefix: string) => {
    const el = ta.current; if (!el) return;
    const s = body.lastIndexOf('\n', el.selectionStart - 1) + 1;
    change(body.slice(0, s) + prefix + body.slice(s));
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(el.selectionStart + prefix.length, el.selectionStart + prefix.length); });
  };

  const back = backlinks(note);
  const out = linksIn(body);
  const lesson = note.lessonId ? locate(note.lessonId) : undefined;

  return (
    <div className="note-editor">
      <div className="note-main">
        <div className="note-bar">
          <button className="icon-btn only-mobile" aria-label="Back to notes" onClick={onBack}><ArrowLeft size={17} /></button>
          <div className="seg">
            <button className={mode === 'write' ? 'on' : ''} onClick={() => setMode('write')}>Write</button>
            <button className={mode === 'preview' ? 'on' : ''} onClick={() => setMode('preview')}>Read</button>
          </div>
          <span className="grow" />
          <button className={`icon-btn ${note.favorite ? 'on' : ''}`} aria-label={note.favorite ? 'Remove from favorites' : 'Add to favorites'} aria-pressed={!!note.favorite} onClick={() => update({ favorite: !note.favorite })}><Star size={16} /></button>
          <button className="icon-btn" aria-label="Duplicate note" title="Duplicate" onClick={() => { const c = createNote({ ...note, id: undefined, title: `${title} (copy)`, body, demo: false, favorite: false }); app.go({ view: 'notes', noteId: c.id }); }}><Copy size={16} /></button>
          <button className="icon-btn" aria-label="Export note as Markdown" title="Export as Markdown" onClick={() => app.exportText(`${slug(title)}.md`, noteMarkdown({ ...note, title, body }), 'text/markdown')}><Download size={16} /></button>
          <button className="icon-btn" aria-label="Delete note" title="Delete" onClick={() => app.confirm({ title: `Delete “${title}”?`, body: back.length ? `${back.length} other note(s) link to it. Those links will become unresolved.` : 'This can’t be undone.', action: 'Delete note', danger: true, onYes: () => { remove('notes', note.id); onBack(); } })}><Trash2 size={16} /></button>
        </div>

        {note.inbox && (
          <div className="inbox-bar">
            <Inbox size={15} /> <span className="grow">Captured item. File it into your notes when you’ve tidied it.</span>
            <select id="file-category" className="input select" aria-label="File under" value={note.category} onChange={(e) => update({ category: e.target.value })}>
              {NOTE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
            <button className="btn primary sm" onClick={() => { update({ inbox: false }); app.toast(`Filed under ${note.category}`); }}>File note</button>
          </div>
        )}

        <input
          id="note-title" className="note-title serif" value={title} aria-label="Note title" placeholder="Title"
          onChange={(e) => setTitle(e.target.value)}
          onBlur={() => { if (title.trim() && title.trim() !== note.title) renameNote(get('notes', note.id)!, title.trim()); else setTitle(note.title); }}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); ta.current?.focus(); (e.target as HTMLInputElement).blur(); setMode('write'); } }}
        />

        {mode === 'write' ? (
          <>
            <div className="toolbar" role="toolbar" aria-label="Formatting">
              <button className="icon-btn" aria-label="Heading" onClick={() => linePrefix('## ')}><Heading2 size={15} /></button>
              <button className="icon-btn" aria-label="Bold" onClick={() => wrap('**')}><Bold size={15} /></button>
              <button className="icon-btn" aria-label="Italic" onClick={() => wrap('*')}><Italic size={15} /></button>
              <button className="icon-btn" aria-label="Bulleted list" onClick={() => linePrefix('- ')}><List size={15} /></button>
              <button className="icon-btn" aria-label="Checklist" onClick={() => linePrefix('- [ ] ')}><CheckSquare size={15} /></button>
              <button className="icon-btn" aria-label="Quote" onClick={() => linePrefix('> ')}><Quote size={15} /></button>
              <button className="icon-btn" aria-label="Code" onClick={() => wrap('`')}><Code size={15} /></button>
              <button className="icon-btn" aria-label="Web link" onClick={() => wrap('[', '](https://)', 'link text')}><Link2 size={15} /></button>
              <button className="btn sm ghost" onClick={() => wrap('[[', ']]', 'Note title')}>[[ ]] Link a note</button>
            </div>
            <textarea ref={ta} id="note-body" className="note-body mono" value={body} onChange={(e) => change(e.target.value)} placeholder="Write in Markdown. Tables, checklists, quotes and code blocks all work." />
          </>
        ) : (
          <div className="note-preview" onDoubleClick={() => setMode('write')}>
            {body.trim() ? <Markdown src={body} onWiki={onWiki} className="prose" /> : <p className="muted">Nothing written yet. Switch to Write.</p>}
          </div>
        )}
        <div className="note-status muted small">
          <span className="num">{wordCount(body)} words</span>
          <span>Edited {timeAgo(note.updatedAt)}</span>
          <span>Created {new Date(note.createdAt).toLocaleDateString()}</span>
        </div>
      </div>

      <aside className="note-side" aria-label="Note details">
        {!note.inbox && (
          <label className="field">Category
            <select id="note-category" className="input select" value={note.category} onChange={(e) => update({ category: e.target.value })}>
              {NOTE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
        )}
        <label className="field">Tags, separated by commas
          <input id="note-tags" className="input" value={tags} onChange={(e) => setTags(e.target.value)} onBlur={() => update({ tags: [...new Set(tags.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean))] })} />
        </label>
        {lesson && (
          <div className="field">Lesson
            <button className="link" onClick={() => app.go({ view: 'lesson', lessonId: lesson.lesson.id })}>{lesson.lesson.title}</button>
          </div>
        )}
        <div>
          <h3 className="panel-sub">Links from this note · {out.length}</h3>
          {out.length ? (
            <ul className="link-list">
              {out.map((t) => {
                const target = noteByTitle(t);
                return <li key={t}><button className={`link ${target ? '' : 'missing'}`} onClick={() => onWiki(t)}>{t}</button>{!target && <span className="muted small"> · not written yet</span>}</li>;
              })}
            </ul>
          ) : <p className="muted small">None. Add <code>[[Note title]]</code> to connect ideas.</p>}
        </div>
        <div>
          <h3 className="panel-sub">Backlinks · {back.length}</h3>
          {back.length ? (
            <ul className="link-list">{back.map((n) => <li key={n.id}><button className="link" onClick={() => app.go({ view: 'notes', noteId: n.id })}>{n.title}</button></li>)}</ul>
          ) : <p className="muted small">No other note links here yet.</p>}
        </div>
      </aside>
    </div>
  );
}

// ---------- knowledge graph ----------
type GNode = { id: string; label: string; note?: Doc; x: number; y: number; vx: number; vy: number; deg: number; group: number };
const GROUPS = ['Concept', 'Framework', 'Research & cases', 'Questions', 'Lecture', 'Other', 'Not written yet'];
const groupOf = (n?: Doc) => !n ? 6 : n.category === 'Concept Notes' ? 0 : n.category === 'Framework Notes' ? 1
  : n.category === 'Research Notes' || n.category === 'Case Study Notes' ? 2 : n.category === 'Questions & Uncertainties' ? 3 : n.category === 'Lecture Notes' ? 4 : 5;

function buildGraph(notes: Doc[]) {
  const key = (t: string) => t.trim().toLowerCase();
  const byTitle = new Map(notes.map((n) => [key(n.title || ''), n]));
  const nodes = new Map<string, GNode>();
  const mk = (id: string, label: string, note?: Doc) => {
    if (!nodes.has(id)) nodes.set(id, { id, label, note, x: 0, y: 0, vx: 0, vy: 0, deg: 0, group: groupOf(note) });
    return nodes.get(id)!;
  };
  const edges: [GNode, GNode][] = [];
  for (const n of notes) mk(n.id, n.title, n);
  for (const n of notes) for (const t of linksIn(n.body)) {
    const target = byTitle.get(key(t));
    if (target?.id === n.id) continue;
    const a = nodes.get(n.id)!, b = target ? nodes.get(target.id)! : mk(`ghost:${key(t)}`, t);
    edges.push([a, b]); a.deg++; b.deg++;
  }
  const list = [...nodes.values()];
  list.forEach((n, i) => { const a = (i / list.length) * Math.PI * 2; n.x = Math.cos(a) * 200 + (i % 7) * 3; n.y = Math.sin(a) * 200 + (i % 5) * 3; });
  for (let it = 0; it < 320; it++) {
    const cool = 1 - it / 320;
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      let dx = a.x - b.x, dy = a.y - b.y; const d2 = dx * dx + dy * dy + 0.01; const d = Math.sqrt(d2);
      const f = Math.min(9000 / d2, 12); dx /= d; dy /= d;
      a.vx += dx * f; a.vy += dy * f; b.vx -= dx * f; b.vy -= dy * f;
    }
    for (const [a, b] of edges) {
      const dx = b.x - a.x, dy = b.y - a.y; const d = Math.sqrt(dx * dx + dy * dy) + 0.01; const f = (d - 110) * 0.03;
      a.vx += (dx / d) * f; a.vy += (dy / d) * f; b.vx -= (dx / d) * f; b.vy -= (dy / d) * f;
    }
    for (const n of list) { n.vx -= n.x * 0.012; n.vy -= n.y * 0.012; n.x += n.vx * cool; n.y += n.vy * cool; n.vx *= 0.6; n.vy *= 0.6; }
  }
  return { nodes: list, edges };
}

function Graph({ onOpen, onCreate }: { onOpen: (n: Doc) => void; onCreate: (title: string) => void }) {
  const notes = all('notes');
  const sig = notes.map((n) => `${n.id}|${n.title}|${n.category}|${linksIn(n.body).join(',')}`).join(';');
  const graph = useMemo(() => buildGraph(notes), [sig]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<GNode | null>(null);
  const [size, setSize] = useState({ w: 600, h: 400 });
  const theme = settings().theme;
  const view = useRef({ s: 1, ox: 0, oy: 0 });

  useEffect(() => {
    const ro = new ResizeObserver(() => { const r = box.current!.getBoundingClientRect(); setSize({ w: Math.max(200, r.width), h: Math.max(200, r.height) }); });
    ro.observe(box.current!);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const cv = canvas.current!; const dpr = window.devicePixelRatio || 1;
    cv.width = size.w * dpr; cv.height = size.h * dpr;
    const ctx = cv.getContext('2d')!; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, size.w, size.h);
    const css = getComputedStyle(document.documentElement);
    const col = (v: string) => css.getPropertyValue(v).trim();
    const colors = [col('--g1'), col('--g2'), col('--g3'), col('--g4'), col('--g5'), col('--g6'), col('--surface')];
    if (!graph.nodes.length) return;
    const xs = graph.nodes.map((n) => n.x), ys = graph.nodes.map((n) => n.y);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const pad = 70;
    const s = Math.min(1.6, (size.w - pad * 2) / Math.max(1, maxX - minX), (size.h - pad * 2) / Math.max(1, maxY - minY));
    const ox = size.w / 2 - ((minX + maxX) / 2) * s, oy = size.h / 2 - ((minY + maxY) / 2) * s;
    view.current = { s, ox, oy };
    const P = (n: GNode) => [n.x * s + ox, n.y * s + oy] as const;
    const near = new Set<string>();
    if (hover) { near.add(hover.id); for (const [a, b] of graph.edges) { if (a.id === hover.id) near.add(b.id); if (b.id === hover.id) near.add(a.id); } }
    for (const [a, b] of graph.edges) {
      const hot = hover && (a.id === hover.id || b.id === hover.id);
      const [x1, y1] = P(a), [x2, y2] = P(b);
      ctx.strokeStyle = hot ? col('--accent') : col('--line-strong'); ctx.globalAlpha = hover && !hot ? 0.35 : 1; ctx.lineWidth = hot ? 1.6 : 1;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    const showAll = graph.nodes.length <= 60;
    ctx.font = `12px ${col('--font-ui') || 'sans-serif'}`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    for (const n of graph.nodes) {
      const [x, y] = P(n); const r = 5 + Math.min(7, n.deg * 1.3);
      const dim = hover && !near.has(n.id);
      ctx.globalAlpha = dim ? 0.3 : 1;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = colors[n.group]; ctx.fill();
      if (!n.note) { ctx.setLineDash([3, 3]); ctx.strokeStyle = col('--muted'); ctx.lineWidth = 1.2; ctx.stroke(); ctx.setLineDash([]); }
      if (hover?.id === n.id) { ctx.strokeStyle = col('--text'); ctx.lineWidth = 2; ctx.stroke(); }
      if (showAll || near.has(n.id) || n.deg >= 3) {
        ctx.fillStyle = n.note ? col('--text') : col('--muted');
        const label = n.label.length > 28 ? n.label.slice(0, 27) + '…' : n.label;
        ctx.fillText(label, Math.min(size.w - 60, Math.max(60, x)), y + r + 4);
      }
    }
    ctx.globalAlpha = 1;
  }, [graph, size, hover, theme]);

  const pick = (e: React.MouseEvent) => {
    const r = canvas.current!.getBoundingClientRect(); const { s, ox, oy } = view.current;
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    let best: GNode | null = null, bd = 18;
    for (const n of graph.nodes) { const d = Math.hypot(n.x * s + ox - mx, n.y * s + oy - my); if (d < bd) { bd = d; best = n; } }
    return best;
  };
  const used = [...new Set(graph.nodes.map((n) => n.group))].sort();
  const linked = graph.nodes.filter((n) => n.deg > 0 && n.note).length;

  return (
    <div className="graph">
      <div className="graph-head">
        <div>
          <h2 className="serif h2">Knowledge graph</h2>
          <p className="muted small">{notes.length} notes · {graph.edges.length} links · {notes.length - linked} unlinked. Click a note to open it; dashed circles are linked titles you haven’t written yet.</p>
        </div>
        <ul className="legend">{used.map((g) => <li key={g}><span className={`swatch ${g === 6 ? 'ghost' : ''}`} style={{ background: g === 6 ? 'transparent' : `var(--g${g + 1})` }} />{GROUPS[g]}</li>)}</ul>
      </div>
      <div className="graph-canvas" ref={box}>
        {notes.length ? (
          <canvas
            ref={canvas} style={{ width: size.w, height: size.h, cursor: hover ? 'pointer' : 'default' }}
            role="img" aria-label={`Graph of ${notes.length} notes and ${graph.edges.length} links between them`}
            onMouseMove={(e) => { const n = pick(e); if (n?.id !== hover?.id) setHover(n); }}
            onMouseLeave={() => setHover(null)}
            onClick={(e) => { const n = pick(e); if (n?.note) onOpen(n.note); else if (n) onCreate(n.label); }}
          />
        ) : <div className="empty">Write a few notes and link them with <code>[[Note title]]</code> to see your graph.</div>}
      </div>
    </div>
  );
}
