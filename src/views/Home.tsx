import { RecallCard } from './Recall';
import { useState } from 'react';
import { ArrowRight, BookOpen, CheckCircle2, Flame, Inbox, NotebookPen, Zap, Target, Clock, ClipboardList, Repeat, PenLine, Timer, Check, Flag, Lightbulb } from 'lucide-react';
import { all, get, patch, put } from '../store';
import { dueCards } from '../srs';
import { gaps } from '../insight';
import { planFor } from './Planner';
import { addSamples, contentPending, updateContent, CONTENT } from '../backup';
import { Bar, useApp } from '../lib';
import { RichTextEditor } from '../components/RichTextEditor';
import { RichContent } from '../components/RichContent';
import { toEditorHtml } from '../richText';
import {
  completedOn, currentCourse, dayKey, flatLessons, fmtMin, isDone, lastDays, logActivity, pct, recentActivity,
  resumeTarget, secondsOn, settings, setSetting, stageLessons, streak, timeAgo, MIN_ACTIVE_SEC,
} from '../model';

const ACT = {
  lesson_completed: { icon: CheckCircle2, verb: 'Completed' },
  note_created: { icon: NotebookPen, verb: 'New note' },
  captured: { icon: Zap, verb: 'Captured' },
  win_logged: { icon: Target, verb: 'Answered the daily question' },
  assignment_submitted: { icon: ClipboardList, verb: 'Submitted' },
  assignment_completed: { icon: ClipboardList, verb: 'Completed assignment' },
  journal_written: { icon: PenLine, verb: 'Reflected' },
  review_session: { icon: Repeat, verb: 'Reviewed' },
  focus_session: { icon: Timer, verb: 'Focus session' },
  recall_answered: { icon: CheckCircle2, verb: 'Answered from memory' },
  project_updated: { icon: Flag, verb: 'Project' },
} as Record<string, any>;

