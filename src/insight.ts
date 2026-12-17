// Competency evidence, knowledge gaps and achievements. Everything here is derived
// from recorded work; nothing is estimated from time spent or from missing activity.
import { all, get, Doc } from './store';
import { COMPETENCIES, RUBRIC, scoreOf, streak, isDone, stagesOf, stageLessons, currentCourse } from './model';
import { hardest, retention } from './srs';

export type Evidence = { comp: string; kind: string; title: string; ts: number; score: number | null; view: string; tab?: string; id: string };

export const lastFeedback = (a: Doc) => [...(a.submissions || [])].reverse().find((s: any) => s.feedback)?.feedback;
export const assignmentScore = (a: Doc) => scoreOf(lastFeedback(a)?.scores);
export const explainScore = (e: Doc) => scoreOf({ a: e.accuracy, b: e.clarity, c: e.completeness, d: e.practical });

export function evidence(): Evidence[] {
  const out: Evidence[] = [];
  const add = (d: Doc, kind: string, title: string, score: number | null, view: string, tab?: string) =>
    (d.competencies || []).forEach((comp: string) => out.push({ comp, kind, title, ts: d.completedAt || d.updatedAt || d.createdAt || 0, score, view, tab, id: d.id }));
  for (const a of all('assignments')) if (a.status === 'Completed') add(a, 'Assignment', a.title, assignmentScore(a), 'assignments');
  for (const p of all('projects')) if (p.status === 'Completed') add(p, 'Project', p.title, null, 'projects', 'projects');
  for (const t of all('teardowns')) if (t.status === 'Completed') add(t, 'Teardown', t.title, null, 'projects', 'teardowns');
  for (const d of all('decisions')) if ((d.actual || '').trim()) add(d, 'Decision reviewed', d.title, null, 'projects', 'decisions');
  for (const e of all('explains')) if (explainScore(e) !== null) add(e, 'Explain it back', e.title, explainScore(e), 'revision', 'explain');
  return out.sort((a, b) => b.ts - a.ts);
}

export const LEVELS = ['No evidence yet', 'Emerging', 'Developing', 'Demonstrated', 'Strong'];
export const LEVEL_RULE = 'Emerging: 1 piece of evidence. Developing: 2 or more. Demonstrated: 3 or more with an average assessed score of 70+. Strong: 5 or more with an average of 80+.';
export function levelFor(items: Evidence[]) {
  const scored = items.filter((i) => i.score !== null);
  const avg = scored.length ? Math.round(scored.reduce((a, i) => a + (i.score || 0), 0) / scored.length) : null;
  const n = items.length;
  const level = n >= 5 && avg !== null && avg >= 80 ? 4 : n >= 3 && avg !== null && avg >= 70 ? 3 : n >= 2 ? 2 : n >= 1 ? 1 : 0;
  return { level, avg, count: n };
}
export function competencies(before = Infinity) {
  const ev = evidence().filter((e) => e.ts <= before);
  return COMPETENCIES.map((name) => { const items = ev.filter((e) => e.comp === name); return { name, items, ...levelFor(items) }; });
}

/** Average of each rubric criterion over every assessed submission. */
export function rubricAverages() {
  const sums: Record<string, { sum: number; n: number }> = {};
  for (const a of all('assignments')) for (const s of a.submissions || []) for (const [k] of RUBRIC) {
    const v = Number(s.feedback?.scores?.[k]) || 0;
    if (v > 0) { sums[k] = sums[k] || { sum: 0, n: 0 }; sums[k].sum += v; sums[k].n++; }
  }
  return RUBRIC.map(([k, label]) => ({ key: k, label, n: sums[k]?.n || 0, avg: sums[k] ? sums[k].sum / sums[k].n : null }));
}

export type Gap = { kind: string; title: string; detail: string; action: string; view: string; tab?: string; id?: string };
export function gaps(): Gap[] {
  const out: Gap[] = [];
  for (const r of rubricAverages()) if (r.avg !== null && r.n >= 2 && r.avg < 3)
    out.push({ kind: 'Repeated weakness', title: r.label, detail: `Average ${r.avg.toFixed(1)} of 5 across ${r.n} assessed submissions.`, action: 'Revise your latest submission with this criterion in mind.', view: 'assignments' });
  for (const c of hardest(6)) if (c.fsrs.lapses >= 2)
    out.push({ kind: 'Frequently forgotten', title: c.front, detail: `Forgotten ${c.fsrs.lapses} times in review.`, action: 'Rewrite the card in your own words or split it into smaller cards.', view: 'revision', tab: 'cards', id: c.id });
  for (const e of all('explains')) {
    const low = ([['accuracy', 'accuracy'], ['clarity', 'clarity'], ['completeness', 'completeness'], ['practical', 'practical use']] as const).filter(([k]) => e[k] > 0 && e[k] <= 2).map(([, l]) => l);
    if (e.accuracy >= 4 && e.practical > 0 && e.practical <= 2)
      out.push({ kind: 'Can define, can’t yet apply', title: e.title, detail: 'Your explanation was accurate but weak on practical use.', action: 'Work one real example through this concept.', view: 'revision', tab: 'explain', id: e.id });
    else if (low.length)
      out.push({ kind: 'Misunderstood concept', title: e.title, detail: `Explain-it-back was weak on ${low.join(', ')}.`, action: 'Reread the lesson, then explain it again.', view: 'revision', tab: 'explain', id: e.id });
  }
  const cardLessons = new Set(all('cards').map((c) => c.lessonId).filter(Boolean));
  const explained = new Set(all('explains').map((e) => e.lessonId).filter(Boolean));
  for (const p of all('progress')) {
    if (!p.completedAt || Date.now() - p.completedAt < 14 * 86400000 || cardLessons.has(p.id) || explained.has(p.id)) continue;
    const l = get('lessons', p.id);
    if (l) out.push({ kind: 'Not revised since completion', title: l.title, detail: `Completed ${new Date(p.completedAt).toLocaleDateString()}, with no flashcards or explain-back since.`, action: 'Make two flashcards or explain it back.', view: 'lesson', id: l.id });
  }
  return out;
}

export function achievements() {
  const st = streak();
  const done = (type: string) => all('assignments').some((a) => a.status === 'Completed' && a.type === type);
  const course = currentCourse();
  const stage0 = course && stagesOf(course.id)[0];
  return [
    ['First Lesson', 'Complete your first lesson.', all('progress').some((p) => p.completedAt)],
    ['Consistency Builder', 'Study on seven consecutive days.', st.longest >= 7],
    ['Deep Thinker', 'Complete a case study assignment.', done('Case study')],
    ['Researcher', 'Complete a user research assignment.', done('User research')],
    ['Product Strategist', 'Complete a product strategy document.', done('Strategy document')],
    ['Builder', 'Complete a prototype assignment.', done('Prototype')],
    ['Data Explorer', 'Complete a product analytics exercise.', done('Analytics exercise')],
    ['Knowledge Keeper', 'Review flashcards on 14 different days.', retention().days >= 14],
    ['Foundations Complete', 'Finish every lesson in the first stage.', !!stage0 && stageLessons(stage0.id).length > 0 && stageLessons(stage0.id).every((l) => isDone(l.id))],
    ['Capstone Graduate', 'Complete a project marked as your capstone.', all('projects').some((p) => p.status === 'Completed' && p.kind === 'Capstone')],
  ].map(([name, how, earned]) => ({ name: name as string, how: how as string, earned: !!earned }));
}
