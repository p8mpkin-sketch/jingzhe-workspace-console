#!/usr/bin/env node
// Evaluation progress block (session overview): screenshots, overflow, focus and busy-state checks.
// Gallery states need `npx vite --port 5174` (dev/eval-progress.html); the real overview needs
// `npx vite preview --port 4173` answered from fixtures. Optional --baseline URL (a preview of the previous
// build) compares the overview's request list: the block must add no request.
// Usage: node scripts/capture-eval-progress.mjs --out ../docs/screenshots/eval-progress [--baseline http://localhost:4175/v2/]
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { resolve as fixture } from './fixtures/api.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const gallery = arg('gallery', 'http://localhost:5174/v2/dev/eval-progress.html');
const base = arg('base', 'http://localhost:4173/v2/');
const baseline = arg('baseline', '');
const out = path.resolve(arg('out', '.ui-shots/eval-progress'));
fs.mkdirSync(out, { recursive: true });
const WIDTHS = [1722, 1440, 1280, 1024, 760, 390];
const THEMES = ['light', 'dark'];
const STATES = ['ready', 'partial', 'paused', 'completed', 'loading', 'error', 'empty'];
const browser = await chromium.launch();
const problems = [];
let checks = 0;
const ok = (cond, msg) => { checks += 1; if (!cond) problems.push(msg); };
const overflow = (page) => page.evaluate(() => {
  const d = document.documentElement; const b = document.querySelector('[data-eval-progress]');
  const inner = b ? [...b.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > b.getBoundingClientRect().right + 1).length : 0;
  return { doc: d.scrollWidth - d.clientWidth, inner };
});

// 1. Gallery: every state at every width and theme.
for (const theme of THEMES) for (const w of WIDTHS) {
  const page = await browser.newPage({ viewport: { width: w, height: 900 } });
  page.on('pageerror', (e) => problems.push(`gallery pageerror ${e.message}`));
  for (const st of STATES) {
    await page.goto(`${gallery}?state=${st}&theme=${theme}`); await page.waitForSelector('[data-eval-progress]', { timeout: 10000 });
    await page.waitForTimeout(150);
    const o = await overflow(page);
    ok(o.doc <= 1 && o.inner === 0, `overflow ${st} @${w} ${theme}: doc ${o.doc}, inner ${o.inner}`);
    ok((await page.getAttribute('[data-eval-progress]', 'data-state')) === (st === 'paused' || st === 'completed' ? 'ready' : st), `data-state ${st} @${w}`);
    const h = await page.evaluate(() => document.querySelector('[data-eval-progress]').getBoundingClientRect().height);
    ok(h >= 119, `min height ${h} ${st} @${w}`);
    if (st === 'loading') ok(!/\b0\b/.test(await page.innerText('[data-eval-progress]')), `loading shows a zero @${w}`);
    if (w <= 760) {
      const small = await page.$$eval('[data-eval-progress] button', (bs) => bs.filter((b) => b.getBoundingClientRect().height < 44).length);
      ok(small === 0, `${small} button(s) under 44 px ${st} @${w}`);
    }
    if (['ready', 'partial', 'paused', 'loading', 'error', 'empty'].includes(st) && [1440, 1024, 760, 390].includes(w) || (st === 'ready')) {
      await (await page.$('[data-eval-progress]')).screenshot({ path: path.join(out, `gallery-${st}-${w}-${theme}.png`) });
    }
  }
  // Partial: missing values are an em dash, never 0.
  await page.goto(`${gallery}?state=partial&theme=${theme}`); await page.waitForSelector('[data-eval-progress]');
  for (const k of ['confirmed', 'negative', 'unchecked', 'blocked']) ok((await page.innerText(`[data-eval-count="${k}"]`)).includes('—'), `partial ${k} not — @${w}`);
  // Keyboard: every action is reachable by Tab, in order, with a visible focus indicator.
  await page.goto(`${gallery}?state=ready&theme=${theme}`); await page.waitForSelector('[data-eval-progress]');
  const seen = [];
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Tab');
    const f = await page.evaluate(() => { const a = document.activeElement; const cs = getComputedStyle(a); return { act: a?.getAttribute('data-eval-action'), ring: (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || cs.boxShadow !== 'none' }; });
    if (f.act && seen.includes(f.act)) break;
    if (f.act) { seen.push(f.act); ok(f.ring, `no focus ring on ${f.act} @${w} ${theme}`); }
  }
  ok(seen.join(',') === 'run,coverage,reviews', `tab order ${seen.join(',')} @${w} ${theme}`);
  // Busy: Enter on run → disabled + aria-busy until the callback settles; other actions blocked; no success copy.
  await page.focus('[data-eval-action="run"]'); await page.keyboard.press('Enter'); await page.waitForTimeout(100);
  const busy = await page.evaluate(() => { const b = document.querySelector('[data-eval-action="run"]'); return { dis: b.disabled, aria: b.getAttribute('aria-busy'), text: b.textContent, others: [...document.querySelectorAll('[data-eval-action]')].filter((x) => !x.disabled).length, body: document.querySelector('[data-eval-progress]').textContent }; });
  ok(busy.dis && busy.aria === 'true' && busy.text.includes('处理中') && busy.others === 0, `busy state wrong @${w} ${theme}: ${JSON.stringify({ ...busy, body: undefined })}`);
  ok(!/成功|已启动|已暂停成功/.test(busy.body), `success copy while busy @${w}`);
  if ([1440, 760, 390].includes(w)) await (await page.$('[data-eval-progress]')).screenshot({ path: path.join(out, `gallery-busy-${w}-${theme}.png`) });
  await page.waitForTimeout(1700);
  ok(await page.evaluate(() => !document.querySelector('[data-eval-action="run"]').disabled), `run stays busy after the callback settled @${w}`);
  await page.close();
}

