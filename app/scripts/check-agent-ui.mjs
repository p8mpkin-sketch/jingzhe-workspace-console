#!/usr/bin/env node
// Dev-only acceptance for the Agent composer and session rail rework (on fixtures, after the high-density commit d896976).
//   AC  sizes        the panel composer: 108 px, radius 22 / 18, 44 px round send at the bottom right, text from the top,
//                    240 px at 8 lines and scrolling inside after, one width (960 max) in the start view and in a session
//   AF  focus, keys  focus on arrival (not on touch), focus back after a send, the 1 px brand outline + 1 px ring and no
//                    heavy shadow, Enter / Shift+Enter / IME, stop while running, Escape
//   AL  rail rows    312 / 280 wide, rows >= 72 px, title / summary / meta type and colour roles, two-line summary,
//                    glyph + word status, hairlines instead of cards, the current row (brand-soft + 3 px bar),
//                    hover only changes the ground, ticked rows differ from the current row
//   AP  filter, page status counts, 第 x–y 条，共 n 条, 20 / 50 per page, next / jump, every change back to page 1, the
//                    current session's page when it changes from outside, no numbers while the list is unread or 403,
//                    an empty filter names itself and clears, 按风险 can be turned off again
//   AK  keyboard     ↑ ↓ Home End, Enter and Space open, aria-current, focus visible and never under the pager
//   AR  widths       1680 three panes; 1440 / 1280 / 1024 drawer inspector; 760 / 390 rail drawer; no horizontal
//                    overflow; the tool row stays one line; dark theme
//   AQ  requests     first-load requests equal the start build's; filtering and paging send nothing; the message body is
//                    still {text, model}; no new storage key; the workbench composer is pixel-identical to the start build
// Rules: every wait has a limit; a missing precondition fails, it is never skipped; the total is fixed (PLAN).
// Needs this build on --base (default :4181) and the start build (d896976) on --baseline (default :4180) for AQ.
// Usage: node scripts/check-agent-ui.mjs [--out dir] [--only AC,AF,...] [--base url] [--baseline url]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import fs from 'node:fs';
import path from 'node:path';
import { resolve as fixture } from './fixtures/api.mjs';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:4181/v2/');
const baseline = arg('baseline', 'http://localhost:4180/v2/');
const out = arg('out', '');
const only = arg('only', '').split(',').filter(Boolean);
const want = (g) => !only.length || only.includes(g);
if (out) fs.mkdirSync(out, { recursive: true });

