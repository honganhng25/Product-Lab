import { useEffect, useMemo, useState } from 'react';
import { Check, Layers, RotateCcw, Sparkles } from 'lucide-react';
import { all, get, patch, Doc } from '../store';
import { Markdown, aiMessage, useApp, useSample } from '../lib';
import { Records, Config, Tabs } from '../records';
import { currentCourse, flatLessons, isDone, locate } from '../model';
import { RATINGS, addCard, dueCards, hardest, interval, isNew, overdueCards, preview, rate, retention } from '../srs';
import { explainScore } from '../insight';
import { RichContent } from '../components/RichContent';
import { htmlToDisplaySnippet } from '../richText';

const TABS: [string, string][] = [['review', 'Review'], ['cards', 'Flashcards'], ['explain', 'Explain it back']];

export function Revision() {
  const app = useApp();
  const tab = ['cards', 'explain'].includes(app.route.tab || '') ? app.route.tab! : 'review';
  const tabs = <Tabs view="revision" tabs={TABS} current={tab} />;
  if (tab === 'cards') return <Records cfg={cardCfg} tabs={<>{tabs}<Generate /></>} />;
  if (tab === 'explain') return <Records cfg={explainCfg} tabs={tabs} />;
  return <Review tabs={tabs} />;
}

// ---------- review session ----------
function Review({ tabs }: { tabs: any }) {
  const app = useApp();
  const cards = all('cards');
  const [queue, setQueue] = useState<string[] | null>(null);
  const [shown, setShown] = useState(false);
  const [done, setDone] = useState(0);
  const now = Date.now();
  const due = dueCards(now);
  const ret = retention();
  const upcoming = cards.filter((c) => c.fsrs && c.fsrs.due > now && c.fsrs.due < now + 7 * 86400000).length;
  const card = queue ? get('cards', queue[0]) : undefined;

  useEffect(() => {
    if (!queue) return;
    const k = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === 'TEXTAREA' || (e.target as HTMLElement).tagName === 'INPUT') return;
      if (!shown && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); setShown(true); }
      else if (shown && ['1', '2', '3', '4'].includes(e.key)) answer(Number(e.key));
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });
  const answer = (rating: number) => {
    if (!card || !queue) return;
    rate(card, rating as any);
    const after = get('cards', card.id)!;
    // A card scheduled within ten minutes comes back at the end of this session.
    const rest = queue.slice(1);
    setQueue(after.fsrs.due - Date.now() < 10 * 60000 ? [...rest, card.id] : rest);
    setShown(false); setDone((d) => d + 1);
  };

  if (queue && card) {
    const opts = preview(card);
    const lesson = card.lessonId ? locate(card.lessonId) : undefined;
    return (
      <div className="page narrow review">
        <div className="row between">
          <button className="link" onClick={() => setQueue(null)}>End session</button>
          <span className="tag num">{queue.length} left · {done} reviewed</span>
        </div>
        <div className={`flash ${shown ? 'back' : ''}`} onClick={() => !shown && setShown(true)} role="button" tabIndex={0} aria-label={shown ? 'Answer' : 'Question. Press space to show the answer'}>
          <p className="eyebrow">{shown ? 'Answer' : 'Question'}{lesson ? ` · ${lesson.lesson.title}` : ''}</p>
          <Markdown src={card.front} className="prose flash-front" />
          {shown && <><hr /><RichContent html={card.backHtml} fallbackText={card.back || '_No answer written._'} className="prose" /></>}
        </div>
        {shown ? (
          <div className="rate-row">
            {opts.map((o, i) => (
              <button key={o.label} className={`btn rate-btn r${i + 1}`} onClick={() => answer(o.rating)}>
                <span>{o.label}</span><span className="small num">{o.in}</span>
              </button>
            ))}
          </div>
        ) : <button className="btn primary lg" onClick={() => setShown(true)}>Show answer</button>}
        <p className="muted small">Space shows the answer. Keys 1 to 4 rate it. The time under each button is when the card returns.</p>
      </div>
    );
  }

  return (
    <div className="page">
      <header className="page-head"><div>
        <p className="eyebrow">Revision Center</p>
        <h1 className="serif">{queue ? 'Session complete' : due.length ? `${due.length} card${due.length === 1 ? '' : 's'} to review` : 'Nothing due right now'}</h1>
        <p className="muted measure">{queue ? `You reviewed ${done} card${done === 1 ? '' : 's'}.` : 'Cards come back just before you would forget them. The schedule uses the FSRS algorithm and adapts to how you rate each card.'}</p>
      </div><div className="head-actions">{tabs}</div></header>
      <div className="row wrap">
        <button className="btn primary lg" disabled={!due.length} onClick={() => { setQueue(due.map((c) => c.id)); setDone(0); setShown(false); }}><Layers size={16} /> {queue ? 'Review again' : 'Start review'}</button>
        <button className="btn" onClick={() => app.go({ view: 'revision', tab: 'cards' })}>Manage flashcards</button>
      </div>
      <div className="tiles">
        <Tile label="Due now" value={due.length} />
        <Tile label="Overdue by a day or more" value={overdueCards(now).length} />
        <Tile label="New, never reviewed" value={cards.filter(isNew).length} />
        <Tile label="Due in the next 7 days" value={upcoming} />
        <Tile label="Total cards" value={cards.length} />
        <Tile label="Retention" value={ret.rate === null ? '—' : `${ret.rate}%`} hint={ret.total ? `${ret.total} reviews on ${ret.days} day(s)` : 'No reviews yet'} />
      </div>
      <section className="card">
        <p className="eyebrow">Most difficult cards</p>
        {hardest().length ? (
          <ul className="list">{hardest().map((c) => (
            <li key={c.id}><button className="list-row" onClick={() => app.go({ view: 'revision', tab: 'cards', id: c.id })}><span className="grow row-title">{c.front}</span><span className="muted small num">forgotten {c.fsrs.lapses}×</span></button></li>
          ))}</ul>
        ) : <div className="empty small">Cards you rate “Again” after learning them will be listed here.</div>}
      </section>
      {!cards.length && <div className="card empty"><p>No flashcards yet. Create them by hand, from a selection in a lesson, or generate them from a lesson or note.</p><button className="btn primary" onClick={() => app.go({ view: 'revision', tab: 'cards' })}>Create flashcards</button></div>}
    </div>
  );
}
export const Tile = ({ label, value, hint }: { label: string; value: any; hint?: string }) => (
  <div className="tile"><span className="tile-label">{label}</span><span className="tile-value num">{value}</span>{hint && <span className="muted small">{hint}</span>}</div>
);

