// Exercises the account-database code path against a stand-in for the page runtime's `db`.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const URL = process.env.URL || 'http://localhost:4173/';
const b = await chromium.launch(); const page = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  const load = () => JSON.parse(localStorage.getItem('fake.db') || '{}');
  const save = (d) => localStorage.setItem('fake.db', JSON.stringify(d));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  let calls = 0, inflight = 0, maxInflight = 0, flaky = 3;
  const db = {
    doc: (path) => ({
      set: async (data) => {
        calls++; inflight++; maxInflight = Math.max(maxInflight, inflight); await wait(5); inflight--;
        if (flaky-- > 0) throw { code: 'resource_exhausted', message: 'slow down' };
        const d = load(); d[path] = data; save(d);
      },
      delete: async () => { await wait(5); const d = load(); delete d[path]; save(d); },
    }),
    collection: (coll) => ({
      get: async () => {
        await wait(5);
        const docs = Object.entries(load()).filter(([p]) => p.startsWith(coll + '/')).map(([p, data]) => ({ id: p.split('/')[1], exists: true, data: () => Object.freeze(data), metadata: { fromCache: false } }));
        return { docs, size: docs.length, empty: !docs.length, metadata: { fromCache: false } };
      },
    }),
  };
  window.__stats = () => ({ calls, maxInflight });
  window.claude = { use: async (name) => (name === 'db' ? db : null) };
});
let failed = 0; const ok = (c, n) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${n}`); if (!c) failed++; };
await page.goto(URL);
await page.getByRole('button', { name: 'Install the Product Management Academy' }).click();
await page.locator('.save-status', { hasText: 'Saved to your Claude account' }).waitFor({ timeout: 30000 });
const stored = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('fake.db'))));
ok(stored.filter((p) => p.startsWith('lessons/')).length === 101 && stored.includes('meta/app'), `db: install wrote every document (${stored.length})`);
const st = await page.evaluate(() => window.__stats());
ok(st.maxInflight <= 4, `db: at most 4 writes in flight (${st.maxInflight}), rate-limit errors retried`);
await page.getByRole('button', { name: 'Start lesson' }).click();
await page.getByRole('button', { name: 'Mark as complete' }).click();
await page.locator('#lesson-note').fill('Stored in the account database.');
await page.waitForTimeout(1200);
await page.reload();
await page.locator('.outline-item', { hasText: 'What is a product?' }).click();
await page.getByRole('heading', { name: 'What is a product?' }).waitFor();
ok(await page.locator('#lesson-note').inputValue() === 'Stored in the account database.', 'db: note survives reload');
ok(await page.getByRole('button', { name: 'Mark as not completed' }).isVisible(), 'db: completion survives reload');
ok(!(await page.evaluate(() => localStorage.getItem('productlab.v1'))), 'db: nothing written to browser storage');
ok(errors.length === 0, `no page errors ${JSON.stringify(errors.slice(0, 3))}`);
await b.close(); console.log(failed ? `${failed} FAILED` : 'ALL PASSED'); process.exit(failed ? 1 : 0);