// 2. Real overview (fixtures): block sits below the three cards, no overflow, nothing auto-focused.
async function openApp(url, theme, w, record) {
  const ctx = await browser.newContext({ viewport: { width: w, height: w <= 760 ? 2200 : 1300 }, colorScheme: theme });
  await ctx.addInitScript((t) => { try { localStorage.setItem('apksec-theme', t); localStorage.setItem('token', 'fixture-token'); } catch {} }, theme);
  const page = await ctx.newPage();
  await page.route('**/api/**', async (route) => {
    const req = route.request(); const u = new URL(req.url());
    record?.push(`${req.method()} ${u.pathname}`);
    if (/\/stream$|send_stream$/.test(u.pathname)) return route.fulfill({ status: 200, contentType: 'text/event-stream', body: '' });
    const body = fixture(req.method(), u);
    if (typeof body === 'string') return route.fulfill({ status: 200, contentType: 'text/plain; charset=utf-8', body });
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });
  page.on('pageerror', (e) => problems.push(`app pageerror ${e.message}`));
  await page.goto(`${url}#/pentest/project/1/session/40?view=overview`);
  return { ctx, page };
}
for (const theme of THEMES) for (const w of WIDTHS) {
  const { ctx, page } = await openApp(base, theme, w);
  await page.waitForSelector('[data-eval-progress]', { timeout: 15000 }); await page.waitForTimeout(1200);
  const m = await page.evaluate(() => {
    const block = document.querySelector('[data-eval-progress]').getBoundingClientRect();
    const cards = [...document.querySelectorAll('[data-soc-col]')].map((c) => c.getBoundingClientRect());
    const d = document.documentElement;
    return { below: cards.every((c) => block.top >= c.bottom - 1), cards: cards.length, doc: d.scrollWidth - d.clientWidth,
      focusInBlock: !!document.activeElement?.closest('[data-eval-progress]'), state: document.querySelector('[data-eval-progress]').getAttribute('data-state') };
  });
  ok(m.cards === 3 && m.below, `block not below the three cards @${w} ${theme}`);
  ok(m.doc <= 1, `app overflow ${m.doc} @${w} ${theme}`);
  ok(!m.focusInBlock, `block auto-focused @${w}`);
  ok(m.state === 'partial', `app state ${m.state} @${w}`);
  // Full-page shot: expand the overview's own scroll container.
  await page.addStyleTag({ content: '[data-soc-panel]{height:auto!important;overflow:visible!important}.wb-surface,.wb-main,.wb-body,[data-wb-root]{height:auto!important;overflow:visible!important}' });
  await page.screenshot({ path: path.join(out, `overview-${w}-${theme}.png`), fullPage: true });
  await ctx.close();
}

// 3. Requests: the overview's first-load request list must equal the previous build's.
if (baseline) {
  const list = async (url) => { const rec = []; const { ctx, page } = await openApp(url, 'light', 1440, rec); await page.waitForTimeout(3000); await ctx.close(); return [...new Set(rec)].sort(); };
  const [now, before] = [await list(base), await list(baseline)];
  const added = now.filter((x) => !before.includes(x)); const removed = before.filter((x) => !now.includes(x));
  ok(added.length === 0 && removed.length === 0, `requests differ: +${added.join(' ')} -${removed.join(' ')}`);
  fs.writeFileSync(path.join(out, 'requests.json'), JSON.stringify({ now, before }, null, 2));
}
await browser.close();
console.log(`${checks - problems.length}/${checks} checks passed`);
if (problems.length) { console.log(problems.join('\n')); process.exitCode = 1; }
