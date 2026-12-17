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

On GitHub Pages, everything you record is saved in your browser only. Use **Settings → Backup** to download a copy or move it to another device. The AI Mentor features need the Claude-hosted version and do not work here.

## Content

Lesson text lives in `scripts/content/*.md` and is compiled into `public/starter.json` by `scripts/build-starter.mjs`. Videos are matched to lessons in `scripts/content/videos.json`.
