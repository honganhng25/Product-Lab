// Spaced repetition with FSRS (the ts-fsrs implementation, default parameters, no fuzz).
// A card stores the scheduler's state under `fsrs`; a card without it is new and due now.
import { fsrs, createEmptyCard, Rating, State } from 'ts-fsrs';
import { all, get, put, uid, Doc } from './store';
import { dayKey } from './model';

const engine = fsrs({ enable_fuzz: false });
export const RATINGS = [[Rating.Again, 'Again'], [Rating.Hard, 'Hard'], [Rating.Good, 'Good'], [Rating.Easy, 'Easy']] as const;

const toCard = (c: Doc) => {
  if (!c.fsrs) return createEmptyCard(new Date(c.createdAt || Date.now()));
  return { ...c.fsrs, due: new Date(c.fsrs.due), last_review: c.fsrs.last_review ? new Date(c.fsrs.last_review) : undefined };
};
const fromCard = (k: any) => ({ ...k, due: +new Date(k.due), last_review: k.last_review ? +new Date(k.last_review) : null });

export const dueAt = (c: Doc) => (c.fsrs ? c.fsrs.due : 0);
export const isNew = (c: Doc) => !c.fsrs || c.fsrs.state === State.New;
export const isDue = (c: Doc, now = Date.now()) => dueAt(c) <= now;
export const dueCards = (now = Date.now()) => all('cards').filter((c) => isDue(c, now)).sort((a, b) => dueAt(a) - dueAt(b));
export const overdueCards = (now = Date.now()) => all('cards').filter((c) => c.fsrs && dueAt(c) < now - 86400000);

export function interval(ms: number) {
  const m = Math.max(1, Math.round(ms / 60000));
  if (m < 60) return `${m}m`;
  if (m < 1440) return `${Math.round(m / 60)}h`;
  const d = Math.round(m / 1440);
  return d < 31 ? `${d}d` : d < 365 ? `${Math.round(d / 30)}mo` : `${(d / 365).toFixed(1)}y`;
}
/** What each rating would schedule, for the buttons. */
export function preview(c: Doc, now = new Date()) {
  const r: any = engine.repeat(toCard(c) as any, now);
  return RATINGS.map(([rating, label]) => ({ rating, label, in: interval(+r[rating].card.due - +now) }));
}
export function rate(c: Doc, rating: Rating, now = new Date()) {
  const r: any = engine.repeat(toCard(c) as any, now);
  put('cards', { ...c, fsrs: fromCard(r[rating].card), updatedAt: Date.now() });
  const id = dayKey();
  const day = get('reviews', id) || { id, total: 0, again: 0, hard: 0, good: 0, easy: 0 };
  const key = ['', 'again', 'hard', 'good', 'easy'][rating];
  put('reviews', { ...day, total: day.total + 1, [key]: (day[key] || 0) + 1 });
}
export function retention() {
  const days = all('reviews');
  const total = days.reduce((a, d) => a + (d.total || 0), 0);
  const again = days.reduce((a, d) => a + (d.again || 0), 0);
  return { total, days: days.filter((d) => d.total > 0).length, rate: total ? Math.round(((total - again) / total) * 100) : null };
}
export const hardest = (n = 5) => all('cards').filter((c) => (c.fsrs?.lapses || 0) > 0).sort((a, b) => b.fsrs.lapses - a.fsrs.lapses).slice(0, n);
export function addCard(fields: Record<string, any>) {
  const now = Date.now();
  return put('cards', { id: uid(), front: '', back: '', tags: [], createdAt: now, updatedAt: now, ...fields });
}
