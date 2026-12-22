import { useRef, useState } from 'react';
import { Download, Eraser, FileText, Upload, Plus, LogOut, CalendarPlus, Trash2 } from 'lucide-react';
import { all, remove, snapshot, status, signOut, deleteAccount, COLLS } from '../store';
import { useApp } from '../lib';
import { noteMarkdown, settings, setSetting, dayKey, BACKGROUNDS, AIMS } from '../model';
import { restoreFromFile, addSamples } from '../backup';

export function Settings() {
  const app = useApp();
  const s = settings();
  const fileRef = useRef<HTMLInputElement>(null);
  const [remindAt, setRemindAt] = useState<string>(s.remindAt || '20:00');
  const [deleting, setDeleting] = useState(false);
  // A calendar file with one repeating daily event. The person's own calendar app does the reminding,
  // so it works on every device without the site having to send anything.
  const reminder = () => {
    const [h, m] = (remindAt || '20:00').split(':').map((x) => x.padStart(2, '0'));
    const d = new Date();
    const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    const mins = Math.min(120, Math.max(5, s.dailyGoalMin || 30));
    const end = new Date(2000, 0, 1, Number(h), Number(m) + mins);
    const endDay = end.getDate() > 1 ? '2359' : `${String(end.getHours()).padStart(2, '0')}${String(end.getMinutes()).padStart(2, '0')}`;
    const site = location.origin + location.pathname;
    const ics = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Product Lab//Study reminder//EN', 'BEGIN:VEVENT',
      `UID:study-${Date.now()}@product-lab`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')}`,
      `DTSTART:${ymd}T${h}${m}00`, `DTEND:${ymd}T${endDay}00`, 'RRULE:FREQ=DAILY',
      'SUMMARY:Study in Product Lab', `DESCRIPTION:Review the flashcards that are due\\, then continue your lesson. ${site}`, `URL:${site}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Study in Product Lab', 'TRIGGER:PT0M', 'END:VALARM',
      'END:VEVENT', 'END:VCALENDAR',
    ].join('\r\n');
    setSetting({ remindAt });
    app.exportText('product-lab-study-reminder.ics', ics, 'text/calendar');
  };
  const removeAccount = () => app.confirm({
    title: 'Delete your account and everything in it?',
    body: 'Your notes, flashcards, assignments, projects, progress and settings are deleted from the server, and your sign-in is removed. This cannot be undone. Download a backup first if you want a copy. Google will ask you to confirm it is you.',
    action: 'Delete my account', danger: true,
    onYes: () => {
      setDeleting(true);
      deleteAccount().then(() => { try { localStorage.removeItem('productlab.v1'); } catch { /* ignore */ } }, (e: any) => {
        setDeleting(false);
        const code = String(e?.code || '');
        app.toast(code.includes('popup') || code.includes('cancelled') ? 'Not deleted: the Google confirmation was closed.' : 'The account couldn’t be deleted. Check your connection and try again.');
      });
    },
  });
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
          {status.mode === 'cloud' && <>
            <label>Where you are starting from
              <select id="set-background" className="input select" value={s.background || ''} onChange={(e) => setSetting({ background: e.target.value })}>
                <option value="">Not set</option>{BACKGROUNDS.map((b) => <option key={b}>{b}</option>)}
              </select>
            </label>
            <label>What you are aiming for
              <select id="set-aim" className="input select" value={s.aim || ''} onChange={(e) => setSetting({ aim: e.target.value })}>
                <option value="">Not set</option>{AIMS.map((a) => <option key={a}>{a}</option>)}
              </select>
            </label>
          </>}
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
            <button className="btn danger-text" disabled={deleting} onClick={removeAccount}><Trash2 size={15} /> {deleting ? 'Deleting\u2026' : 'Delete my account and data'}</button>
          </div>
        </section>
      )}

      <section className="card">
        <h2 className="panel-title">Study reminder</h2>
        <p className="muted">Add a daily study time to your own calendar. Your calendar app reminds you on every device where it is set up; Product Lab does not send emails or notifications.</p>
        <div className="row wrap">
          <label className="row">Every day at <input id="set-remind" className="input" type="time" value={remindAt} onChange={(e) => setRemindAt(e.target.value)} style={{ width: 'auto' }} /></label>
          <button className="btn" onClick={reminder}><CalendarPlus size={15} /> Add to my calendar</button>
        </div>
      </section>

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
