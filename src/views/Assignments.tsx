import { useRef, useState } from 'react';
import { Send, Sparkles } from 'lucide-react';
import { get, patch, Doc } from '../store';
import { aiMessage, useApp, useDebounced, useSample } from '../lib';
import { Records, Config } from '../records';
import { RUBRIC, currentCourse, dayKey, logActivity, scoreOf, stagesOf } from '../model';
import { RichTextEditor, type RichTextEditorHandle } from '../components/RichTextEditor';
import { RichContent } from '../components/RichContent';
import { toEditorHtml, type SaveStatus } from '../richText';

export const STATUSES = ['Not Started', 'In Progress', 'Submitted', 'Under Review', 'Revision Required', 'Completed'];
export const TYPES = ['Exercise', 'Case study', 'User research', 'Strategy document', 'PRD', 'Prototype', 'Analytics exercise', 'Product teardown'];
const stageNames = () => { const c = currentCourse(); return c ? stagesOf(c.id).map((s, i) => `${String(i).padStart(2, '0')} · ${s.title}`) : []; };

const cfg: Config = {
  coll: 'assignments', view: 'assignments', noun: 'assignment', heading: 'Assignments',
  intro: 'Practical work you submit, get feedback on, and revise. Each submitted version is kept so you can see how your thinking improved.',
  sections: [
    { key: 'description', label: 'Brief and instructions', type: 'area', rows: 4, placeholder: 'What you have to produce, and the constraints.' },
    { key: 'objectives', label: 'Learning objectives', type: 'area', rows: 2 },
    { key: 'format', label: 'Submission format', type: 'text', placeholder: 'e.g. One-page document, 5 interview notes, Figma link' },
  ],
  meta: [
    { key: 'status', label: 'Status', type: 'select', options: STATUSES },
    { key: 'type', label: 'Type', type: 'select', options: TYPES },
    { key: 'due', label: 'Due date', type: 'date' },
    { key: 'priority', label: 'Priority', type: 'select', options: ['Low', 'Medium', 'High'] },
    { key: 'estMin', label: 'Estimated minutes', type: 'number' },
    { key: 'stage', label: 'Related stage', type: 'select', options: stageNames },
    { key: 'competencies', label: 'Competencies this demonstrates', type: 'comps', hint: 'A completed assignment becomes evidence for these.' },
  ],
  defaults: () => ({ status: 'Not Started', type: 'Exercise', priority: 'Medium', estMin: 60, competencies: [], submissions: [], draft: '', draftHtml: '' }),
  filters: [
    { label: 'Open', test: (d) => d.status !== 'Completed' },
    { label: 'Needs revision', test: (d) => d.status === 'Revision Required' },
    { label: 'Completed', test: (d) => d.status === 'Completed' },
    { label: 'All', test: () => true },
  ],
  badge: (d) => d.status,
  summary: (d) => `${d.type || 'Exercise'}${d.due ? ` · due ${d.due}${d.due < dayKey() && d.status !== 'Completed' ? ' (overdue)' : ''}` : ''} · ${(d.submissions || []).length} version(s)`,
  bottom: (d) => <Work a={d} />,
};
export const Assignments = () => <Records cfg={cfg} />;

