// Data layer. One in-memory copy of every collection, mirrored to a backend:
//  - "db":    the artifact database (data follows the owner's Claude account)
//  - "cloud": the signed-in Google account's private space in Firebase (see cloud.ts)
//  - "local": this browser's localStorage (used when neither is available)
// Every entity is one document, so an edit rewrites only that document.
import { useSyncExternalStore } from 'react';
import { cloudConfigured, watchAuth, signInWithGoogle, signOutOfGoogle, signInErrorText, userDb, type CloudUser } from './cloud';

export const COLLS = [
  'meta', 'courses', 'stages', 'modules', 'lessons',
  'progress', 'notes', 'sessions', 'activity', 'wins',
  // V2-V5
  'assignments', 'cards', 'reviews', 'explains', 'journal', 'projects', 'teardowns',
  'decisions', 'resources', 'plan', 'goals', 'chats', 'highlights',
] as const;
export type Coll = (typeof COLLS)[number];
export type Doc = { id: string; [k: string]: any };
type State = Record<string, Record<string, Doc>>;

const LOCAL_KEY = 'productlab.v1';
const empty = (): State => Object.fromEntries(COLLS.map((c) => [c, {}]));

let state: State = empty();
let version = 0;
const subs = new Set<() => void>();
const emit = () => { version++; subs.forEach((f) => f()); };

export const status = {
  phase: 'loading' as 'loading' | 'slow' | 'ready' | 'unconfirmed' | 'signin',
  mode: 'local' as 'db' | 'cloud' | 'local',
  user: null as CloudUser | null,
  signInError: '' as string,
  signingIn: false,
  save: 'idle' as 'idle' | 'saving' | 'saved' | 'error',
  pendingWrites: 0,
  error: '' as string,
};

export function useStore() {
  return useSyncExternalStore(
    (cb) => { subs.add(cb); return () => subs.delete(cb); },
    () => version,
  );
}

export const uid = () =>
  Date.now().toString(36).slice(-4) + Math.random().toString(36).slice(2, 8);

// ---------- backends ----------
let db: any = null;
const pending = new Map<string, Doc | null>(); // latest value waiting per path
const running = new Set<string>();
const failed = new Map<string, Doc | null>();
const waiters: (() => void)[] = [];
let active = 0;
const MAX_ACTIVE = 4;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function slot() {
  if (active >= MAX_ACTIVE) await new Promise<void>((r) => waiters.push(r));
  active++;
}
function release() { active--; waiters.shift()?.(); }

async function writeOnce(path: string, data: Doc | null) {
  for (let attempt = 0; ; attempt++) {
    try {
      const ref = db.doc(path);
      if (data === null) await ref.delete(); else await ref.set(data);
      return;
    } catch (e: any) {
      const code = e?.code || 'unavailable';
      const retriable = code === 'unavailable' || code === 'resource_exhausted';
      if (!retriable || attempt >= 4) throw e;
      await sleep(800 * (attempt + 1) + Math.random() * 400);
    }
  }
}

async function pump(path: string) {
  if (running.has(path)) return;
  running.add(path);
  while (pending.has(path)) {
    const data = pending.get(path)!;
    pending.delete(path);
    await slot();
    try { await writeOnce(path, data); failed.delete(path); }
    catch (e: any) { if (!db) continue; failed.set(path, data); status.error = e?.message || String(e?.code || e); }
    finally { release(); }
  }
  running.delete(path);
  settle();
}

function settle() {
  status.pendingWrites = pending.size + running.size;
  const next = status.pendingWrites ? 'saving' : failed.size ? 'error' : 'saved';
  if (next !== status.save) { status.save = next; emit(); }
}

let localTimer: any = null;
function persist(coll: string, id: string, data: Doc | null) {
  if (status.mode !== 'local') {
    pending.set(`${coll}/${id}`, data);
    status.save = 'saving';
    pump(`${coll}/${id}`);
  } else {
    clearTimeout(localTimer);
    localTimer = setTimeout(flushLocal, 250);
  }
}
function flushLocal() {
  try { localStorage.setItem(LOCAL_KEY, JSON.stringify(state)); status.save = 'saved'; }
  catch (e: any) { status.save = 'error'; status.error = 'This browser refused to store the data.'; }
  emit();
}
if (typeof window !== 'undefined') window.addEventListener('pagehide', () => { if (status.mode === 'local') flushLocal(); });

export function retryFailed() {
  for (const [path, data] of failed) { pending.set(path, data); pump(path); }
  failed.clear();
  settle();
}

// ---------- boot ----------
export async function boot() {
  const c = (window as any).claude;
  if (!c?.use) return cloudConfigured ? bootCloud() : bootLocal();
  const slow = setTimeout(() => { if (status.phase === 'loading') { status.phase = 'slow'; emit(); } }, 10000);
  let ns: any = null;
  try { ns = await c.use('db'); } catch { ns = null; }
  if (!ns) { clearTimeout(slow); return bootLocal(); }
  db = ns;
  status.mode = 'db';
  await loadAll(slow);
}

