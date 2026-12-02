#!/usr/bin/env node
// Before / after screenshots for the high-density rework (2026-12-02): six scenes of the workbench at 1440 / 1024 /
// 760 / 390 in light and dark, plus the terminal at 1280 and 1680 (light): 50 per build. Fixtures only; the terminal
// gets the 6,000 hook events of fixtures/density.mjs through a route override.
// Usage: node scripts/capture-density.mjs --base http://localhost:4174/v2/ --out ../docs/screenshots/v3/density/before
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import fs from 'node:fs';
import path from 'node:path';
import { resolve as fixture } from './fixtures/api.mjs';
import { hookPage } from './fixtures/density.mjs';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:4173/v2/');
const out = arg('out', 'density-shots');
fs.mkdirSync(out, { recursive: true });
const LIVE = '/projects/1/sessions/41';
const tryClick = (page, sel) => page.click(sel, { timeout: 3000 }).then(() => true, () => false);

const SCENES = [
  { key: 'terminal', route: `${LIVE}?view=raw`, big: true, wait: 2600, then: async (page) => { await page.locator('[data-terminal-line][data-log-level="error"]').first().click({ timeout: 3000 }).catch(() => {}); } },
  { key: 'findings', route: `${LIVE}?view=findings` },
  { key: 'rulecards', route: `${LIVE}?view=rulecards`, then: async (page) => { await tryClick(page, '[data-rule-toggle]'); } },
  { key: 'graph-lanes', route: `${LIVE}?view=graph`, then: async (page) => { await tryClick(page, '[data-ev-lane="component"] [data-ev-lane-toggle]'); await tryClick(page, '[data-ev-node="comp:PayActivity"]'); } },
  { key: 'graph-full', route: `${LIVE}?view=graph`, then: async (page) => { await tryClick(page, '[data-ev-view="full"]'); await page.waitForTimeout(300); await tryClick(page, '[data-ev-full] [data-ev-node="comp:PayActivity"]'); } },
  { key: 'finding-evidence', route: `${LIVE}?view=findings`, then: async (page) => { await tryClick(page, '[data-findings-pane] [role="tab"]:nth-child(2)'); } },
];
const SIZES = [1440, 1024, 760, 390];

const browser = await chromium.launch();
let n = 0;
async function shoot(scene, width, theme) {
  const ctx = await browser.newContext({ viewport: { width, height: width <= 390 ? 844 : 900 }, deviceScaleFactor: 1, colorScheme: theme });
  await ctx.addInitScript((t) => { try { localStorage.setItem('token', 'fixture-token'); localStorage.setItem('apksec-theme', t); } catch {} }, theme);
  const page = await ctx.newPage();
  await page.route('**/api/**', async (r) => {
    const req = r.request(); const url = new URL(req.url());
    if (/\/stream$|send_stream$/.test(url.pathname)) return r.fulfill({ status: 200, contentType: 'text/event-stream', body: '' });
    if (scene.big && req.method() === 'GET' && /\/sessions\/41\/events$/.test(url.pathname) && url.searchParams.get('source') === 'hook') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(hookPage(url)) });
    const body = fixture(req.method(), url);
    return r.fulfill(typeof body === 'string' ? { status: 200, contentType: 'text/plain; charset=utf-8', body } : { status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });
  await page.goto(base + '#' + scene.route); await page.waitForTimeout(scene.wait || 1600);
  if (scene.then) await scene.then(page);
  await page.mouse.move(2, 2); await page.waitForTimeout(400);
  const file = path.join(out, `${scene.key}-${width}-${theme}.png`);
  await page.screenshot({ path: file }); n++;
  await ctx.close();
}
for (const scene of SCENES) for (const w of SIZES) for (const theme of ['light', 'dark']) await shoot(scene, w, theme);
for (const w of [1280, 1680]) await shoot(SCENES[0], w, 'light');
await browser.close();
console.log(`capture-density: ${n} screenshots in ${out}`);
