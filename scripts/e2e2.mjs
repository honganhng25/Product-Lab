// End-to-end check of V2–V5 against the built app. Run: npx vite preview --port 4173 & node scripts/e2e2.mjs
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
const settle = (ms = 500) => page.waitForTimeout(ms);
const nav = async (label) => { await page.locator('.sidebar .nav-item', { hasText: label }).click(); await settle(250); };
const shot = (n) => page.screenshot({ path: `${shots}/${n}.png` });
const vals = (o) => Object.values(o || {});

await page.goto(URL);
await page.getByRole('button', { name: 'Install the Product Management Academy' }).click();
await page.getByRole('heading', { name: /Good (morning|afternoon|evening)|Still up/ }).waitFor();
await settle();
let s = await state();
ok(vals(s.cards).length === 8 && vals(s.assignments).length === 1 && vals(s.projects).length === 1 && vals(s.teardowns).length === 1 && vals(s.plan).length === 5, 'install: demo assignment, project, teardown, 8 cards, week plan');
ok(vals(s.plan).every((p) => /^\d{4}-\d\d-\d\d$/.test(p.date)) && /^\d{4}/.test(s.assignments['demo-a0'].due), 'install: relative days became real dates');
ok(await page.getByText('8 flashcards due').isVisible(), 'home: schedule shows due flashcards');
ok(await page.locator('[aria-label="Learning focus"]').getByText('Review 8 due flashcards').isVisible(), 'home: next action recommends the review');
ok(await page.locator('[aria-label="Learning focus"]').getByText('Analyse three digital products').isVisible(), 'home: pending assignment shown');
ok(!(await page.locator('.sidebar').getByText('Planned').count()), 'sidebar: no planned placeholders left');
await shot('v2-home');

// ----- assignments
await nav('Assignments');
await page.locator('.note-item', { hasText: 'Analyse three digital products' }).click();
await page.locator('#as-draft').fill('Version one: Spotify solves discovery of music. My inference.');
await page.getByRole('button', { name: 'Submit version 1' }).click();
await settle();
s = await state();
ok(s.assignments['demo-a0'].submissions.length === 1 && s.assignments['demo-a0'].status === 'Submitted', 'assignment: version 1 submitted, status Submitted');
const scoreRows = page.locator('.version').first().locator('.rubric-row:not(.total)');
if (!(await scoreRows.count())) await page.locator('.version-head').first().click();
const n = await scoreRows.count();
for (let i = 0; i < n; i++) await scoreRows.nth(i).getByRole('radio', { name: '2', exact: true }).click();
await page.getByRole('button', { name: 'Revision required' }).click();
await settle();
s = await state();
ok(n === 8 && s.assignments['demo-a0'].status === 'Revision Required' && Object.keys(s.assignments['demo-a0'].submissions[0].feedback.scores).length === 8, 'assignment: 8 rubric scores saved, revision required');
await page.getByRole('button', { name: 'Start a revision from version 1' }).click();
await page.locator('#as-draft').fill('Version two: with sources, and inferences marked.');
await page.getByRole('button', { name: 'Submit version 2' }).click();
await settle();
await page.getByRole('button', { name: 'Show side by side' }).click();
ok(await page.locator('.compare').getByText('Version one').isVisible() && await page.locator('.compare').getByText('Version two').isVisible(), 'assignment: two versions compared side by side');
await shot('v2-assignment');
const rows2 = page.locator('.version').first().locator('.rubric-row:not(.total)');
if (!(await rows2.count())) await page.locator('.version-head').first().click();
for (let i = 0; i < 8; i++) await rows2.nth(i).getByRole('radio', { name: '4', exact: true }).click();
await page.getByRole('button', { name: 'Accept and complete' }).click();
await settle();
s = await state();
ok(s.assignments['demo-a0'].status === 'Completed' && s.assignments['demo-a0'].submissions.length === 2, 'assignment: accepted and completed with 2 versions kept');
// new assignment via palette
await page.keyboard.press('Control+k');
await page.locator('#palette-q').fill('Add assignment');
await page.keyboard.press('Enter');
await settle();
ok(vals((await state()).assignments).length === 2, 'palette: Add assignment creates one');
await page.locator('.note-title').fill('Interview five students');
await page.locator('.note-title').blur();
await settle(900);
ok(vals((await state()).assignments).some((a) => a.title === 'Interview five students'), 'records: title autosaves');
await page.getByRole('button', { name: 'Delete assignment' }).click();
await page.getByRole('button', { name: /^Delete/ }).last().click();
await settle();
ok(vals((await state()).assignments).length === 1, 'records: delete asks first, then removes');

