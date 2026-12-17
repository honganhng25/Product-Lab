import { useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { all, patch, put, remove, uid, Doc } from '../store';
import { useApp } from '../lib';
import { addDays, currentCourse, dayKey, flatLessons, fromKey, isDone, secondsOn } from '../model';
import { dueCards } from '../srs';

export const KINDS = ['Lesson', 'Assignment', 'Revision', 'Project', 'Reading', 'Reflection'];
const monday = (d: Date) => addDays(d, -((d.getDay() + 6) % 7));
export const planFor = (key: string) => all('plan').filter((p) => p.date === key).sort((a, b) => (a.order || 0) - (b.order || 0));
export const dueAssignments = (key: string) => all('assignments').filter((a) => a.due === key && a.status !== 'Completed');

export function Planner() {
  const app = useApp();
  const [start, setStart] = useState(() => dayKey(monday(new Date())));
  const [view, setView] = useState<'week' | 'list'>('week');
  const [adding, setAdding] = useState<string | null>(null);
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const days = Array.from({ length: 7 }, (_, i) => addDays(fromKey(start), i));
  const today = dayKey();
  const items = days.flatMap((d) => planFor(dayKey(d)));
  const doneCount = items.filter((i) => i.done).length;
  const shift = (n: number) => setStart(dayKey(addDays(fromKey(start), n * 7)));
  const open = (p: Doc) => {
    if (p.kind === 'Lesson' && p.ref) app.go({ view: 'lesson', lessonId: p.ref });
    else if (p.kind === 'Assignment') app.go({ view: 'assignments', id: p.ref });
    else if (p.kind === 'Revision') app.go({ view: 'revision' });
    else if (p.kind === 'Project') app.go({ view: 'projects' });
    else if (p.kind === 'Reading') app.go({ view: 'resources' });
    else if (p.kind === 'Reflection') app.go({ view: 'journal' });
  };
  const renderItem = (p: Doc) => (
    <li key={p.id} className={`plan-item k-${p.kind.toLowerCase()} ${p.done ? 'done' : ''}`} draggable onDragStart={(e) => { setDrag(p.id); e.dataTransfer.setData('text/plain', p.id); }} onDragEnd={() => { setDrag(null); setOver(null); }}>
      <button className={`dot ${p.done ? 'done' : ''}`} aria-label={p.done ? 'Mark as not done' : 'Mark as done'} onClick={() => patch('plan', p.id, { done: !p.done })}>{p.done && <Check size={11} />}</button>
      <button className="plan-text" onClick={() => open(p)}><span className="plan-kind">{p.kind}</span>{p.title}</button>
      <select className="plan-move" aria-label="Move to another day" value={p.date} onChange={(e) => patch('plan', p.id, { date: e.target.value })}>
        {days.map((d) => <option key={dayKey(d)} value={dayKey(d)}>{d.toLocaleDateString(undefined, { weekday: 'short' })}</option>)}
      </select>
      <button className="icon-btn xs" aria-label="Remove from plan" onClick={() => remove('plan', p.id)}><Trash2 size={13} /></button>
    </li>
  );
  const renderDay = (d: Date) => {
    const key = dayKey(d);
    const list = planFor(key);
    const due = dueAssignments(key);
    return (
      <section key={key} className={`plan-day ${key === today ? 'today' : ''} ${over === key ? 'over' : ''}`} aria-label={d.toDateString()}
        onDragOver={(e) => { e.preventDefault(); setOver(key); }}
        onDrop={(e) => { e.preventDefault(); const id = drag || e.dataTransfer.getData('text/plain'); if (id) patch('plan', id, { date: key }); setDrag(null); setOver(null); }}>
        <header><span className="plan-dow">{d.toLocaleDateString(undefined, { weekday: 'short' })}</span><span className="num">{d.getDate()}</span>
          {secondsOn(key) > 0 && <span className="muted small num plan-min">{Math.round(secondsOn(key) / 60)}m studied</span>}</header>
        <ul>
          {due.map((a) => <li key={a.id} className="plan-item due"><button className="plan-text" onClick={() => app.go({ view: 'assignments', id: a.id })}><span className="plan-kind">Due</span>{a.title}</button></li>)}
          {key === today && dueCards().length > 0 && <li className="plan-item due"><button className="plan-text" onClick={() => app.go({ view: 'revision' })}><span className="plan-kind">Review</span>{dueCards().length} cards due</button></li>}
          {list.map(renderItem)}
        </ul>
        {adding === key ? <AddForm date={key} onClose={() => setAdding(null)} /> : <button className="btn sm ghost" onClick={() => setAdding(key)}><Plus size={13} /> Add</button>}
      </section>
    );
  };
  return (
    <div className="page wide">
      <header className="page-head"><div>
        <p className="eyebrow">Weekly Planner</p>
        <h1 className="serif">{days[0].toLocaleDateString(undefined, { day: 'numeric', month: 'long' })} to {days[6].toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}</h1>
        <p className="muted">{items.length ? `${doneCount} of ${items.length} planned activities done.` : 'Nothing planned this week. Add lessons, assignments, revision and reflection to the days you’ll study.'} Drag an item to another day, or use its day menu.</p>
      </div>
      <div className="head-actions">
        <div className="seg"><button className={view === 'week' ? 'on' : ''} onClick={() => setView('week')}>Week</button><button className={view === 'list' ? 'on' : ''} onClick={() => setView('list')}>List</button></div>
        <button className="icon-btn" aria-label="Previous week" onClick={() => shift(-1)}><ChevronLeft size={17} /></button>
        <button className="btn sm" onClick={() => setStart(dayKey(monday(new Date())))}>This week</button>
        <button className="icon-btn" aria-label="Next week" onClick={() => shift(1)}><ChevronRight size={17} /></button>
      </div></header>
      <div className={view === 'week' ? 'plan-week' : 'plan-list'}>{days.map(renderDay)}</div>
    </div>
  );
}

function AddForm({ date, onClose }: { date: string; onClose: () => void }) {
  const [kind, setKind] = useState('Lesson');
  const [title, setTitle] = useState('');
  const [ref, setRef] = useState('');
  const course = currentCourse();
  const lessons = course ? flatLessons(course.id).filter((f) => !isDone(f.lesson.id)).slice(0, 12) : [];
  const assignments = all('assignments').filter((a) => a.status !== 'Completed');
  const options = kind === 'Lesson' ? lessons.map((f) => [f.lesson.id, f.lesson.title]) : kind === 'Assignment' ? assignments.map((a) => [a.id, a.title]) : [];
  const save = () => {
    const t = title.trim() || options.find(([id]) => id === ref)?.[1] || (kind === 'Revision' ? 'Flashcard review' : kind === 'Reflection' ? 'Write a reflection' : '');
    if (!t) return;
    put('plan', { id: uid(), date, kind, title: t, ref, done: false, order: Date.now() });
    onClose();
  };
  return (
    <div className="plan-add">
      <select id={`add-kind-${date}`} className="input select" aria-label="Kind of activity" value={kind} onChange={(e) => { setKind(e.target.value); setRef(''); }}>{KINDS.map((k) => <option key={k}>{k}</option>)}</select>
      {options.length > 0 && (
        <select id={`add-ref-${date}`} className="input select" aria-label={`Choose a ${kind.toLowerCase()}`} value={ref} onChange={(e) => setRef(e.target.value)}>
          <option value="">Choose…</option>{options.map(([id, t]) => <option key={id} value={id}>{t}</option>)}
        </select>
      )}
      {!ref && <input id={`add-title-${date}`} className="input" placeholder="Or type what you’ll do" aria-label="Activity" value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} />}
      <div className="row"><button className="btn primary sm" onClick={save}>Add</button><button className="btn sm ghost" onClick={onClose}>Cancel</button></div>
    </div>
  );
}
