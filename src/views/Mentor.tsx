import { useEffect, useRef, useState } from 'react';
import { Send, Square, Trash2 } from 'lucide-react';
import { all, get, put } from '../store';
import { Markdown, aiMessage, useApp, useSample } from '../lib';
import { resumeTarget, settings } from '../model';
import { competencies, gaps, LEVELS } from '../insight';
import { RichTextEditor, type RichTextEditorHandle } from '../components/RichTextEditor';
import { RichContent } from '../components/RichContent';

const MODES: Record<string, { label: string; blurb: string; rule: string; starter: string }> = {
  teacher: { label: 'Teacher', blurb: 'Explains a concept step by step.', starter: 'Teach me my current lesson, one step at a time.',
    rule: 'Mode TEACHER. Explain step by step in plain language, define each term the first time, give one real example and one from media, education or consumer apps, then ask ONE check question and stop. Do not move on until the learner answers.' },
  mentor: { label: 'Mentor', blurb: 'Challenges your reasoning with questions.', starter: 'Here is an idea I have. Challenge it.',
    rule: 'Mode MENTOR. Use Socratic questions. Challenge assumptions, ask for the evidence, and point out when the learner jumps to a solution before the problem is validated. Never hand over the answer; give progressive hints. Ask one question at a time.' },
  reviewer: { label: 'Reviewer', blurb: 'Critiques work against the PM rubric.', starter: 'Review the work I paste next against the rubric.',
    rule: 'Mode REVIEWER. Evaluate pasted work as a demanding senior PM would judge an intern. Use the eight criteria: problem understanding, user empathy, analytical thinking, business understanding, product judgment, execution, communication, data literacy. Score each 1-5 with a quoted line as evidence, then strengths, weaknesses, what is missing, and concrete revision instructions. No flattery.' },
  examiner: { label: 'Examiner', blurb: 'Tests you with realistic scenarios.', starter: 'Test me on what I have studied so far.',
    rule: 'Mode EXAMINER. Test understanding with realistic product scenarios that require applying concepts, not reciting them. Ask ONE question, wait for the answer, then say what was right, what was wrong and why, and ask the next. After five questions give a short summary of strong and weak areas.' },
};

function contextBlock() {
  const r = resumeTarget();
  const s = settings();
  const g = gaps().slice(0, 6).map((x) => `- ${x.kind}: ${x.title} (${x.detail})`).join('\n');
  const comps = competencies().map((c) => `${c.name}: ${LEVELS[c.level]}`).join('; ');
  const notes = all('notes').filter((n) => !n.demo).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 4).map((n) => `### ${n.title}\n${(n.body || '').slice(0, 700)}`).join('\n\n');
  return [
    r ? `CURRENT POSITION: Stage ${r.stage.order} "${r.stage.title}", module "${r.module.title}", lesson "${r.lesson.title}".` : '',
    r?.lesson.content ? `CURRENT LESSON TEXT:\n${r.lesson.content.slice(0, 5000)}` : '',
    r && r.stage.objectives?.length ? `STAGE OBJECTIVES: ${r.stage.objectives.join('; ')}` : '',
    `COMPETENCY LEVELS FROM RECORDED EVIDENCE: ${comps}`,
    g ? `RECORDED KNOWLEDGE GAPS:\n${g}` : 'RECORDED KNOWLEDGE GAPS: none recorded yet.',
    notes ? `THE LEARNER'S RECENT NOTES:\n${notes}` : '',
    s.name ? `Learner's name: ${s.name}.` : '',
  ].filter(Boolean).join('\n\n');
}
const BASE = 'You are a senior Product Manager mentoring one learner inside their private study app. The learner is an undergraduate in Multimedia Communication (strengths: communication, creative production, visual design, project coordination) with no engineering background, preparing for PM internships. Teach in English; add a short Vietnamese explanation only for a hard term. Be rigorous and direct, never flattering. Do not invent company facts, statistics or sources; say when an example is hypothetical. Only refer to the learner\'s progress or gaps if they appear in the data below. Keep replies under 250 words unless asked for more.';

