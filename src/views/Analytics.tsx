import { useState } from 'react';
import { Award, Check, Download, Lock, Plus, Trash2 } from 'lucide-react';
import { all, patch, put, remove, uid } from '../store';
import { Bar, useApp } from '../lib';
import { Tabs } from '../records';
import {
  COMPETENCIES, addDays, dayKey, fmtMin, isLearningDay, lastDays, recoveries, setSetting, streak,
} from '../model';
import { retention } from '../srs';
import { LEVELS, LEVEL_RULE, achievements, assignmentScore, competencies, gaps, rubricAverages } from '../insight';
import { Tile } from './Revision';

const TABS: [string, string][] = [['overview', 'Overview'], ['competencies', 'Competencies'], ['goals', 'Goals and achievements']];
export function Analytics() {
  const app = useApp();
  const tab = ['competencies', 'goals'].includes(app.route.tab || '') ? app.route.tab! : 'overview';
  return (
    <div className="page">
      <header className="page-head"><div>
        <p className="eyebrow">Analytics</p>
        <h1 className="serif">{tab === 'competencies' ? 'Competencies, with the evidence' : tab === 'goals' ? 'Goals and achievements' : 'What your effort has produced'}</h1>
      </div><div className="head-actions"><Tabs view="analytics" tabs={TABS} current={tab} /></div></header>
      {tab === 'competencies' ? <Competencies /> : tab === 'goals' ? <Goals /> : <Overview />}
    </div>
  );
}

