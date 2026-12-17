// End-to-end check of V1 against the built app. Run: npx vite preview --port 4173 & node scripts/e2e.mjs
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const URL = process.env.URL || 'http://localhost:4173/';
const shots = process.env.SHOTS || '/tmp';
let failed = 0;
const ok = (cond, name) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}`); if (!cond) failed++; };

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const state = () => page.evaluate(() => JSON.parse(localStorage.getItem('productlab.v1') || '{}'));
const settle = () => page.waitForTimeout(450);

await page.goto(URL);
await page.getByRole('button', { name: 'Install the Product Management Academy' }).click();
await page.getByRole('heading', { name: /Good (morning|afternoon|evening)|Still up/ }).waitFor();
await settle();
let s = await state();
ok(Object.keys(s.stages).length === 9 && Object.keys(s.lessons).length === 101, 'install: 9 stages and 101 lessons stored');
ok(await page.getByText('What is a product?').first().isVisible(), 'home: continue-learning shows first lesson');
await page.screenshot({ path: `${shots}/home.png` });

// daily question
await page.locator('#daily-answer').fill('I can tell an output from an outcome.');
await page.getByRole('button', { name: 'Save answer' }).click();
await settle();
ok(Object.values((await state()).wins)[0]?.text.includes('outcome'), 'home: daily answer saved');

// lesson: open, read, note, complete
await page.getByRole('button', { name: 'Start lesson' }).click();
await page.getByRole('heading', { name: 'What is a product?' }).waitFor();
ok(await page.getByRole('heading', { name: 'Learning objectives' }).isVisible(), 'lesson: content renders');
ok(await page.locator('.prose table').first().isVisible(), 'lesson: markdown table renders');
await page.screenshot({ path: `${shots}/lesson.png` });
await page.locator('.lesson-pane').evaluate((el) => { el.scrollTop = (el.scrollHeight - el.clientHeight) * 0.5; });
await page.waitForTimeout(1300);
await page.locator('#lesson-note').fill('A product is a repeatable solution. See [[Output vs Outcome]].');
await page.waitForTimeout(1000);
s = await state();
const lecture = Object.values(s.notes).find((n) => n.category === 'Lecture Notes');
ok(lecture?.lessonId === 's0m0l0' && lecture.body.includes('repeatable'), 'lesson: note autosaved and linked to lesson');
ok(Math.abs(s.progress.s0m0l0.scroll - 0.5) < 0.05, 'lesson: reading position saved');
ok(!s.progress.s0m0l0.completedAt, 'lesson: opening does not complete it');
await page.getByRole('button', { name: 'Mark as complete' }).click();
await settle();
s = await state();
ok(!!s.progress.s0m0l0.completedAt, 'lesson: marked complete');
// active time: stay active for a while
for (let i = 0; i < 32; i++) { await page.mouse.move(400 + i, 300); await page.waitForTimeout(1000); }
s = await state();
ok(Object.values(s.sessions)[0]?.total >= 30, 'lesson: active study time recorded');

// next lesson + resume after reload
await page.getByRole('button', { name: 'Next', exact: false }).last().click();
await page.getByRole('heading', { name: 'What a Product Manager actually does' }).waitFor();
await settle();
await page.reload();
await page.getByRole('heading', { name: 'What a Product Manager actually does' }).waitFor();
ok(true, 'persistence: reload reopens the lesson I was reading');
await page.goto(URL + '#home'); await page.reload();
await page.getByRole('heading', { name: /Good|Still up/ }).waitFor();
ok(await page.locator('.resume h2').innerText() === 'What a Product Manager actually does', 'persistence: resume target survives reload');
ok((await page.locator('.streak .num').innerText()) === '1', 'streak: 1 after completing a lesson');
await page.goto(URL + '#lesson'); await page.reload();
await page.getByRole('heading', { name: 'What a Product Manager actually does' }).waitFor();
ok(true, 'lesson: #lesson reopens last lesson');
// reading position: restored on an unfinished lesson, top on a finished one
await page.locator('.lesson-pane').evaluate((el) => { el.scrollTop = (el.scrollHeight - el.clientHeight) * 0.4; });
await page.waitForTimeout(1300);
await page.locator('.outline-item', { hasText: 'What is a product?' }).click();
await page.waitForTimeout(500);
ok(await page.locator('.lesson-pane').evaluate((el) => el.scrollTop) === 0, 'lesson: a completed lesson reopens at the top');
await page.locator('.outline-item', { hasText: 'What a Product Manager actually does' }).click();
await page.waitForTimeout(500);
const frac = await page.locator('.lesson-pane').evaluate((el) => el.scrollTop / (el.scrollHeight - el.clientHeight));
ok(Math.abs(frac - 0.4) < 0.06, `lesson: reading position restored (${frac.toFixed(2)})`);

// lesson editing (outline lesson)
await page.locator('#outline-stage').selectOption('s1');
await page.locator('.outline-item', { hasText: 'Jobs-to-be-Done' }).click();
await page.getByRole('button', { name: 'Edit', exact: true }).click();
await page.locator('#lesson-content').fill('## JTBD\n\nPeople hire products. See [[Jobs-to-be-Done]].');
await page.waitForTimeout(900);
await page.getByRole('button', { name: 'Done', exact: true }).click();
ok(await page.locator('.prose a.wikilink', { hasText: 'Jobs-to-be-Done' }).isVisible(), 'lesson: edited content saved with wikilink');
await page.locator('.prose a.wikilink').click();
await page.locator('#note-title').waitFor();
ok(await page.locator('#note-title').inputValue() === 'Jobs-to-be-Done', 'lesson: wikilink opens the note');

// notes: backlinks, create, link, rename, search
ok(await page.locator('.note-side').getByRole('button', { name: 'Product Discovery' }).isVisible(), 'notes: backlinks listed');
await page.screenshot({ path: `${shots}/note.png` });
await page.getByRole('button', { name: 'New note' }).first().click();
await page.locator('#note-title').fill('Kano Model');
await page.locator('#note-body').click();
await page.locator('#note-body').fill('Delighters decay. Related: [[Jobs-to-be-Done]] and [[Prioritisation]].');
await page.waitForTimeout(900);
await page.locator('#note-tags').fill('framework, Prioritisation');
await page.locator('#note-tags').blur();
await settle();
s = await state();
const kano = Object.values(s.notes).find((n) => n.title === 'Kano Model');
ok(kano?.body.includes('Delighters') && kano.tags.join() === 'framework,prioritisation', 'notes: new note, body and tags saved');
ok(await page.locator('.note-side .link.missing', { hasText: 'Prioritisation' }).isVisible(), 'notes: unresolved link shown as not written');
// rename target and check link follows
await page.locator('.note-side').getByRole('button', { name: 'Jobs-to-be-Done' }).click();
await page.locator('#note-title').fill('JTBD');
await page.locator('#note-title').blur();
await settle();
s = await state();
ok(Object.values(s.notes).find((n) => n.title === 'Kano Model').body.includes('[[JTBD]]'), 'notes: renaming a note rewrites links to it');
await page.locator('#notes-search').fill('delighters');
ok(await page.locator('.note-item').count() === 1, 'notes: search filters the list');
await page.locator('#notes-search').fill('');

// quick capture -> inbox -> file
await page.getByRole('button', { name: 'Quick capture' }).click();
await page.getByRole('radio', { name: 'Question' }).click();
await page.locator('#capture-text').fill('How do PMs decide when research is enough?');
await page.getByRole('button', { name: 'Save to inbox' }).click();
await page.locator('#notes-filter').selectOption('inbox');
await page.locator('.note-item').first().click();
await page.getByRole('button', { name: 'File note' }).click();
await settle();
s = await state();
ok(Object.values(s.notes).find((n) => n.title.startsWith('How do PMs')).inbox === false, 'capture: saved to inbox, then filed');

// graph
await page.getByRole('tab', { name: 'Knowledge graph' }).click();
await page.waitForTimeout(600);
ok(await page.locator('.graph canvas').isVisible(), 'graph: canvas rendered');
await page.screenshot({ path: `${shots}/graph.png` });

// command palette
await page.keyboard.press('Control+k');
await page.locator('#palette-q').fill('opportunity solution');
await page.keyboard.press('Enter');
await page.waitForTimeout(400);
ok(/Opportunity Solution/.test(await page.locator('h1, #note-title').first().evaluate((e) => e.value || e.innerText)), 'palette: search opens a result');

// curriculum: progress, edit, reorder, add, delete
await page.goto(URL + '#curriculum'); await page.reload();
await page.getByRole('heading', { name: 'Product Management Academy' }).waitFor();
ok((await page.locator('.overview').innerText()).includes('1 of 101'), 'curriculum: course progress counts completed lesson');
await page.screenshot({ path: `${shots}/curriculum.png` });
await page.getByRole('button', { name: 'Edit curriculum' }).click();
const m0 = page.locator('.stage').first().locator('.module').first();
await m0.getByRole('button', { name: 'Move lesson down' }).first().click();
await settle();
s = await state();
ok(s.lessons.s0m0l0.order === 1 && s.lessons.s0m0l1.order === 0, 'curriculum: reorder with arrows');
// drag lesson from module 0 to module 1 (before its first lesson)
{ // start the drag before the pointer travels, so the grabbed row is the one under the handle
  const grip = await m0.locator('.lesson-row .grip').first().boundingBox();
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
  await page.mouse.down();
  await page.mouse.move(grip.x + grip.width / 2 + 6, grip.y + grip.height / 2 + 6, { steps: 3 });
  await page.locator('.stage').first().locator('.module').nth(1).locator('.lesson-row').first().hover();
  await page.mouse.up();
}
await settle();
s = await state();
ok(s.lessons.s0m0l1.moduleId === 's0m1' && s.lessons.s0m0l1.order === 0, 'curriculum: drag a lesson to another module');
await m0.getByRole('button', { name: 'Add lesson' }).click();
await m0.getByLabel('Lesson title').last().fill('My custom lesson');
await m0.getByLabel('Lesson title').last().blur();
await settle();
s = await state();
ok(Object.values(s.lessons).some((l) => l.title === 'My custom lesson' && l.moduleId === 's0m0'), 'curriculum: add and rename a lesson');
await m0.getByRole('button', { name: 'Delete lesson' }).last().click();
await page.getByRole('button', { name: 'Delete lesson', exact: true }).last().click();
await settle();
ok(!Object.values((await state()).lessons).some((l) => l.title === 'My custom lesson'), 'curriculum: delete a lesson after confirming');
await page.getByRole('button', { name: 'Edit stage details' }).first().click();
await page.locator('#stage-weeks').fill('3');
await page.getByRole('button', { name: 'Save stage' }).click();
await settle();
ok((await state()).stages.s0.weeks === 3, 'curriculum: stage details saved');
await page.getByRole('button', { name: 'Add stage' }).click();
await settle();
ok(Object.keys((await state()).stages).length === 10, 'curriculum: add a stage');
await page.getByRole('button', { name: 'Done editing' }).click();

// settings: goal, demo clear, backup shape, theme
await page.goto(URL + '#preferences'); await page.reload();
await page.locator('#set-goal').fill('45'); await page.locator('#set-goal').blur();
await page.locator('#set-theme').selectOption('dark');
await settle();
ok(await page.evaluate(() => document.documentElement.getAttribute('data-theme')) === 'dark', 'settings: dark theme applied');
await page.screenshot({ path: `${shots}/settings-dark.png` });
const dl = page.waitForEvent('download');
await page.getByRole('button', { name: /Download full backup/ }).click();
const file = await (await dl).path();
const backup = JSON.parse((await import('node:fs')).readFileSync(file, 'utf8'));
ok(backup.app === 'product-lab' && Object.keys(backup.data.lessons).length === 101, 'backup: JSON export holds all data');
await page.getByRole('button', { name: 'Clear demo content' }).click();
await page.getByRole('button', { name: 'Clear demo content' }).last().click();
await settle();
s = await state();
ok(!Object.values(s.notes).some((n) => n.demo) && Object.values(s.notes).some((n) => n.title === 'Kano Model'), 'demo: cleared without touching my notes');
// restore
await page.locator('#restore-file').setInputFiles(file);
await page.getByRole('button', { name: 'Replace with backup' }).click();
await settle();
ok(Object.values((await state()).notes).some((n) => n.demo), 'backup: restore brings the data back');
await page.goto(URL + '#home'); await page.reload();
await page.waitForTimeout(500);
await page.screenshot({ path: `${shots}/home-dark.png` });

// mobile
const m = await browser.newContext({ viewport: { width: 390, height: 800 }, storageState: await ctx.storageState() });
const mp = await m.newPage();
mp.on('pageerror', (e) => errors.push('mobile: ' + e.message));
await mp.goto(URL);
await mp.waitForTimeout(600);
ok(await mp.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'mobile: home has no sideways scroll');
await mp.screenshot({ path: `${shots}/m-home.png` });
await mp.getByRole('button', { name: 'Open menu' }).click();
await mp.getByRole('button', { name: 'My Lessons' }).click();
await mp.waitForTimeout(500);
ok(await mp.locator('#lesson-note').count() === 1, 'mobile: lesson with notes below');
await mp.screenshot({ path: `${shots}/m-lesson.png` });
await mp.goto(URL + '#notes'); await mp.reload(); await mp.waitForTimeout(400);
await mp.locator('.note-item').first().click();
ok(await mp.locator('#note-title').isVisible(), 'mobile: note opens full width');
await mp.screenshot({ path: `${shots}/m-note.png` });

ok(errors.length === 0, `no console or page errors ${errors.length ? JSON.stringify(errors.slice(0, 5)) : ''}`);
await browser.close();
console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED');
process.exit(failed ? 1 : 0);
