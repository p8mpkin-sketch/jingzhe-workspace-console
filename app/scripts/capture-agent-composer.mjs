#!/usr/bin/env node
// Screenshots for the Agent composer and session rail rework (2026-12-02), fixtures only.
//   Every width (1440 / 1024 / 760 / 390) × light / dark: start view, a session, a running session, eight lines (the
//   240 px cap), send refused 403 and 429, rail page 2, a status filter, a search with no result, list loading / unread /
//   403 / stale (rail scenes open the rail drawer below 1024), and the rail drawer (760 / 390) or the inspector drawer
//   (1440 / 1024): 14 × 8 = 112. The workbench composer of this build and of --baseline at 1440 / 760: 4.
// Usage: node scripts/capture-agent-composer.mjs --base http://localhost:4181/v2/ --baseline http://localhost:4180/v2/
//          --out ../docs/screenshots/v3/agent-composer
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import fs from 'node:fs';
import path from 'node:path';
import { resolve as fixture } from './fixtures/api.mjs';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:4181/v2/');
const baseline = arg('baseline', 'http://localhost:4180/v2/');
const out = arg('out', 'agent-composer-shots');
fs.mkdirSync(out, { recursive: true });

const NOW = Math.floor(Date.now() / 1000);
const ST = ['idle', 'done', 'running', 'failed', 'waiting_approval'];
const MANY = Array.from({ length: 63 }, (_, i) => ({ id: `v${i}`, title: `会话 ${i} · 审计 Wallet 高危发现与修复优先级`, status: ST[i % 5], task_id: 100 + (i % 7),
  preview: i % 3 ? '汇总硬编码密钥与证书，列出文件位置、置信度和用途；未验证项单独标注，等待人工复核，并给出下一步核对建议。' : '',
  created_at: NOW - i * 3600, updated_at: NOW - i * 3600, risk: { critical: i % 4, high: i % 3, medium: 1, low: 0, total: (i % 4) + (i % 3) + 1 } }));
const LIST = /^\/api\/agent\/sessions$/;
// v1 (done): one finished turn, so the session scene has a transcript above the docked composer.
const DONE = { session: { id: 'v1', title: MANY[1].title, status: 'done', mode: 'agent', task_id: 101 }, running: false, last_seq: 4, events: [],
  nodes: [{ id: 'u1', seq: 1, kind: 'user', text: 'Wallet 有哪些高危发现？按修复优先级列出。' },
    { id: 't2', seq: 2, kind: 'tool', call_id: 'c2', tool_call_id: 'c2', name: 'list_findings', args: { task_id: 101, severity: 'high' }, status: 'success', summary: '读取 4 条发现', data: [], citations: [{ task_id: 101, ref: 'findings' }] },
    { id: 'a3', seq: 3, kind: 'assistant', text: '共 4 条高危发现，建议按以下顺序核对：\n\n1. 硬编码的支付密钥（2 处）\n2. 证书固定缺失\n3. 调试标志开启\n\n未验证项已单独标注，等待人工复核。' },
    { id: 'end4', seq: 4, kind: 'turn_end' }] };
const doneSnap = async (req, url) => (req.method() === 'GET' && /\/api\/agent\/sessions\/v1\/snapshot$/.test(url.pathname) ? json(200, DONE) : undefined);
const json = (status, body) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });
const click = (page, sel) => page.locator(sel).first().click({ timeout: 4000 }).then(() => true, () => false);
const lines = (n) => Array.from({ length: n }, (_, i) => `第 ${i + 1} 行：核对 ${i % 2 ? '证书固定' : '硬编码密钥'} 的出处与用途`).join('\n');

const browser = await chromium.launch();
let n = 0;
const missed = [];
/** route(req, url, hits) may return a fulfill object; hits counts GETs of the session list. */
async function shoot(name, { width = 1440, theme = 'light', route = '/agent', root = base, many = false, handle = null, wait = 2200, then = null, el = null, mask = null } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: width <= 390 ? 844 : 900 }, deviceScaleFactor: 1, colorScheme: theme });
  await ctx.addInitScript((t) => { try { localStorage.setItem('token', 'fixture-token'); localStorage.setItem('apksec-theme', t); } catch {} }, theme);
  const page = await ctx.newPage();
  const hits = { list: 0 };
  await page.route('**/api/**', async (r) => {
    const req = r.request(); const url = new URL(req.url());
    if (/\/stream$|send_stream$/.test(url.pathname)) return r.fulfill({ status: 200, contentType: 'text/event-stream', body: '' });
    if (req.method() === 'GET' && LIST.test(url.pathname)) hits.list++;
    const own = handle ? await handle(req, url, hits) : undefined;
    if (own) return r.fulfill(own);
    if (many && req.method() === 'GET' && LIST.test(url.pathname)) return r.fulfill(json(200, MANY));
    const body = fixture(req.method(), url);
    return r.fulfill(typeof body === 'string' ? { status: 200, contentType: 'text/plain; charset=utf-8', body } : json(200, body ?? {}));
  });
  await page.goto(root + '#' + route); await page.waitForTimeout(wait);
  if (then) { const done = await then(page); if (done === false) missed.push(`${name}-${width}-${theme}`); }
  await page.mouse.move(2, 2); await page.waitForTimeout(400);
  const file = path.join(out, `${name}-${width}-${theme}.png`);
  if (el) {
    const loc = page.locator(el).first();
    if (await loc.count()) await loc.screenshot({ path: file, animations: 'disabled', ...(mask ? { mask: [page.locator(mask)] } : {}) }); else { missed.push(`${name}-${width}-${theme} (no ${el})`); await page.screenshot({ path: file }); }
  } else await page.screenshot({ path: file });
  n++;
  await ctx.close();
}