// ---------- flashcards ----------
const cardCfg: Config = {
  coll: 'cards', view: 'revision', tab: 'cards', noun: 'flashcard', heading: 'Flashcards', titleKey: 'front', titleLabel: 'Question or concept',
  intro: 'Write questions that make you apply an idea, not recite it. “When would RICE mislead you?” beats “What does RICE stand for?”',
  sections: [{ key: 'back', label: 'Answer or explanation', type: 'area', rows: 5, richMode: 'compact', placeholder: 'Put the answer in your own words.' }],
  meta: [{ key: 'tags', label: 'Tags', type: 'tags' }],
  defaults: () => ({ back: '', tags: [] }),
  filters: [{ label: 'All', test: () => true }, { label: 'Due', test: (c) => !c.fsrs || c.fsrs.due <= Date.now() }, { label: 'New', test: isNew }],
  badge: (c) => (isNew(c) ? 'New' : c.fsrs.due <= Date.now() ? 'Due' : `in ${interval(c.fsrs.due - Date.now())}`),
  summary: (c) => htmlToDisplaySnippet(c.back || '', 100),
  bottom: (c) => <CardState c={c} />,
};
function CardState({ c }: { c: Doc }) {
  const app = useApp();
  const lesson = c.lessonId ? locate(c.lessonId) : undefined;
  return (
    <div className="card flat">
      <p className="eyebrow">Schedule</p>
      {isNew(c) ? <p className="muted">Not reviewed yet. It will appear in your next review.</p> : (
        <dl className="stats inline wrap">
          <div><dt>Next review</dt><dd className="num sm">{new Date(c.fsrs.due).toLocaleDateString()}</dd></div>
          <div><dt>Reviews</dt><dd className="num sm">{c.fsrs.reps}</dd></div>
          <div><dt>Forgotten</dt><dd className="num sm">{c.fsrs.lapses}×</dd></div>
          <div><dt>Memory stability</dt><dd className="num sm">{c.fsrs.stability.toFixed(1)} days</dd></div>
        </dl>
      )}
      <div className="row wrap">
        {lesson && <button className="link" onClick={() => app.go({ view: 'lesson', lessonId: lesson.lesson.id })}>From lesson: {lesson.lesson.title}</button>}
        {!isNew(c) && <button className="btn sm" onClick={() => app.confirm({ title: 'Reset this card’s schedule?', body: 'It becomes a new card and its review history is cleared.', action: 'Reset schedule', onYes: () => patch('cards', c.id, { fsrs: null }) })}><RotateCcw size={14} /> Reset schedule</button>}
      </div>
    </div>
  );
}
function Generate() {
  const app = useApp();
  const sample = useSample();
  const [src, setSrc] = useState('');
  const [busy, setBusy] = useState(false);
  const course = currentCourse();
  const lessons = useMemo(() => (course ? flatLessons(course.id).filter((f) => f.lesson.content) : []), [course?.id]);
  const notes = all('notes').filter((n) => (n.body || '').length > 80);
  if (!sample) return null;
  const run = async () => {
    const [kind, id] = src.split(':');
    const doc = kind === 'l' ? get('lessons', id) : get('notes', id);
    if (!doc) return;
    setBusy(true);
    try {
      const out: any = await sample.json(
        `Write 6 flashcards for a Product Management trainee from the material below. Each question must test understanding or application through a short scenario or a "why/when" question, never a bare definition. Answers: 1-3 sentences.\n\n` +
        `Reply with only a JSON array of {"front": string, "back": string}.\n\nMATERIAL: ${doc.title}\n${(doc.content || doc.body || '').slice(0, 16000)}`,
        { cache: false },
      );
      const list = (Array.isArray(out) ? out : []).filter((c) => c?.front && c?.back).slice(0, 10);
      list.forEach((c) => addCard({ front: String(c.front), back: String(c.back), tags: ['generated'], ...(kind === 'l' ? { lessonId: id } : { noteId: id }) }));
      app.toast(list.length ? `${list.length} cards added. Edit any that aren’t in your own words.` : 'No cards came back. Try again.');
    } catch (e) { const m = aiMessage(e); if (m) app.toast(m); }
    setBusy(false);
  };
  return (
    <div className="gen">
      <p className="eyebrow">Generate cards with Claude</p>
      <div className="row wrap">
        <select id="gen-src" className="input select grow" aria-label="Source material" value={src} onChange={(e) => setSrc(e.target.value)}>
          <option value="">Choose a lesson or note…</option>
          <optgroup label="Lessons">{lessons.map((f) => <option key={f.lesson.id} value={`l:${f.lesson.id}`}>{f.lesson.title}</option>)}</optgroup>
          <optgroup label="Notes">{notes.map((n) => <option key={n.id} value={`n:${n.id}`}>{n.title}</option>)}</optgroup>
        </select>
        <button className="btn" disabled={!src || busy} onClick={run}><Sparkles size={14} /> {busy ? 'Writing cards…' : 'Generate 6 cards'}</button>
      </div>
    </div>
  );
}

