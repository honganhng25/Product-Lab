// Focus timer. It keeps running while you move between screens and survives a reload.
// When a session ends you confirm how many minutes were real focus before anything is logged.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Pause, Play, Square, Timer } from 'lucide-react';
import { Modal, useApp } from './lib';
import { addDaySeconds, focusFlag, logActivity } from './model';
import { RichTextEditor } from './components/RichTextEditor';

type F = { state: 'idle' | 'running' | 'paused' | 'done'; planned: number; elapsed: number; resumedAt: number; label: string };
const KEY = 'productlab.focus';
let f: F = { state: 'idle', planned: 1500, elapsed: 0, resumedAt: 0, label: '' };
try { const raw = localStorage.getItem(KEY); if (raw) f = { ...f, ...JSON.parse(raw) }; } catch { /* no storage */ }
const subs = new Set<() => void>();
let v = 0;
const emit = () => { v++; focusFlag.running = f.state === 'running'; try { localStorage.setItem(KEY, JSON.stringify(f)); } catch { /* ignore */ } subs.forEach((s) => s()); };
focusFlag.running = f.state === 'running';
export const elapsedNow = () => Math.floor(f.elapsed + (f.state === 'running' ? (Date.now() - f.resumedAt) / 1000 : 0));
const set = (next: Partial<F>) => { f = { ...f, ...next }; emit(); };
export const focus = {
  start: (minutes: number, label: string) => set({ state: 'running', planned: minutes * 60, elapsed: 0, resumedAt: Date.now(), label }),
  pause: () => set({ state: 'paused', elapsed: elapsedNow() }),
  resume: () => set({ state: 'running', resumedAt: Date.now() }),
  finish: () => set({ state: 'done', elapsed: elapsedNow() }),
  reset: () => set({ state: 'idle', elapsed: 0, label: '' }),
};
setInterval(() => { if (f.state === 'running') { if (elapsedNow() >= f.planned) focus.finish(); else { v++; subs.forEach((s) => s()); } } }, 1000);
const useFocus = () => { useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, () => v); return f; };
const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

export function FocusButton() {
  const app = useApp();
  const st = useFocus();
  const [open, setOpen] = useState(false);
  const [minutes, setMinutes] = useState(25);
  const [label, setLabel] = useState('');
  const [logMin, setLogMin] = useState(0);
  const [note, setNote] = useState('');
  const [noteHtml, setNoteHtml] = useState('');
  const left = Math.max(0, st.planned - elapsedNow());
  useEffect(() => { if (st.state === 'done') { setLogMin(Math.round(st.elapsed / 60)); setNote(''); setNoteHtml(''); } }, [st.state]);
  const log = () => {
    const secs = Math.max(0, Math.min(Math.round(st.elapsed), Math.round(logMin * 60)));
    if (secs > 0) { addDaySeconds(secs, { label: st.label || 'Focus session', note, noteHtml }); logActivity('focus_session', `${Math.round(secs / 60)} min · ${st.label || 'untitled'}`); }
    focus.reset();
    app.toast(secs ? `Logged ${Math.round(secs / 60)} min. Take a short break before the next one.` : 'Session discarded');
  };
  return (
    <>
      {st.state === 'idle' ? (
        <button className="btn" onClick={() => setOpen(true)}><Timer size={15} /> <span className="hide-sm">Focus</span></button>
      ) : (
        <span className={`focus-pill ${st.state}`}>
          <Timer size={14} /><span className="num">{mmss(left)}</span>
          {st.state === 'running' && <button className="icon-btn xs" aria-label="Pause focus session" onClick={focus.pause}><Pause size={13} /></button>}
          {st.state === 'paused' && <button className="icon-btn xs" aria-label="Resume focus session" onClick={focus.resume}><Play size={13} /></button>}
          {st.state !== 'done' && <button className="icon-btn xs" aria-label="Finish focus session now" onClick={focus.finish}><Square size={12} /></button>}
        </span>
      )}
      {open && (
        <Modal title="Start a focus session" onClose={() => setOpen(false)}>
          <div className="chips" role="radiogroup" aria-label="Length">
            {[15, 25, 50].map((m) => <button key={m} role="radio" aria-checked={minutes === m} className={`chip ${minutes === m ? 'on' : ''}`} onClick={() => setMinutes(m)}>{m} min</button>)}
            <label className="row small">Custom <input id="focus-min" className="input short" type="number" min={1} max={240} value={minutes} onChange={(e) => setMinutes(Math.max(1, Number(e.target.value) || 1))} /> min</label>
          </div>
          <div className="field"><label htmlFor="focus-label">What will you work on?</label><input id="focus-label" className="input" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Interview guide for the capstone" /></div>
          <p className="muted small">The timer keeps running while you use the rest of the app or work elsewhere. At the end you confirm how much of it was real focus, and only that is logged.</p>
          <div className="modal-actions"><button className="btn" onClick={() => setOpen(false)}>Cancel</button><button className="btn primary" onClick={() => { focus.start(minutes, label.trim()); setOpen(false); }}><Play size={14} /> Start</button></div>
        </Modal>
      )}
      {st.state === 'done' && (
        <Modal title="Session finished" onClose={() => { /* must choose */ }}>
          <p>{st.label ? <><b>{st.label}</b> · </> : null}{mmss(Math.round(st.elapsed))} on the clock.</p>
          <div className="field"><label htmlFor="focus-log">Minutes of real focus to log (at most {Math.round(st.elapsed / 60)})</label><input id="focus-log" className="input short" type="number" min={0} max={Math.round(st.elapsed / 60)} value={logMin} onChange={(e) => setLogMin(Math.max(0, Math.min(Math.round(st.elapsed / 60), Number(e.target.value) || 0)))} /></div>
          <div className="field">
            <label htmlFor="focus-note">Session note (optional)</label>
            <RichTextEditor
              id="focus-note"
              variant="compact"
              toolbarDock="bottom"
              ariaLabel="Session note"
              minHeight="68px"
              initialHtml=""
              placeholder="What did you get done?"
              onChange={(nextHtml, nextText) => {
                setNoteHtml(nextHtml);
                setNote(nextText);
              }}
            />
          </div>
          <div className="modal-actions"><button className="btn" onClick={() => { focus.reset(); }}>Discard</button><button className="btn primary" onClick={log}>Log session</button></div>
        </Modal>
      )}
    </>
  );
}
