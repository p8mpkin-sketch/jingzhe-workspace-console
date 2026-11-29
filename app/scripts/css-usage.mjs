// Phase 10 cleanup evidence: which class selectors in the hand-written CSS (src/styles/*.css, feature *.css) match
// nothing. A class counts as used when it appears in the DOM of any of the 51 entries (routes-v3) at 1440 or 390,
// light or dark, or as a string anywhere in src (class names built from strings), or under @media print / @font-face.
// Only classes that are in none of these are listed as removable.
//   node scripts/css-usage.mjs [--base http://localhost:4173/v2/] [--out file.json]
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { resolve as fixture } from './fixtures/api.mjs';
import { ENTRIES } from './routes-v3.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('--base', 'http://localhost:4173/v2/');
const out = arg('--out', null);

const cssFiles = [];
const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (e.name.endsWith('.css')) cssFiles.push(p); } };
walk('src');
const srcText = (() => { const parts = []; const w = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) w(p); else if (/\.(tsx?|jsx?|html)$/.test(e.name)) parts.push(fs.readFileSync(p, 'utf8')); } }; w('src'); parts.push(fs.readFileSync('index.html', 'utf8')); return parts.join('\n'); })();

// Class names per CSS file, skipping @media print and @font-face blocks (kept by rule).
const strip = (css) => { let s = css.replace(/\/\*[\s\S]*?\*\//g, ''); for (const at of ['@media print', '@font-face']) { let i; while ((i = s.indexOf(at)) >= 0) { let j = s.indexOf('{', i), depth = 0, k = j; for (; k < s.length; k++) { if (s[k] === '{') depth++; else if (s[k] === '}' && --depth === 0) break; } s = s.slice(0, i) + s.slice(k + 1); } } return s; };
const declared = new Map();
for (const f of cssFiles) {
  const css = strip(fs.readFileSync(f, 'utf8'));
  for (const m of css.matchAll(/([^{}]+)\{/g)) {
    const sel = m[1]; if (sel.trim().startsWith('@')) continue;
    for (const c of sel.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) { const n = c[1]; if (!declared.has(n)) declared.set(n, new Set()); declared.get(n).add(path.relative('.', f)); }
  }
}

const used = new Set();
const browser = await chromium.launch();
for (const [name, route, kind] of ENTRIES) for (const width of [1440, 390]) for (const theme of ['light', 'dark']) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: theme });
  await ctx.addInitScript(([t, l]) => { if (l) localStorage.setItem('token', 'fixture-token'); localStorage.setItem('apksec-theme', t); }, [theme, kind !== 'login']);
  const page = await ctx.newPage();
  await page.route('**/api/**', (r) => { const req = r.request(); const u = new URL(req.url());
    if (/\/stream$|send_stream$/.test(u.pathname)) return r.fulfill({ status: 200, contentType: 'text/event-stream', body: '' });
    const body = fixture(req.method(), u); return r.fulfill(typeof body === 'string' ? { status: 200, body } : { status: 200, contentType: 'application/json', body: JSON.stringify(body) }); });
  await page.goto(base + '#' + route); await page.waitForTimeout(1800);
  for (const c of await page.evaluate(() => { const s = new Set(); for (const el of document.querySelectorAll('[class]')) for (const c of (el.getAttribute('class') || '').split(/\s+/)) if (c) s.add(c); return [...s]; })) used.add(c);
  await ctx.close();
}
await browser.close();

const rows = [...declared].map(([cls, files]) => ({ cls, files: [...files], dom: used.has(cls), src: new RegExp(`(^|[^\\w-])${cls.replace(/[-]/g, '\\-')}([^\\w-]|$)`).test(srcText) }));
const removable = rows.filter((r) => !r.dom && !r.src);
console.log(`classes in CSS: ${rows.length} · in DOM: ${rows.filter((r) => r.dom).length} · only as source strings: ${rows.filter((r) => !r.dom && r.src).length} · in neither: ${removable.length}`);
for (const r of removable) console.log(`  ${r.cls}  (${r.files.join(', ')})`);
if (out) fs.writeFileSync(out, JSON.stringify({ rows, removable }, null, 1));
