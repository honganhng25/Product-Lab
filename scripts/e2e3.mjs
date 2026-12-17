// Checks for the written curriculum: content, videos, sources, and the update path for existing data.
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const URL = process.env.URL || 'http://localhost:4173/';
const shots = process.env.SHOTS || '/tmp';
let failed = 0;
const ok = (c, n) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${n}`); if (!c) failed++; };
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
let page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const state = () => page.evaluate(() => JSON.parse(localStorage.getItem('productlab.v1') || '{}'));

// fresh install
await page.goto(URL);
await page.getByRole('button', { name: 'Install the Product Management Academy' }).click();
await page.getByRole('heading', { name: /Good (morning|afternoon|evening)|Still up/ }).waitFor();
await page.waitForTimeout(600);
let s = await state();
const ls = Object.values(s.lessons);
ok(ls.length === 101 && ls.every((l) => l.content && l.content.length > 1500), 'fresh: all 101 lessons have content');
ok(ls.every((l) => (l.sources || []).length >= 2), 'fresh: every lesson has at least 2 sources');
ok(ls.every((l) => (l.related || []).length >= 1), 'fresh: every lesson has a related course');
ok(ls.filter((l) => (l.videos || []).length).length > 40, 'fresh: videos attached to lessons');
ok(!(await page.getByRole('button', { name: 'Load the lessons' }).count()), 'fresh: no update banner');
const withVid = ls.find((l) => (l.videos || []).length && l.id.startsWith('s1'));
await page.goto(URL + '#lesson'); await page.waitForTimeout(400);
await page.locator('#outline-stage').selectOption('s1');
await page.locator('.outline-item', { hasText: withVid.title }).click();
await page.waitForTimeout(500);
ok(await page.getByText('Video lessons').isVisible(), 'lesson: video section shown');
const href = await page.locator('.video a').first().getAttribute('href');
ok(/^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}&list=/.test(href), 'lesson: video link goes to YouTube');
ok(await page.getByText('Sources for this lesson').isVisible(), 'lesson: sources listed');
ok(await page.getByText('Related course').isVisible(), 'lesson: related course listed');
ok(!(await page.locator('.prose').first().innerText()).includes('[['), 'lesson: no raw wikilinks');
await page.locator('.video input[type=checkbox]').first().check();
await page.waitForTimeout(600);
s = await state();
ok((s.progress[withVid.id]?.watched || []).length === 1, 'lesson: watched video recorded');
ok(!s.progress[withVid.id]?.completedAt, 'lesson: watching a video does not complete the lesson');
await page.screenshot({ path: `${shots}/lesson-video.png` });
await page.locator('.lesson-pane').evaluate((el) => { el.scrollTop = el.scrollHeight; });
await page.waitForTimeout(300);
await page.screenshot({ path: `${shots}/lesson-sources.png` });

// existing data from the earlier version: empty outlines, one edited, one old-seed lesson
const starter = JSON.parse(fs.readFileSync('dist/starter.json', 'utf8'));
const old = JSON.parse(JSON.stringify(s));
for (const l of Object.values(old.lessons)) { l.content = ''; delete l.videos; delete l.sources; delete l.related; delete l.seedV; }
old.lessons.s1m0l1.content = 'MY OWN WORDS'; // written by the learner before "edited" existed
old.lessons.s2m0l0.content = 'Edited later'; old.lessons.s2m0l0.edited = true;
delete old.meta.settings.contentVersion;
old.progress.s0m0l0 = { ...(old.progress.s0m0l0 || { id: 's0m0l0' }), completedAt: '2026-12-01T10:00:00.000Z' };
await page.close();
const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx2.addInitScript((d) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('productlab.v1', JSON.stringify(d)); sessionStorage.setItem('seeded', '1'); } }, old);
page = await ctx2.newPage();
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(URL + '#home');
await page.getByRole('button', { name: 'Load the lessons' }).click();
await page.waitForTimeout(1200);
s = await state();
const l2 = Object.values(s.lessons);
ok(s.lessons.s1m0l1.content === 'MY OWN WORDS', 'update: learner-written lesson kept');
ok(s.lessons.s2m0l0.content === 'Edited later', 'update: edited lesson kept');
ok((s.lessons.s1m0l1.sources || []).length >= 2, 'update: kept lesson still gets sources');
ok(l2.filter((l) => l.content.length > 1500).length === 99, `update: 99 lessons filled (${l2.filter((l) => l.content.length > 1500).length})`);
ok(s.progress.s0m0l0.completedAt === '2026-12-01T10:00:00.000Z', 'update: progress untouched');
ok(!(await page.getByRole('button', { name: 'Load the lessons' }).count()), 'update: banner gone afterwards');
await page.reload(); await page.waitForTimeout(500);
ok(!(await page.getByRole('button', { name: 'Load the lessons' }).count()), 'update: banner stays gone after reload');
ok(starter.contentVersion === 2, 'starter: content version 2');

// mobile
await page.setViewportSize({ width: 390, height: 800 });
await page.goto(URL + '#lesson'); await page.waitForTimeout(600);
ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'mobile: lesson has no sideways scroll');
await page.screenshot({ path: `${shots}/lesson-mobile.png` });
ok(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
await browser.close();
console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED');
process.exit(failed ? 1 : 0);