// ----- revision
await nav('Revision Center');
ok(await page.getByRole('heading', { name: '8 cards to review' }).isVisible(), 'revision: 8 due');
await page.getByRole('button', { name: 'Start review' }).click();
await page.keyboard.press('Space');
ok(await page.locator('.rate-row').isVisible(), 'revision: space shows the answer');
await shot('v3-flashcard');
await page.locator('.rate-btn', { hasText: 'Easy' }).click();
for (let i = 0; i < 5; i++) { await page.getByRole('button', { name: 'Show answer' }).click(); await page.locator('.rate-btn', { hasText: i === 0 ? 'Again' : 'Good' }).click(); }
await settle();
s = await state();
const reviewed = vals(s.cards).filter((c) => c.fsrs);
const easy = reviewed.find((c) => c.fsrs.due - Date.now() > 3 * 86400000);
ok(reviewed.length === 6 && !!easy, 'revision: 6 cards scheduled, Easy pushed days ahead');
ok(vals(s.reviews)[0]?.total === 6 && vals(s.reviews)[0]?.again === 1, 'revision: review log counts ratings');
await page.getByRole('button', { name: 'End session' }).click();
await settle();
ok(await page.locator('.streak.on').isVisible(), 'streak: assignment and 5+ reviews count today');
// cards: create by hand
await page.getByRole('tab', { name: /Flashcards/ }).click();
await page.getByRole('button', { name: 'New', exact: true }).click();
await settle();
ok(vals((await state()).cards).length === 9, 'cards: new card created');
// explain it back
await page.getByRole('tab', { name: /Explain/ }).click();
await page.getByRole('button', { name: 'New', exact: true }).click();
await settle();
ok(vals((await state()).explains).length === 1, 'explain-back: entry created');
await shot('v3-explain');

// ----- lesson flashcard
await nav('My Lessons');
await page.getByRole('button', { name: 'Mark as complete' }).click();
await page.locator('#make-card').click();
await page.locator('#fc-front').fill('What is a product?');
await page.locator('#fc-back').fill('A repeatable solution to a problem.');
await page.getByRole('button', { name: 'Add flashcard' }).click();
await settle();
ok(vals((await state()).cards).some((c) => c.lessonId && c.front === 'What is a product?'), 'lesson: flashcard created and linked to the lesson');

// ----- projects, teardowns, decisions
await nav('Projects');
await page.locator('.note-item', { hasText: 'Sample PRD project' }).click();
ok(await page.locator('.steps li.now').count() === 1, 'project: stage progress shown');
await page.locator('.note-side select').first().selectOption('Completed');
await settle(900);
ok((await state()).projects['demo-p0'].status === 'Completed', 'project: status saved');
const gen = page.getByRole('button', { name: /case study/i }).first();
await gen.click();
await settle(800);
s = await state();
ok((s.projects['demo-p0'].caseStudy || '').includes('study-group'), 'portfolio: case study drafted from the project sections');
await shot('v5-project');
await page.getByRole('tab', { name: /teardown/i }).click();
ok(await page.locator('.note-item', { hasText: 'language-learning' }).isVisible(), 'teardown: demo teardown listed');
await page.getByRole('tab', { name: /decision/i }).click();
await page.getByRole('button', { name: 'New', exact: true }).first().click();
await page.locator('.note-title').fill('Cut chat from the MVP');
await page.locator('.rec-scroll textarea').nth(5).fill('At least 3 attendees in half of sessions.');
await page.locator('.rec-scroll textarea').nth(6).fill('Only a quarter reached 3 attendees.');
await page.locator('.note-title').click();
await settle(1000);
s = await state();
const dec = vals(s.decisions)[0];
ok(dec?.title === 'Cut chat from the MVP' && dec.expected && dec.actual, 'decision: expected and actual outcome recorded');
await page.locator('#decisions-filter').selectOption('3');
ok(await page.locator('.note-item .tag', { hasText: 'Reviewed' }).isVisible(), 'decision: moves to Reviewed once the outcome is written');
await shot('v5-decision');