const openSession = (id) => async (page) => click(page, `[data-agent-session-item="${id}"]`);
const sendRefused = (status) => async (req, url) => (req.method() === 'POST' && /\/messages$/.test(url.pathname)
  ? json(status, { detail: status === 429 ? '请求过于频繁，请稍后再试' : '没有向这个会话发送消息的权限' }) : undefined);
const typeAndSend = async (page) => { await page.locator('[data-agent-composer] [data-composer-input]').first().fill('导出 Wallet 的高危发现'); await page.keyboard.press('Enter'); await page.waitForTimeout(900); };

const listGet = (req, url) => req.method() === 'GET' && LIST.test(url.pathname);
for (const width of [1440, 1024, 760, 390]) for (const theme of ['light', 'dark']) {
  // Below 1024 the rail is a drawer: rail scenes open it first and leave it open; session scenes pick a row in it.
  const rail = async (page) => { if (width >= 1024) return true; const ok = await click(page, '[data-agent-session-toggle]'); await page.waitForTimeout(500); return ok; };
  const o = { width, theme };
  await shoot('start', o);
  await shoot('session', { ...o, many: true, handle: doneSnap, then: async (page) => (await rail(page)) && click(page, '[data-agent-session-item="v1"]') });
  await shoot('running', { ...o, then: async (page) => (await rail(page)) && openSession('a2')(page) });
  await shoot('eight-lines', { ...o, then: async (page) => { await page.locator('[data-agent-composer] [data-composer-input]').first().fill(lines(11)); await page.waitForTimeout(300); } });
  await shoot('send-403', { ...o, handle: sendRefused(403), then: typeAndSend });
  await shoot('send-429', { ...o, handle: sendRefused(429), then: typeAndSend });
  await shoot('rail-page-2', { ...o, many: true, then: async (page) => (await rail(page)) && click(page, '[data-agent-page-next]') });
  await shoot('rail-filter-done', { ...o, many: true, then: async (page) => (await rail(page)) && click(page, '[data-agent-status="done"]') });
  await shoot('rail-no-result', { ...o, many: true, then: async (page) => { const ok = await rail(page); await page.locator('[data-agent-search]').first().fill('没有这个会话'); await page.waitForTimeout(500); return ok; } });
  await shoot('list-loading', { ...o, wait: 900, handle: async (req, url) => { if (listGet(req, url)) { await new Promise((r) => setTimeout(r, 8000)); return json(200, MANY); } }, then: rail });
  await shoot('list-unread', { ...o, handle: async (req, url) => (listGet(req, url) ? json(500, { detail: 'fixture failure' }) : undefined), then: rail });
  await shoot('list-forbidden', { ...o, handle: async (req, url) => (listGet(req, url) ? json(403, { detail: 'fixture: forbidden' }) : undefined), then: rail });
  await shoot('list-stale', { ...o, handle: async (req, url, hits) => (listGet(req, url) ? (hits.list > 1 ? json(500, { detail: 'fixture failure' }) : json(200, MANY)) : undefined),
    then: async (page) => { const ok = await click(page, '[data-agent-refresh]'); await page.waitForTimeout(1200); return ok && rail(page); } });
  if (width < 1024) await shoot('rail-drawer', { ...o, many: true, then: rail });
  else await shoot('inspector-drawer', { ...o, then: async (page) => { const ok = await openSession('a2')(page); await page.waitForTimeout(800); const t = await click(page, '[data-agent-inspector-toggle]'); await page.waitForTimeout(600); return ok && t; } });
}
for (const width of [1440, 760]) for (const [tag, root] of [['after', base], ['before', baseline]]) {
  // The run timer counts from fixture times stamped per request, so it is masked in both builds.
  await shoot(`workbench-composer-${tag}`, { width, root, route: '/projects/1/sessions/41', wait: 3200, el: '[data-composer]', mask: '[data-composer] [data-composer-timer]' });
}
await browser.close();
console.log(`capture-agent-composer: ${n} screenshots in ${out}`);
if (missed.length) { console.log(`not reached: ${missed.join(', ')}`); process.exit(1); }