export function Home() {
  const app = useApp();
  const s = settings();
  const course = currentCourse();
  const flat = course ? flatLessons(course.id) : [];
  const resume = resumeTarget();
  const st = streak();
  const today = dayKey();
  const secToday = secondsOn(today);
  const goalSec = (s.dailyGoalMin || 30) * 60;
  const doneToday = completedOn(today);
  const week = lastDays(7);
  const weekSec = week.reduce((a, d) => a + d.seconds, 0);
  const weekLessons = week.reduce((a, d) => a + d.lessons, 0);
  const maxSec = Math.max(goalSec, ...week.map((d) => d.seconds));
  const inbox = all('notes').filter((n) => n.inbox);
  const upNext = flat.filter((f) => !isDone(f.lesson.id) && f.lesson.id !== resume?.lesson.id).slice(0, 3);
  const hour = new Date().getHours();
  const greeting = hour < 5 ? 'Still up' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const installed = get('meta', 'app')?.installedAt || Date.now();
  const dayN = Math.floor((Date.now() - installed) / 86400000) + 1;
  const stageDone = resume ? pct(stageLessons(resume.stage.id)) : 0;
  const activity = recentActivity(7);
  // Until something has been recorded, the charts are empty: leave them out so day one stays simple.
  const started = st.total > 0 || weekSec > 0 || activity.length > 0 || all('progress').length > 0;
  const due = dueCards();
  const plan = planFor(today);
  const openAssignments = all('assignments').filter((a) => a.status !== 'Completed').sort((a, b) => (a.due || '9999') < (b.due || '9999') ? -1 : 1);
  const dueToday = openAssignments.filter((a) => a.due && a.due <= today);
  const gap = gaps()[0];
  const milestone = all('goals').filter((g) => g.kind === 'milestone' && !g.doneAt).sort((a, b) => a.createdAt - b.createdAt)[0];
  const tasksLeft = plan.filter((p) => !p.done).length + dueToday.length + (due.length ? 1 : 0);
  const next = due.length >= 5 ? { text: `Review ${due.length} due flashcards`, go: { view: 'revision', tab: 'review' } }
    : openAssignments.find((a) => a.status === 'Revision Required') ? { text: `Revise: ${openAssignments.find((a) => a.status === 'Revision Required')!.title}`, go: { view: 'assignments', id: openAssignments.find((a) => a.status === 'Revision Required')!.id } }
    : resume ? { text: `Study: ${resume.lesson.title}`, go: { view: 'lesson', lessonId: resume.lesson.id } }
    : { text: 'Add your first course', go: { view: 'curriculum' } };

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">{new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })} · Day {dayN}</p>
          <h1 className="serif">{greeting}{s.name ? `, ${s.name}` : ''}.</h1>
          {s.aim && s.aim !== 'Just exploring' && <p className="eyebrow">Your aim · {s.aim}</p>}
          <p className="muted">
            {resume
              ? <>You’re in <b>Stage {resume.stage.order} · {resume.stage.title}</b>. {st.today ? 'Today already counts toward your streak.' : `Complete a lesson, study ${MIN_ACTIVE_SEC / 60} focused minutes, review 5 cards, submit an assignment or write a reflection to count today.`}</>
              : 'Create a course in My Curriculum to begin.'}
          </p>
          {resume && all('progress').filter((x) => x.completedAt).length < 3 && (
            <p><button className="link" id="guide-link" onClick={() => app.go({ view: 'guide' })}>New here? See how to study a lesson, step by step</button></p>
          )}
        </div>
      </header>

      <RecallCard />
      <DailyQuestion />
      {contentPending() && (
        <section className="card whats-new" aria-label="Curriculum update">
          <p><b>The full curriculum is ready.</b> {CONTENT.written} lessons are now written, each with its sources{CONTENT.videos ? ` and ${CONTENT.videos} video lessons to watch` : ''}. Loading them fills the empty outlines. Lessons you wrote or edited yourself are left as they are.</p>
          <div className="row wrap">
            <button className="btn primary sm" onClick={() => updateContent().then((r) => app.toast(`${r.filled} lessons loaded${r.kept ? `, ${r.kept} of your own kept` : ''}`), () => app.toast('The lessons couldn’t be loaded. Check your connection and try again.'))}>Load the lessons</button>
          </div>
        </section>
      )}
      {!s.seenV5 && !all('cards').length && !all('assignments').length && (
        <section className="card whats-new" aria-label="What is new">
          <p><b>Product Lab is now complete.</b> Assignments, Projects, Revision Center, Weekly Planner, Analytics, Learning Journal and Resources are in the sidebar. Everything you recorded before is still here.</p>
          <div className="row wrap">
            <button className="btn primary sm" onClick={() => addSamples().then((n) => { setSetting({ seenV5: true }); app.toast(`Added ${n} example records, marked Demo`); }, () => app.toast('The examples couldn’t be loaded. Check your connection.'))}>Add example content for the new sections</button>
            <button className="btn sm" onClick={() => setSetting({ seenV5: true })}>Dismiss</button>
          </div>
        </section>
      )}

      <div className="grid-home">
        <section className="card resume" aria-label="Continue learning">
          <p className="eyebrow">Continue learning</p>
          {resume ? (
            <>
              <h2 className="serif">{resume.lesson.title}</h2>
              <p className="muted">{course?.title} · Stage {resume.stage.order} · {resume.module.title}</p>
              {resume.lesson.summary && <p>{resume.lesson.summary}</p>}
              <div className="resume-foot">
                <div className="grow">
                  <div className="row between small muted"><span>Stage progress</span><span className="num">{stageDone}%</span></div>
                  <Bar value={stageDone} label="Stage progress" />
                </div>
                <button className="btn primary" onClick={() => app.go({ view: 'lesson', lessonId: resume.lesson.id })}>
                  {get('progress', resume.lesson.id)?.lastOpenedAt ? 'Resume lesson' : 'Start lesson'} <ArrowRight size={15} />
                </button>
              </div>
            </>
          ) : <div className="empty">No lessons yet. <button className="link" onClick={() => app.go({ view: 'curriculum' })}>Open My Curriculum</button></div>}
        </section>

        <section className="card" aria-label="Today">
          <p className="eyebrow">Today</p>
          <div className="today">
            <Ring value={Math.min(1, secToday / goalSec)} />
            <div>
              <div className="big num">{Math.round(secToday / 60)}<span className="unit"> / {s.dailyGoalMin} min</span></div>
              <p className="muted small">Active lesson time plus focus sessions you logged. Idle time isn’t counted.</p>
            </div>
          </div>
          <dl className="stats">
            <div><dt>Lessons completed</dt><dd className="num">{doneToday}</dd></div>
            <div><dt>Tasks remaining</dt><dd className="num">{tasksLeft}</dd></div>
          </dl>
        </section>

        <section className="card" aria-label="Today's schedule">
          <div className="row between"><p className="eyebrow">Today’s schedule</p><button className="link small" onClick={() => app.go({ view: 'planner' })}>Open planner</button></div>
          <ul className="list">
            {plan.map((p) => (
              <li key={p.id} className={`sched ${p.done ? 'done' : ''}`}>
                <button className={`dot ${p.done ? 'done' : ''}`} aria-label={p.done ? 'Mark as not done' : 'Mark as done'} onClick={() => patch('plan', p.id, { done: !p.done })}>{p.done && <Check size={11} />}</button>
                <span className="grow"><span className="plan-kind">{p.kind}</span>{p.title}</span>
              </li>
            ))}
            {dueToday.map((a) => (
              <li key={a.id}><button className="list-row" onClick={() => app.go({ view: 'assignments', id: a.id })}><ClipboardList size={15} /><span className="grow"><span className="row-title">{a.title}</span><span className="muted small">{a.due < today ? `Overdue since ${a.due}` : 'Due today'}</span></span><ArrowRight size={14} /></button></li>
            ))}
            {due.length > 0 && <li><button className="list-row" onClick={() => app.go({ view: 'revision', tab: 'review' })}><Repeat size={15} /><span className="grow"><span className="row-title">{due.length} flashcard{due.length === 1 ? '' : 's'} due</span><span className="muted small">About {Math.max(1, Math.round(due.length * 0.4))} min</span></span><ArrowRight size={14} /></button></li>}
          </ul>
          {!plan.length && !dueToday.length && !due.length && <div className="empty small">Nothing scheduled for today. <button className="link" onClick={() => app.go({ view: 'planner' })}>Plan your week</button></div>}
        </section>

        <section className="card" aria-label="Learning focus">
          <p className="eyebrow">Learning focus</p>
          <ul className="list focus-list">
            <li><button className="list-row" onClick={() => app.go(next.go as any)}><ArrowRight size={15} /><span className="grow"><span className="muted small">Recommended next action</span><span className="row-title">{next.text}</span></span></button></li>
            <li>{gap
              ? <button className="list-row" onClick={() => app.go({ view: gap.view === 'lesson' ? 'lesson' : gap.view, tab: gap.tab, id: gap.id, lessonId: gap.view === 'lesson' ? gap.id : undefined })}><Lightbulb size={15} /><span className="grow"><span className="muted small">Concept to review · {gap.kind}</span><span className="row-title">{gap.title}</span></span></button>
              : <div className="list-row static"><Lightbulb size={15} /><span className="grow"><span className="muted small">Concept to review</span><span>No gaps recorded yet. They come from your review results and assessed work.</span></span></div>}</li>
            <li>{openAssignments[0]
              ? <button className="list-row" onClick={() => app.go({ view: 'assignments', id: openAssignments[0].id })}><ClipboardList size={15} /><span className="grow"><span className="muted small">Pending assignment · {openAssignments[0].status}{openAssignments[0].due ? ` · due ${openAssignments[0].due}` : ''}</span><span className="row-title">{openAssignments[0].title}</span></span></button>
              : <div className="list-row static"><ClipboardList size={15} /><span className="grow"><span className="muted small">Pending assignment</span><span>None open.</span></span></div>}</li>
            <li><button className="list-row" onClick={() => app.go({ view: 'analytics', tab: 'goals' })}><Flag size={15} /><span className="grow"><span className="muted small">Upcoming milestone</span><span className="row-title">{milestone ? milestone.title : 'Set your first milestone'}</span></span></button></li>
          </ul>
        </section>

        {started && <section className="card" aria-label="This week">
          <div className="row between"><p className="eyebrow">Last 7 days</p><span className="small muted num">{fmtMin(weekSec)} · {weekLessons} lesson{weekLessons === 1 ? '' : 's'}</span></div>
          <div className="week" role="img" aria-label={`Study minutes per day for the last 7 days, ${fmtMin(weekSec)} in total`}>
            <div className="goal-line" style={{ bottom: `calc(22px + (100% - 22px) * ${(goalSec / maxSec).toFixed(3)})` }}><span>goal {s.dailyGoalMin}m</span></div>
            {week.map((d) => (
              <div className="week-col" key={d.key} title={`${d.date.toLocaleDateString()}: ${fmtMin(d.seconds)}, ${d.lessons} lesson(s)`}>
                <div className="week-track">
                  <div className={`week-bar ${d.active ? 'active' : ''} ${d.key === today ? 'today' : ''}`} style={{ height: `${Math.max(d.seconds ? 4 : 0, (d.seconds / maxSec) * 100)}%` }}>
                    {d.seconds >= 60 && <span className="week-val num">{Math.round(d.seconds / 60)}</span>}
                  </div>
                </div>
                <span className={`week-day ${d.key === today ? 'today' : ''}`}>{d.date.toLocaleDateString(undefined, { weekday: 'narrow' })}</span>
              </div>
            ))}
          </div>
          {!weekSec && <p className="muted small">No study time recorded yet. Time is logged while a lesson is open and you are active, or when you log a focus session.</p>}
        </section>}

        {started && <section className="card" aria-label="Streak">
          <p className="eyebrow">Consistency</p>
          <dl className="stats three">
            <div><dt><Flame size={13} /> Current streak</dt><dd className="num">{st.current}</dd></div>
            <div><dt>Longest</dt><dd className="num">{st.longest}</dd></div>
            <div><dt>Learning days</dt><dd className="num">{st.total}</dd></div>
          </dl>
          <Heat />
          <p className="muted small">A day counts when you complete a lesson, study {MIN_ACTIVE_SEC / 60} focused minutes, review 5 cards, submit an assignment or write a reflection. Opening the app doesn’t.</p>
        </section>}

        <section className="card" aria-label="Up next">
          <p className="eyebrow">Up next</p>
          {upNext.length ? (
            <ul className="list">
              {upNext.map((f) => (
                <li key={f.lesson.id}>
                  <button className="list-row" onClick={() => app.go({ view: 'lesson', lessonId: f.lesson.id })}>
                    <BookOpen size={15} />
                    <span className="grow"><span className="row-title">{f.lesson.title}</span><span className="muted small">{f.module.title}</span></span>
                    <span className="muted small num"><Clock size={12} /> {f.lesson.estMin}m</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : <div className="empty small">Nothing queued after the current lesson.</div>}
          {inbox.length > 0 && (
            <button className="list-row inbox-row" onClick={() => app.go({ view: 'notes', tab: 'inbox' })}>
              <Inbox size={15} /><span className="grow">Process {inbox.length} captured item{inbox.length === 1 ? '' : 's'}</span><ArrowRight size={14} />
            </button>
          )}
        </section>

        {started && <section className="card" aria-label="Recent activity">
          <p className="eyebrow">Recent activity</p>
          {activity.length ? (
            <ul className="timeline">
              {activity.map((a, i) => {
                const meta = ACT[a.type] || { icon: CheckCircle2, verb: a.type };
                return (
                  <li key={i}>
                    <meta.icon size={14} />
                    <span className="grow"><span className="muted">{meta.verb}</span>{a.type !== 'win_logged' && <> · {a.title}</>}</span>
                    <span className="muted small">{timeAgo(a.ts)}</span>
                  </li>
                );
              })}
            </ul>
          ) : <div className="empty small">Your completed lessons, notes and captures will appear here.</div>}
        </section>}
        {!started && (
          <section className="card" aria-label="Getting started">
            <p className="eyebrow">Your progress will show here</p>
            <p className="muted">Study time, your streak and recent activity appear after your first lesson, review or focus session.</p>
          </section>
        )}
      </div>
    </div>
  );
}

function DailyQuestion() {
  const app = useApp();
  const today = dayKey();
  const saved = get('wins', today);
  const [text, setText] = useState(saved?.text || '');
  const [html, setHtml] = useState(() => toEditorHtml(saved?.textHtml, saved?.text));
  const [editing, setEditing] = useState(!saved);
  const history = all('wins').filter((w) => w.id !== today && w.text).sort((a, b) => (a.id < b.id ? 1 : -1));
  const save = () => {
    if (!text.trim()) return;
    put('wins', { id: today, text: text.trim(), textHtml: html, ts: Date.now() });
    if (!saved) logActivity('win_logged', 'Daily question');
    setEditing(false);
    app.toast('Saved to your record');
  };
  return (
    <section className="question" aria-label="Daily question">
      <p className="question-text serif">What can you do today that you couldn’t do when you started learning?</p>
      {editing ? (
        <div className="question-form">
          <div className="grow">
            <RichTextEditor
              id="daily-answer"
              variant="compact"
              toolbarDock="bottom"
              ariaLabel="Daily question answer"
              minHeight="64px"
              initialHtml={html}
              placeholder="One concrete thing. “I can tell an output from an outcome.”"
              onChange={(nextHtml, nextText) => {
                setHtml(nextHtml);
                setText(nextText);
              }}
              onSubmitShortcut={save}
            />
          </div>
          <button className="btn primary" disabled={!text.trim()} onClick={save}>Save answer</button>
        </div>
      ) : (
        <div className="question-answer">
          <div className="grow"><RichContent html={saved?.textHtml} fallback={saved?.text} className="prose sm" /></div>
          <button className="link" onClick={() => { setHtml(toEditorHtml(saved?.textHtml, saved?.text)); setText(saved?.text || ''); setEditing(true); }}>Edit</button>
        </div>
      )}
      {history.length > 0 && (
        <details className="question-history">
          <summary>{history.length} earlier answer{history.length === 1 ? '' : 's'}</summary>
          <ul>
            {history.slice(0, 30).map((w) => (
              <li key={w.id}>
                <span className="muted small num">{w.id}</span>
                <RichContent html={w.textHtml} fallback={w.text} className="prose sm" />
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

function Ring({ value }: { value: number }) {
  const r = 26, c = 2 * Math.PI * r;
  return (
    <svg width="68" height="68" viewBox="0 0 68 68" role="img" aria-label={`${Math.round(value * 100)}% of today's goal`}>
      <circle cx="34" cy="34" r={r} fill="none" stroke="var(--line)" strokeWidth="6" />
      <circle cx="34" cy="34" r={r} fill="none" stroke="var(--accent-solid)" strokeWidth="6" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - value)} transform="rotate(-90 34 34)" />
    </svg>
  );
}

function Heat() {
  const days = lastDays(84);
  const lead = (days[0].date.getDay() + 6) % 7; // start columns on Monday
  return (
    <div className="heat" role="img" aria-label="Learning days in the last 12 weeks">
      {Array.from({ length: lead }, (_, i) => <span key={`p${i}`} className="heat-cell pad" />)}
      {days.map((d) => {
        const level = !d.active ? (d.seconds > 0 ? 1 : 0) : d.seconds >= 2700 ? 4 : d.seconds >= 1500 ? 3 : 2;
        return <span key={d.key} className={`heat-cell l${level}`} title={`${d.date.toLocaleDateString()}: ${fmtMin(d.seconds)}${d.lessons ? `, ${d.lessons} lesson(s)` : ''}`} />;
      })}
    </div>
  );
}