// ----- planner
await nav('Weekly Planner');
ok(await page.locator('.plan-item').count() >= 1, 'planner: demo plan shown');
const todaySec = page.locator('.plan-day.today');
await todaySec.getByRole('button', { name: 'Add' }).click();
await todaySec.getByLabel('Kind of activity').selectOption('Reading');
await todaySec.getByRole('textbox', { name: 'Activity' }).fill('Read The Mom Test ch. 1');
await todaySec.getByRole('button', { name: 'Add', exact: true }).click();
await settle();
ok(vals((await state()).plan).some((p) => p.title.includes('Mom Test')), 'planner: activity added to today');
const item = todaySec.locator('.plan-item', { hasText: 'Mom Test' });
await item.getByRole('button', { name: 'Mark as done' }).click();
await settle();
ok(vals((await state()).plan).find((p) => p.title.includes('Mom Test')).done, 'planner: activity completed');
await page.getByRole('button', { name: 'List' }).click();
const mv = page.locator('.plan-item', { hasText: 'Mom Test' }).getByLabel('Move to another day');
const opts = await mv.locator('option').evaluateAll((o) => o.map((x) => x.value));
const before = await mv.inputValue();
const target = opts.find((v) => v !== before);
await mv.selectOption(target);
await settle();
ok(vals((await state()).plan).find((p) => p.title.includes('Mom Test')).date === target, 'planner: activity rescheduled to another day');
await page.getByRole('button', { name: 'Week', exact: true }).click();
await shot('v2-planner');

// ----- focus timer
await page.getByRole('button', { name: 'Focus' }).click();
await page.locator('#focus-min').fill('1');
await page.locator('#focus-label').fill('Interview guide');
await page.getByRole('button', { name: 'Start', exact: true }).click();
ok(await page.locator('.focus-pill.running').isVisible(), 'focus: timer runs in the top bar');
await nav('Home');
ok(await page.locator('.focus-pill.running').isVisible(), 'focus: keeps running across screens');
await page.evaluate(() => { const f = JSON.parse(localStorage.getItem('productlab.focus')); f.resumedAt -= 14 * 60000; f.planned = 3600; localStorage.setItem('productlab.focus', JSON.stringify(f)); });
await page.reload();
await page.locator('.focus-pill').waitFor();
ok(await page.locator('.focus-pill.running').isVisible(), 'focus: survives a reload');
await page.getByRole('button', { name: 'Finish focus session now' }).click();
await settle(300);
ok(await page.locator('#focus-log').inputValue() === '14', 'focus: proposes the elapsed minutes');
await page.locator('#focus-log').fill('99');
ok(await page.locator('#focus-log').inputValue() === '14', 'focus: cannot log more than the timer ran');
await page.locator('#focus-log').fill('12');
await page.getByRole('button', { name: 'Log session' }).click();
await settle();
s = await state();
const day = vals(s.sessions)[0];
ok(day.focusSessions?.[0]?.secs === 720 && day.total >= 720, 'focus: confirmed minutes logged to today');