// ---------- explain it back ----------
const lessonTitles = () => { const c = currentCourse(); return c ? flatLessons(c.id).filter((f) => isDone(f.lesson.id)).map((f) => f.lesson.title) : []; };
const explainCfg: Config = {
  coll: 'explains', view: 'revision', tab: 'explain', noun: 'explanation', heading: 'Explain it back', titleLabel: 'Concept to explain',
  intro: 'Pick a concept and explain it in your own words, as if to a teammate who has never heard of it. Then rate it honestly, or ask Claude to assess it. If you can’t explain it, you don’t know it yet.',
  sections: [
    { key: 'text', label: 'Your explanation, without looking at your notes', type: 'area', richMode: 'full', placeholder: 'What is it? Why does it exist? When would a PM use it, and when would it mislead them? Give one real example.' },
  ],
  meta: [
    { key: 'accuracy', label: 'Conceptual accuracy', type: 'rating' },
    { key: 'clarity', label: 'Clarity', type: 'rating' },
    { key: 'completeness', label: 'Completeness', type: 'rating' },
    { key: 'practical', label: 'Practical understanding', type: 'rating', hint: '1 = could not do it, 5 = could teach it.' },
    { key: 'competencies', label: 'Competencies', type: 'comps' },
  ],
  defaults: () => ({ text: '', competencies: [] }),
  badge: (e) => (explainScore(e) !== null ? `${explainScore(e)}/100` : 'Not rated'),
  summary: (e) => htmlToDisplaySnippet(e.text || '', 100),
  top: (e) => <PickConcept e={e} />,
  bottom: (e) => <Assess e={e} />,
};
function PickConcept({ e }: { e: Doc }) {
  const titles = lessonTitles();
  if (!titles.length || (e.text || '').trim()) return null;
  return (
    <div className="row wrap small"><span className="muted">Or pick a completed lesson:</span>
      {titles.slice(-6).map((t) => <button key={t} className="chip sm" onClick={() => { const f = flatLessons(currentCourse()!.id).find((x) => x.lesson.title === t)!; patch('explains', e.id, { title: t, lessonId: f.lesson.id, updatedAt: Date.now() }); }}>{t}</button>)}
    </div>
  );
}
function Assess({ e }: { e: Doc }) {
  const app = useApp();
  const sample = useSample();
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      const lesson = e.lessonId ? get('lessons', e.lessonId) : undefined;
      const r: any = await sample.json(
        `A Product Management trainee is explaining a concept back from memory. Assess the explanation strictly and specifically.\n\nCONCEPT: ${e.title}\n${lesson?.content ? `REFERENCE LESSON:\n${lesson.content.slice(0, 8000)}\n\n` : ''}EXPLANATION:\n${(e.text || '').slice(0, 8000)}\n\n` +
        `Reply with only JSON: {"accuracy": 1-5, "clarity": 1-5, "completeness": 1-5, "practical": 1-5, "feedback": string (what is right, what is wrong or missing, and one question that would test whether they can apply it)}.`,
        { cache: false },
      );
      const n = (k: string) => Math.max(1, Math.min(5, Math.round(Number(r?.[k]) || 1)));
      patch('explains', e.id, { accuracy: n('accuracy'), clarity: n('clarity'), completeness: n('completeness'), practical: n('practical'), feedback: String(r?.feedback || ''), assessedBy: 'Claude', updatedAt: Date.now() });
    } catch (err) { const m = aiMessage(err); if (m) app.toast(m); }
    setBusy(false);
  };
  return (
    <div className="card flat">
      <div className="row between wrap">
        <p className="eyebrow">Assessment{e.assessedBy ? ` · by ${e.assessedBy}` : ''}</p>
        {sample && <button className="btn sm" disabled={busy || !(e.text || '').trim()} onClick={run}><Sparkles size={14} /> {busy ? 'Assessing…' : 'Ask Claude to assess'}</button>}
      </div>
      {explainScore(e) !== null ? <p><Check size={14} /> Overall <b className="num">{explainScore(e)}/100</b> from the four ratings on the right.</p> : <p className="muted small">Rate the four criteria on the right when you’ve finished writing.</p>}
      {e.feedback && <Markdown src={e.feedback} className="prose sm" />}
    </div>
  );
}
