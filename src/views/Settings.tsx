import { useRef } from 'react';
import { Download, Eraser, FileText, Upload, Plus, LogOut } from 'lucide-react';
import { all, remove, snapshot, status, signOut, COLLS } from '../store';
import { useApp } from '../lib';
import { noteMarkdown, settings, setSetting, dayKey } from '../model';
import { restoreFromFile, addSamples } from '../backup';

export function Settings() {
  const app = useApp();
  const s = settings();
  const fileRef = useRef<HTMLInputElement>(null);
  const demo = COLLS.flatMap((c) => all(c).filter((d) => d.demo).map((d) => [c, d.id] as const));
  const backup = () => app.exportText(`product-lab-backup-${dayKey()}.json`, JSON.stringify({ app: 'product-lab', schema: 1, exportedAt: Date.now(), data: snapshot() }, null, 1), 'application/json');
  const notesMd = () => {
    const notes = all('notes').sort((a, b) => a.title.localeCompare(b.title));
    if (!notes.length) { app.toast('There are no notes to export.'); return; }
    app.exportText(`product-lab-notes-${dayKey()}.md`, notes.map(noteMarkdown).join('\n---\n\n'), 'text/markdown');
  };
  return (
    <div className="page narrow">
      <header className="page-head"><div><p className="eyebrow">Settings & data</p><h1 className="serif">Your lab, your data</h1></div></header>

      <section className="card">
        <h2 className="panel-title">Profile and goals</h2>
        <div className="form">
          <label>Name shown in the greeting<input id="set-name" className="input" defaultValue={s.name || ''} onBlur={(e) => setSetting({ name: e.target.value.trim() })} placeholder="Your first name" /></label>
          <label>Daily study goal, in minutes
            <input id="set-goal" className="input" type="number" min={5} max={600} step={5} defaultValue={s.dailyGoalMin} onBlur={(e) => setSetting({ dailyGoalMin: Math.max(5, Number(e.target.value) || 30) })} />
          </label>
          <label>Appearance
            <select id="set-theme" className="input select" value={s.theme} onChange={(e) => setSetting({ theme: e.target.value })}>
              <option value="system">Match my device</option><option value="light">Light</option><option value="dark">Dark</option>
            </select>
          </label>
        </div>
      </section>

      {status.mode === 'cloud' && status.user && (
        <section className="card">
          <h2 className="panel-title">Account</h2>
          <p className="muted">Signed in with Google as <strong>{status.user.name || status.user.email}</strong>{status.user.name && status.user.email ? ` (${status.user.email})` : ''}. Everything you record is saved to this account and only you can read it.</p>
          <div className="row wrap">
            <button className="btn" onClick={() => signOut().catch(() => app.toast('Signing out didn\u2019t work. Try again.'))}><LogOut size={15} /> Sign out</button>
          </div>
        </section>
      )}

      <section className="card">
        <h2 className="panel-title">Backup and export</h2>
        <p className="muted">
          {status.mode === 'db'
            ? 'Your data is saved to your Claude account and is readable only by you, the owner of this page.'
            : status.mode === 'cloud'
            ? 'Your data is saved to your Google account and is readable only by you. A backup file is still useful as your own copy.'
            : 'Your data is saved in this browser only. Back it up before clearing browser data or switching devices.'}
        </p>
        <div className="row wrap">
          <button className="btn primary" onClick={backup}><Download size={15} /> Download full backup (JSON)</button>
          <button className="btn" onClick={notesMd}><FileText size={15} /> Export all notes (Markdown)</button>
          <button className="btn" onClick={() => fileRef.current?.click()}><Upload size={15} /> Restore from backup</button>
          <input ref={fileRef} id="restore-file" type="file" accept=".json,application/json" hidden onChange={(e) => { restoreFromFile(e.target.files?.[0], app); e.target.value = ''; }} />
        </div>
      </section>

      <section className="card">
        <h2 className="panel-title">Demo content</h2>
        <p className="muted">{demo.length ? `${demo.length} example records are marked Demo: notes, an assignment, a teardown, a project, flashcards, resources and a week plan. Clearing them removes only those; everything you created and all your progress stay.` : 'There is no demo content left.'}</p>
        <div className="row wrap">
          <button className="btn" disabled={!demo.length} onClick={() => app.confirm({ title: 'Clear demo content?', body: `${demo.length} demo records will be deleted. Demo records you edited keep the Demo mark and are deleted too.`, action: 'Clear demo content', danger: true, onYes: () => { demo.forEach(([c, id]) => remove(c, id)); app.toast('Demo content cleared'); } })}><Eraser size={15} /> Clear demo content</button>
          <button className="btn" onClick={() => addSamples().then((n) => app.toast(n ? `Added ${n} example records, marked Demo` : 'All the examples are already here'), () => app.toast('The examples couldn’t be loaded. Check your connection.'))}><Plus size={15} /> Add the example content</button>
        </div>
      </section>

      <section className="card">
        <h2 className="panel-title">How progress is counted</h2>
        <ul className="plain">
          <li><b>Study time</b> is recorded while a lesson is open, the tab is visible and you have moved, typed or scrolled in the last minute. A focus session adds the minutes you confirm at the end, never more than the timer ran.</li>
          <li><b>A learning day</b> needs one of: a completed lesson, 10 focused minutes, 5 flashcard reviews, a submitted assignment, or a reflection of 50 words. Visiting the app does not count.</li>
          <li><b>Completion</b> is only ever set by you, with “Mark as complete”.</li>
          <li><b>Competency levels</b> come from evidence: completed assignments, projects and teardowns, reviewed decisions and rated explain-backs. Study time alone never raises a level.</li>
          <li><b>Knowledge gaps</b> come from results: low rubric scores, cards you keep forgetting, weak explain-backs. A topic you haven’t opened is not called a gap.</li>
          <li><b>Flashcards</b> are scheduled by the FSRS algorithm from how you rate each answer.</li>
        </ul>
      </section>
    </div>
  );
}

