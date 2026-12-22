// Everything the screens show is derived here from stored documents.
import { all, get, put, patch, remove, uid, Doc } from './store';

export const NOTE_CATEGORIES = [
  'Lecture Notes', 'Concept Notes', 'Framework Notes', 'Case Study Notes',
  'Research Notes', 'Personal Insights', 'Questions & Uncertainties', 'Project Notes',
];
export const CAPTURE_TYPES = ['Idea', 'Question', 'Link', 'Definition', 'Framework', 'Reflection', 'Product opportunity'];

// ----- dates -----
export const dayKey = (d: Date = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const fromKey = (k: string) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
export const fmtMin = (sec: number) => {
  const m = Math.round(sec / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60 ? `${m % 60} min` : ''}`.trim();
};
export function timeAgo(ts: number) {
  const s = Math.max(0, (Date.now() - ts) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  const d = Math.floor(s / 86400);
  return d === 1 ? 'yesterday' : d < 30 ? `${d} days ago` : new Date(ts).toLocaleDateString();
}

// ----- curriculum -----
const byOrder = (a: Doc, b: Doc) => (a.order ?? 0) - (b.order ?? 0);
export const courses = () => all('courses').sort(byOrder);
export const stagesOf = (courseId: string) => all('stages').filter((s) => s.courseId === courseId).sort(byOrder);
export const modulesOf = (stageId: string) => all('modules').filter((m) => m.stageId === stageId).sort(byOrder);
export const lessonsOf = (moduleId: string) => all('lessons').filter((l) => l.moduleId === moduleId).sort(byOrder);

export type Flat = { lesson: Doc; module: Doc; stage: Doc };
export function flatLessons(courseId: string): Flat[] {
  const out: Flat[] = [];
  for (const stage of stagesOf(courseId))
    for (const module of modulesOf(stage.id))
      for (const lesson of lessonsOf(module.id)) out.push({ lesson, module, stage });
  return out;
}
export function locate(lessonId: string): Flat | undefined {
  const lesson = get('lessons', lessonId);
  const module = lesson && get('modules', lesson.moduleId);
  const stage = module && get('stages', module.stageId);
  return lesson && module && stage ? { lesson, module, stage } : undefined;
}
export const BACKGROUNDS = ['Student', 'Working in another field', 'Already in a product role'];
export const AIMS = ['Get a PM internship', 'Move into a PM job', 'Do my current job better', 'Just exploring'];
export const settings = (): Doc => ({ dailyGoalMin: 30, theme: 'system', ...(get('meta', 'settings') || {}), id: 'settings' });
export const setSetting = (fields: Record<string, any>) => patch('meta', 'settings', fields);
export function currentCourse(): Doc | undefined {
  const list = courses();
  return list.find((c) => c.id === settings().courseId) || list[0];
}
export const isDone = (lessonId: string) => !!get('progress', lessonId)?.completedAt;
export const pct = (lessons: Doc[]) =>
  lessons.length ? Math.round((lessons.filter((l) => isDone(l.id)).length / lessons.length) * 100) : 0;
export const stageLessons = (stageId: string) => modulesOf(stageId).flatMap((m) => lessonsOf(m.id));

/** The lesson to resume: the last one opened, else the first not completed. */
export function resumeTarget(): Flat | undefined {
  const course = currentCourse();
  if (!course) return undefined;
  const flat = flatLessons(course.id);
  const last = settings().lastLessonId;
  return flat.find((f) => f.lesson.id === last && !isDone(last)) || flat.find((f) => !isDone(f.lesson.id)) || flat.find((f) => f.lesson.id === last);
}

function reindex(coll: 'stages' | 'modules' | 'lessons', list: Doc[], extra: Record<string, any> = {}) {
  list.forEach((d, i) => {
    const changed = d.order !== i || Object.entries(extra).some(([k, v]) => d[k] !== v);
    if (changed) put(coll, { ...d, ...extra, order: i });
  });
}
export function move(coll: 'stages' | 'modules' | 'lessons', siblings: Doc[], id: string, delta: number) {
  const i = siblings.findIndex((d) => d.id === id);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= siblings.length) return;
  const next = [...siblings];
  [next[i], next[j]] = [next[j], next[i]];
  reindex(coll, next);
}
/** Drop a lesson before `beforeId` in `moduleId` (or at the end when null). */
export function dropLesson(lessonId: string, moduleId: string, beforeId: string | null) {
  const lesson = get('lessons', lessonId);
  if (!lesson) return;
  const fromModule = lesson.moduleId;
  const target = lessonsOf(moduleId).filter((l) => l.id !== lessonId);
  const at = beforeId ? target.findIndex((l) => l.id === beforeId) : -1;
  target.splice(at < 0 ? target.length : at, 0, lesson);
  reindex('lessons', target, { moduleId });
  if (fromModule !== moduleId) reindex('lessons', lessonsOf(fromModule));
}
export function addCourse(title: string) {
  const c = put('courses', { id: uid(), title, description: '', order: courses().length });
  setSetting({ courseId: c.id });
  return c;
}
export function addStage(courseId: string, title: string) {
  const n = stagesOf(courseId).length;
  return put('stages', { id: uid(), courseId, title, overview: '', objectives: [], deliverables: [], weeks: 1, order: n });
}
export const addModule = (stageId: string, title: string) =>
  put('modules', { id: uid(), stageId, title, description: '', order: modulesOf(stageId).length });
export const addLesson = (moduleId: string, title: string) =>
  put('lessons', { id: uid(), moduleId, title, summary: '', content: '', estMin: 30, order: lessonsOf(moduleId).length });
export function deleteLesson(id: string) {
  remove('lessons', id);
  remove('progress', id);
  all('highlights').filter((h) => h.lessonId === id).forEach((h) => remove('highlights', h.id));
}
export function deleteModule(id: string) { lessonsOf(id).forEach((l) => deleteLesson(l.id)); remove('modules', id); }
export function deleteStage(id: string) { modulesOf(id).forEach((m) => deleteModule(m.id)); remove('stages', id); }
export function deleteCourse(id: string) { stagesOf(id).forEach((s) => deleteStage(s.id)); remove('courses', id); }

// ----- activity, time and streak -----
export function logActivity(type: string, title: string, ref = '') {
  const id = dayKey();
  const day = get('activity', id) || { id, items: [] };
  put('activity', { ...day, items: [...day.items, { ts: Date.now(), type, title, ref }].slice(-200) });
}
export function recentActivity(limit = 8) {
  return all('activity').flatMap((d) => d.items || []).sort((a, b) => b.ts - a.ts).slice(0, limit);
}
// While a focus session runs, lesson time still counts for the lesson but not twice for the day.
export const focusFlag = { running: false };
export function addSeconds(lessonId: string, secs: number) {
  if (secs <= 0) return;
  if (!focusFlag.running) addDaySeconds(secs);
  const p = get('progress', lessonId) || { id: lessonId };
  put('progress', { ...p, seconds: (p.seconds || 0) + secs });
  const id = dayKey();
  const day = get('sessions', id) || { id, total: 0, byLesson: {} };
  put('sessions', { ...day, byLesson: { ...(day.byLesson || {}), [lessonId]: ((day.byLesson || {})[lessonId] || 0) + secs } });
}
export function addDaySeconds(secs: number, focus?: { label: string; note: string; noteHtml?: string }) {
  const id = dayKey();
  const day = get('sessions', id) || { id, total: 0, byLesson: {} };
  put('sessions', {
    ...day, total: (day.total || 0) + secs,
    ...(focus ? { focusSessions: [...(day.focusSessions || []), { ts: Date.now(), secs, ...focus }] } : {}),
  });
}
export const secondsOn = (key: string) => get('sessions', key)?.total || 0;
const countOn = (key: string, type: string) => (get('activity', key)?.items || []).filter((i: any) => i.type === type).length;
export const completedOn = (key: string) => countOn(key, 'lesson_completed');
export const reviewsOn = (key: string) => get('reviews', key)?.total || 0;
export const recoveries = (): string[] => settings().recoveries || [];

/** A learning day: real work was done. Opening the app never counts. */
export const MIN_ACTIVE_SEC = 600;
export const MIN_REVIEWS = 5;
export const isLearningDay = (key: string) =>
  completedOn(key) > 0 || secondsOn(key) >= MIN_ACTIVE_SEC || reviewsOn(key) >= MIN_REVIEWS ||
  countOn(key, 'assignment_submitted') > 0 || countOn(key, 'journal_written') > 0 || recoveries().includes(key);

export function streak() {
  const days = new Set<string>();
  for (const c of ['sessions', 'activity', 'reviews'] as const) for (const d of all(c)) if (isLearningDay(d.id)) days.add(d.id);
  for (const k of recoveries()) days.add(k);
  let cursor = new Date();
  if (!days.has(dayKey(cursor))) cursor = addDays(cursor, -1); // today can still be earned
  let current = 0;
  while (days.has(dayKey(cursor))) { current++; cursor = addDays(cursor, -1); }
  let longest = 0, run = 0, prev: Date | null = null;
  for (const k of [...days].sort()) {
    const d = fromKey(k);
    run = prev && dayKey(addDays(prev, 1)) === k ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = d;
  }
  return { current, longest, total: days.size, today: days.has(dayKey()) };
}
export function lastDays(n: number) {
  return Array.from({ length: n }, (_, i) => {
    const d = addDays(new Date(), i - (n - 1));
    const key = dayKey(d);
    return { key, date: d, seconds: secondsOn(key), lessons: completedOn(key), reviews: reviewsOn(key), active: isLearningDay(key) };
  });
}
export function setComplete(lessonId: string, done: boolean) {
  const p = get('progress', lessonId) || { id: lessonId };
  put('progress', { ...p, completedAt: done ? Date.now() : null });
  if (done) logActivity('lesson_completed', get('lessons', lessonId)?.title || 'Lesson', lessonId);
}

// ----- notes and links -----
export const wordCount = (s: string) => (s.trim().match(/\S+/g) || []).length;
export const linksIn = (body: string): string[] =>
  [...new Set([...(body || '').matchAll(/\[\[([^\[\]\n]+?)\]\]/g)].map((m) => m[1].trim()))];
const norm = (s: string) => s.trim().toLowerCase();
export const noteByTitle = (title: string) => all('notes').find((n) => norm(n.title || '') === norm(title));
export const backlinks = (note: Doc) =>
  all('notes').filter((n) => n.id !== note.id && linksIn(n.body).some((t) => norm(t) === norm(note.title || '')));

export function createNote(fields: Record<string, any> = {}) {
  const now = Date.now();
  const n = put('notes', { id: uid(), title: 'Untitled note', body: '', category: 'Concept Notes', tags: [], favorite: false, createdAt: now, updatedAt: now, ...fields });
  logActivity(fields.inbox ? 'captured' : 'note_created', n.title, n.id);
  return n;
}
/** Rename a note and keep every [[link]] to it pointing at the new title. */
export function renameNote(note: Doc, title: string) {
  const old = note.title;
  if (!title.trim() || title === old) return;
  for (const other of backlinks(note)) {
    const re = new RegExp(`\\[\\[\\s*${old.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\]\\]`, 'gi');
    put('notes', {
      ...other,
      body: (other.body || '').replace(re, `[[${title}]]`),
      ...(other.richHtml ? { richHtml: other.richHtml.replace(re, `[[${title}]]`) } : {}),
    });
  }
  put('notes', { ...note, title, updatedAt: Date.now() });
}
export function noteMarkdown(n: Doc) {
  const meta = [`category: ${n.category}`, n.tags?.length ? `tags: ${n.tags.join(', ')}` : '', `updated: ${new Date(n.updatedAt).toISOString()}`].filter(Boolean);
  return `# ${n.title}\n\n> ${meta.join(' · ')}\n\n${n.body}\n`;
}

// ----- shared vocabularies -----
export const COMPETENCIES = [
  'Product Thinking', 'User Research', 'Business Strategy', 'UX & Design', 'Product Planning',
  'Technical Understanding', 'Product Analytics', 'Growth Strategy', 'Communication', 'Execution',
];
export const RUBRIC = [
  ['problem', 'Problem understanding'], ['empathy', 'User empathy'], ['analysis', 'Analytical thinking'], ['business', 'Business understanding'],
  ['judgment', 'Product judgment'], ['execution', 'Execution'], ['communication', 'Communication'], ['data', 'Data literacy'],
] as const;
export const scoreOf = (scores: Record<string, number> | undefined) => {
  const v = Object.values(scores || {}).map(Number).filter((n) => n > 0);
  return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 20) : null;
};
export const logOncePerDay = (type: string, title: string, ref = '') => {
  if (!(get('activity', dayKey())?.items || []).some((i: any) => i.type === type && i.ref === ref)) logActivity(type, title, ref);
};