const PLAN = { AC: 16, AF: 12, AL: 14, AP: 16, AK: 8, AR: 20, AQ: 8 };
const LIMIT = { nav: 20000, act: 6000, group: 10 * 60 * 1000, run: 45 * 60 * 1000 };
const results = [];
const groupOf = (name) => (name.match(/^[A-Z]+/) || ['?'])[0];
const first = (e) => String(e?.message || e).split('\n')[0].slice(0, 200);
const ok = (name, pass, detail = '') => { results.push({ name, pass: !!pass, detail: String(detail ?? '') }); console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`); };
const browser = await chromium.launch();
const live = new Set();
const summary = () => {
  const failed = results.filter((r) => !r.pass);
  const groups = {}; for (const r of results) { const g = groupOf(r.name); groups[g] = groups[g] || [0, 0]; groups[g][1]++; if (r.pass) groups[g][0]++; }
  if (out) fs.writeFileSync(path.join(out, 'report.agent-ui.json'), JSON.stringify({ base, total: results.length, failed: failed.length, plan: PLAN, groups, results }, null, 1));
  console.log('\n' + Object.entries(groups).map(([g, [p, t]]) => `${g} ${p}/${t}`).join('   '));
  console.log(`${results.length - failed.length}/${results.length} Agent composer and rail checks passed (fixtures)`);
  return failed.length;
};
async function group(g, body) {
  if (!want(g)) return;
  let timer; let why = '';
  const limit = new Promise((_, rej) => { timer = setTimeout(() => rej(new Error(`group ${g} did not finish within ${LIMIT.group / 60000} min`)), LIMIT.group); });
  try { await Promise.race([body(), limit]); } catch (e) { why = first(e); }
  finally { clearTimeout(timer); for (const c of live) await c.close().catch(() => {}); live.clear(); }
  const done = results.filter((r) => groupOf(r.name) === g).length;
  for (let i = done; i < PLAN[g]; i++) ok(`${g} not reached: check ${i + 1} of ${PLAN[g]}`, false, why ? `the group stopped: ${why}` : 'the group ended before this check');
  if (done > PLAN[g]) ok(`${g} plan: the group ran ${done} checks, the plan says ${PLAN[g]}`, false, 'update PLAN');
}
setTimeout(() => { ok('AQ watchdog: the run did not finish', false, `stopped after ${LIMIT.run / 60000} min`); summary(); process.exit(2); }, LIMIT.run).unref();

// 63 sessions: statuses cycle idle / done / running / failed / waiting_approval, every third without a summary.
const NOW = Math.floor(Date.now() / 1000);
const ST = ['idle', 'done', 'running', 'failed', 'waiting_approval'];
const MANY = Array.from({ length: 63 }, (_, i) => ({ id: `v${i}`, title: `会话 ${i} · 审计 Wallet 高危发现与修复优先级`, status: ST[i % 5], task_id: 100 + (i % 7),
  preview: i % 3 ? '汇总硬编码密钥与证书，列出文件位置、置信度和用途；未验证项单独标注，等待人工复核，并给出下一步核对建议。' : '',
  created_at: NOW - i * 3600, updated_at: NOW - i * 3600, risk: { critical: i % 4, high: i % 3, medium: 1, low: 0, total: (i % 4) + (i % 3) + 1 } }));
const manyOver = (m, u) => (m === 'GET' && u.pathname === '/api/agent/sessions' ? MANY : undefined);
const FAM = { running: (s) => s.status === 'running' || s.status === 'waiting_approval', done: (s) => s.status === 'done' };

/** One page on fixtures. fail / deny: regexes on the path (500 / 403); over(method, url) replaces a fixture body. */
async function open(route, { width = 1440, height = 900, theme = 'light', fail = null, deny = null, over = null, wait = 2200, root = base, touch = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: theme, ...(touch ? { hasTouch: true, isMobile: true } : {}) });
  await ctx.addInitScript((t) => { try { localStorage.setItem('token', 'fixture-token'); localStorage.setItem('apksec-theme', t); } catch {} }, theme);
  live.add(ctx); ctx.setDefaultTimeout(LIMIT.act); ctx.setDefaultNavigationTimeout(LIMIT.nav);
  const page = await ctx.newPage();
  const state = { errors: [], reqs: [], posts: [] };
  page.on('pageerror', (e) => state.errors.push(e.message));
  await page.route('**/api/**', async (r) => {
    const req = r.request(); const url = new URL(req.url());
    if (/\/stream$|send_stream$/.test(url.pathname)) return r.fulfill({ status: 200, contentType: 'text/event-stream', body: '' });
    state.reqs.push(`${req.method()} ${url.pathname}${url.search}`);
    if (req.method() !== 'GET') state.posts.push({ key: `${req.method()} ${url.pathname}`, body: req.postData() || '' });
    if (url.pathname === '/api/me') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ username: 'demo', role: 'admin' }) });
    if (deny && deny.test(url.pathname)) return r.fulfill({ status: 403, contentType: 'application/json', body: '{"detail":"fixture: forbidden"}' });
    if (fail && fail.test(url.pathname)) return r.fulfill({ status: 500, contentType: 'application/json', body: '{"detail":"fixture failure"}' });
    const own = over ? over(req.method(), url) : undefined;
    const body = own !== undefined ? own : fixture(req.method(), url);
    return r.fulfill(typeof body === 'string' ? { status: 200, contentType: 'text/plain; charset=utf-8', body } : { status: 200, contentType: 'application/json', body: JSON.stringify(body ?? {}) });
  });
  await page.goto(root + '#' + route); await page.waitForTimeout(wait);
  return { ctx, page, state };
}
const box = (page, sel) => page.locator(sel).first().boundingBox({ timeout: LIMIT.act }).catch(() => null);
const css = (page, sel, props) => page.locator(sel).first().evaluate((el, ps) => { const c = getComputedStyle(el); return Object.fromEntries(ps.map((p) => [p, c.getPropertyValue(p)])); }, props, { timeout: LIMIT.act }).catch(() => null);
const text = (page, sel) => page.locator(sel).first().textContent({ timeout: LIMIT.act }).then((t) => (t || '').replace(/\s+/g, ' ').trim()).catch(() => '');
const count = (page, sel) => page.locator(sel).count();
const visible = (page, sel) => page.locator(sel).first().isVisible().catch(() => false);
const near = (a, b, d = 2) => typeof a === 'number' && Math.abs(a - b) <= d;
const activeHas = (page, attr) => page.evaluate((a) => !!document.activeElement?.hasAttribute(a), attr);
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const rgb = (page, token) => page.evaluate((t) => { const d = document.createElement('div'); d.style.color = `rgb(var(--jz-${t}))`; document.body.appendChild(d); const v = getComputedStyle(d).color; d.remove(); return v; }, token);
const INPUT = '[data-agent-composer] [data-composer-input]';
const PANEL = '[data-agent-composer] [data-composer-panel]';
const typeLines = async (page, n) => { await page.locator(INPUT).first().fill(Array.from({ length: n }, (_, i) => `第 ${i + 1} 行`).join('\n')); await page.waitForTimeout(200); };
const range = (page) => text(page, '[data-agent-page-range]');
const rowIds = (page) => page.$$eval('[data-agent-session-item]', (els) => els.map((e) => e.getAttribute('data-agent-session-item')));
const shot = async (page, name) => { if (out) await page.screenshot({ path: path.join(out, `${name}.png`) }).catch(() => {}); };

// ═══ AC sizes ═══
await group('AC', async () => {
  const s = await open('/agent');
  const { page } = s;
  ok('AC1 the Agent uses the shared composer in its panel variant', (await page.getAttribute('[data-agent-composer] [data-composer]', 'data-composer-variant').catch(() => null)) === 'panel', '');
  const p0 = await box(page, PANEL);
  ok('AC2 the panel is 108 px high by default', near(p0?.height, 108), `${p0?.height}`);
  ok('AC3 its radius is 22 px at 1440', (await css(page, PANEL, ['border-top-left-radius']))?.['border-top-left-radius'] === '22px', JSON.stringify(await css(page, PANEL, ['border-top-left-radius'])));
  const b = await box(page, '[data-agent-composer] [data-composer-primary]');
  const br = await css(page, '[data-agent-composer] [data-composer-primary]', ['border-top-left-radius']);
  ok('AC4 send is a 44 px circle', near(b?.width, 44, 0.5) && near(b?.height, 44, 0.5) && parseFloat(br?.['border-top-left-radius']) >= 22, `${b?.width}×${b?.height} r ${br?.['border-top-left-radius']}`);
  ok('AC5 send sits at the bottom right of the panel', !!b && !!p0 && p0.x + p0.width - (b.x + b.width) <= 18 && p0.y + p0.height - (b.y + b.height) <= 18, `right ${p0 && b ? p0.x + p0.width - b.x - b.width : '?'} bottom ${p0 && b ? p0.y + p0.height - b.y - b.height : '?'}`);
  const t = await box(page, INPUT);
  ok('AC6 the text starts at the top of the panel', !!t && !!p0 && t.y - p0.y <= 16, `${t && p0 ? t.y - p0.y : '?'} px`);
  await typeLines(page, 8);
  const p8 = await box(page, PANEL);
  ok('AC7 eight lines make the panel 240 px', near(p8?.height, 240), `${p8?.height}`);
  await typeLines(page, 14);
  const p14 = await box(page, PANEL);
  const scrolls = await page.locator(INPUT).first().evaluate((el) => el.scrollHeight > el.clientHeight + 4).catch(() => false);
  ok('AC8 more lines keep 240 px and scroll inside the input', near(p14?.height, 240) && scrolls, `${p14?.height} scrolls ${scrolls}`);
  await page.locator(INPUT).first().fill(''); await page.waitForTimeout(150);
  ok('AC9 clearing the text returns to 108 px', near((await box(page, PANEL))?.height, 108), `${(await box(page, PANEL))?.height}`);
  const heroW = (await box(page, PANEL))?.width;
  ok('AC10 at 1440 the composer is 840 px wide (inspector in a drawer)', near(heroW, 840, 4), `${heroW}`);
  await page.click('[data-agent-session-item="a2"]').catch(() => {}); await page.waitForTimeout(1500);
  const sessW = (await box(page, PANEL))?.width;
  ok('AC11 the start view and a session use the same composer width', near(sessW, heroW, 1) && (await count(page, '[data-agent-empty]')) === 0, `${heroW} / ${sessW}`);
  const dock = await box(page, '[data-agent-dock]'); const main = await box(page, '[data-agent-transcript]');
  ok('AC12 in a session the composer sits at the bottom, under the transcript', !!dock && !!main && dock.y >= main.y + main.height - 1 && dock.y + dock.height >= 900 - 4, `dock ${dock?.y}+${dock?.height}`);
  const cap = await box(page, '[data-agent-composer] [data-composer-chips]'); const p2 = await box(page, PANEL);
  const inside = await page.locator('[data-composer-panel] [data-composer-chips]').count();
  ok('AC13 the session / task line sits above the panel, outside it', !!cap && !!p2 && cap.y + cap.height <= p2.y + 1 && inside === 0, `cap ${cap?.y}+${cap?.height} panel ${p2?.y}`);
  const capText = await text(page, '[data-agent-composer] [data-composer-chips]');
  ok('AC14 it reads 会话 · title · 任务 #id once', /^会话 · 待审批的 Agent 会话 ?· ?任务 #101$/.test(capText) && (capText.match(/会话/g) || []).length === 2, capText);
  ok('AC15 one hint line under the panel; the old second hint is gone', (await count(page, '[data-agent-composer] [data-composer-reason]')) === 1 && !(await page.content()).includes('只查本地 KB。'), '');
  await s.ctx.close();
  const m = await open('/agent', { width: 390 });
  ok('AC16 at 390 the radius is 18 px and the composer is full width', (await css(m.page, PANEL, ['border-top-left-radius']))?.['border-top-left-radius'] === '18px' && near((await box(m.page, PANEL))?.width, 358, 2), `${(await box(m.page, PANEL))?.width}`);
  await shot(m.page, 'ac-390');
});

// ═══ AF focus and keys ═══
await group('AF', async () => {
  const s = await open('/agent');
  const { page, state } = s;
  ok('AF1 the start view focuses the input', await activeHas(page, 'data-composer-input'), '');
  const brand = await rgb(page, 'brand');
  const f = await css(page, PANEL, ['border-top-color', 'box-shadow']);
  ok('AF2 focused: a 1 px brand border plus a 1 px brand ring', f?.['border-top-color'] === brand && /0px 0px 0px 1px/.test(f?.['box-shadow'] || '') && (f?.['box-shadow'] || '').includes(brand.replace('rgb(', '').split(',')[0]), JSON.stringify(f));
  ok('AF3 no heavy shadow: every shadow layer has no blur', !/\d+px \d+px [1-9]\d*px/.test((f?.['box-shadow'] || '').replace(/0px 0px 0px/g, '')), f?.['box-shadow']);
  await page.locator(INPUT).first().press('Escape'); await page.waitForTimeout(150);
  const g = await css(page, PANEL, ['border-top-color']);
  ok('AF4 Escape leaves the input and the outline returns to the hairline', !(await activeHas(page, 'data-composer-input')) && g?.['border-top-color'] !== brand, g?.['border-top-color']);
  await page.locator(INPUT).first().fill('第一行'); await page.locator(INPUT).first().press('Shift+Enter'); await page.waitForTimeout(200);
  ok('AF5 Shift+Enter adds a line and sends nothing', !state.posts.some((p) => /messages$/.test(p.key)) && (await page.locator(INPUT).first().inputValue()).includes('\n'), '');
  await page.locator(INPUT).first().fill('拼音输入中');
  await page.locator(INPUT).first().evaluate((el) => el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, isComposing: true })));
  await page.waitForTimeout(300);
  ok('AF6 Enter while an IME is composing sends nothing', !state.posts.some((p) => /messages$/.test(p.key)), state.posts.map((p) => p.key).join(' | '));
  await page.locator(INPUT).first().fill('Wallet 有哪些高危发现?'); await page.locator(INPUT).first().press('Enter'); await page.waitForTimeout(900);
  const msg = state.posts.filter((p) => /\/api\/agent\/sessions\/a1\/messages$/.test(p.key));
  ok('AF7 Enter sends one POST …/a1/messages', msg.length === 1, state.posts.map((p) => p.key).join(' | '));
  ok('AF8 after the send, focus is back in the input', await activeHas(page, 'data-composer-input'), await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 60)));
  await s.ctx.close();
  const r = await open('/agent');
  await r.page.click('[data-agent-session-item="a2"]').catch(() => {}); await r.page.waitForTimeout(1500);
  const stop = await box(r.page, '[data-agent-composer] [data-composer-primary="stop"]');
  ok('AF9 running: the round button is 停止, 44 px', near(stop?.width, 44, 0.5) && (await r.page.getAttribute('[data-agent-composer] [data-composer-primary="stop"]', 'aria-label').catch(() => '')) === '停止', `${stop?.width}`);
  await r.page.locator(INPUT).first().fill('补充一句'); await r.page.locator(INPUT).first().press('Enter'); await r.page.waitForTimeout(400);
  ok('AF10 running: Enter does not send', !r.state.posts.some((p) => /messages$/.test(p.key)), r.state.posts.map((p) => p.key).join(' | '));
  await r.ctx.close();
  const t = await open('/agent', { width: 390, touch: true });
  ok('AF11 on a touch screen the start view does not focus the input (no keyboard)', !(await activeHas(t.page, 'data-composer-input')), '');
  await t.ctx.close();
  const n = await open('/agent');
  await n.page.locator('[data-agent-search]').focus(); await n.page.click('[data-agent-new]'); await n.page.waitForTimeout(1200);
  ok('AF12 新建 Agent 会话 puts focus in the input', await activeHas(n.page, 'data-composer-input'), await n.page.evaluate(() => document.activeElement?.outerHTML.slice(0, 60)));
});

// ═══ AL rail rows ═══
await group('AL', async () => {
  const s = await open('/agent', { over: manyOver });
  const { page } = s;
  ok('AL1 the rail is 312 px at 1440', near((await box(page, '[data-agent-sidebar]'))?.width, 312, 1), `${(await box(page, '[data-agent-sidebar]'))?.width}`);
  const nb = await box(page, '[data-agent-new]');
  ok('AL2 新建 Agent 会话 is a full-width 40 px primary button', near(nb?.height, 40, 0.5) && nb.width >= 312 - 26, `${nb?.width}×${nb?.height}`);
  const hs = await page.$$eval('[data-agent-session-item]', (els) => els.map((e) => e.getBoundingClientRect().height));
  ok('AL3 every row is at least 72 px', hs.length === 20 && hs.every((h) => h >= 72 - 0.5), hs.slice(0, 6).join(','));
  const [ink, ink2, muted, brandSoft, brand, surface2] = await Promise.all(['ink', 'ink-2', 'muted', 'brand-soft', 'brand', 'surface-2'].map((t) => rgb(page, t)));
  const tt = await css(page, '[data-agent-session-item="v1"] [data-agent-session-title]', ['font-size', 'line-height', 'font-weight', 'color']);
  ok('AL4 title 14/20 semibold ink', tt?.['font-size'] === '14px' && tt?.['line-height'] === '20px' && +tt?.['font-weight'] >= 600 && tt?.color === ink, JSON.stringify(tt));
  const pv = await css(page, '[data-agent-session-item="v1"] [data-agent-session-preview]', ['font-size', 'line-height', 'color', '-webkit-line-clamp']);
  ok('AL5 summary 13/18 ink-2, two lines at most', pv?.['font-size'] === '13px' && pv?.['line-height'] === '18px' && pv?.color === ink2 && pv?.['-webkit-line-clamp'] === '2', JSON.stringify(pv));
  const mt = await css(page, '[data-agent-session-item="v1"] [data-agent-session-meta] .font-mono', ['font-size', 'line-height', 'color', 'font-family']);
  ok('AL6 task number and time 12/16 mono muted', mt?.['font-size'] === '12px' && mt?.['line-height'] === '16px' && mt?.color === muted && /Plex Mono/.test(mt?.['font-family'] || ''), JSON.stringify(mt));
  const st = await page.$$eval('[data-agent-session-status]', (els) => els.slice(0, 5).map((e) => !!e.querySelector('svg') && e.textContent.trim().length > 0));
  ok('AL7 status is a glyph and a word on every row', st.length === 5 && st.every(Boolean), st.join(','));
  const shape = await css(page, '[data-agent-session-item="v1"]', ['border-top-width', 'border-left-width', 'border-bottom-width', 'border-top-left-radius', 'box-shadow']);
  ok('AL8 rows are separated by a hairline, not cards (no radius, no shadow, no side borders)', shape?.['border-top-width'] === '0px' && shape?.['border-left-width'] === '0px' && shape?.['border-bottom-width'] === '1px' && shape?.['border-top-left-radius'] === '0px' && shape?.['box-shadow'] === 'none', JSON.stringify(shape));
  const cur = await css(page, '[data-agent-session-item][aria-current="true"]', ['background-color', 'box-shadow']);
  ok('AL9 the current row: brand-soft ground, 3 px brand bar, aria-current', cur?.['background-color'] === brandSoft && /3px 0px 0px 0px inset/.test(cur?.['box-shadow'] || '') && (cur?.['box-shadow'] || '').startsWith(brand), JSON.stringify(cur));
  const b0 = await box(page, '[data-agent-session-item="v2"]');
  await page.hover('[data-agent-session-item="v2"]'); await page.waitForTimeout(250);
  const hv = await css(page, '[data-agent-session-item="v2"]', ['background-color']); const b1 = await box(page, '[data-agent-session-item="v2"]');
  ok('AL10 hover only changes the ground to surface-2; the layout stays', hv?.['background-color'] === surface2 && JSON.stringify(b0) === JSON.stringify(b1), `${hv?.['background-color']} ${surface2}`);
  ok('AL11 no meaningless #01 index in a row', !(await page.$$eval('[data-agent-session-item]', (els) => els.some((e) => /#0\d\b/.test(e.textContent || '')))), '');
  await page.click('[data-agent-manage]'); await page.click('[data-agent-session-item="v3"]'); await page.waitForTimeout(200);
  const tk = await css(page, '[data-agent-session-item="v3"]', ['background-color', 'box-shadow']);
  const tkBox = await css(page, '[data-agent-session-item="v3"] [data-agent-check]', ['background-color']);
  ok('AL12 a ticked row keeps its ground; only the box fills', tk?.['background-color'] !== brandSoft && tk?.['box-shadow'] === 'none' && tkBox?.['background-color'] === brand, `${tk?.['background-color']} box ${tkBox?.['background-color']}`);
  ok('AL13 the ticked row and the current row look different', JSON.stringify(tk) !== JSON.stringify(cur), '');
  await shot(page, 'al-1440');
  await s.ctx.close();
  const t = await open('/agent', { width: 1024, over: manyOver });
  ok('AL14 the rail is 280 px at 1024', near((await box(t.page, '[data-agent-sidebar]'))?.width, 280, 1), `${(await box(t.page, '[data-agent-sidebar]'))?.width}`);
});

// ═══ AP filter and pages ═══
await group('AP', async () => {
  const s = await open('/agent', { over: manyOver });
  const { page, state } = s;
  const n = (k) => text(page, `[data-agent-status-count="${k}"]`);
  const want = { all: 63, running: MANY.filter(FAM.running).length, done: MANY.filter(FAM.done).length, open: 63 - MANY.filter(FAM.done).length, idle: 63 - MANY.filter(FAM.running).length - MANY.filter(FAM.done).length };
  const got = {}; for (const k of Object.keys(want)) got[k] = +(await n(k));
  ok('AP1 the five status options count the list read', JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got));
  ok('AP2 the pager says 第 1–20 条，共 63 条', (await range(page)) === '第 1–20 条，共 63 条', await range(page));
  await page.click('[data-agent-page-next]'); await page.waitForTimeout(200);
  ok('AP3 next page: 第 21–40 条 and its rows', (await range(page)) === '第 21–40 条，共 63 条' && (await rowIds(page))[0] === 'v20', `${await range(page)} ${(await rowIds(page))[0]}`);
  await page.fill('[data-agent-page-input]', '4'); await page.press('[data-agent-page-input]', 'Enter'); await page.waitForTimeout(200);
  const last = await rowIds(page);
  ok('AP4 jump to page 4: 第 61–63 条, ending with v62', (await range(page)) === '第 61–63 条，共 63 条' && last.length === 3 && last[2] === 'v62', `${await range(page)} ${last.join(',')}`);
  await page.selectOption('[data-agent-page-size]', '50'); await page.waitForTimeout(200);
  ok('AP5 50 per page: 第 1–50 条, 50 rows, back on page 1', (await range(page)) === '第 1–50 条，共 63 条' && (await rowIds(page)).length === 50, await range(page));
  await page.selectOption('[data-agent-page-size]', '20'); await page.click('[data-agent-page-next]'); await page.waitForTimeout(150);
  await page.click('[data-agent-status="done"]'); await page.waitForTimeout(200);
  const doneIds = await rowIds(page);
  ok('AP6 a status filter goes back to page 1 and the total follows it', (await range(page)) === `第 1–${want.done} 条，共 ${want.done} 条` && doneIds.every((id) => MANY.find((m) => m.id === id)?.status === 'done'), await range(page));
  await page.click('[data-agent-status="all"]'); await page.click('[data-agent-page-next]'); await page.waitForTimeout(150);
  await page.fill('[data-agent-search]', '会话 1'); await page.waitForTimeout(200);
  const hits = MANY.filter((m) => m.title.toLowerCase().includes('会话 1')).length;
  ok('AP7 a search goes back to page 1 and counts its hits', (await range(page)) === `第 1–${Math.min(20, hits)} 条，共 ${hits} 条`, await range(page));
  await page.fill('[data-agent-search]', ''); await page.click('[data-agent-page-next]'); await page.waitForTimeout(150);
  await page.click('[data-agent-tab="tests"]'); await page.click('[data-agent-tab="tasks"]'); await page.waitForTimeout(200);
  ok('AP8 switching 任务 / 测试 goes back to page 1', (await range(page)) === '第 1–20 条，共 63 条', await range(page));
  await page.click('[data-agent-only-risk]'); await page.click('[data-agent-status="running"]'); await page.fill('[data-agent-search]', 'zz-no-hit'); await page.waitForTimeout(200);
  const empty = await text(page, '[data-agent-list-empty]');
  ok('AP9 an empty result says why and offers 清除筛选', /没有匹配的会话/.test(empty) && (await count(page, '[data-agent-clear-filters]')) === 1 && (await count(page, '[data-agent-pager]')) === 0, empty);
  await page.click('[data-agent-clear-filters]'); await page.waitForTimeout(200);
  ok('AP10 清除筛选 restores the whole list', (await range(page)) === '第 1–20 条，共 63 条' && (await page.getAttribute('[data-agent-only-risk]', 'aria-pressed')) === 'false', await range(page));
  await page.click('[data-agent-group-task]'); await page.click('[data-agent-sort-risk]'); await page.waitForTimeout(150);
  const on = await page.getAttribute('[data-agent-sort-risk]', 'aria-pressed');
  await page.click('[data-agent-sort-risk]'); await page.waitForTimeout(150);
  ok('AP11 按风险 turns on and off again (it used to stay on)', on === 'true' && (await page.getAttribute('[data-agent-sort-risk]', 'aria-pressed')) === 'false', `${on}`);
  await page.click('[data-agent-group-time]'); await page.waitForTimeout(150);
  ok('AP12 filtering and paging sent no request of their own', !state.reqs.some((r) => /\/api\/agent\/sessions(\?|$)/.test(r) && state.reqs.indexOf(r) !== state.reqs.lastIndexOf(r)), state.reqs.filter((r) => /agent\/sessions$/.test(r)).length + ' list reads');
  // The current session changed from outside (back from 系统 › 运行): the rail shows its page.
  await page.click('[data-agent-page-next]'); await page.click('[data-agent-page-next]'); await page.waitForTimeout(150);
  await page.click('[data-agent-session-item="v45"]'); await page.waitForTimeout(900);
  await page.click('[data-agent-inspector-toggle]'); await page.waitForTimeout(500);
  await page.locator('[data-agent-runtime-link]').first().click(); await page.waitForTimeout(1200);
  await page.goBack(); await page.waitForTimeout(2400);
  ok('AP13 back on the Agent, the rail opens on the page of the current session', (await range(page)) === '第 41–60 条，共 63 条' && (await page.getAttribute('[data-agent-session-item="v45"]', 'aria-current').catch(() => null)) === 'true', await range(page));
  await s.ctx.close();
  for (const [k, opt] of [['AP14', { fail: /^\/api\/agent\/sessions$/ }, 'unread (500)'], ['AP15', { deny: /^\/api\/agent\/sessions$/ }, 'forbidden (403)']]) {
    const f = await open('/agent', opt);
    const nums = await f.page.$$eval('[data-agent-status-count], [data-agent-pager], [data-agent-tab] .font-mono', (els) => els.length);
    ok(`${k} ${opt.fail ? 'an unread list' : 'a 403 list'} shows no counts and no pager`, nums === 0 && /会话列表/.test(await text(f.page, '[data-agent-list-empty]')), `${nums} numbers · ${await text(f.page, '[data-agent-list-empty]')}`);
    await shot(f.page, `ap-${opt.fail ? 'unread' : 'forbidden'}`);
    await f.ctx.close();
  }
  const z = await open('/agent', { over: (m, u) => (m === 'GET' && u.pathname === '/api/agent/sessions' ? [] : undefined) });
  ok('AP16 a list read empty says so, with 0 shown only because it was read', /还没有 Agent 会话/.test(await text(z.page, '[data-agent-list-empty]')) && (await text(z.page, '[data-agent-status-count="all"]')) === '0', await text(z.page, '[data-agent-list-empty]'));
});

// ═══ AK keyboard ═══
await group('AK', async () => {
  const s = await open('/agent', { over: manyOver });
  const { page, state } = s;
  await page.locator('[data-agent-session-item="v0"]').focus();
  await page.keyboard.press('ArrowDown');
  const id = () => page.evaluate(() => document.activeElement?.getAttribute('data-agent-session-item'));
  ok('AK1 ↓ moves focus to the next row', (await id()) === 'v1', await id());
  await page.keyboard.press('ArrowUp');
  ok('AK2 ↑ moves it back', (await id()) === 'v0', await id());
  await page.keyboard.press('End');
  ok('AK3 End reaches the last row of the page', (await id()) === 'v19', await id());
  const r = await box(page, '[data-agent-session-item="v19"]'); const pg = await box(page, '[data-agent-pager]');
  ok('AK4 the focused last row is not under the pager', !!r && !!pg && r.y + r.height <= pg.y + 0.5, `${r?.y}+${r?.height} pager ${pg?.y}`);
  await page.keyboard.press('Home');
  ok('AK5 Home reaches the first row', (await id()) === 'v0', await id());
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); await page.waitForTimeout(900);
  ok('AK6 Enter opens the row: aria-current and its snapshot is read', (await page.getAttribute('[data-agent-session-item="v1"]', 'aria-current')) === 'true' && state.reqs.some((q) => /sessions\/v1\/snapshot/.test(q)), '');
  await page.keyboard.press('ArrowDown'); await page.keyboard.press(' '); await page.waitForTimeout(900);
  ok('AK7 Space opens the row too', (await page.getAttribute('[data-agent-session-item="v2"]', 'aria-current')) === 'true', '');
  const o = await page.evaluate(() => { const c = getComputedStyle(document.activeElement); return { w: c.outlineWidth, s: c.outlineStyle }; });
  ok('AK8 the focused row shows a 2 px outline', o.w === '2px' && o.s === 'solid', JSON.stringify(o));
});

// ═══ AR widths and themes ═══
await group('AR', async () => {
  for (const w of [1680, 1440, 1280, 1024, 760, 390]) {
    const s = await open('/agent', { width: w, over: manyOver });
    const { page } = s;
    await page.click('[data-agent-session-item="v2"]').catch(() => {}); await page.waitForTimeout(600);
    const ovf = await overflow(page);
    const tr = await box(page, '[data-agent-composer] [data-composer-controls]');
    ok(`AR ${w}: no horizontal overflow, the tool row is one line`, ovf <= 0 && !!tr && tr.height <= 34, `overflow ${ovf} · tool row ${tr?.height}`);
    if (w === 1680) ok('AR 1680: three panes (rail, conversation, pinned inspector)', (await visible(page, '[data-agent-sidebar]')) && (await count(page, '[data-agent-inspector-pinned]')) === 1 && near((await box(page, PANEL))?.width, 760, 4), `${(await box(page, PANEL))?.width}`);
    if (w === 1440 || w === 1280) ok(`AR ${w}: the inspector is a drawer and opens over the page`, (await count(page, '[data-agent-inspector-pinned]')) === 0 && (await page.getAttribute('[data-agent-inspector-toggle]', 'data-agent-inspector-toggle')) === 'drawer'
      && await page.click('[data-agent-inspector-toggle]').then(() => page.waitForTimeout(400)).then(() => count(page, '[data-agent-inspector-drawer]')).then((c) => c === 1), '');
    if (w === 1024) ok('AR 1024: rail 280 beside the conversation, inspector as a drawer, composer whole', near((await box(page, '[data-agent-sidebar]'))?.width, 280, 1) && (await count(page, '[data-agent-inspector-pinned]')) === 0 && near((await box(page, PANEL))?.height, 108), `${(await box(page, PANEL))?.width}×${(await box(page, PANEL))?.height}`);
    if (w <= 760) {
      ok(`AR ${w}: the rail is behind a toggle and the composer is full width`, !(await visible(page, '[data-agent-sidebar]')) && near((await box(page, PANEL))?.width, w - 32, 2), `${(await box(page, PANEL))?.width}`);
      await page.click('[data-agent-session-toggle]'); await page.waitForTimeout(300);
      const rw = (await box(page, '[data-agent-sidebar]'))?.width;
      ok(`AR ${w}: the rail drawer is min(320, 86vw) wide`, near(rw, Math.min(320, w * 0.86), 1), `${rw}`);
      await page.click('[data-agent-session-item="v3"]'); await page.waitForTimeout(700);
      ok(`AR ${w}: picking a session closes the drawer and focus goes to the input`, !(await visible(page, '[data-agent-sidebar]')) && await activeHas(page, 'data-composer-input'), '');
      const sb = await box(page, '[data-agent-composer] [data-composer-primary]');
      ok(`AR ${w}: send stays a 44 px circle and the panel 108 px`, near(sb?.width, 44, 0.5) && near((await box(page, PANEL))?.height, 108), `${sb?.width} ${(await box(page, PANEL))?.height}`);
    }
    await shot(page, `ar-${w}`);
    await s.ctx.close();
  }
  for (const w of [1440, 390]) {
    const d = await open('/agent', { width: w, theme: 'dark', over: manyOver });
    ok(`AR ${w} dark: no overflow, no page error`, (await overflow(d.page)) <= 0 && d.state.errors.length === 0, d.state.errors.join(' | '));
    await shot(d.page, `ar-${w}-dark`);
    await d.ctx.close();
  }
});

// ═══ AQ requests, storage, workbench ═══
await group('AQ', async () => {
  const keys = (page) => page.evaluate(() => Object.keys(localStorage).sort());
  const a = await open('/agent', { wait: 2600 }); const now = [...new Set(a.state.reqs)].sort(); const kNow = await keys(a.page); await a.ctx.close();
  const b = await open('/agent', { wait: 2600, root: baseline }); const was = [...new Set(b.state.reqs)].sort(); const kWas = await keys(b.page); await b.ctx.close();
  ok('AQ1 first-load requests on /agent equal the start build (d896976)', JSON.stringify(now) === JSON.stringify(was), `now ${now.length} · was ${was.length} · ${now.filter((x) => !was.includes(x)).concat(was.filter((x) => !now.includes(x))).join(' | ')}`);
  const s = await open('/agent', { over: manyOver });
  // The current session's own event poll (backoff, unchanged) keeps running; only other requests count here.
  const own = () => s.state.reqs.filter((q) => !/\/api\/agent\/sessions\/[^/]+\/(events|eval|snapshot)/.test(q));
  const n0 = own().length;
  for (const sel of ['[data-agent-status="done"]', '[data-agent-status="all"]', '[data-agent-page-next]', '[data-agent-group-task]', '[data-agent-group-time]', '[data-agent-only-risk]', '[data-agent-only-risk]', '[data-agent-tab="tests"]', '[data-agent-tab="tasks"]']) { await s.page.click(sel); await s.page.waitForTimeout(120); }
  await s.page.selectOption('[data-agent-page-size]', '50'); await s.page.fill('[data-agent-search]', '会话'); await s.page.waitForTimeout(300);
  ok('AQ2 status, page, size, group, risk, tab and search send no request', own().length === n0, own().slice(n0).join(' | '));
  await s.page.fill('[data-agent-search]', ''); await s.page.click('[data-agent-session-item="v0"]'); await s.page.waitForTimeout(700);
  await s.page.selectOption('[data-agent-composer] select[data-composer-model]', 'model-small').catch(() => {});
  await s.page.locator(INPUT).first().fill('列出高危发现'); await s.page.locator(INPUT).first().press('Enter'); await s.page.waitForTimeout(900);
  const m = s.state.posts.filter((p) => /\/messages$/.test(p.key));
  const body = m[0] ? JSON.parse(m[0].body) : {};
  ok('AQ3 the message body is still {text, model}', m.length === 1 && JSON.stringify(Object.keys(body).sort()) === '["model","text"]' && body.text === '列出高危发现' && body.model === 'model-small', m.map((p) => p.body).join(' | '));
  const kAfter = await keys(s.page);
  ok('AQ4 no new storage key (first load and after using the rail)', JSON.stringify(kNow) === JSON.stringify(kWas) && kAfter.every((k) => kWas.includes(k)), `now ${kNow.join(',')} · was ${kWas.join(',')} · after ${kAfter.join(',')}`);
  ok('AQ5 no page error on /agent', s.state.errors.length === 0, s.state.errors.join(' | '));
  await s.ctx.close();
  // The workbench composer (no new property) must be pixel-identical to the start build. The run timer counts from the
  // fixture's event time, which the fixture stamps per request, so it differs between two loads: it is masked (same
  // box in both builds; its width is fixed by tabular figures).
  for (const [k, w] of [['AQ6', 1440], ['AQ7', 760]]) {
    const pics = [];
    for (const root of [base, baseline]) {
      const p = await open('/projects/1/sessions/41', { width: w, root, wait: 3200 });
      const el = p.page.locator('[data-composer]').first();
      const has = (await el.count()) > 0;
      pics.push(has ? await el.screenshot({ animations: 'disabled', mask: [p.page.locator('[data-composer] [data-composer-timer]')], timeout: LIMIT.act }).catch(() => null) : null);
      await p.ctx.close();
    }
    ok(`${k} the workbench composer at ${w} is pixel-identical to the start build`, !!pics[0] && !!pics[1] && Buffer.compare(pics[0], pics[1]) === 0, pics.map((x) => (x ? x.length + ' B' : 'missing')).join(' vs '));
    if (out && pics[0]) fs.writeFileSync(path.join(out, `workbench-composer-${w}-new.png`), pics[0]);
    if (out && pics[1]) fs.writeFileSync(path.join(out, `workbench-composer-${w}-start.png`), pics[1]);
  }
  const src = fs.readFileSync(new URL('../src/features/pentest/workbench/surfaces/runtime/TraceSurface.tsx', import.meta.url), 'utf8');
  const at = src.indexOf('<Composer '); const tag = at >= 0 ? src.slice(at, src.indexOf('/>', at)) : '';
  ok('AQ8 the workbench passes none of the new composer properties', !!tag && !/variant=|minRows|maxRows|autoFocus|refocusAfterSend/.test(tag), tag.slice(0, 80));
});

await browser.close();
process.exit(summary() ? 1 : 0);