const PLAN = [
  ['V1', 'Built', 'Dashboard with the daily question, curriculum editor, lesson reader with resume and active-time tracking, linked notes with backlinks and knowledge graph, quick capture and inbox, search and command palette, backup and restore.'],
  ['V2', 'Built', 'Assignments with submitted versions, side-by-side comparison and the eight-criterion rubric. Focus timer. Weekly planner. Streaks that count real work, with one recovery a month.'],
  ['V3', 'Built', 'Flashcards scheduled by FSRS, review sessions, Explain It Back, competency levels backed by evidence, learning journal with templates and timeline.'],
  ['V4', 'Built', 'AI mentor in Teacher, Mentor, Reviewer and Examiner modes (runs on Claude through your account), knowledge gaps from recorded results, analytics, skill radar, CSV export.'],
  ['V5', 'Built', 'Project Lab, Teardown Studio, Decision Journal, Portfolio case-study builder, resource library, milestones, monthly challenges and achievements.'],
  ['Later', 'Not built', 'File attachments (links only for now), PDF export (Markdown only), a quiz builder beyond flashcards, lesson prerequisites, embedded video, push notifications, multi-user sign-in.'],
];
export function Roadmap() {
  return (
    <div className="page narrow">
      <header className="page-head"><div>
        <p className="eyebrow">Roadmap</p>
        <h1 className="serif">What’s built, and what isn’t</h1>
        <p className="muted measure">Every version was added on top of the same data, so nothing recorded earlier was lost. The last row lists what this app does not do.</p>
      </div></header>
      <ol className="roadmap">
        {PLAN.map(([v, state, text]) => (
          <li key={v} className={`card ${state === 'Built' ? 'built' : ''}`}>
            <span className="stage-num serif">{v}</span>
            <div><span className={`tag ${state === 'Built' ? 'ok' : ''}`}>{state}</span><p>{text}</p></div>
          </li>
        ))}
      </ol>
    </div>
  );
}