export function Mentor() {
  const app = useApp();
  const sample = useSample();
  const [mode, setMode] = useState(MODES[app.route.tab || ''] ? app.route.tab! : 'teacher');
  const [share, setShare] = useState(true);
  const [input, setInput] = useState('');
  const [inputHtml, setInputHtml] = useState('');
  const [live, setLive] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const ctl = useRef<AbortController | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const composerRef = useRef<RichTextEditorHandle>(null);
  const turns: { role: 'user' | 'assistant'; content: string; contentHtml?: string }[] = get('chats', mode)?.turns || [];
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [turns.length, live, mode]);
  useEffect(() => () => ctl.current?.abort(), []);

  const send = async (text: string, html?: string) => {
    const t = text.trim();
    if (!t || live !== null || !sample) return;
    const next = [...turns, { role: 'user' as const, content: t, contentHtml: html }].slice(-40);
    put('chats', { id: mode, turns: next });
    setInput('');
    setInputHtml('');
    composerRef.current?.setHtml('', true);
    setErr(''); setLive('');
    ctl.current = new AbortController();
    const rules = `${BASE}\n\n${MODES[mode].rule}${share ? `\n\n--- DATA FROM THE LEARNER'S APP ---\n${contextBlock()}` : ''}`;
    try {
      const { text: answer } = await sample([{ role: 'user', content: rules }, ...next.slice(-16).map(({ role, content }) => ({ role, content }))], { cache: false, signal: ctl.current.signal, onText: ({ text }: any) => setLive(text) });
      put('chats', { id: mode, turns: [...next, { role: 'assistant', content: answer }].slice(-40) });
    } catch (e: any) {
      if (e?.text) put('chats', { id: mode, turns: [...next, { role: 'assistant', content: e.text + '\n\n_(interrupted)_' }].slice(-40) });
      setErr(aiMessage(e));
    }
    setLive(null);
  };

  return (
    <div className="mentor">
      <header className="mentor-head">
        <div><p className="eyebrow">AI Mentor</p><h1 className="serif h2">Ask, be challenged, be tested</h1></div>
        <div className="seg wrap" role="tablist">{Object.entries(MODES).map(([k, m]) => <button key={k} role="tab" aria-selected={mode === k} className={mode === k ? 'on' : ''} title={m.blurb} onClick={() => setMode(k)}>{m.label}</button>)}</div>
      </header>
      <div className="mentor-body">
        {sample === null ? (
          <div className="card empty"><p><b>The AI mentor isn’t connected in this view.</b></p><p className="muted measure">It runs on Claude through your own Claude account and only works when Product Lab is opened as your artifact on claude.ai. Everything else in the app works without it.</p></div>
        ) : (
          <>
            <p className="muted small">{MODES[mode].blurb} Answers come from Claude on your account and count toward your usage. The first message asks for your permission. The last 40 messages of each mode are saved.</p>
            {!turns.length && <button className="chip" onClick={() => send(MODES[mode].starter)} disabled={!sample}>{MODES[mode].starter}</button>}
            {turns.map((t, i) => (
              <div key={i} className={`msg ${t.role}`}>
                <span className="eyebrow">{t.role === 'user' ? 'You' : MODES[mode].label}</span>
                {t.role === 'user'
                  ? <RichContent html={t.contentHtml} fallback={t.content} className="prose sm" />
                  : <Markdown src={t.content} className="prose sm" />}
              </div>
            ))}
            {live !== null && <div className="msg assistant"><span className="eyebrow">{MODES[mode].label}</span>{live ? <Markdown src={live} className="prose sm" /> : <p className="muted">Thinking…</p>}</div>}
            {err && <p className="err small" role="alert">{err}</p>}
          </>
        )}
        <div ref={end} />
      </div>
      {sample !== null && (
        <footer className="mentor-foot">
          <RichTextEditor
            ref={composerRef}
            id="mentor-input"
            variant="compact"
            toolbarDock="bottom"
            ariaLabel={`Message the ${MODES[mode].label.toLowerCase()}`}
            minHeight="68px"
            initialHtml=""
            placeholder={sample === undefined ? 'Connecting to Claude…' : `Message the ${MODES[mode].label.toLowerCase()}. Ctrl/⌘ + Enter sends.`}
            onChange={(nextHtml, nextText) => {
              setInputHtml(nextHtml);
              setInput(nextText);
            }}
            onSubmitShortcut={() => send(input, inputHtml)}
          />
          <div className="row wrap between">
            <label className="check small"><input id="mentor-share" type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} /> Share my current lesson, recent notes, competency levels and recorded gaps</label>
            <div className="row">
              {turns.length > 0 && <button className="btn sm ghost" onClick={() => app.confirm({ title: `Clear the ${MODES[mode].label} conversation?`, action: 'Clear', danger: true, onYes: () => put('chats', { id: mode, turns: [] }) })}><Trash2 size={14} /> Clear</button>}
              {live !== null ? <button className="btn" onClick={() => ctl.current?.abort()}><Square size={13} /> Stop</button> : <button className="btn primary" disabled={!input.trim() || !sample} onClick={() => send(input, inputHtml)}><Send size={14} /> Send</button>}
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}
