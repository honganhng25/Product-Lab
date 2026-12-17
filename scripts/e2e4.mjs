// A learner's first session, start to finish, on desktop and phone. Checks the study path and the guide.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const URL = process.env.URL || 'http://localhost:4173/';
const shots = process.env.SHOTS || '/tmp';
let failed = 0;
const ok = (c, n) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${n}`); if (!c) failed++; };
const b = await chromium.launch();
for (const [dev, vp] of [['desktop', { width: 1366, height: 768 }], ['phone', { width: 390, height: 780 }]]) {
  const ctx = await b.newContext({ viewport: vp, hasTouch: dev === 'phone' });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const state = () => p.evaluate(() => JSON.parse(localStorage.getItem('productlab.v1') || '{}'));
  const step = (sel) => p.locator('.path-step', { hasText: sel });
  await p.goto(URL);
  ok((await p.locator('.setup').innerText()).includes('101 written'), `${dev}: setup describes the full curriculum`);
  await p.getByRole('button', { name: 'Install the Product Management Academy' }).click();
  await p.waitForTimeout(900);
  // guide from Home
  await p.locator('#guide-link').click();
  await p.getByRole('heading', { name: 'Use every lesson fully' }).waitFor();
  ok(await p.locator('.guide-part').count() === 5, `${dev}: guide has five parts`);
  await p.screenshot({ path: `${shots}/${dev}-guide.png` });
  await p.getByRole('button', { name: 'Open Weekly Planner' }).click();
  await p.waitForTimeout(300);
  ok(p.url().endsWith('#planner'), `${dev}: guide button opens the planner`);
  if (dev === 'phone') { await p.getByRole('button', { name: 'Open menu' }).click(); }
  await p.locator('.nav-item', { hasText: 'How to study' }).click();
  await p.getByRole('button', { name: 'Go to my lesson' }).click();
  await p.locator('.study-path').waitFor();
  // study path starts empty, with Watch as the next step
  ok(await p.locator('.path-step.ok').count() === 0, `${dev}: study path starts with nothing ticked`);
  ok(await step('Watch').evaluate((e) => e.classList.contains('next')), `${dev}: Watch is highlighted as the next step`);
  await p.screenshot({ path: `${shots}/${dev}-path-start.png` });
  await p.locator('.video input[type=checkbox]').first().check();
  await p.waitForTimeout(300);
  ok(await step('Watch').evaluate((e) => e.classList.contains('ok')), `${dev}: Watch ticks after marking the video watched`);
  // read to the end
  ok(!(await step('Read').evaluate((e) => e.classList.contains('ok'))), `${dev}: Read is not ticked by opening the lesson`);
  await p.evaluate(() => { const els = [document.querySelector('.lesson-pane'), document.querySelector('.lesson')]; const el = els.find((e) => e && e.scrollHeight > e.clientHeight + 4); el.scrollTop = el.scrollHeight; });
  await p.waitForTimeout(500);
  ok(await step('Read').evaluate((e) => e.classList.contains('ok')), `${dev}: Read ticks after reaching the end`);
  // notes via the path
  await step('Write notes').click();
  await p.waitForTimeout(700);
  ok(await p.evaluate(() => document.activeElement?.id === 'lesson-note'), `${dev}: Write notes jumps to the notes box and focuses it`);
  ok(await p.locator('#lesson-note').evaluate((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight; }), `${dev}: notes box is on screen`);
  await p.locator('#lesson-note').fill('A product is anything that solves a problem for a person and can sustain itself. The project is the temporary work that builds it. Output is what we ship, outcome is the change in behaviour.');
  await p.waitForTimeout(1000);
  ok(await step('Write notes').evaluate((e) => e.classList.contains('ok')), `${dev}: Write notes ticks after writing`);
  // flashcard
  await p.locator('#make-card').click();
  await p.locator('#fc-front').fill('Why is output different from outcome?');
  await p.locator('#fc-back').fill('Output is what the team ships. Outcome is the change in user behaviour it causes.');
  await p.getByRole('button', { name: 'Add flashcard' }).click();
  await p.waitForTimeout(400);
  ok(await step('Make flashcards').evaluate((e) => e.classList.contains('ok')), `${dev}: Make flashcards ticks after adding a card`);
  let s = await state();
  ok(!s.progress.s0m0l0?.completedAt, `${dev}: lesson is still not complete after all that`);
  // complete
  await step('Mark complete').click();
  await p.waitForTimeout(600);
  await p.getByRole('button', { name: 'Mark as complete' }).click();
  await p.waitForTimeout(500);
  ok(await p.locator('.path-step.ok').count() === 6, `${dev}: all six steps ticked after completing`);
  await p.evaluate(() => { for (const e of [document.querySelector('.lesson-pane'), document.querySelector('.lesson')]) if (e) e.scrollTop = 0; });
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${shots}/${dev}-path-done.png` });
  // next lesson, then review the new card
  await p.getByRole('button', { name: 'Next', exact: false }).last().click();
  await p.waitForTimeout(400);
  ok(await p.locator('.path-step.ok').count() === 0, `${dev}: next lesson starts with a fresh study path`);
  await p.goto(URL + '#revision'); await p.waitForTimeout(500);
  await p.screenshot({ path: `${shots}/${dev}-revision.png` });
  await p.goto(URL + '#home'); await p.waitForTimeout(500);
  s = await state();
  ok(Object.values(s.progress).filter((x) => x.completedAt).length === 1, `${dev}: one lesson recorded as completed`);
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${dev}: no sideways scroll`);
  // keyboard: study path reachable by Tab
  if (dev === 'desktop') {
    await p.goto(URL + '#lesson'); await p.locator('.study-path').waitFor();
    let hit = false;
    for (let i = 0; i < 60 && !hit; i++) { await p.keyboard.press('Tab'); hit = await p.evaluate(() => document.activeElement?.classList.contains('path-step')); }
    ok(hit, 'desktop: study path reachable with the keyboard');
    await p.keyboard.press('Enter');
    // dark mode contrast of the path
    await p.emulateMedia({ colorScheme: 'dark' });
    await p.waitForTimeout(300);
    await p.screenshot({ path: `${shots}/desktop-path-dark.png` });
  }
  ok(errors.length === 0, `${dev}: no console errors` + (errors.length ? ': ' + errors.slice(0, 2).join(' | ') : ''));
  await ctx.close();
}
await b.close();
console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED');
process.exit(failed ? 1 : 0);
