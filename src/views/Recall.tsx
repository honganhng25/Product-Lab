// First guess, then and now.
//
// Each lesson ends with "Check yourself" questions. Here the learner answers them three times:
// as a guess before reading, from memory after reading, and once more a week later. Trying
// before being taught and recalling after a delay are two of the best-supported ways to make
// learning last, and the three answers side by side show the change in the learner's own words.
// Nothing is graded by a machine: the lesson and its sources are the answer key.
import { useState } from 'react';
import { ArrowRight, Lightbulb, History } from 'lucide-react';
import { all, get, put, Doc } from '../store';
import { useApp } from '../lib';
import { dayKey, isDone, locate, logOncePerDay } from '../model';

export const LATER_DAYS = 7;
const DAY = 86400000;

export type Item = { q: string; before?: string; beforeAt?: number; after?: string; afterAt?: number; later?: string; laterAt?: number };

const plain = (s: string) => s.replace(/\*\*|__|`/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\s+/g, ' ').trim();

/** The questions under a lesson's "Check yourself" heading. */
export function checkQuestions(content: string | undefined): string[] {
  const out: string[] = [];
  let on = false;
  for (const line of (content || '').split('\n')) {
    if (/^##\s+check yourself\s*$/i.test(line)) { on = true; continue; }
    if (on && /^##\s/.test(line)) break;
    if (!on) continue;
    const m = line.match(/^\s*(?:\d+[.)]|[-*])\s+(.*)/);
    if (m) out.push(m[1]);
    else if (line.trim() && out.length) out[out.length - 1] += ' ' + line.trim();
  }
  return out.map(plain).filter(Boolean);
}

const attempt = (lessonId: string): Doc | undefined => get('attempts', lessonId);
/** Saved answers for a lesson, lined up with its current questions. */
export function itemsFor(lesson: Doc): Item[] {
  const saved: Item[] = attempt(lesson.id)?.items || [];
  return checkQuestions(lesson.content).map((q) => saved.find((i) => i.q === q) || { q });
}
function save(lesson: Doc, items: Item[], extra: Record<string, any> = {}) {
  // Answers to questions the lesson no longer asks are kept, not thrown away.
  const kept = (attempt(lesson.id)?.items || []).filter((i: Item) => !items.some((n) => n.q === i.q) && (i.before || i.after || i.later));
  put('attempts', { ...(attempt(lesson.id) || {}), id: lesson.id, lessonId: lesson.id, ...extra, items: [...items, ...kept], updatedAt: Date.now() });
}

export const answeredAfter = (lesson: Doc) => itemsFor(lesson).filter((i) => i.after).length;

/** Every answered question across lessons, newest first. */
export function allPairs(): { lesson: Doc; item: Item }[] {
  const out: { lesson: Doc; item: Item }[] = [];
  for (const a of all('attempts')) {
    const lesson = get('lessons', a.lessonId);
    if (!lesson) continue;
    for (const item of (a.items || []) as Item[]) if (item.after) out.push({ lesson, item });
  }
  return out.sort((x, y) => (y.item.afterAt || 0) - (x.item.afterAt || 0));
}
/** Questions answered at least a week ago that have not had their later answer yet. */
export const dueLater = () => allPairs().filter((p) => !p.item.later && Date.now() - (p.item.afterAt || 0) >= LATER_DAYS * DAY).reverse();

function saveLater(lesson: Doc, q: string, text: string) {
  const items = ((attempt(lesson.id)?.items || []) as Item[]).map((i) => (i.q === q ? { ...i, later: text.trim(), laterAt: Date.now() } : i));
  put('attempts', { ...attempt(lesson.id)!, items, updatedAt: Date.now() });
  logOncePerDay('recall_answered', lesson.title, lesson.id);
}

const when = (ts?: number) => (ts ? new Date(ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : '');

// ---------- before the lesson ----------
export function FirstGuess({ lesson }: { lesson: Doc }) {
  const items = itemsFor(lesson);
  const a = attempt(lesson.id);
  const [draft, setDraft] = useState<string[]>(() => items.map(() => ''));
  if (!items.length || isDone(lesson.id) || a?.skipped || items.some((i) => i.after)) return null;
  if (items.some((i) => i.before)) {
    return <p className="guess-saved muted small"><Lightbulb size={14} /> Your first guesses are saved. You’ll see them next to your answers at the end of the lesson.</p>;
  }
  const any = draft.some((d) => d.trim());
  return (
    <section className="card guess" aria-label="First guess">
      <div>
        <p className="eyebrow">Before you start</p>
        <h2 className="serif">Take a guess</h2>
        <p className="muted">You haven’t studied this yet, so being wrong is expected. Trying to answer first makes the real answer stick when you reach it. One or two sentences each is enough.</p>
      </div>
      {items.map((it, i) => (
        <label key={it.q} className="guess-q">
          <span>{it.q}</span>
          <textarea className="input auto" value={draft[i]} placeholder="My guess…" onChange={(e) => setDraft(draft.map((d, j) => (j === i ? e.target.value : d)))} />
        </label>
      ))}
      <div className="row wrap">
        <button className="btn primary" disabled={!any} onClick={() => save(lesson, items.map((it, i) => (draft[i].trim() ? { ...it, before: draft[i].trim(), beforeAt: Date.now() } : it)))}>Save my guesses</button>
        <button className="btn ghost" onClick={() => save(lesson, items, { skipped: true })}>Skip for this lesson</button>
      </div>
    </section>
  );
}

// ---------- after the lesson ----------
export function CheckBack({ lesson }: { lesson: Doc }) {
  const items = itemsFor(lesson);
  const [draft, setDraft] = useState<string[]>(() => items.map((i) => i.after || ''));
  const [editing, setEditing] = useState(() => !items.some((i) => i.after));
  if (!items.length) return null;
  const any = draft.some((d) => d.trim());
  const commit = () => {
    save(lesson, items.map((it, i) => {
      const text = draft[i].trim();
      return text && text !== it.after ? { ...it, after: text, afterAt: Date.now() } : it;
    }));
    logOncePerDay('recall_answered', lesson.title, lesson.id);
    setEditing(false);
  };
  return (
    <section className="card guess" id="check-back" aria-label="Check yourself in writing">
      <div>
        <p className="eyebrow">After the lesson</p>
        <h2 className="serif">Answer from memory</h2>
        <p className="muted">Close your notes and write what you would say. Then compare it with the lesson above; the lesson and its sources are the answer key.</p>
      </div>
      {items.map((it, i) => (
        <div key={it.q} className="guess-q">
          <span>{it.q}</span>
          {editing
            ? <textarea className="input auto" aria-label={`Answer: ${it.q}`} value={draft[i]} placeholder="My answer now…" onChange={(e) => setDraft(draft.map((d, j) => (j === i ? e.target.value : d)))} />
            : <ThenNow item={it} />}
        </div>
      ))}
      <div className="row wrap">
        {editing
          ? <button className="btn primary" disabled={!any} onClick={commit}>Save my answers</button>
          : <button className="btn" onClick={() => setEditing(true)}>Rewrite my answers</button>}
        {!editing && items.some((i) => i.after) && <span className="muted small">You’ll be asked once more in {LATER_DAYS} days, on Home.</span>}
      </div>
    </section>
  );
}

function ThenNow({ item }: { item: Item }) {
  if (!item.after && !item.before) return <p className="muted small">Not answered yet.</p>;
  return (
    <div className={`then-now cols-${[item.before, item.after, item.later].filter(Boolean).length}`}>
      {item.before && <div><p className="eyebrow">First guess · {when(item.beforeAt)}</p><p>{item.before}</p></div>}
      {item.after && <div><p className="eyebrow">After the lesson · {when(item.afterAt)}</p><p>{item.after}</p></div>}
      {item.later && <div><p className="eyebrow">Later · {when(item.laterAt)}</p><p>{item.later}</p></div>}
    </div>
  );
}

// ---------- a week later, on Home ----------
export function RecallCard() {
  const app = useApp();
  const due = dueLater();
  const pairs = allPairs();
  const [text, setText] = useState('');
  const [shown, setShown] = useState<{ lesson: Doc; item: Item } | null>(null);
  if (shown) {
    const fresh = itemsFor(shown.lesson).find((i) => i.q === shown.item.q) || shown.item;
    return (
      <section className="card guess wide" aria-label="Then and now">
        <p className="eyebrow">Then and now · {shown.lesson.title}</p>
        <p className="guess-q"><span>{fresh.q}</span></p>
        <ThenNow item={fresh} />
        <div className="row wrap">
          <button className="btn sm" onClick={() => app.go({ view: 'lesson', lessonId: shown.lesson.id })}>Reread the lesson <ArrowRight size={13} /></button>
          <button className="btn sm ghost" onClick={() => { setShown(null); setText(''); }}>{dueLater().length ? 'Next question' : 'Done'}</button>
        </div>
      </section>
    );
  }
  if (due.length) {
    const { lesson, item } = due[0];
    const days = Math.floor((Date.now() - (item.afterAt || 0)) / DAY);
    return (
      <section className="card guess wide" aria-label="A question from earlier">
        <div>
          <p className="eyebrow">From {days} days ago · {lesson.title}{due.length > 1 ? ` · ${due.length} waiting` : ''}</p>
          <h2 className="serif">Can you still answer this?</h2>
        </div>
        <label className="guess-q">
          <span>{item.q}</span>
          <textarea className="input auto" value={text} placeholder="Answer without looking. Your earlier answers appear after you save." onChange={(e) => setText(e.target.value)} />
        </label>
        <div className="row wrap">
          <button className="btn primary" disabled={!text.trim()} onClick={() => { saveLater(lesson, item.q, text); setShown({ lesson, item }); }}>Save and compare</button>
        </div>
      </section>
    );
  }
  // Nothing due: show one finished comparison, a different one each day.
  const full = pairs.filter((p) => p.item.before);
  if (!full.length) return null;
  const pick = full[Number(dayKey().replace(/-/g, '')) % full.length];
  return (
    <section className="card guess wide" aria-label="Then and now">
      <p className="eyebrow">Then and now · {pick.lesson.title}</p>
      <p className="guess-q"><span>{pick.item.q}</span></p>
      <ThenNow item={pick.item} />
      <div className="row wrap">
        <button className="btn sm ghost" onClick={() => app.go({ view: 'journal', tab: 'thennow' })}><History size={13} /> See all {pairs.length}</button>
      </div>
    </section>
  );
}

// ---------- the full record, in the Learning Journal ----------
export function ThenNowJournal({ tabs }: { tabs: any }) {
  const app = useApp();
  const pairs = allPairs();
  const byLesson = new Map<string, { lesson: Doc; items: Item[] }>();
  for (const p of pairs) {
    if (!byLesson.has(p.lesson.id)) byLesson.set(p.lesson.id, { lesson: p.lesson, items: [] });
    byLesson.get(p.lesson.id)!.items.push(p.item);
  }
  const guessed = pairs.filter((p) => p.item.before).length;
  const later = pairs.filter((p) => p.item.later).length;
  return (
    <div className="page narrow">
      <header className="page-head">
        <div>
          <p className="eyebrow">Learning Journal</p>
          <h1 className="serif">Then and now</h1>
          <p className="muted measure">Your answers to each lesson’s questions: the guess before you studied, your answer after, and your answer a week later. Read across a row to see how your thinking changed.</p>
        </div>
        {tabs}
      </header>
      {pairs.length ? (
        <>
          <p className="muted small num">{pairs.length} questions answered · {guessed} with a first guess · {later} answered again later</p>
          {[...byLesson.values()].map(({ lesson, items }) => {
            const where = locate(lesson.id);
            return (
              <section key={lesson.id} className="card guess">
                <div className="row between wrap">
                  <div>
                    {where && <p className="eyebrow">Stage {where.stage.order} · {where.module.title}</p>}
                    <h2 className="serif">{lesson.title}</h2>
                  </div>
                  <button className="btn sm" onClick={() => app.go({ view: 'lesson', lessonId: lesson.id })}>Open lesson <ArrowRight size={13} /></button>
                </div>
                {items.map((it) => <div key={it.q} className="guess-q"><span>{it.q}</span><ThenNow item={it} /></div>)}
              </section>
            );
          })}
        </>
      ) : (
        <div className="card empty">
          <p>Nothing here yet.</p>
          <p className="muted measure">Open a lesson, take a guess at its questions before you read, and answer them again at the end. Your answers will line up here.</p>
          <button className="btn primary" onClick={() => app.go({ view: 'lesson' })}>Go to My Lessons</button>
        </div>
      )}
    </div>
  );
}
