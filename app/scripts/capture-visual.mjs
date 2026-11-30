#!/usr/bin/env node
// Dev-only: the key scenes of the visual-system rework, on fixtures, for before / after comparison.
//   node scripts/capture-visual.mjs --base http://localhost:4173/v2/ --out dir
// Scenes (light and dark): rail expanded, collapsed and as the phone drawer; overview first screen; project filters;
// task table with 更多筛选 open; report filters; the slow first-read notice (project list held for 4 s).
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

async function open(theme, width, height, { rail = null, hold = null } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, colorScheme: theme });
  await ctx.addInitScript(([t, r]) => { try { localStorage.setItem('apksec-theme', t); localStorage.setItem('token', 'fixture-token'); if (r != null) localStorage.setItem('jz.rail', r); } catch {} }, [theme, rail]);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/api/**', async (route) => {
    const req = route.request(); const url = new URL(req.url());
    if (/\/stream$|send_stream$/.test(url.pathname)) return route.fulfill({ status: 200, contentType: 'text/event-stream', body: '' });
    const body = fixture(req.method(), url);
    if (hold && hold(url)) await new Promise((r) => setTimeout(r, 4000));
    return (typeof body === 'string' ? route.fulfill({ status: 200, contentType: 'text/plain; charset=utf-8', body }) : route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })).catch(() => {});
  });
  return { ctx, page };
}
const shot = (page, name) => page.screenshot({ path: path.join(out, name) });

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
