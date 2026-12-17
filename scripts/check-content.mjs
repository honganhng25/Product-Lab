// Structural check of the researched lesson files. Run: node scripts/check-content.mjs
import { readdirSync, readFileSync } from 'node:fs';
const dir = new URL('./content/', import.meta.url);
const outline = readFileSync(new URL('_outline.txt', dir), 'utf8');
const ids = [...outline.matchAll(/- (s\d+m\d+l\d+) \|/g)].map((m) => m[1]);
const NEED = ['## Learning objectives', '## The concept', '## Worked example', '## Key terms', '## Practice', '## Check yourself', '## Reflect'];
let bad = 0, words = 0, srcs = 0; const hosts = {};
const files = new Set(readdirSync(dir));
for (const id of ids) {
  const p = [];
  if (!files.has(id + '.md')) { console.log(id, 'MISSING'); bad++; continue; }
  const raw = readFileSync(new URL(id + '.md', dir), 'utf8');
  const cut = raw.indexOf('\n---\n');
  if (cut < 0) { console.log(id, 'no header'); bad++; continue; }
  const head = raw.slice(0, cut), body = raw.slice(cut + 5);
  if (!/^summary: .{20,180}$/m.test(head)) p.push('summary');
  if (!/^estMin: \d+$/m.test(head)) p.push('estMin');
  const urls = [...head.matchAll(/^- (.+) \| (\S+)$/gm)];
  const sources = head.split('related:')[0];
  const n = [...sources.matchAll(/^- .+ \| https:\/\/\S+$/gm)].length;
  if (n < 2) p.push(`sources:${n}`);
  for (const [, , u] of urls) { if (!/^https:\/\//.test(u)) p.push('bad url ' + u); else { const h = new URL(u).host; hosts[h] = (hosts[h] || 0) + 1; } }
  for (const s of NEED) if (!body.includes(s)) p.push('no ' + s);
  if (/\[\[/.test(body)) p.push('wikilink');
  if (/https?:\/\//.test(body)) p.push('link in body');
  const w = body.split(/\s+/).length; words += w; srcs += n;
  if (w < 380 || w > 1000) p.push(`words:${w}`);
  const ex = body.split('## Worked example')[1] || '';
  if (p.length) { console.log(id, p.join(', ')); bad++; }
}
console.log(`\n${ids.length} lessons, ${bad} with problems, ${words} words, ${srcs} sources`);
console.log(Object.entries(hosts).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([h, n]) => `${h} ${n}`).join(' | '));