// ----- journal
await nav('Learning Journal');
await page.getByRole('button', { name: 'New', exact: true }).first().click();
const words = Array.from({ length: 60 }, (_, i) => `word${i}`).join(' ');
await page.locator('.rec-scroll textarea').first().fill(words);
await page.locator('.note-title').click();
await settle(1200);
s = await state();
ok(vals(s.journal).length === 1 && vals(s.activity).some((d) => d.items.some((i) => i.type === 'journal_written')), 'journal: 50+ word reflection saved and counted');
await page.getByRole('tab', { name: /timeline/i }).click();
ok(await page.locator('.tl li').count() >= 3, 'journal: timeline built from recorded events');
await shot('v3-timeline');

// ----- resources
await nav('Resources');
ok(await page.locator('.note-item').count() === 4, 'resources: demo reading list');
await page.locator('.note-item').first().click();
await page.locator('.note-side .rate').nth(3).click();
await settle(900);
ok(vals((await state()).resources).some((r) => r.rating === 4), 'resources: rating saved');

// ----- analytics
await nav('Analytics');
ok(await page.locator('.tile').count() >= 4, 'analytics: overview tiles');
await shot('v4-analytics');
await page.getByRole('tab', { name: 'Competencies' }).click();
ok(await page.locator('.radar-card svg').isVisible(), 'analytics: skills radar drawn');
ok(await page.locator('.comp-list > li', { hasText: 'Product Thinking' }).getByText(/Emerging|Developing/).isVisible(), 'competency: level comes from the completed assignment');
await page.locator('.comp-list > li', { hasText: 'Product Thinking' }).locator('.comp-head').click();
ok(await page.locator('.comp-list').getByText('Analyse three digital products').isVisible(), 'competency: evidence lists the assignment');
await shot('v4-competencies');
await page.getByRole('tab', { name: /Goals/ }).click();
await page.getByRole('button', { name: 'Add the six starter milestones' }).click();
await settle();
ok(vals((await state()).goals).filter((g) => g.kind === 'milestone').length === 6, 'goals: starter milestones added');
await page.locator('.checks').first().getByRole('button', { name: 'Mark as reached' }).first().click();
await page.locator('#ch-title').fill('Review cards on 10 days');
await page.locator('#ch-title').locator('xpath=ancestor::*[contains(@class,"form")][1]').getByRole('button', { name: 'Add' }).click();
await settle();
s = await state();
ok(vals(s.goals).some((g) => g.doneAt) && vals(s.goals).some((g) => g.kind === 'challenge'), 'goals: milestone reached, challenge added');
ok(await page.locator('.badges li.earned').count() >= 1, 'achievements: earned from real outputs');
await shot('v5-goals');
await page.getByRole('tab', { name: 'Overview' }).click();
const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /CSV/ }).click()]);
ok(/\.csv$/.test(dl.suggestedFilename()), 'analytics: CSV export downloads');

// ----- mentor without Claude
await nav('AI Mentor');
ok(await page.getByText('The AI mentor isn’t connected in this view.').isVisible(), 'mentor: says plainly when Claude is not available');

// ----- settings: demo clear and re-add
await page.goto(URL + '#preferences'); await page.reload();
await page.getByRole('button', { name: 'Clear demo content' }).click();
await page.getByRole('button', { name: 'Clear demo content' }).last().click();
await settle();
s = await state();
ok(!vals(s.cards).some((c) => c.demo) && vals(s.cards).length === 2 && vals(s.decisions).length === 1 && vals(s.journal).length === 1, 'demo: cleared everywhere, my own records kept');
await page.getByRole('button', { name: 'Add the example content' }).click();
await settle(900);
ok(vals((await state()).cards).filter((c) => c.demo).length === 8, 'demo: example content can be added back');
await page.reload(); await settle();
ok(vals((await state()).decisions).length === 1 && await page.getByRole('heading', { name: 'Your lab, your data' }).isVisible(), 'persistence: survives reload on the preferences address');

// ----- mobile
await page.setViewportSize({ width: 390, height: 780 });
for (const [h, name] of [['assignments', 'm-assignments'], ['planner', 'm-planner'], ['analytics', 'm-analytics'], ['revision', 'm-revision'], ['home', 'm-home']]) {
  await page.goto(URL + '#' + h); await page.reload(); await settle(400);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  ok(!wide, `mobile: ${h} has no sideways scroll`);
  await shot(name);
}
ok(errors.length === 0, `no page errors ${JSON.stringify(errors.slice(0, 4))}`);
await browser.close();