async function loadAll(slow?: any) {
  const target = db;
  try {
    let confirmed = true;
    const next = empty();
    await Promise.all(COLLS.map(async (coll) => {
      const snap = await db.collection(coll).get();
      if (snap.metadata?.fromCache) confirmed = false;
      for (const d of snap.docs) next[coll][d.id] = { ...(d.data() as any), id: d.id };
    }));
    if (db !== target) return; // signed out or switched account while loading
    state = next;
    // Nothing found, but the store has not confirmed it: do not offer a fresh setup.
    status.phase = !confirmed && !next.meta.app ? 'unconfirmed' : 'ready';
    status.save = 'saved';
  } catch (e: any) {
    if (db !== target) return;
    status.phase = 'unconfirmed';
    status.error = e?.message || String(e?.code || e);
  }
  if (slow) clearTimeout(slow);
  emit();
}

// ---------- Google account ----------
let watching = false;
let loadedUid = '';
async function bootCloud() {
  status.mode = 'cloud';
  if (status.user) return openAccount(status.user); // "Try again" after a failed load
  if (watching) return;
  watching = true;
  const slow = setTimeout(() => { if (status.phase === 'loading') { status.phase = 'slow'; emit(); } }, 10000);
  try {
    await watchAuth((user) => {
      clearTimeout(slow);
      if (user) openAccount(user);
      else closeAccount();
    });
  } catch (e: any) {
    clearTimeout(slow);
    watching = false;
    status.phase = 'unconfirmed';
    status.error = e?.message || 'The sign-in service couldn\u2019t be loaded.';
    emit();
  }
}

async function openAccount(user: CloudUser) {
  status.user = user;
  status.signingIn = false;
  status.signInError = '';
  if (loadedUid === user.uid && status.phase === 'ready') { emit(); return; }
  loadedUid = user.uid;
  db = userDb(user.uid);
  state = empty();
  status.phase = 'loading';
  emit();
  await loadAll();
}

function closeAccount() {
  db = null;
  loadedUid = '';
  pending.clear();
  failed.clear();
  state = empty();
  status.user = null;
  status.signingIn = false;
  status.save = 'idle';
  status.phase = 'signin';
  emit();
}

export async function signIn() {
  status.signingIn = true;
  status.signInError = '';
  emit();
  try { await signInWithGoogle(); }
  catch (e: any) { status.signInError = signInErrorText(e); }
  // On success the auth watcher opens the account; either way the button is released here.
  if (!status.user) { status.signingIn = false; emit(); }
}

/** Waits for unsaved changes (up to a few seconds), then signs out. */
export async function signOut() {
  for (let i = 0; i < 40 && pending.size + running.size > 0; i++) await sleep(150);
  await signOutOfGoogle();
}

/** Data left in this browser from before sign-in existed, if any. */
export function browserCopy(): State | null {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    const data = raw ? JSON.parse(raw) : null;
    return data?.meta?.app ? { ...empty(), ...data } : null;
  } catch { return null; }
}

function bootLocal() {
  status.mode = 'local';
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (raw) state = { ...empty(), ...JSON.parse(raw) };
  } catch { /* storage unavailable: run in memory */ }
  status.phase = 'ready';
  emit();
}

// ---------- reads ----------
export const all = (coll: Coll): Doc[] => Object.values(state[coll]);
export const get = (coll: Coll, id?: string | null): Doc | undefined => (id ? state[coll][id] : undefined);
export const snapshot = (): State => JSON.parse(JSON.stringify(state));

// ---------- writes ----------
const clean = (d: Doc): Doc => JSON.parse(JSON.stringify(d));

export function put(coll: Coll, doc: Doc) {
  const d = clean(doc);
  state[coll] = { ...state[coll], [d.id]: d };
  persist(coll, d.id, d);
  emit();
  return d;
}
export function patch(coll: Coll, id: string, fields: Record<string, any>) {
  return put(coll, { ...(state[coll][id] || { id }), ...fields, id });
}
export function remove(coll: Coll, id: string) {
  if (!state[coll][id]) return;
  const next = { ...state[coll] };
  delete next[id];
  state[coll] = next;
  persist(coll, id, null);
  emit();
}

/** Replace everything with `data` (restore from backup). */
export function replaceAll(data: State) {
  for (const coll of COLLS) {
    const incoming = data[coll] || {};
    for (const id of Object.keys(state[coll])) if (!incoming[id]) remove(coll, id);
    for (const id of Object.keys(incoming)) put(coll, { ...incoming[id], id });
  }
}
/** Add documents without touching existing ones with other ids. */
export function merge(data: State) {
  for (const coll of COLLS) for (const [id, d] of Object.entries(data[coll] || {})) put(coll, { ...d, id });
}
