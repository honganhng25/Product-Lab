import { COLLS, all, get, put, replaceAll, isShared, loadStarter } from './store';
import content from './content-version.json';
import { addDays, dayKey, settings, setSetting } from './model';

export async function restoreFromFile(file: File | undefined, app: any) {
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    if (parsed?.app !== 'product-lab' || !parsed.data) throw new Error('not a backup');
    const counts = COLLS.map((c) => Object.keys(parsed.data[c] || {}).length).reduce((a, b) => a + b, 0);
    app.confirm({
      title: 'Replace everything with this backup?',
      body: `The backup holds ${counts} records${parsed.exportedAt ? `, exported ${new Date(parsed.exportedAt).toLocaleString()}` : ''}. Everything currently in Product Lab will be replaced.`,
      action: 'Replace with backup', danger: true,
      onYes: () => { replaceAll(parsed.data); if (!parsed.data.meta?.app) put('meta', { id: 'app', schema: 1, installedAt: Date.now() }); app.toast('Backup restored'); },
    });
  } catch { app.toast('That file isn’t a Product Lab backup.'); }
}


// Starter records carry relative days; turn them into real dates at install time.
export function prepStarter(data: any) {
  const day = (n: number) => dayKey(addDays(new Date(), n));
  const now = Date.now();
  for (const coll of Object.keys(data)) for (const d of Object.values<any>(data[coll] || {})) {
    if (d.dueIn !== undefined) { d.due = day(d.dueIn); delete d.dueIn; }
    if (d.dayOffset !== undefined) { d.date = day(d.dayOffset); delete d.dayOffset; }
    if (d.demo && coll !== 'notes') { d.createdAt = now; d.updatedAt = now; }
  }
  return data;
}
const SAMPLE_COLLS = ['notes', 'assignments', 'cards', 'projects', 'teardowns', 'resources', 'plan'] as const;
export async function addSamples() {
  const starter = await loadStarter();
  const data = prepStarter(starter.data);
  let n = 0;
  for (const coll of SAMPLE_COLLS) for (const d of Object.values<any>(data[coll] || {})) if (d.demo && !get(coll, d.id)) { put(coll, d); n++; }
  return n;
}

// ---------- curriculum content updates ----------
export const CONTENT = content as { version: number; written: number; videos: number };
export const contentPending = () => !!get('courses', 'pma') && (settings().contentVersion || 1) < CONTENT.version;
const hash = (s: string) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h; };
// Fills lessons from the shipped curriculum. A lesson you edited or wrote yourself is never overwritten:
// only its videos, sources and related course are attached.
export async function updateContent() {
  const starter = await loadStarter();
  let filled = 0, kept = 0;
  for (const src of Object.values<any>(starter.data.lessons)) {
    const cur = get('lessons', src.id);
    if (!cur || !src.content || isShared('lessons', src.id)) continue;
    const untouched = !cur.edited && (!(cur.content || '').trim() || (cur.seedV && cur.seedV < src.seedV) || starter.legacy?.[src.id] === hash(cur.content));
    const meta = { videos: src.videos || [], sources: src.sources || [], related: src.related || [] };
    if (untouched) { put('lessons', { ...cur, ...meta, content: src.content, summary: src.summary, estMin: src.estMin, seedV: src.seedV }); filled++; }
    else { if (cur.seedV !== src.seedV || JSON.stringify(cur.videos || []) !== JSON.stringify(meta.videos)) put('lessons', { ...cur, ...meta }); if (cur.seedV !== src.seedV) kept++; }
  }
  setSetting({ contentVersion: CONTENT.version });
  return { filled, kept, total: all('lessons').length };
}
