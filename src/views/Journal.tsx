import { all, get, Doc } from '../store';
import { useApp } from '../lib';
import { Records, Config, Field, Tabs } from '../records';
import { currentCourse, dayKey, logOncePerDay, stagesOf, wordCount } from '../model';
import { evidence } from '../insight';
import { HighlightsJournal } from '../components/HighlightsJournal';
import { allHighlights } from '../highlights';

const a = (key: string, label: string): Field => ({ key, label, type: 'area', rows: 2 });
const DAILY = [a('learned', 'What did I learn today?'), a('challenge', 'What was the most challenging concept?'), a('changed', 'What did I understand differently?'), a('question', 'What question remains unanswered?'), a('apply', 'How could I apply this knowledge?')];
const WEEKLY = [a('achievement', 'Biggest learning achievement'), a('gap', 'Most important knowledge gap'), a('output', 'Best practical output'), a('mistake', 'Biggest mistake'), a('improve', 'What I should improve next week'), a('explore', 'What I want to explore further')];
const KEYS = [...DAILY, ...WEEKLY].map((f) => f.key);
const words = (d: Doc) => KEYS.reduce((n, k) => n + wordCount(d[k] || ''), 0);

const journalCfg: Config = {
  coll: 'journal', view: 'journal', tab: 'entries', noun: 'entry', heading: 'Learning Journal',
  intro: 'A private record of what you learned and how your thinking changed. A reflection of 50 words or more counts toward your streak.',
  sections: (d) => (d.type === 'Weekly' ? WEEKLY : DAILY),
  meta: [
    { key: 'type', label: 'Reflection', type: 'select', options: ['Daily', 'Weekly'] },
    { key: 'date', label: 'Date', type: 'date' },
    { key: 'mood', label: 'How the session felt', type: 'select', options: ['', 'Energised', 'Steady', 'Confused', 'Tired'] },
  ],
  defaults: () => ({ type: 'Daily', date: dayKey(), title: new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' }) }),
  filters: [{ label: 'All', test: () => true }, { label: 'Daily', test: (d) => d.type !== 'Weekly' }, { label: 'Weekly', test: (d) => d.type === 'Weekly' }],
  badge: (d) => d.type,
  summary: (d) => `${d.date || ''} · ${words(d)} words`,
  bottom: (d) => { if (words(d) >= 50 && d.date === dayKey()) queueMicrotask(() => logOncePerDay('journal_written', d.title, d.id)); return <p className="muted small num">{words(d)} words{words(d) < 50 ? ' · 50 make it count as a learning day' : ''}</p>; },
};

export function Journal() {
  const app = useApp();
  const hlCount = allHighlights().length;
  const tab =
    app.route.tab === 'timeline'
      ? 'timeline'
      : app.route.tab === 'entries' || (app.route.id && app.route.tab !== 'highlights')
        ? 'entries'
        : 'highlights';
  const tabList: [string, string][] = [
    ['highlights', hlCount ? `Highlights (${hlCount})` : 'Highlights'],
    ['entries', 'Entries'],
    ['timeline', 'Learning timeline'],
  ];
  const tabs = <Tabs view="journal" tabs={tabList} current={tab} />;
  if (tab === 'timeline') return <Timeline tabs={tabs} />;
  if (tab === 'entries') return <Records cfg={journalCfg} tabs={tabs} />;
  return <HighlightsJournal tabs={tabs} />;
}

function Timeline({ tabs }: { tabs: any }) {
  const app = useApp();
  type Ev = { ts: number; label: string; text: string; go?: () => void };
  const ev: Ev[] = [];
  const acts = all('activity').flatMap((d) => d.items || []).sort((x, y) => x.ts - y.ts);
  const first = (type: string, label: string) => { const x = acts.find((i: any) => i.type === type); if (x) ev.push({ ts: x.ts, label, text: x.title }); };
  first('lesson_completed', 'First lesson completed');
  first('note_created', 'First note');
  first('assignment_submitted', 'First assignment submitted');
  first('journal_written', 'First reflection');
  const installed = get('meta', 'app')?.installedAt;
  if (installed) ev.push({ ts: installed, label: 'Started Product Lab', text: 'Day 1' });
  const course = currentCourse();
  if (course) stagesOf(course.id).forEach((s, i) => {
    const ls = all('modules').filter((m) => m.stageId === s.id).flatMap((m) => all('lessons').filter((l) => l.moduleId === m.id));
    const times = ls.map((l) => get('progress', l.id)?.completedAt);
    if (ls.length && times.every(Boolean)) ev.push({ ts: Math.max(...times), label: `Stage ${i} finished`, text: s.title });
  });
  const seen = new Set<string>();
  for (const e of [...evidence()].reverse()) {
    if (!seen.has(e.comp)) { seen.add(e.comp); ev.push({ ts: e.ts, label: `First evidence of ${e.comp}`, text: `${e.kind}: ${e.title}`, go: () => app.go({ view: e.view, tab: e.tab, id: e.id }) }); }
  }
  for (const p of all('projects')) ev.push({ ts: p.createdAt, label: p.status === 'Completed' ? 'Project (completed)' : 'Project started', text: p.title, go: () => app.go({ view: 'projects', tab: 'projects', id: p.id }) });
  for (const g of all('goals')) if (g.kind === 'milestone' && g.doneAt) ev.push({ ts: g.doneAt, label: 'Milestone reached', text: g.title });
  for (const w of all('wins')) if (w.text) ev.push({ ts: w.ts, label: 'New ability', text: w.text });
  for (const j of all('journal')) if (words(j) >= 50) ev.push({ ts: j.createdAt, label: `${j.type} reflection`, text: j.title, go: () => app.go({ view: 'journal', tab: 'entries', id: j.id }) });
  for (const h of allHighlights()) {
    const snippet = h.text.length > 96 ? `${h.text.slice(0, 93)}…` : h.text;
    ev.push({
      ts: h.createdAt,
      label: `Highlight · ${get('lessons', h.lessonId)?.title || h.lessonTitle}`,
      text: `“${snippet}”`,
      go: () => app.go({ view: 'lesson', lessonId: h.lessonId, highlightId: h.id, jumpNonce: Date.now() }),
    });
  }
  ev.sort((x, y) => y.ts - x.ts);
  return (
    <div className="page narrow">
      <header className="page-head"><div>
        <p className="eyebrow">Learning Journal</p>
        <h1 className="serif">Your learning timeline</h1>
        <p className="muted measure">Firsts, finished stages, new evidence of competencies, milestones, reflections and your answers to the daily question, newest first.</p>
      </div><div className="head-actions">{tabs}</div></header>
      {ev.length ? (
        <ol className="tl">{ev.map((e, i) => (
          <li key={i}>
            <span className="tl-date num">{new Date(e.ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
            <span className="tl-body"><span className="eyebrow">{e.label}</span>{e.go ? <button className="link tl-text" onClick={e.go}>{e.text}</button> : <span className="tl-text">{e.text}</span>}</span>
          </li>
        ))}</ol>
      ) : <div className="card empty">Your timeline fills in as you complete lessons, submit assignments and write reflections.</div>}
    </div>
  );
}

// ---------- resources ----------
const resourceCfg: Config = {
  coll: 'resources', view: 'resources', noun: 'resource', heading: 'Resource Library',
  intro: 'Articles, books, courses, videos, papers and podcasts worth keeping, with your own notes and a reading queue.',
  sections: [{ key: 'notes', label: 'My notes and takeaways', type: 'area', rows: 6 }],
  meta: [
    { key: 'url', label: 'Link', type: 'url', placeholder: 'https://' },
    { key: 'type', label: 'Type', type: 'select', options: ['Article', 'Book', 'Course', 'Video', 'Research paper', 'Podcast', 'Case study', 'Website', 'Documentation'] },
    { key: 'author', label: 'Author or source', type: 'text' },
    { key: 'status', label: 'Status', type: 'select', options: ['To Read', 'Reading', 'Completed'] },
    { key: 'topic', label: 'Related topic', type: 'text', placeholder: 'e.g. Product discovery' },
    { key: 'tags', label: 'Tags', type: 'tags' },
    { key: 'rating', label: 'My rating', type: 'rating' },
  ],
  defaults: () => ({ type: 'Article', status: 'To Read', tags: [] }),
  filters: [
    { label: 'Reading queue', test: (r) => r.status !== 'Completed' }, { label: 'Reading now', test: (r) => r.status === 'Reading' },
    { label: 'Completed', test: (r) => r.status === 'Completed' }, { label: 'All', test: () => true },
  ],
  badge: (r) => r.status,
  summary: (r) => [r.type, r.author, r.rating ? `${r.rating}/5` : ''].filter(Boolean).join(' · '),
};
export const Resources = () => <Records cfg={resourceCfg} />;