function Work({ a }: { a: Doc }) {
  const app = useApp();
  const subs: any[] = a.submissions || [];
  const [draft, setDraft] = useState(a.draft || '');
  const [draftHtml, setDraftHtml] = useState(() => toEditorHtml(a.draftHtml, a.draft));
  const [links, setLinks] = useState(a.draftLinks || '');
  const [cmp, setCmp] = useState<[number, number] | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>(a.draft ? 'saved' : 'idle');
  const draftRef = useRef<RichTextEditorHandle>(null);

  const live = () => get('assignments', a.id)!;

  const [saveDraftDebounced] = useDebounced((nextText: string, nextHtml: string, nextLinks: string) => {
    const cur = live();
    if (cur.draft !== nextText || cur.draftHtml !== nextHtml || cur.draftLinks !== nextLinks) {
      patch('assignments', a.id, {
        draft: nextText,
        draftHtml: nextHtml,
        draftLinks: nextLinks,
        ...(cur.status === 'Not Started' && nextText.trim() ? { status: 'In Progress' } : {}),
      });
    }
    setSaveStatus('saved');
  }, 550);

  const handleDraftChange = (nextHtml: string, nextText: string) => {
    setDraft(nextText);
    setDraftHtml(nextHtml);
    setSaveStatus('saving');
    saveDraftDebounced(nextText, nextHtml, links);
  };

  const saveLinks = () => {
    const cur = live();
    if (cur.draftLinks !== links) {
      patch('assignments', a.id, { draftLinks: links });
    }
  };

  const submit = () => {
    if (!draft.trim() && !links.trim()) return;
    const cur = live();
    patch('assignments', a.id, {
      submissions: [...(cur.submissions || []), { ts: Date.now(), content: draft, contentHtml: draftHtml, links }],
      status: 'Submitted',
      draft: '',
      draftHtml: '',
      draftLinks: '',
      updatedAt: Date.now(),
    });
    logActivity('assignment_submitted', a.title, a.id);
    setDraft('');
    setDraftHtml('');
    setLinks('');
    setSaveStatus('idle');
    draftRef.current?.setHtml('', true);
    app.toast(`Version ${subs.length + 1} submitted`);
  };

  const startRevision = () => {
    const last = subs[subs.length - 1];
    const nextHtml = toEditorHtml(last.contentHtml, last.content);
    setDraft(last.content || '');
    setDraftHtml(nextHtml);
    setLinks(last.links || '');
    setSaveStatus('saved');
    draftRef.current?.setHtml(nextHtml, true);
    patch('assignments', a.id, {
      status: 'In Progress',
      draft: last.content || '',
      draftHtml: nextHtml,
      draftLinks: last.links || '',
    });
  };

  return (
    <div className="work">
      <h2 className="panel-title">Your work</h2>
      {a.status !== 'Completed' && (
        <div className="field">
          <label htmlFor="as-draft">{subs.length ? `Draft of version ${subs.length + 1}` : 'Draft'}</label>
          <RichTextEditor
            ref={draftRef}
            id="as-draft"
            variant="full"
            bordered
            ariaLabel={subs.length ? `Draft of version ${subs.length + 1}` : 'Assignment draft'}
            minHeight="180px"
            initialHtml={draftHtml}
            saveStatus={saveStatus}
            onChange={handleDraftChange}
            placeholder="Write your submission here, or paste it from another document…"
          />
          <label htmlFor="as-links">Links to files, decks or prototypes, one per line</label>
          <textarea id="as-links" className="input auto" rows={2} value={links} onChange={(e) => setLinks(e.target.value)} onBlur={saveLinks} placeholder="https://…" />
          <div className="row wrap">
            <button className="btn primary" disabled={!draft.trim() && !links.trim()} onClick={submit}><Send size={15} /> Submit version {subs.length + 1}</button>
            {subs.length > 0 && !draft.trim() && <button className="btn" onClick={startRevision}>Start a revision from version {subs.length}</button>}
          </div>
        </div>
      )}
      {subs.length >= 2 && (
        <div className="row wrap small">
          <span className="muted">Compare</span>
          <select id="cmp-a" className="input select auto-w" aria-label="First version" value={cmp?.[0] ?? 0} onChange={(e) => setCmp([Number(e.target.value), cmp?.[1] ?? subs.length - 1])}>{subs.map((_, i) => <option key={i} value={i}>Version {i + 1}</option>)}</select>
          <span className="muted">with</span>
          <select id="cmp-b" className="input select auto-w" aria-label="Second version" value={cmp?.[1] ?? subs.length - 1} onChange={(e) => setCmp([cmp?.[0] ?? 0, Number(e.target.value)])}>{subs.map((_, i) => <option key={i} value={i}>Version {i + 1}</option>)}</select>
          <button className="btn sm" onClick={() => setCmp(cmp ? null : [0, subs.length - 1])}>{cmp ? 'Hide comparison' : 'Show side by side'}</button>
        </div>
      )}
      {cmp && (
        <div className="compare">
          {cmp.map((i, k) => (
            <div key={k} className="card flat">
              <div className="row between"><b>Version {i + 1}</b><span className="muted small">{new Date(subs[i].ts).toLocaleDateString()} · score {scoreOf(subs[i].feedback?.scores) ?? '—'}</span></div>
              <RichContent html={subs[i].contentHtml} fallback={subs[i].content} className="prose sm" />
            </div>
          ))}
        </div>
      )}
      {[...subs].map((s, i) => ({ s, i })).reverse().map(({ s, i }) => <Version key={i} a={a} s={s} i={i} latest={i === subs.length - 1} />)}
      {!subs.length && <p className="muted small">Nothing submitted yet. Submitting counts toward your streak for the day.</p>}
    </div>
  );
}

