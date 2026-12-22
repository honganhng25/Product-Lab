// Google sign-in and per-user cloud storage on Firebase.
// Every signed-in person gets a private space at users/{uid}/{collection}/{id} in Firestore.
// The Firebase SDK is loaded only when a config is present, so other builds stay small.
import { firebaseConfig } from './firebase-config';

export const cloudConfigured = !!(firebaseConfig.apiKey && firebaseConfig.projectId);

export type CloudUser = { uid: string; name: string; email: string; photo: string };

let authMod: any = null;
let fsMod: any = null;
let auth: any = null;
let fs: any = null;

async function init() {
  if (auth) return;
  const [appMod, a, f] = await Promise.all([
    import('firebase/app'),
    import('firebase/auth'),
    import('firebase/firestore'),
  ]);
  const app = appMod.initializeApp(firebaseConfig);
  authMod = a;
  fsMod = f;
  auth = a.getAuth(app);
  fs = f.getFirestore(app);
}

const toUser = (u: any): CloudUser | null =>
  u ? { uid: u.uid, name: u.displayName || '', email: u.email || '', photo: u.photoURL || '' } : null;

/** Calls back with the signed-in user, or null, now and on every change. */
export async function watchAuth(cb: (user: CloudUser | null) => void) {
  await init();
  authMod.onAuthStateChanged(auth, (u: any) => cb(toUser(u)));
}

export async function signInWithGoogle() {
  await init();
  const provider = new authMod.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    await authMod.signInWithPopup(auth, provider);
  } catch (e: any) {
    // The popup was blocked: fall back to a full-page redirect.
    if (e?.code === 'auth/popup-blocked' || e?.code === 'auth/operation-not-supported-in-this-environment') {
      await authMod.signInWithRedirect(auth, provider);
      return;
    }
    throw e;
  }
}

export async function signOutOfGoogle() {
  await init();
  await authMod.signOut(auth);
}

export function signInErrorText(e: any): string {
  const code = String(e?.code || '');
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return '';
  if (code === 'auth/unauthorized-domain') return 'This web address isn’t allowed to sign in yet. Add it under Authentication → Settings → Authorized domains in the Firebase console.';
  if (code === 'auth/operation-not-allowed') return 'Google sign-in isn’t switched on for this Firebase project yet.';
  if (code === 'auth/network-request-failed') return 'The sign-in couldn’t reach Google. Check your connection and try again.';
  return e?.message || 'Sign-in didn’t work. Try again.';
}

// Firestore reports codes with hyphens; the store expects underscores.
const norm = (e: any) => {
  const err: any = new Error(e?.message || String(e));
  err.code = String(e?.code || 'unavailable').replace(/-/g, '_');
  return err;
};

/** The small database interface the store uses, scoped to one user's private space. */
export function userDb(uid: string) {
  const base = ['users', uid];
  return {
    doc(path: string) {
      const [coll, id] = path.split('/');
      const ref = fsMod.doc(fs, ...base, coll, id);
      return {
        set: (data: any) => fsMod.setDoc(ref, data).catch((e: any) => { throw norm(e); }),
        delete: () => fsMod.deleteDoc(ref).catch((e: any) => { throw norm(e); }),
      };
    },
    collection(coll: string) {
      return {
        get: () => fsMod.getDocs(fsMod.collection(fs, ...base, coll)).catch((e: any) => { throw norm(e); }),
      };
    },
  };
}