// ----- mentor and AI review with a stand-in for Claude
const b2 = await chromium.launch(); const p2 = await b2.newPage({ viewport: { width: 1280, height: 800 } });
const e2 = []; p2.on('pageerror', (e) => e2.push(e.message));
await p2.addInitScript(() => {
  const sample = async (input, opts = {}) => {
    window.__last = JSON.stringify(input);
    opts.onText?.({ text: 'Outputs are what ship.', delta: 'Outputs are what ship.' });
    return { text: 'Outputs are what ship. **Outcomes** are what change. What outcome did your last project aim for?' };
  };
  sample.json = async (input) => String(input).includes('flashcards')
    ? [{ front: 'Q1?', back: 'A1' }, { front: 'Q2?', back: 'A2' }]
    : { scores: { problem: 4, empathy: 3, analysis: 3, business: 2, judgment: 3, execution: 4, communication: 5, data: 0 }, strengths: 'Clear structure.', weaknesses: 'No sources.', missing: 'Business model.', mentor: 'Solid start.', revision: 'Add sources.' };
  window.claude = { use: async (name) => (name === 'sample' ? sample : null) };
});
await p2.goto(URL);
await p2.getByRole('button', { name: 'Install the Product Management Academy' }).click();
await p2.locator('.sidebar .nav-item', { hasText: 'AI Mentor' }).click();
await p2.locator('#mentor-input').fill('What is an outcome?');
await p2.getByRole('button', { name: 'Send' }).click();
await p2.locator('.msg.assistant').getByText('Outcomes').waitFor();
const sent = await p2.evaluate(() => window.__last);
ok(sent.includes('Mode TEACHER') && sent.includes('What is a product?'), 'mentor: sends the mode rules and the current lesson as context');
await p2.reload();
await p2.locator('.sidebar .nav-item', { hasText: 'AI Mentor' }).click();
ok(await p2.locator('.msg').count() === 2, 'mentor: conversation saved across reload');
await p2.screenshot({ path: `${shots}/v4-mentor.png` });
await p2.locator('.sidebar .nav-item', { hasText: 'Revision Center' }).click();
await p2.getByRole('tab', { name: 'Flashcards' }).click();
await p2.locator('#gen-src').waitFor();
await p2.locator('#gen-src').selectOption({ index: 1 });
await p2.getByRole('button', { name: 'Generate 6 cards' }).click();
await p2.waitForTimeout(600);
const st2 = () => p2.evaluate(() => JSON.parse(localStorage.getItem('productlab.v1')));
ok(Object.values((await st2()).cards).filter((c) => (c.tags || []).includes('generated') && c.lessonId).length === 2, 'AI: generated cards saved and linked to the lesson');
await p2.locator('.sidebar .nav-item', { hasText: 'Assignments' }).click();
await p2.locator('.note-item').first().click();
await p2.locator('#as-draft').fill('My three teardowns.');
await p2.getByRole('button', { name: 'Submit version 1' }).click();
if (!(await p2.getByRole('button', { name: 'Ask Claude to review' }).count())) await p2.locator('.version-head').first().click();
await p2.getByRole('button', { name: 'Ask Claude to review' }).click();
await p2.waitForTimeout(500);
ok(await p2.locator('.version').first().locator('.rubric-row').first().locator('.rate.on').count() >= 1 && (await p2.locator('.version textarea').first().inputValue()).length > 0, 'AI: review fills the rubric as a draft for me to confirm');
ok(!(await st2()).assignments['demo-a0'].submissions[0].feedback, 'AI: draft feedback is not saved until I confirm it');
await p2.screenshot({ path: `${shots}/v2-ai-review.png` });

ok(e2.length === 0, `mentor: no page errors ${JSON.stringify(e2.slice(0, 3))}`);
await b2.close();

console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED');
process.exit(failed ? 1 : 0);