// ---------- overview ----------
function Overview() {
  const app = useApp();
  const sessions = all('sessions');
  const totalSec = sessions.reduce((a, d) => a + (d.total || 0), 0);
  const lessons = all('progress').filter((p) => p.completedAt).length;
  const assignments = all('assignments');
  const completed = assignments.filter((a) => a.status === 'Completed');
  const scored = completed.map(assignmentScore).filter((s): s is number => s !== null);
  const avg = scored.length ? Math.round(scored.reduce((a, b) => a + b, 0) / scored.length) : null;
  const ret = retention();
  const st = streak();
  const days = lastDays(84);
  const weeks = Array.from({ length: 12 }, (_, w) => {
    const chunk = days.slice(w * 7, w * 7 + 7);
    return { start: chunk[0].date, sec: chunk.reduce((a, d) => a + d.seconds, 0), active: chunk.filter((d) => d.active).length };
  });
  const max = Math.max(3600, ...weeks.map((w) => w.sec));
  const g = gaps();
  const comps = competencies();
  const improved = assignments.map((a) => {
    const s = (a.submissions || []).map((x: any) => x.feedback && Object.values(x.feedback.scores || {}).some(Number) ? Math.round((Object.values(x.feedback.scores).map(Number).filter(Boolean).reduce((p: number, c: number) => p + c, 0) / Object.values(x.feedback.scores).map(Number).filter(Boolean).length) * 20) : null).filter((x: any) => x !== null);
    return s.length >= 2 ? { title: a.title, id: a.id, from: s[0], to: s[s.length - 1] } : null;
  }).filter(Boolean) as { title: string; id: string; from: number; to: number }[];
  const csv = () => {
    const rows = [['date', 'study_minutes', 'lessons_completed', 'cards_reviewed', 'learning_day']];
    const keys = new Set<string>([...sessions.map((d) => d.id), ...all('activity').map((d) => d.id), ...all('reviews').map((d) => d.id)]);
    for (const k of [...keys].sort()) {
      const d = lastDaysFor(k);
      rows.push([k, String(Math.round(d.seconds / 60)), String(d.lessons), String(d.reviews), isLearningDay(k) ? 'yes' : 'no']);
    }
    app.exportText(`product-lab-activity-${dayKey()}.csv`, rows.map((r) => r.join(',')).join('\n'), 'text/csv');
  };
  return (
    <>
      <div className="tiles">
        <Tile label="Study time" value={fmtMin(totalSec)} hint="Active lesson time and logged focus sessions" />
        <Tile label="Lessons completed" value={lessons} />
        <Tile label="Assignments completed" value={`${completed.length} / ${assignments.length}`} />
        <Tile label="Average assessed score" value={avg === null ? '—' : `${avg}/100`} hint={scored.length ? `${scored.length} assessed` : 'Nothing assessed yet'} />
        <Tile label="Flashcard retention" value={ret.rate === null ? '—' : `${ret.rate}%`} hint={`${ret.total} reviews`} />
        <Tile label="Projects completed" value={all('projects').filter((p) => p.status === 'Completed').length} />
        <Tile label="Learning days" value={st.total} hint={`Longest streak ${st.longest}`} />
        <Tile label="Competencies with evidence" value={`${comps.filter((c) => c.count).length} / ${COMPETENCIES.length}`} />
      </div>

      <section className="card">
        <div className="row between"><p className="eyebrow">Study time, last 12 weeks</p><button className="btn sm" onClick={csv}><Download size={14} /> Export daily log (CSV)</button></div>
        <div className="week tall" role="img" aria-label="Hours studied per week for the last 12 weeks">
          {weeks.map((w, i) => (
            <div className="week-col" key={i} title={`Week of ${w.start.toLocaleDateString()}: ${fmtMin(w.sec)}, ${w.active} learning day(s)`}>
              <div className="week-track"><div className={`week-bar ${w.sec ? 'active' : ''}`} style={{ height: `${Math.max(w.sec ? 3 : 0, (w.sec / max) * 100)}%` }}>{w.sec >= 600 && <span className="week-val num">{(w.sec / 3600).toFixed(1)}h</span>}</div></div>
              <span className="week-day">{w.start.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</span>
            </div>
          ))}
        </div>
      </section>

      <div className="two-cards">
        <section className="card">
          <p className="eyebrow">Knowledge gaps, from your recorded results</p>
          {g.length ? (
            <ul className="gap-list">{g.slice(0, 8).map((x, i) => (
              <li key={i}><button className="gap" onClick={() => app.go({ view: x.view, tab: x.tab, id: x.id, lessonId: x.view === 'lesson' ? x.id : undefined })}>
                <span className="tag warn">{x.kind}</span><b>{x.title}</b><span className="muted small">{x.detail}</span><span className="small">Next: {x.action}</span>
              </button></li>
            ))}</ul>
          ) : <div className="empty small">No gaps detected yet. Gaps are found from assessed assignments, flashcards you forget repeatedly, weak explain-backs and completed lessons you never revised. Missing activity alone is never treated as a gap.</div>}
        </section>
        <section className="card">
          <p className="eyebrow">Rubric averages across assessed work</p>
          {rubricAverages().some((r) => r.n) ? (
            <ul className="rubric-avg">{rubricAverages().map((r) => (
              <li key={r.key}><span>{r.label}</span><Bar value={r.avg ? (r.avg / 5) * 100 : 0} label={r.label} /><span className="num small">{r.avg ? r.avg.toFixed(1) : '—'}</span></li>
            ))}</ul>
          ) : <div className="empty small">Assess a submitted assignment against the eight criteria to see where you are strong and weak.</div>}
        </section>
      </div>

      <section className="card">
        <p className="eyebrow">Learning return</p>
        <p className="muted small measure">Time is what you put in; the rest is what came out. These are counts of recorded work, not a measurement of skill.</p>
        <div className="table-wrap"><table className="table">
          <thead><tr><th>Invested</th><th>Produced</th><th>Demonstrated</th></tr></thead>
          <tbody><tr>
            <td><b className="num">{fmtMin(totalSec)}</b> of study across <b className="num">{st.total}</b> learning days</td>
            <td><b className="num">{lessons}</b> lessons · <b className="num">{completed.length}</b> assignments · <b className="num">{all('projects').filter((p) => p.status === 'Completed').length}</b> projects · <b className="num">{all('teardowns').filter((t) => t.status === 'Completed').length}</b> teardowns · <b className="num">{all('notes').filter((n) => !n.demo).length}</b> notes</td>
            <td><b className="num">{comps.filter((c) => c.level >= 3).length}</b> competencies demonstrated, <b className="num">{comps.filter((c) => c.level > 0 && c.level < 3).length}</b> developing</td>
          </tr></tbody>
        </table></div>
        {improved.length > 0 && <ul className="list">{improved.map((m) => (
          <li key={m.id}><button className="list-row" onClick={() => app.go({ view: 'assignments', id: m.id })}><span className="grow row-title">{m.title}</span><span className={`num small ${m.to >= m.from ? 'ok' : ''}`}>first version {m.from} → latest {m.to}</span></button></li>
        ))}</ul>}
      </section>
    </>
  );
}
const lastDaysFor = (k: string) => {
  const s = all('sessions').find((d) => d.id === k); const a = all('activity').find((d) => d.id === k); const r = all('reviews').find((d) => d.id === k);
  return { seconds: s?.total || 0, lessons: (a?.items || []).filter((i: any) => i.type === 'lesson_completed').length, reviews: r?.total || 0 };
};

// ---------- competencies ----------
function Competencies() {
  const app = useApp();
  const now = competencies();
  const before = competencies(Date.now() - 30 * 86400000);
  const [open, setOpen] = useState<string | null>(null);
  const R = 120, C = 170, n = now.length;
  const pt = (i: number, v: number) => { const a = (i / n) * Math.PI * 2 - Math.PI / 2; const r = (v / 4) * R; return [C + Math.cos(a) * r, C + Math.sin(a) * r]; };
  const poly = (list: typeof now) => list.map((c, i) => pt(i, c.level).join(',')).join(' ');
  const weakRubric = rubricAverages().filter((r) => r.avg !== null).sort((a, b) => a.avg! - b.avg!)[0];
  return (
    <>
      <p className="muted measure">A level is earned only by attached evidence: completed assignments, projects and teardowns, reviewed decisions and rated explain-backs that you tagged with the competency. {LEVEL_RULE} Time spent never raises a level.</p>
      <div className="comp-layout">
        <section className="card radar-card">
          <svg viewBox="0 0 340 340" role="img" aria-label={`Competency radar. ${now.map((c) => `${c.name}: ${LEVELS[c.level]}`).join('. ')}`}>
            {[1, 2, 3, 4].map((v) => <polygon key={v} points={now.map((_, i) => pt(i, v).join(',')).join(' ')} fill="none" stroke="var(--line)" />)}
            {now.map((_, i) => <line key={i} x1={C} y1={C} x2={pt(i, 4)[0]} y2={pt(i, 4)[1]} stroke="var(--line)" />)}
            <polygon points={poly(before)} fill="none" stroke="var(--faint)" strokeDasharray="4 4" />
            <polygon points={poly(now)} fill="var(--accent-solid)" fillOpacity=".18" stroke="var(--accent-solid)" strokeWidth="2" />
            {now.map((c, i) => { const [x, y] = pt(i, c.level); return <circle key={c.name} cx={x} cy={y} r="3.5" fill="var(--accent-solid)" />; })}
            {now.map((c, i) => { const [x, y] = pt(i, 4.75); return <text key={c.name} x={x} y={y} textAnchor={x < C - 10 ? 'end' : x > C + 10 ? 'start' : 'middle'} dominantBaseline="middle" className="radar-label">{c.name.replace(' & ', ' & ').split(' ').map((w, k) => <tspan key={k} x={x} dy={k ? 12 : 0}>{w}</tspan>)}</text>; })}
          </svg>
          <ul className="legend"><li><span className="swatch" style={{ background: 'var(--accent-solid)' }} />Now</li><li><span className="swatch ghost" />30 days ago</li><li className="muted">Rings: Emerging, Developing, Demonstrated, Strong</li></ul>
        </section>
        <ul className="comp-list">
          {now.map((c) => (
            <li key={c.name} className="card flat">
              <button className="row between comp-head" aria-expanded={open === c.name} onClick={() => setOpen(open === c.name ? null : c.name)}>
                <b>{c.name}</b>
                <span className="row"><span className={`tag ${c.level >= 3 ? 'ok' : ''}`}>{LEVELS[c.level]}</span><span className="muted small num">{c.count} evidence{c.avg !== null ? ` · avg ${c.avg}` : ''}</span></span>
              </button>
              <div className="lvl" aria-hidden="true">{[1, 2, 3, 4].map((v) => <span key={v} className={c.level >= v ? 'on' : ''} />)}</div>
              {open === c.name && (
                c.items.length ? (
                  <ul className="list">{c.items.map((e, i) => (
                    <li key={i}><button className="list-row" onClick={() => app.go({ view: e.view, tab: e.tab, id: e.id })}><span className="tag">{e.kind}</span><span className="grow row-title">{e.title}</span><span className="muted small num">{e.score !== null ? `${e.score}/100 · ` : ''}{new Date(e.ts).toLocaleDateString()}</span></button></li>
                  ))}</ul>
                ) : <p className="muted small">No evidence yet. Next: complete an assignment, teardown or project and tag it with “{c.name}”.</p>
              )}
              {open === c.name && c.items.length > 0 && c.level < 4 && <p className="muted small">Next: {c.level < 3 && c.avg === null ? 'get one piece of this evidence assessed against the rubric.' : `add ${c.level < 3 ? 3 - Math.min(c.count, 2) : 5 - Math.min(c.count, 4)} more piece(s) of assessed evidence.`}{weakRubric && weakRubric.avg! < 3.5 ? ` Your weakest rubric criterion is ${weakRubric.label.toLowerCase()}.` : ''}</p>}
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

// ---------- goals ----------
const METRICS: Record<string, [string, (from: number, to: number) => number]> = {
  lessons: ['Lessons completed', (f, t) => all('progress').filter((p) => p.completedAt >= f && p.completedAt < t).length],
  assignments: ['Assignments completed', (f, t) => all('assignments').filter((a) => a.completedAt >= f && a.completedAt < t).length],
  teardowns: ['Teardowns completed', (f, t) => all('teardowns').filter((a) => a.status === 'Completed' && a.updatedAt >= f && a.updatedAt < t).length],
  reviews: ['Days with a flashcard review', (f, t) => all('reviews').filter((r) => r.total > 0 && +new Date(r.id) >= f - 86400000 && +new Date(r.id) < t).length],
  journal: ['Journal entries', (f, t) => all('journal').filter((j) => j.createdAt >= f && j.createdAt < t).length],
  decisions: ['Decisions recorded', (f, t) => all('decisions').filter((j) => j.createdAt >= f && j.createdAt < t).length],
  manual: ['Counted by hand', () => 0],
};
const DEFAULT_MILESTONES = ['Finish Stage 0', 'Conduct first user interview', 'Finish first product teardown', 'Complete first PRD', 'Complete first prototype', 'Complete the capstone'];

function Goals() {
  const app = useApp();
  const st = streak();
  const goals = all('goals');
  const milestones = goals.filter((g) => g.kind === 'milestone').sort((a, b) => a.createdAt - b.createdAt);
  const challenges = goals.filter((g) => g.kind === 'challenge').sort((a, b) => b.createdAt - a.createdAt);
  const [m, setM] = useState('');
  const [c, setC] = useState({ title: '', metric: 'lessons', target: 5 });
  const month = dayKey().slice(0, 7);
  const usedThisMonth = recoveries().some((k) => k.startsWith(month));
  const yesterday = dayKey(addDays(new Date(), -1));
  const canRecover = !usedThisMonth && !isLearningDay(yesterday) && isLearningDay(dayKey(addDays(new Date(), -2)));
  const ach = achievements();
  return (
    <>
      <section className="card">
        <p className="eyebrow">Achievements · {ach.filter((a) => a.earned).length} of {ach.length}</p>
        <ul className="badges">{ach.map((a) => (
          <li key={a.name} className={a.earned ? 'earned' : ''}><span className="badge-icon">{a.earned ? <Award size={18} /> : <Lock size={15} />}</span><span><b>{a.name}</b><span className="muted small">{a.how}</span></span></li>
        ))}</ul>
        <p className="muted small">Each one is earned by a recorded outcome. None is given for visits or clicks.</p>
      </section>

      <div className="two-cards">
        <section className="card">
          <p className="eyebrow">Milestones</p>
          <ul className="checks">{milestones.map((g) => (
            <li key={g.id} className={g.doneAt ? 'done' : ''}>
              <button className={`dot ${g.doneAt ? 'done' : ''}`} aria-label={g.doneAt ? 'Mark as not reached' : 'Mark as reached'} onClick={() => patch('goals', g.id, { doneAt: g.doneAt ? null : Date.now() })}>{g.doneAt && <Check size={11} />}</button>
              <span className="grow">{g.title}{g.doneAt && <span className="muted small"> · {new Date(g.doneAt).toLocaleDateString()}</span>}</span>
              <button className="icon-btn xs" aria-label="Delete milestone" onClick={() => remove('goals', g.id)}><Trash2 size={13} /></button>
            </li>
          ))}</ul>
          {!milestones.length && <button className="btn sm" onClick={() => DEFAULT_MILESTONES.forEach((title, i) => put('goals', { id: uid(), kind: 'milestone', title, createdAt: Date.now() + i }))}>Add the six starter milestones</button>}
          <div className="row"><input id="ms-new" className="input" placeholder="Add a milestone" aria-label="New milestone" value={m} onChange={(e) => setM(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && m.trim()) { put('goals', { id: uid(), kind: 'milestone', title: m.trim(), createdAt: Date.now() }); setM(''); } }} />
            <button className="btn" disabled={!m.trim()} onClick={() => { put('goals', { id: uid(), kind: 'milestone', title: m.trim(), createdAt: Date.now() }); setM(''); }}><Plus size={14} /> Add</button></div>
        </section>

        <section className="card">
          <p className="eyebrow">Monthly challenges</p>
          <ul className="checks">{challenges.map((g) => {
            const [y, mo] = g.month.split('-').map(Number);
            const from = +new Date(y, mo - 1, 1), to = +new Date(y, mo, 1);
            const value = g.metric === 'manual' ? g.count || 0 : METRICS[g.metric]?.[1](from, to) ?? 0;
            return (
              <li key={g.id} className="challenge">
                <span className="grow"><b>{g.title}</b><span className="muted small"> · {g.month} · {METRICS[g.metric]?.[0]}</span>
                  <span className="row"><Bar value={(value / g.target) * 100} label={g.title} /><span className="num small">{value}/{g.target}</span></span></span>
                {g.metric === 'manual' && <button className="btn sm" onClick={() => patch('goals', g.id, { count: (g.count || 0) + 1 })}>+1</button>}
                <button className="icon-btn xs" aria-label="Delete challenge" onClick={() => remove('goals', g.id)}><Trash2 size={13} /></button>
              </li>
            );
          })}</ul>
          {!challenges.length && <p className="muted small">Set a target for this month, for example five product teardowns or 20 review days.</p>}
          <div className="form compact">
            <input id="ch-title" className="input" placeholder="Challenge, e.g. Complete five product teardowns" aria-label="Challenge" value={c.title} onChange={(e) => setC({ ...c, title: e.target.value })} />
            <div className="row">
              <select id="ch-metric" className="input select" aria-label="How it is counted" value={c.metric} onChange={(e) => setC({ ...c, metric: e.target.value })}>{Object.entries(METRICS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select>
              <input id="ch-target" className="input short" type="number" min={1} aria-label="Target" value={c.target} onChange={(e) => setC({ ...c, target: Number(e.target.value) || 1 })} />
              <button className="btn" disabled={!c.title.trim()} onClick={() => { put('goals', { id: uid(), kind: 'challenge', title: c.title.trim(), metric: c.metric, target: c.target, month, count: 0, createdAt: Date.now() }); setC({ ...c, title: '' }); }}><Plus size={14} /> Add</button>
            </div>
          </div>
        </section>
      </div>

      <section className="card">
        <p className="eyebrow">Streak recovery</p>
        <p className="muted measure">Current streak <b className="num">{st.current}</b>, longest <b className="num">{st.longest}</b>. Once per calendar month you may cover a single missed day so one bad day doesn’t erase a run. It is optional, and recovered days are listed here.</p>
        <div className="row wrap">
          <button className="btn" disabled={!canRecover} onClick={() => app.confirm({ title: 'Use this month’s recovery for yesterday?', body: 'Yesterday will count toward your streak. You can’t use another recovery until next month.', action: 'Recover yesterday', onYes: () => setSetting({ recoveries: [...recoveries(), yesterday] }) })}>Recover yesterday</button>
          <span className="muted small">{usedThisMonth ? 'This month’s recovery is used.' : canRecover ? 'Available: yesterday was missed after a learning day.' : 'Nothing to recover right now.'}{recoveries().length ? ` Recovered days: ${recoveries().join(', ')}.` : ''}</span>
        </div>
      </section>
    </>
  );
}
