# Road to Product

Product Lab is a personal learning workspace for studying Product Management: a nine-stage curriculum of 101 written lessons with sources and video links, linked notes, flashcards with spaced repetition, assignments, projects, a planner, analytics and a learning journal.

## Run it

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
```

The site is written to `dist`. Every push to `main` builds and deploys it to GitHub Pages through `.github/workflows/deploy.yml`.

## Where data is stored

With a Firebase config in `src/firebase-config.ts`, the site requires a Google sign-in and saves each person's data to their own private space in Firestore (`users/{uid}/...`), so it follows them across devices. Without a config, everything is saved in the browser only. Either way, **Settings → Backup** downloads a copy. The AI Mentor features need the Claude-hosted version and do not work here.

### Turning on Google sign-in (one time, about 10 minutes)

1. Go to <https://console.firebase.google.com>, create a project (Google Analytics is not needed).
2. **Build → Authentication → Get started → Sign-in method → Google → Enable**, pick a support email, save.
3. **Authentication → Settings → Authorized domains → Add domain**: `honganhng25.github.io` (and any custom domain you use). `localhost` is already there for development.
4. **Build → Firestore Database → Create database**, production mode, pick a region near your users (for example `asia-southeast1`).
5. **Firestore → Rules**: replace the contents with the text of `firestore.rules` from this repository and press **Publish**. These rules are what keep each account private.
6. **Project settings (gear icon) → General → Your apps → Web (`</>`)**: register an app (no hosting needed) and copy the `firebaseConfig` values into `src/firebase-config.ts`.
7. Commit and push to `main`. The site redeploys and now opens on a sign-in screen.

Someone who used the site before sign-in was added is offered a "Move it into my account" button on first sign-in, in the same browser, so their existing data is not lost.

Free-tier limits to know: Firestore's free plan allows 50,000 document reads and 20,000 writes a day. The shipped curriculum is read from the site, not from each account, so opening the app reads only the person's own records (about 30 for a new account, growing with their notes and cards).

Other things the account version does:

- **Offline:** a copy is kept on the device, so the lab opens and saves without a connection and syncs later.
- **Updates:** each build is stamped, and an open tab shows a "newer version" banner with a Refresh button.
- **Delete account:** Settings → Account removes every record and the sign-in.
- **AI Mentor:** shown only in the Claude-hosted version, where it works.

## Content

Lesson text lives in `scripts/content/*.md` and is compiled into `public/starter.json` by `scripts/build-starter.mjs`. Videos are matched to lessons in `scripts/content/videos.json`.