function Version({ a, s, i, latest }: { a: Doc; s: any; i: number; latest: boolean }) {
  const app = useApp();
  const sample = useSample();
  const [open, setOpen] = useState(latest);
  const [fb, setFb] = useState<any>(s.feedback || { scores: {}, strengths: '', weaknesses: '', missing: '', mentor: '', revision: '', result: '' });
  const [fbRev, setFbRev] = useState(0);
  const [busy, setBusy] = useState(false);
  const score = scoreOf(fb.scores);
  const save = (result?: string) => {
    const cur = get('assignments', a.id)!;
    const next = { ...fb, result: result ?? fb.result, savedAt: Date.now() };
    const submissions = cur.submissions.map((x: any, k: number) => (k === i ? { ...x, feedback: next } : x));
    patch('assignments', a.id, { submissions, updatedAt: Date.now(), ...(result === 'Completed' ? { status: 'Completed', completedAt: Date.now() } : result === 'Revision Required' ? { status: 'Revision Required' } : {}) });
    setFb(next);
    app.toast(result ? `Marked ${result.toLowerCase()}` : 'Feedback saved');
  };
  const askAI = async () => {
    setBusy(true);
    try {
      const r = await sample.json(
        `You are a demanding but fair senior Product Manager reviewing a trainee's assignment. Judge it at the level expected of a PM intern, not a senior PM. Be specific and do not flatter.\n\n` +
        `ASSIGNMENT: ${a.title}\nTYPE: ${a.type}\nBRIEF: ${a.description || '(none given)'}\nOBJECTIVES: ${a.objectives || '(none given)'}\n\nSUBMISSION:\n${(s.content || '').slice(0, 20000)}\n\n` +
        `Reply with only a JSON object: {"scores": {${RUBRIC.map(([k]) => `"${k}": 1-5`).join(', ')}}, "strengths": string, "weaknesses": string, "missing": string, "mentor": string (overall feedback, 3-5 sentences), "revision": string (concrete revision instructions)}. ` +
        `Score meanings: ${RUBRIC.map(([k, l]) => `${k} = ${l}`).join('; ')}. Use 0 for a criterion the assignment does not test.`,
        { cache: false },
      );
      const htmlFields = Object.fromEntries(
        (['strengths', 'weaknesses', 'missing', 'mentor', 'revision'] as const).map((k) => [`${k}Html`, toEditorHtml(undefined, r?.[k])]),
      );
      setFb({ ...fb, ...r, ...htmlFields, scores: Object.fromEntries(RUBRIC.map(([k]) => [k, Math.max(0, Math.min(5, Math.round(Number(r?.scores?.[k]) || 0)))])), source: 'Claude' });
      setFbRev((n) => n + 1);
      app.toast('Draft feedback from Claude. Read it, adjust it, then save.');
    } catch (e) { const m = aiMessage(e); if (m) app.toast(m); }
    setBusy(false);
  };
  return (
    <div className="card flat version">
      <button className="row between version-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <b>Version {i + 1}</b>
        <span className="muted small">{new Date(s.ts).toLocaleString()} · {score !== null ? `score ${score}/100` : 'not assessed'}{fb.result ? ` · ${fb.result}` : ''}</span>
      </button>
      {open && (
        <>
          {s.content || s.contentHtml ? <RichContent html={s.contentHtml} fallback={s.content} className="prose sm" /> : <p className="muted small">No written content.</p>}
          {(s.links || '').split('\n').filter((l: string) => /^https?:\/\//i.test(l.trim())).map((l: string) => <a key={l} className="link small" href={l.trim()} target="_blank" rel="noopener noreferrer">{l.trim()}</a>)}
          <div className="feedback">
            <div className="row between wrap">
              <h3 className="panel-sub">Feedback and assessment{fb.source ? ` · drafted by ${fb.source}` : ''}</h3>
              {sample && <button className="btn sm" disabled={busy} onClick={askAI}><Sparkles size={14} /> {busy ? 'Reviewing…' : 'Ask Claude to review'}</button>}
            </div>
            <div className="rubric">
              {RUBRIC.map(([k, label]) => (
                <div key={k} className="rubric-row">
                  <span>{label}</span>
                  <div className="rating" role="radiogroup" aria-label={label}>
                    {[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" role="radio" aria-checked={fb.scores[k] === n} className={`rate ${fb.scores[k] >= n ? 'on' : ''}`} onClick={() => setFb({ ...fb, scores: { ...fb.scores, [k]: fb.scores[k] === n ? 0 : n } })}>{n}</button>)}
                  </div>
                </div>
              ))}
              <div className="rubric-row total"><span>Overall</span><b className="num">{score !== null ? `${score} / 100` : '—'}</b></div>
            </div>
            {([['strengths', 'Strengths'], ['weaknesses', 'Weaknesses'], ['missing', 'Missing information'], ['mentor', 'Mentor feedback'], ['revision', 'Revision instructions']] as const).map(([k, label]) => (
              <div className="field" key={`${k}-${fbRev}`}>
                <label htmlFor={`fb-${i}-${k}`}>{label}</label>
                <RichTextEditor
                  id={`fb-${i}-${k}`}
                  variant="compact"
                  toolbarDock="bottom"
                  ariaLabel={label}
                  minHeight="72px"
                  initialHtml={toEditorHtml(fb[`${k}Html`], fb[k])}
                  placeholder={k === 'mentor' ? 'Paste your mentor’s feedback here…' : `Add ${label.toLowerCase()}…`}
                  onChange={(html, text) => setFb((prev: any) => ({ ...prev, [k]: text, [`${k}Html`]: html }))}
                />
              </div>
            ))}
            <div className="row wrap">
              <button className="btn" onClick={() => save()}>Save feedback</button>
              {latest && <button className="btn" onClick={() => save('Revision Required')}>Revision required</button>}
              {latest && <button className="btn primary" onClick={() => save('Completed')}>Accept and complete</button>}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
