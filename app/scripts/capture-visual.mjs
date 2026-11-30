#!/usr/bin/env node
// Dev-only: the key scenes of the visual-system rework, on fixtures, for before / after comparison.
//   node scripts/capture-visual.mjs --base http://localhost:4173/v2/ --out dir
// Scenes (light and dark): rail expanded, collapsed and as the phone drawer; overview first screen; project filters;
// task table with 更多筛选 open; report filters; the slow first-read notice (project list held for 4 s).
// --polish captures the visual-polish scenes instead (docs/screenshots/v3/visual-polish): the rail as the phone drawer
// and the desktop column at full and short heights, long project names (injected), the project filter counts while
// loading / on 403 / after the read, and the /reports table at 1024.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');
import { resolve as fixture } from './fixtures/api.mjs';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:4173/v2/');
const out = path.resolve(arg('out', '.ui-shots/visual'));
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const errors = [];

async function open(theme, width, height, { rail = null, hold = null, status = null, longNames = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, colorScheme: theme });
  await ctx.addInitScript(([t, r]) => { try { localStorage.setItem('apksec-theme', t); localStorage.setItem('token', 'fixture-token'); if (r != null) localStorage.setItem('jz.rail', r); } catch {} }, [theme, rail]);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/api/**', async (route) => {
    const req = route.request(); const url = new URL(req.url());
    if (/\/stream$|send_stream$/.test(url.pathname)) return route.fulfill({ status: 200, contentType: 'text/event-stream', body: '' });
    let body = fixture(req.method(), url);
    if (longNames && url.pathname === '/api/pentest/projects' && Array.isArray(body)) body = body.map((x, i) => (i < LONG.length ? { ...x, name: LONG[i] } : x));
    if (hold && hold(url)) await new Promise((r) => setTimeout(r, 4000));
    const st = status && status(url, req.method());
    if (st) return route.fulfill({ status: st, contentType: 'application/json', body: JSON.stringify({ detail: st === 403 ? 'forbidden' : 'error' }) }).catch(() => {});
    return (typeof body === 'string' ? route.fulfill({ status: 200, contentType: 'text/plain; charset=utf-8', body }) : route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })).catch(() => {});
  });
  return { ctx, page };
}
const shot = (page, name) => page.screenshot({ path: path.join(out, name) });
const LONG = ['Example Holdings 2026 年度移动应用安全评估（集团总部与华东区子公司合并项目）', 'ExampleHoldingsMobileBankingSecurityAssessment2026Q4'];

if (process.argv.includes('--polish')) {
  for (const theme of ['light', 'dark']) {
    for (const [w, h] of [[390, 844], [760, 1024], [390, 520], [760, 520]]) {
      const o = await open(theme, w, h);
      await o.page.goto(base + '#/tasks'); await o.page.waitForTimeout(1800);
      await o.page.locator('[data-nav-open]').first().click().catch(() => {}); await o.page.waitForTimeout(500);
      await shot(o.page, `drawer-${w}x${h}-${theme}.png`); await o.ctx.close();
    }
    for (const h of [900, 520]) {
      const o = await open(theme, 1440, h, { rail: '0' });
      await o.page.goto(base + '#/projects'); await o.page.waitForTimeout(1800);
      await shot(o.page, `rail-1440x${h}-${theme}.png`); await o.ctx.close();
    }
    for (const w of [1440, 1280, 1024, 760, 390]) {
      const o = await open(theme, w, w === 390 ? 844 : 900, { longNames: true });
      await o.page.goto(base + '#/projects'); await o.page.waitForTimeout(1800);
      await o.page.locator('main [data-name]').first().scrollIntoViewIfNeeded().catch(() => {}); await o.page.waitForTimeout(200);
      await shot(o.page, `projects-long-names-${w}-${theme}.png`); await o.ctx.close();
    }
    for (const w of [1440, 390]) {
      const h = w === 390 ? 844 : 900;
      let o = await open(theme, w, h, { hold: (u) => u.pathname === '/api/pentest/projects' });
      await o.page.goto(base + '#/projects'); await o.page.waitForTimeout(1500);
      await shot(o.page, `projects-counts-loading-${w}-${theme}.png`); await o.ctx.close();
      o = await open(theme, w, h, { status: (u) => (u.pathname === '/api/pentest/projects' ? 403 : null) });
      await o.page.goto(base + '#/projects'); await o.page.waitForTimeout(1800);
      await shot(o.page, `projects-counts-403-${w}-${theme}.png`); await o.ctx.close();
      o = await open(theme, w, h);
      await o.page.goto(base + '#/projects'); await o.page.waitForTimeout(1800);
      await shot(o.page, `projects-counts-read-${w}-${theme}.png`); await o.ctx.close();
    }
    for (const [w, q, n] of [[1024, '', 'all'], [1024, '?scope=project', 'project'], [1024, '?scope=single', 'single'], [1440, '', 'all'], [390, '', 'all']]) {
      const o = await open(theme, w, w === 390 ? 844 : 900);
      await o.page.goto(base + '#/reports' + q); await o.page.waitForTimeout(1800);
      await o.page.locator('main [data-report-table]').first().scrollIntoViewIfNeeded().catch(() => {}); await o.page.waitForTimeout(200);
      await shot(o.page, `reports-${n}-${w}-${theme}.png`); await o.ctx.close();
    }
  }
  await browser.close();
  console.log(`polish scenes → ${out}; page errors: ${errors.length}${errors.length ? ' :: ' + errors.slice(0, 3).join(' | ') : ''}`);
  process.exit(0);
}

for (const theme of ['light', 'dark']) {
  let o = await open(theme, 1440, 900, { rail: '0' });
  await o.page.goto(base + '#/dashboard'); await o.page.waitForTimeout(1800);
  await shot(o.page, `rail-expanded-${theme}.png`); await shot(o.page, `overview-first-screen-${theme}.png`); await o.ctx.close();

  o = await open(theme, 1440, 520, { rail: '0' });
  await o.page.goto(base + '#/dashboard'); await o.page.waitForTimeout(1800);
  await shot(o.page, `rail-short-window-${theme}.png`); await o.ctx.close();

  o = await open(theme, 1440, 900, { rail: '1' });
  await o.page.goto(base + '#/projects'); await o.page.waitForTimeout(1800);
  await shot(o.page, `rail-collapsed-${theme}.png`); await o.ctx.close();

  o = await open(theme, 390, 844);
  await o.page.goto(base + '#/tasks'); await o.page.waitForTimeout(1800);
  await o.page.locator('[data-nav-open]').first().click().catch(() => {}); await o.page.waitForTimeout(500);
  await shot(o.page, `rail-phone-drawer-${theme}.png`); await o.ctx.close();

  o = await open(theme, 1440, 900);
  await o.page.goto(base + '#/projects?risk=high'); await o.page.waitForTimeout(1800);
  await shot(o.page, `projects-filters-${theme}.png`); await o.ctx.close();

  o = await open(theme, 1440, 900);
  await o.page.goto(base + '#/tasks'); await o.page.waitForTimeout(1800);
  await shot(o.page, `tasks-table-${theme}.png`);
  if (await o.page.locator('[data-filter-more-toggle]').count()) { await o.page.click('[data-filter-more-toggle]'); await o.page.waitForTimeout(300); await shot(o.page, `tasks-more-filters-${theme}.png`); }
  await o.ctx.close();

  o = await open(theme, 1440, 900);
  await o.page.goto(base + '#/reports'); await o.page.waitForTimeout(1800);
  await shot(o.page, `reports-filters-${theme}.png`); await o.ctx.close();

  o = await open(theme, 1440, 900, { hold: (u) => u.pathname === '/api/pentest/projects' });
  await o.page.goto(base + '#/projects'); await o.page.waitForTimeout(2900);
  await shot(o.page, `slow-first-read-${theme}.png`);
  await o.page.waitForTimeout(2500); await shot(o.page, `slow-first-read-arrived-${theme}.png`); await o.ctx.close();
}
await browser.close();
console.log(`scenes → ${out}; page errors: ${errors.length}${errors.length ? ' :: ' + errors.slice(0, 3).join(' | ') : ''}`);
