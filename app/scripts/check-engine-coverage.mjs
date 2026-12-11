#!/usr/bin/env node
// Dev-only acceptance for the overview's 引擎评估覆盖 section (226cde3 + engine coverage), on fixtures.
// The engine endpoints are answered by this script's own route overrides (ENGINE below); scripts/fixtures is not
// changed, so every other check keeps its data. Groups:
//   ES  states      reading / none / list failed / 403 / 404 / coverage failed / cells 0 / full / stale; every engine
//                   status word incl. 状态未知; module and classification variants; no "—", no 0 from data not read
//   ER  requests    first load and each 8 s workbench read; coverage only when first, running or changed; in-flight
//                   reads are not stacked; no engine request on other views or after leaving; no new timer or key;
//                   first-load request sets against the start build: no evaluation (default fixtures) + the list
//                   read only (ER12); with an evaluation (#7 running) + the list read and #7's coverage read (ER13)
//   EL  layout      1722/1440/1280/1024/760/390 × light/dark: no horizontal overflow, two columns from 1280,
//                   "打开覆盖明细" full width and ≥ 44 px under 760; focus ring visible and not covered
//   EP  unchanged   the overview above the section: DOM and pixels equal the start build (section hidden)
//   EE  engine page ?engagement= opens that evaluation; without it the page reads what the start build reads;
//                   7 → 8 in the same mounted page reads #8, stops #7's 1.5 s timer and keeps nothing of #7;
//                   an invalid or removed value stops the timer and loads nothing (as without the parameter);
//                   a slower read of the previous evaluation never overwrites the one now in the address
// Rules: every wait has a limit; a missing precondition fails, it is never skipped; the totals are fixed (PLAN).
// Needs this build on --base (default :4173) and the start build (226cde3) on --baseline (default :4180).
// Usage: node scripts/check-engine-coverage.mjs [--out dir] [--only ES,ER,...] [--base url] [--baseline url]
//        [--shots dir]   also writes the state screenshots (6 widths × 2 themes per state) into dir;
//        --only - --shots dir writes the screenshots without running a group
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import fs from 'node:fs';
import path from 'node:path';
import { resolve as fixture } from './fixtures/api.mjs';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:4173/v2/');
const baseline = arg('baseline', 'http://localhost:4180/v2/');
const out = arg('out', '');
const shots = arg('shots', '');
const only = arg('only', '').split(',').filter(Boolean);
const want = (g) => !only.length || only.includes(g);
if (out) fs.mkdirSync(out, { recursive: true });
if (shots) fs.mkdirSync(shots, { recursive: true });

// Round 4 (2026-12-10): ER 12 → 13 (ER13 first load with an evaluation), EE 5 → 11 (EE6–EE11 engagement changes).
const PLAN = { ES: 36, ER: 13, EL: 15, EP: 7, EE: 11 };
const LIMIT = { nav: 20000, act: 6000, group: 15 * 60 * 1000 };
const WIDTHS = [1722, 1440, 1280, 1024, 760, 390];
const LIVE = '/projects/1/sessions/41';
const IDLE = '/projects/1/sessions/40';
const SEC = '[data-overview-section="engine"]';
const results = [];
const groupOf = (name) => (name.match(/^[A-Z]+/) || ['?'])[0];
const first = (e) => String(e?.message || e).split('\n')[0].slice(0, 200);
const ok = (name, pass, detail = '') => { results.push({ name, pass: !!pass, detail: String(detail ?? '') }); console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`); };
const browser = await chromium.launch();
const live = new Set();

// ── Engine fixtures ─────────────────────────────────────────────────────────────────────────────────────────────
const T0 = 1796018400; // a fixed start time (epoch seconds)
const rep = (v, n) => Array.from({ length: n }, () => v);
const CLASSES = ['object_authz', 'authn', 'input_validation', 'data_exposure', 'function_authz', 'business_logic', 'graphql_introspection'];
const MODS = {
  // 9 modules (one not in the label map), 2 assets without a module, 1 "unknown"
  mixed: [...rep('orders', 6), ...rep('member', 4), ...rep('auth', 3), ...rep('catalog', 3), ...rep('cart', 2), ...rep('loyalty', 2), 'addresses', 'admin', 'files', null, null, 'unknown'],
  none: rep(null, 12),
  all: [...rep('orders', 3), ...rep('auth', 2), 'member'],
};
function coverage(eid, mods = 'mixed') {
  const surfaces = MODS[mods].map((m, i) => ({ id: `asset:${100 + i}`, kind: 'endpoint', label: `GET /api/v1/r${i}`, metadata: m ? { module: m, method: 'GET' } : { method: 'GET' } }));
  surfaces.push({ id: 'static:manifest', kind: 'static', label: 'AndroidManifest.xml', metadata: {} }); // not an asset: never counted as one
  const cells = []; let k = 0;
  surfaces.forEach((s, si) => CLASSES.forEach((c, ci) => {
    const r = (k++ * 37 + 11) % 100;
    let state = r < 4 ? 'confirmed' : r < 20 ? 'negative' : r < 45 ? 'tested' : r < 52 ? 'blocked' : 'untested';
    if (ci === 0 && (state === 'negative' || state === 'tested')) state = 'untested'; // object_authz runs last
    const reason = state === 'blocked' ? (r < 50 ? 'method_not_enabled_in_scope' : 'invalid_response_5xx') : state === 'untested' ? 'capability_not_executed' : state === 'confirmed' ? 'finding' : '';
    cells.push({ surface_id: s.id, vuln_class: c, identity: si % 2 ? 'user_a' : 'anon', state, reason });
  }));
  const counts = { cells: cells.length, confirmed: 0, negative: 0, tested: 0, untested: 0, blocked: 0 };
  for (const c of cells) counts[c.state]++;
  const coverage_pct = Math.round((1000 * (counts.confirmed + counts.negative + counts.tested)) / Math.max(1, counts.cells)) / 10;
  return { engagement_id: eid, counts, coverage_pct, cells, surfaces, by_class: {}, uncovered: [], blocked: [] };
}
const EMPTY_COV = (eid) => ({ engagement_id: eid, counts: { cells: 0, confirmed: 0, negative: 0, tested: 0, untested: 0, blocked: 0 }, coverage_pct: 0.0, cells: [], surfaces: [] });
const row = (status, error = '', extra = {}) => ({ id: 7, session_id: 41, status, error, started_at: status === 'created' ? 0 : T0, finished_at: ['done', 'failed', 'stopped'].includes(status) ? T0 + 5520 : 0, ...extra });
const json = (body, status = 200) => ({ status, body });
/** A scenario answers the engine paths: (kind 'list'|'coverage'|'other', nth call of that kind, URL, method)
 *  → {status, body, delay?} | 'hang'. */
const SCN = {
  reading: { list: () => 'hang' },
  none: { list: () => json({ engagements: [] }) },
  listFailed: { list: () => json({ detail: 'fixture: list failed' }, 500) },
  denied: { list: () => json({ engagements: [row('running')] }), coverage: () => json({ detail: 'forbidden' }, 403) },
  gone: { list: () => json({ engagements: [row('done')] }), coverage: () => json({ detail: 'engagement not found' }, 404) },
  partial: { list: () => json({ engagements: [row('running')] }), coverage: () => json({ detail: 'fixture: coverage failed' }, 500) },
  covReading: { list: () => json({ engagements: [row('running')] }), coverage: () => 'hang' },
  empty: { list: () => json({ engagements: [row('created')] }), coverage: () => json(EMPTY_COV(7)) },
  full: { list: () => json({ engagements: [row('running'), { ...row('done'), id: 6 }] }), coverage: () => json(coverage(7)) },
  unclassified: { list: () => json({ engagements: [row('done')] }), coverage: () => json(coverage(7, 'none')) },
  classified: { list: () => json({ engagements: [row('done')] }), coverage: () => json(coverage(7, 'all')) },
  // first coverage read answers, every later one fails: the section keeps the first result and says when it was read
  stale: { list: () => json({ engagements: [row('running')] }), coverage: (n) => (n === 1 ? json(coverage(7)) : json({ detail: 'fixture: refresh failed' }, 500)) },
  // running, then done from the third list read on: coverage is read while running and once more after the change
  change: { list: (n) => json({ engagements: [row(n < 3 ? 'running' : 'done')] }), coverage: () => json(coverage(7)) },
  done: { list: () => json({ engagements: [row('done')] }), coverage: () => json(coverage(7)) },
  slowList: { list: (n) => (n === 1 ? 'hang' : json({ engagements: [row('done')] })), coverage: () => json(coverage(7)) },
};
// EE6–EE11: running evaluations on one mounted engine page. Every #7 answer carries "mark-e7" so leftovers can be
// found in the page text; #8's graph answers after 2.5 s so the page can be looked at while #8 is still being read.
// The first POST /start fails (an error is on screen before the switch), later ones answer.
const idOf = (u) => Number((u.pathname.match(/^\/api\/pentest\/engagements\/(\d+)\//) || [])[1] || 0);
const ENG = (id) => ({ engagement: { ...row('running'), id, goal: `fixture goal mark-e${id}` }, nodes: [{ id: id * 100, kind: 'fact', state: 'open', summary: `fixture node mark-e${id}` }], activity: [], assets: [], edges: [] });
const APPROVAL = (id) => ({ id: id * 10, node_id: id * 100, note: `fixture approval mark-e${id}`, requested_by: 'planner', status: 'pending' });
function switchScn() {
  let starts = 0;
  return {
    other: (n, u, m) => {
      const id = idOf(u);
      if (m === 'POST' && /\/start$/.test(u.pathname)) return ++starts === 1 ? json({ detail: 'fixture: start failed mark-e7' }, 500) : json({ ok: true });
      if (/\/graph$/.test(u.pathname)) return { ...json(ENG(id)), delay: id === 8 ? 2500 : 0 };
      if (/\/approvals$/.test(u.pathname)) return json({ approvals: id === 7 ? [APPROVAL(7)] : [] });
      return json({});
    },
    coverage: (n, u) => json(coverage(idOf(u))),
  };
}
const STATUSES = [
  ['created', '', '引擎已创建，未启动', 'queued'], ['running', '', '引擎运行中', 'running'], ['paused', '', '引擎已暂停', 'paused'],
  ['paused', 'waiting_approval', '引擎已暂停：等待审批', 'paused'], ['stopped', 'max_rounds:200', '引擎已停止：达到轮次上限', 'neutral'],
  ['stopped', 'max_seconds:3600', '引擎已停止：达到时间上限', 'neutral'], ['stopped', '', '引擎已停止', 'neutral'], ['done', '', '引擎已完成', 'done'],
  ['failed', 'planner crashed: KeyError(\'host\')\nTraceback (most recent call last): ...', '引擎失败', 'failed'],
  ['archived', '', '引擎状态未知', 'neutral'], [undefined, '', '引擎状态未知', 'neutral'],
];

async function open(route, { width = 1440, height = 900, theme = 'light', root = base, scn = null, wait = 2500, session = null } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, colorScheme: theme, reducedMotion: 'reduce' });
  live.add(ctx);
  await ctx.addInitScript((t) => {
    try { localStorage.setItem('apksec-theme', t); localStorage.setItem('token', 'fixture-token'); } catch {}
    // Count interval timers the page registers (ER: the section adds none).
    // __active: the interval timers still running (id → ms), for "the old timer is gone" (EE8, EE10).
    const si = window.setInterval; const ci = window.clearInterval; window.__intervals = []; window.__active = {};
    window.setInterval = function (fn, ms, ...a) { window.__intervals.push(ms); const id = si.call(window, fn, ms, ...a); window.__active[id] = ms; return id; };
    window.clearInterval = function (id) { delete window.__active[id]; return ci.call(window, id); };
  }, theme);
  const page = await ctx.newPage();
  const log = []; const errors = []; const n = { list: 0, coverage: 0, other: 0 }; const t0 = Date.now();
  page.on('pageerror', (e) => errors.push(first(e)));
  await page.route('**/api/**', async (r) => {
    const req = r.request(); const u = new URL(req.url());
    log.push({ t: Date.now() - t0, key: `${req.method()} ${u.pathname}${u.search}` });
    if (/\/stream$|send_stream$/.test(u.pathname)) return r.fulfill({ status: 200, contentType: 'text/event-stream', body: '' });
    if (u.pathname.startsWith('/api/pentest/engagements')) {
      const kind = u.pathname === '/api/pentest/engagements' ? 'list' : /\/coverage$/.test(u.pathname) ? 'coverage' : 'other';
      n[kind]++;
      const s = scn && scn[kind];
      if (s) {
        const a = s(n[kind], u, req.method()); if (a === 'hang') return;
        if (a.delay) await new Promise((res) => setTimeout(res, a.delay));
        return r.fulfill({ status: a.status, contentType: 'application/json', body: JSON.stringify(a.body) }).catch(() => {});
      }
      if (kind === 'other' && /\/graph$/.test(u.pathname)) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ engagement: { ...row('done'), goal: 'fixture goal' }, nodes: [], activity: [], assets: [], edges: [] }) });
      if (kind === 'other' && /\/approvals$/.test(u.pathname)) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ approvals: [] }) });
      if (kind === 'coverage') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(coverage(7)) });
    }
    let body = fixture(req.method(), u);
    if (session && /^\/api\/pentest\/sessions\/\d+$/.test(u.pathname)) body = { ...body, ...session };
    return r.fulfill({ status: 200, contentType: typeof body === 'string' ? 'text/plain' : 'application/json', body: typeof body === 'string' ? body : JSON.stringify(body) });
  });
  await page.goto(root + '#' + route, { timeout: LIMIT.nav });
  if (wait) await page.waitForTimeout(wait);
  return { ctx, page, log, errors, n };
}
const close = async (s) => { live.delete(s.ctx); await s.ctx.close().catch(() => {}); };
/** Waits (limited) until the section shows the given state; returns what it shows. */
async function section(page, state, limit = LIMIT.act) {
  const el = page.locator(SEC);
  await page.waitForFunction(([sel, st]) => document.querySelector(sel)?.getAttribute('data-engine-state') === st, [SEC, state], { timeout: limit }).catch(() => {});
  if (!(await el.count())) return null;
  return el.evaluate((e) => ({
    state: e.getAttribute('data-engine-state'), status: e.getAttribute('data-engine-status'), busy: e.getAttribute('aria-busy'),
    text: e.innerText, statusText: e.querySelector('[data-engine-status-text]')?.textContent || '',
    glyph: e.querySelector('[data-engine-status-text] [data-glyph]')?.getAttribute('data-glyph') || '',
    buttons: [...e.querySelectorAll('button, a')].map((b) => b.textContent.trim()),
    skeleton: !!e.querySelector('.jz-skeleton, [class*="skeleton"], [data-skeleton]') || /animate-pulse|shimmer/.test(e.innerHTML),
    pct: e.querySelector('[data-engine-pct]')?.textContent || null, covered: e.querySelector('[data-engine-covered]')?.textContent || null,
    counts: [...e.querySelectorAll('[data-engine-count]')].map((c) => [c.querySelector('dt').textContent, c.querySelector('dd').textContent]),
    attention: [...e.querySelectorAll('[data-engine-attention-item]')].map((li) => [li.getAttribute('data-engine-attention-item'), li.innerText.trim()]),
    modules: e.querySelector('[data-engine-modules]')?.innerText || null, monoKeys: [...e.querySelectorAll('[data-engine-modules] .font-mono[title], [data-engine-attention-item] .font-mono[title]')].map((m) => m.textContent),
    note: e.querySelector('[data-engine-note]')?.textContent || null, stale: e.querySelector('[data-engine-stale]')?.textContent || null,
    meta: e.querySelector('[data-engine-meta]')?.innerText || null, error: e.querySelector('[data-engine-error]')?.textContent || null,
    share: (() => { const s = e.querySelector('[data-engine-pct]')?.closest('div')?.querySelector('span[aria-hidden] > span'); return s ? s.style.width : null; })(),
    links: [...e.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')),
  }));
}
const noDigits = (t) => !/[0-9]/.test(t);
const dashes = [];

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

// Expected numbers, from the same fixture the page reads.
function expect(cov) {
  const c = cov.counts; const by = {}; const br = { scope: 0, invalid: 0, other: 0 };
  for (const x of cov.cells) {
    if (x.state === 'untested') by[x.vuln_class] = (by[x.vuln_class] || 0) + 1;
    if (x.state === 'blocked') { if (x.reason === 'method_not_enabled_in_scope') br.scope++; else if (x.reason.startsWith('invalid_response')) br.invalid++; else br.other++; }
  }
  const top = Object.entries(by).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 3);
  const assets = cov.surfaces.filter((s) => s.id.startsWith('asset:') && s.kind === 'endpoint');
  const mods = {}; let un = 0;
  for (const s of assets) { const m = s.metadata?.module; if (!m || m === 'unknown') un++; else mods[m] = (mods[m] || 0) + 1; }
  return { c, covered: c.confirmed + c.negative + c.tested, top, br, un, assets: assets.length, mods: Object.entries(mods).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])) };
}
const LABEL = { object_authz: '对象级授权', authn: '身份认证', input_validation: '输入校验', data_exposure: '数据暴露', function_authz: '功能级授权', business_logic: '业务逻辑' };
const MLABEL = { auth: '认证', catalog: '商品目录', cart: '购物车', orders: '订单', addresses: '地址', member: '会员', admin: '管理', files: '文件' };

// ── ES states ───────────────────────────────────────────────────────────────────────────────────────────────────
await group('ES', async () => {
  const at = (scn, state, extra = {}) => open(`${LIVE}?view=overview`, { scn: SCN[scn], wait: 600, ...extra }).then(async (s) => ({ s, v: await section(s.page, state) }));
  const keep = (v) => { if (v) dashes.push([v.state, (v.text.match(/—/g) || []).length]); };

  let { s, v } = await at('reading', 'reading'); keep(v);
  ok('ES1 reading: a skeleton line, aria-busy, no number and no status word', !!v && v.state === 'reading' && v.busy === 'true' && v.skeleton && noDigits(v.text) && !v.statusText && v.buttons.length === 0, v && JSON.stringify({ state: v.state, busy: v.busy, sk: v.skeleton, text: v.text }));
  await close(s);

  ({ s, v } = await at('none', 'none')); keep(v);
  ok('ES2 no evaluation: the one sentence, no button, no number', !!v && v.text.includes('这个会话还没有引擎评估。评估可从页头“自主渗透”创建，创建后覆盖情况会出现在这里。') && v.buttons.length === 0 && noDigits(v.text), v && v.text);
  await close(s);

  ({ s, v } = await at('listFailed', 'failed')); keep(v);
  ok('ES3 list not read, nothing cached: says so with 重试, no detail link, no number', !!v && v.text.includes('引擎覆盖数据没有读到。') && JSON.stringify(v.buttons) === '["重试"]' && noDigits(v.text), v && JSON.stringify([v.text, v.buttons]));
  if (v) {
    const before = s.n.list;
    await s.page.locator(`${SEC} [data-engine-retry]`).click({ timeout: LIMIT.act }).catch(() => {});
    await s.page.waitForTimeout(1500);
    ok('ES4 重试 reads the workbench again and the engine list with it', s.n.list > before, `list reads ${before} → ${s.n.list}`);
  } else ok('ES4 重试 reads the workbench again and the engine list with it', false, 'section missing');
  await close(s);

  ({ s, v } = await at('denied', 'denied')); keep(v);
  ok('ES5 coverage 403: the permission sentence, no retry, no detail link, status still shown', !!v && v.text.includes('当前账号无权读取这次评估的覆盖数据。') && v.buttons.length === 0 && v.statusText === '引擎运行中' && !/重试|失败/.test(v.text), v && JSON.stringify([v.text, v.buttons]));
  await close(s);

  ({ s, v } = await at('gone', 'gone')); keep(v);
  ok('ES6 coverage 404: 引擎评估 #7 已不存在, no detail link', !!v && /引擎评估 #7 已不存在。/.test(v.text) && v.buttons.length === 0, v && JSON.stringify([v.text, v.buttons]));
  await close(s);

  ({ s, v } = await at('partial', 'partial')); keep(v);
  ok('ES7 list read, coverage failed: status line and one reason, 重试 and detail link, no counts', !!v && v.statusText === '引擎运行中' && v.text.includes('这次评估的覆盖数据没有读到，所以没有计数。') && v.counts.length === 0 && v.pct === null && JSON.stringify(v.buttons) === '["重试","打开覆盖明细"]', v && JSON.stringify([v.text, v.buttons]));
  await close(s);

  ({ s, v } = await at('covReading', 'reading')); keep(v);
  ok('ES8 coverage pending: status line, a skeleton line, no count', !!v && v.statusText === '引擎运行中' && v.skeleton && v.counts.length === 0 && v.pct === null, v && v.text);
  await close(s);

  ({ s, v } = await at('empty', 'empty')); keep(v);
  ok('ES9 cells 0: the sentence, never 0% and no counts', !!v && v.text.includes('还没有生成评估单元：资产导入后才会生成。') && !/%/.test(v.text) && v.counts.length === 0, v && v.text);
  await close(s);

  const E = expect(coverage(7));
  ({ s, v } = await at('full', 'ok')); keep(v);
  ok('ES10 the newest evaluation is shown (#7 of #7, #6)', !!v && /^引擎评估 #7(\s|$)/.test(v.meta || ''), v && v.meta);
  ok('ES11 coverage % is the backend coverage_pct with one decimal', !!v && v.pct === `${coverage(7).coverage_pct.toFixed(1)}%`, v && `${v.pct} vs ${coverage(7).coverage_pct}`);
  ok('ES12 已覆盖 X / 共 N 个单元 = confirmed+negative+tested / cells', !!v && v.covered === `已覆盖 ${E.covered} / 共 ${E.c.cells} 个单元`, v && v.covered);
  ok('ES13 five counts in order 有发现/未见问题/已测试/受阻/未测试 with the backend values', !!v && JSON.stringify(v.counts) === JSON.stringify([['有发现', String(E.c.confirmed)], ['未见问题', String(E.c.negative)], ['已测试', String(E.c.tested)], ['受阻', String(E.c.blocked)], ['未测试', String(E.c.untested)]]), v && JSON.stringify(v.counts));
  ok('ES14 the 4 px share rule is covered / cells wide', !!v && v.share === `${Math.max(2, Math.round((E.covered / E.c.cells) * 100))}%`, v && v.share);
  const tl = E.top.map(([k, n]) => `${LABEL[k] || k} ${n}`).join(' · ');
  ok('ES15 at most three attention lines: untested, blocked, unclassified', !!v && JSON.stringify(v.attention.map((a) => a[0])) === '["untested","blocked","unclassified"]', v && JSON.stringify(v.attention));
  ok('ES16 untested line: the top 3 check classes, most first, with their labels', !!v && v.attention[0]?.[1] === `未测试最多：${tl}`, v && `${v.attention[0]?.[1]} vs 未测试最多：${tl}`);
  const bl = [['scope', '范围未开放该方法'], ['invalid', '请求未得到有效响应'], ['other', '其他原因']].filter(([k]) => E.br[k]).map(([k, w]) => `${w} ${E.br[k]}`).join(' · ');
  ok('ES17 blocked line: grouped by reason', !!v && v.attention[1]?.[1] === `受阻 ${E.c.blocked} 个：${bl}`, v && `${v.attention[1]?.[1]} vs 受阻 ${E.c.blocked} 个：${bl}`);
  ok('ES18 unclassified line: assets without a module, "unknown" included', !!v && v.attention[2]?.[1] === `未分类资产 ${E.un} 个`, v && v.attention[2]?.[1]);
  const ml = E.mods.slice(0, 6).map(([k, n]) => `${MLABEL[k] || k} ${n}`).join(' · ');
  ok('ES19 modules: six labels, then 另 N 类', !!v && v.modules === `模块：${ml}，另 ${E.mods.length - 6} 类`, v && `${v.modules} vs 模块：${ml}，另 ${E.mods.length - 6} 类`);
  ok('ES20 a key without a label is shown as it is, in mono (loyalty)', !!v && v.monoKeys.includes('loyalty'), v && JSON.stringify(v.monoKeys));
  ok('ES21 the neutral note line', !!v && v.note === '覆盖率表示本轮引擎评估已执行的检查占全部评估单元的比例，不代表最终质量结论。', v && v.note);
  ok('ES22 the only control is 打开覆盖明细: no start, pause, review or approval action, no link to view=coverage', !!v && JSON.stringify(v.buttons) === '["打开覆盖明细"]' && !v.links.some((h) => /view=coverage/.test(h)), v && JSON.stringify([v.buttons, v.links]));
  ok('ES23 meta line: 引擎评估 #7 · 开始于 MM-DD HH:mm, no 结束于 while running', !!v && /^引擎评估 #7\s+开始于 \d\d-\d\d \d\d:\d\d$/.test((v.meta || '').replace(/\n/g, ' ')), v && v.meta);
  await close(s);

  ({ s, v } = await at('unclassified', 'ok')); keep(v);
  ok('ES24 no module on any asset: 资产还没有分类, no module line', !!v && v.attention.some(([k, t]) => k === 'unclassified' && t.startsWith('资产还没有分类')) && v.modules === null, v && JSON.stringify([v.attention, v.modules]));
  ok('ES25 a finished evaluation shows 开始于 and 结束于', !!v && /开始于 \d\d-\d\d \d\d:\d\d\s+结束于 \d\d-\d\d \d\d:\d\d/.test((v.meta || '').replace(/\n/g, ' ')), v && v.meta);
  await close(s);

  ({ s, v } = await at('classified', 'ok')); keep(v);
  const EC = expect(coverage(7, 'all'));
  ok('ES26 every asset classified: no unclassified line, modules without 另', !!v && !v.attention.some(([k]) => k === 'unclassified') && v.modules === `模块：${EC.mods.map(([k, n]) => `${MLABEL[k] || k} ${n}`).join(' · ')}`, v && JSON.stringify([v.attention.map((a) => a[0]), v.modules]));
  await close(s);

  // Stale: the first coverage read answers, the next (the engine is running, so it is due on the next 8 s read) fails.
  s = (await open(`${LIVE}?view=overview`, { scn: SCN.stale, wait: 600 }));
  v = await section(s.page, 'ok');
  const pctWas = v?.pct;
  await s.page.waitForFunction((sel) => !!document.querySelector(`${sel} [data-engine-stale]`), SEC, { timeout: 12000 }).catch(() => {});
  v = await section(s.page, 'ok'); keep(v);
  ok('ES27 a later failed read keeps the numbers and says 覆盖数据这次没有读到，显示的是 HH:mm 的结果', !!v && /^覆盖数据这次没有读到，显示的是 \d\d:\d\d 的结果$/.test(v.stale || '') && v.pct === pctWas && v.counts.length === 5, v && JSON.stringify([v.stale, v.pct, pctWas, s.n]));
  await close(s);

  // Every engine status word.
  let i = 28;
  const extras = [];
  for (const [st, err, word, glyph] of STATUSES) {
    if (i > 36) break;
    const scn = { list: () => json({ engagements: [row(st, err)] }), coverage: () => json(coverage(7)) };
    const x = await open(`${LIVE}?view=overview`, { scn, wait: 600 });
    const y = await section(x.page, 'ok'); keep(y);
    extras.push([st, err, word, glyph, y?.statusText, y?.glyph, y?.error]);
    await close(x);
  }
  // 11 statuses in 9 checks: the two paused, the three stopped and the two unknown are judged together.
  const by = (pred) => extras.filter(pred);
  const good = (r) => r[4] === r[2] && r[5] === r[3];
  ok('ES28 created → 引擎已创建，未启动 (queued glyph)', by((r) => r[0] === 'created').every(good), JSON.stringify(by((r) => r[0] === 'created')));
  ok('ES29 running → 引擎运行中 (running glyph)', by((r) => r[0] === 'running').every(good), JSON.stringify(by((r) => r[0] === 'running')));
  ok('ES30 paused → 引擎已暂停, with waiting_approval → 引擎已暂停：等待审批', by((r) => r[0] === 'paused').length === 2 && by((r) => r[0] === 'paused').every(good), JSON.stringify(by((r) => r[0] === 'paused')));
  ok('ES31 stopped → 引擎已停止 / 达到轮次上限 / 达到时间上限', by((r) => r[0] === 'stopped').length === 3 && by((r) => r[0] === 'stopped').every(good), JSON.stringify(by((r) => r[0] === 'stopped')));
  ok('ES32 done → 引擎已完成 (done glyph)', by((r) => r[0] === 'done').every(good), JSON.stringify(by((r) => r[0] === 'done')));
  const f = by((r) => r[0] === 'failed')[0];
  ok('ES33 failed → 引擎失败 in red glyph, and the first line of the error only', !!f && good(f) && f[6] === "错误：planner crashed: KeyError('host')", JSON.stringify(f));
  ok('ES34 an unknown or missing status → 引擎状态未知, never a guess', by((r) => r[0] === 'archived' || r[0] === undefined).length === 2 && by((r) => r[0] === 'archived' || r[0] === undefined).every(good), JSON.stringify(by((r) => r[0] === 'archived' || r[0] === undefined)));
  ok('ES35 no "—" anywhere in the section, in any state', dashes.length >= 20 && dashes.every(([, k]) => k === 0), JSON.stringify(dashes.filter(([, k]) => k)));
  // Without a 任务指令 the section is the last section; with one, it comes right after it.
  const t = await open(`${LIVE}?view=overview`, { scn: SCN.full, wait: 1500, session: { user_prompt: '只评估登录与订单接口。' } });
  const order = await t.page.evaluate((sel) => { const e = document.querySelector(sel); return e ? [e.previousElementSibling?.getAttribute('data-overview-section'), !e.nextElementSibling, e.parentElement?.classList.contains('overflow-y-auto')] : null; }, SEC);
  ok('ES36 the section sits inside the overview scroll container, after 任务指令, and is last', JSON.stringify(order) === '["brief",true,true]', JSON.stringify(order));
  await close(t);
});

// ── ER requests ─────────────────────────────────────────────────────────────────────────────────────────────────
const isList = (k) => /^GET \/api\/pentest\/engagements\?session_id=41$/.test(k);
const isCov = (k) => /^GET \/api\/pentest\/engagements\/7\/coverage$/.test(k);
const isEngine = (k) => /\/api\/pentest\/engagements/.test(k);
const isWb = (k) => /^GET \/api\/pentest\/sessions\/41\/timeline$/.test(k); // one of the six workbench reads
await group('ER', async () => {
  const W = 19000; // the first read plus two 8 s workbench reads
  const [run, done, change, slow] = await Promise.all([
    open(`${LIVE}?view=overview`, { scn: SCN.full, wait: W }), open(`${LIVE}?view=overview`, { scn: SCN.done, wait: W }),
    open(`${LIVE}?view=overview`, { scn: SCN.change, wait: W + 8000 }), open(`${LIVE}?view=overview`, { scn: SCN.slowList, wait: W }),
  ]);
  const cnt = (s, f, until = Infinity) => s.log.filter((e) => f(e.key) && e.t < until).length;
  const wbTicks = cnt(run, isWb);
  ok('ER1 first load: one engine list read, then one coverage read', cnt(run, isList, 3000) === 1 && cnt(run, isCov, 3000) === 1, `list ${cnt(run, isList, 3000)} · coverage ${cnt(run, isCov, 3000)} in the first 3 s`);
  ok('ER2 the list is read once per workbench read (no timer of its own)', wbTicks >= 3 && cnt(run, isList) === wbTicks, `workbench reads ${wbTicks} · list reads ${cnt(run, isList)}`);
  const gaps = run.log.filter((e) => isList(e.key)).map((e) => e.t).map((t, i, a) => (i ? t - a[i - 1] : null)).filter((x) => x !== null);
  ok('ER3 list reads follow the 8 s cadence', gaps.length >= 2 && gaps.every((g) => g > 7000 && g < 9500), gaps.join(', ') + ' ms');
  ok('ER4 running: coverage is read on every list read', cnt(run, isCov) === cnt(run, isList), `coverage ${cnt(run, isCov)} · list ${cnt(run, isList)}`);
  ok('ER5 done and unchanged: coverage is read once', cnt(done, isCov) === 1 && cnt(done, isList) >= 3, `coverage ${cnt(done, isCov)} · list ${cnt(done, isList)}`);
  const cl = change.log.filter((e) => isList(e.key)).length, cc = change.log.filter((e) => isCov(e.key)).length;
  ok('ER6 running → done: coverage read while running and once more at the change, then not again', cl >= 4 && cc === 3, `list ${cl} · coverage ${cc} (expected 2 while running + 1 at the change)`);
  ok('ER7 a list read still in flight is not stacked: no second list read while the first hangs', cnt(slow, isList) === 1 && cnt(slow, isWb) >= 3, `list ${cnt(slow, isList)} · workbench reads ${cnt(slow, isWb)}`);
  const ivNew = await run.page.evaluate(() => window.__intervals.slice());
  await Promise.all([run, done, change, slow].map(close));

  // Other views and leaving the overview.
  const views = ['', '?view=findings', '?view=coverage', '?view=graph'];
  const others = await Promise.all(views.map((q) => open(`${LIVE}${q}`, { scn: SCN.full, wait: 10000 })));
  const leaks = others.map((s, i) => [views[i] || '(stream)', s.log.filter((e) => isEngine(e.key)).length]);
  ok('ER8 no engine request on other workbench views (10 s each)', leaks.every(([, k]) => k === 0), JSON.stringify(leaks));
  await Promise.all(others.map(close));
  const lv = await open(`${LIVE}?view=overview`, { scn: SCN.full, wait: 2500 });
  const atLeave = lv.log.filter((e) => isEngine(e.key)).length;
  await lv.page.getByRole('button', { name: '打开风险发现' }).first().click({ timeout: LIMIT.act }).catch(() => {});
  await lv.page.waitForTimeout(10000);
  const after = lv.log.filter((e) => isEngine(e.key)).length;
  ok('ER9 after leaving the overview no further engine request (10 s)', atLeave >= 2 && after === atLeave && /view=findings/.test(lv.page.url()), `${atLeave} → ${after} · ${lv.page.url().split('#')[1]}`);
  await close(lv);

  // Timers and storage keys against the start build; first-load request sets against the start build.
  const old = await open(`${LIVE}?view=overview`, { root: baseline, wait: 2500 });
  const ivOld = await old.page.evaluate(() => window.__intervals.slice());
  const keysOld = await old.page.evaluate(() => [Object.keys(localStorage).sort(), Object.keys(sessionStorage).sort()]);
  await close(old);
  const nw = await open(`${LIVE}?view=overview`, { scn: SCN.full, wait: 2500 });
  const keysNew = await nw.page.evaluate(() => [Object.keys(localStorage).sort(), Object.keys(sessionStorage).sort()]);
  const ivNow = await nw.page.evaluate(() => window.__intervals.slice());
  await close(nw);
  const ms = (a) => a.filter((x) => x >= 1000).sort((p, q) => p - q).join(',');
  ok('ER10 no new interval timer on the overview (timers of 1 s and more, same as the start build)', ms(ivNow) === ms(ivOld), `new ${ms(ivNow)} · start ${ms(ivOld)} · after 19 s ${ms(ivNew)}`);
  ok('ER11 no new storage key', JSON.stringify(keysNew) === JSON.stringify(keysOld), `${JSON.stringify(keysNew)} vs ${JSON.stringify(keysOld)}`);
  // No evaluation (default fixtures: the list answers without engagements): only ?view=overview adds the list read.
  const diffs = []; let noEval = null;
  for (const q of ['?view=overview', '', '?view=findings', '?view=coverage']) {
    const sets = [];
    for (const root of [base, baseline]) {
      const x = await open(`${LIVE}${q}`, { root, wait: 3000 });
      sets.push(new Set(x.log.filter((e) => e.t < 3000).map((e) => e.key)));
      if (root === base && q === '?view=overview') noEval = await x.page.locator(SEC).getAttribute('data-engine-state', { timeout: LIMIT.act }).catch(() => null);
      await close(x);
    }
    const added = [...sets[0]].filter((k) => !sets[1].has(k)), gone = [...sets[1]].filter((k) => !sets[0].has(k));
    diffs.push([q || '(stream)', added, gone]);
  }
  const okDiff = noEval === 'none' && diffs.every(([q, a, g]) => g.length === 0 && (q === '?view=overview' ? JSON.stringify(a) === '["GET /api/pentest/engagements?session_id=41"]' : a.length === 0));
  ok('ER12 no evaluation: first-load request sets equal the start build, + 1 (engagements?session_id=) on ?view=overview only', okDiff, `section ${noEval} · ${JSON.stringify(diffs)}`);
  // With an evaluation (SCN.full: #7 running): ?view=overview adds the list read and #7's coverage read, once each.
  const W13 = 6000; // the first load, before the first 8 s workbench read
  const fl = [];
  for (const root of [base, baseline]) {
    const x = await open(`${LIVE}?view=overview`, { root, scn: SCN.full, wait: W13 });
    const st = root === base ? await x.page.locator(SEC).getAttribute('data-engine-state', { timeout: LIMIT.act }).catch(() => null) : null;
    fl.push({ keys: x.log.filter((e) => e.t < W13).map((e) => e.key), st }); await close(x);
  }
  const kn = new Set(fl[0].keys), ko = new Set(fl[1].keys);
  const add13 = [...kn].filter((k) => !ko.has(k)).sort(), gone13 = [...ko].filter((k) => !kn.has(k));
  const eng13 = fl[0].keys.filter(isEngine);
  const want13 = ['GET /api/pentest/engagements/7/coverage', 'GET /api/pentest/engagements?session_id=41'].sort();
  ok('ER13 with an evaluation: first load on ?view=overview = the start build + 2 (engagements?session_id=, engagements/7/coverage)',
    fl[0].st === 'ok' && gone13.length === 0 && JSON.stringify(add13) === JSON.stringify(want13) && eng13.length === 2 && fl[1].keys.filter(isEngine).length === 0,
    `section ${fl[0].st} · added ${JSON.stringify(add13)} · gone ${JSON.stringify(gone13)} · engine reads ${eng13.length} (${fl[0].keys.length} vs ${fl[1].keys.length} requests in ${W13 / 1000} s)`);
});

// ── EL layout ───────────────────────────────────────────────────────────────────────────────────────────────────
await group('EL', async () => {
  for (const w of WIDTHS) for (const theme of ['light', 'dark']) {
    const s = await open(`${LIVE}?view=overview`, { scn: SCN.full, width: w, theme, wait: 2500 });
    const r = await s.page.evaluate(([sel, w]) => {
      const e = document.querySelector(sel); if (!e) return null;
      const d = document.documentElement; const m = document.querySelector('main');
      const grid = e.querySelector('.grid'); const cols = grid ? [...grid.children].map((c) => Math.round(c.getBoundingClientRect().left)) : [];
      const b = e.querySelector('[data-engine-open-detail]')?.getBoundingClientRect();
      return { doc: d.scrollWidth - d.clientWidth, main: m ? m.scrollWidth - m.clientWidth : 0, sec: e.scrollWidth - e.clientWidth,
        twoCols: new Set(cols).size === 2, btnH: b ? Math.round(b.height) : 0, btnFull: b ? Math.round(b.width) >= Math.round(e.clientWidth) - 32 - 1 : false, w };
    }, [SEC, w]);
    const narrow = w < 760 || w === 760; // max-[760px]
    const lay = r && r.doc <= 1 && r.main <= 1 && r.sec <= 1 && r.twoCols === (w >= 1280) && (narrow ? r.btnH >= 44 && r.btnFull : r.btnH > 0);
    ok(`EL ${w} ${theme}: no overflow, ${w >= 1280 ? 'two columns' : 'one column'}${narrow ? ', 打开覆盖明细 full width ≥ 44 px' : ''}, no page error`, lay && s.errors.length === 0, JSON.stringify({ ...r, errors: s.errors }));
    await close(s);
  }
  for (const w of [1440, 390]) {
    const s = await open(`${LIVE}?view=overview`, { scn: SCN.full, width: w, wait: 2500 });
    const btn = s.page.locator(`${SEC} [data-engine-open-detail]`);
    let f = null;
    if (await btn.count()) {
      await btn.scrollIntoViewIfNeeded({ timeout: LIMIT.act }).catch(() => {});
      // reach it by keyboard: focus the control before it in the DOM order, then Tab
      await s.page.evaluate((sel) => { const all = [...document.querySelectorAll('button, a[href], input, [tabindex]:not([tabindex="-1"])')].filter((e) => e.offsetParent); const i = all.indexOf(document.querySelector(sel)); (all[i - 1] || document.body).focus(); }, `${SEC} [data-engine-open-detail]`);
      await s.page.keyboard.press('Tab');
      await s.page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 0)))));
      f = await s.page.evaluate(() => {
        const e = document.activeElement; const cs = getComputedStyle(e); const r = e.getBoundingClientRect();
        const ring = (parseFloat(cs.outlineWidth) > 0 && cs.outlineStyle !== 'none') || (cs.boxShadow && cs.boxShadow !== 'none');
        const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return { is: e.hasAttribute('data-engine-open-detail'), ring, covered: !(top && (e.contains(top) || top.contains(e))) };
      });
    }
    ok(`EL focus ${w}: Tab reaches 打开覆盖明细 with a visible ring, not covered`, !!f && f.is && f.ring && !f.covered, JSON.stringify(f));
    await close(s);
  }
  const s = await open(`${LIVE}?view=overview`, { scn: SCN.full, wait: 2500 });
  const auto = await s.page.evaluate((sel) => !!document.activeElement?.closest(sel), SEC);
  ok('EL the section never takes focus on its own', !auto, String(auto));
  await close(s);
});

// ── EP the overview above the section is unchanged ──────────────────────────────────────────────────────────────
await group('EP', async () => {
  // DOM: the scroll container's markup without the section, with the ticking times blanked, equals the start build.
  const dom = async (root, route, hide) => {
    const s = await open(route, { root, scn: SCN.full, wait: 3000, height: 2600 });
    const html = await s.page.evaluate(([sel, hide]) => {
      const c = document.querySelector('[data-overview] > .overflow-y-auto'); if (!c) return null;
      const k = c.cloneNode(true); if (hide) k.querySelector(sel)?.remove();
      k.querySelectorAll('[data-overview-elapsed]').forEach((e) => { e.textContent = ''; });
      return k.innerHTML.replace(/\d+:\d\d(:\d\d)?/g, 't').replace(/\d+m \d+s|\d+s\b/g, 'd');
    }, [SEC, hide]);
    await close(s); return html;
  };
  for (const [k, route] of [['EP1', `${LIVE}?view=overview`], ['EP2', `${IDLE}?view=overview`]]) {
    const [a, b] = [await dom(base, route, true), await dom(baseline, route, false)];
    ok(`${k} ${route}: the overview markup without the section equals the start build`, !!a && !!b && a === b, a && b ? `${a.length} vs ${b.length} chars${a === b ? '' : ' · first difference at ' + [...a].findIndex((ch, i) => ch !== b[i])}` : 'missing');
  }
  // Pixels: the section is hidden. What reads the clock is masked in both builds (same boxes, tabular figures): the
  // elapsed time, the live stage's clock in the run strip, and the activity times (the fixture stamps its events
  // relative to the request, so two loads a few seconds apart differ there). EP1/EP2 compare the markup unmasked.
  const pic = async (root, route, w, theme, hide) => {
    const s = await open(route, { root, scn: SCN.full, wait: 3000, width: w, theme, height: 2600 });
    if (hide) await s.page.addStyleTag({ content: `${SEC}{display:none!important}` });
    await s.page.waitForTimeout(200);
    const el = s.page.locator('[data-overview]');
    const p = (await el.count()) ? await el.screenshot({ animations: 'disabled', mask: [s.page.locator('[data-overview-elapsed]'), s.page.locator('[data-strip-mode]:not([data-strip-mode="past"]) [data-strip-facts]'), s.page.locator('[data-overview-activity] > span:first-child')], timeout: LIMIT.act }).catch(() => null) : null;
    await close(s); return p;
  };
  for (const [k, route, w, theme] of [['EP3', LIVE, 1440, 'light'], ['EP4', LIVE, 1440, 'dark'], ['EP5', LIVE, 760, 'light'], ['EP6', IDLE, 1440, 'light']]) {
    const [a, b] = [await pic(base, `${route}?view=overview`, w, theme, true), await pic(baseline, `${route}?view=overview`, w, theme, false)];
    ok(`${k} ${route} ${w} ${theme}: the overview without the section is pixel-identical to the start build`, !!a && !!b && Buffer.compare(a, b) === 0, a && b ? `${a.length} B vs ${b.length} B` : 'missing');
    if (out && a && b && Buffer.compare(a, b) !== 0) { fs.writeFileSync(path.join(out, `${k}-new.png`), a); fs.writeFileSync(path.join(out, `${k}-start.png`), b); }
  }
  const src = fs.readFileSync(new URL('../src/features/pentest/workbench/surfaces/overview/OverviewSurface.tsx', import.meta.url), 'utf8');
  const tail = src.slice(src.indexOf('{sess.user_prompt && ('));
  ok('EP7 OverviewSurface renders {after} once, right after 任务指令 and inside the scroll container', (src.match(/\{after\}/g) || []).length === 1 && /<\/Section>\s*\)\}\s*\{after\}\s*<\/div>\s*<\/section>/.test(tail), tail.slice(0, 160).replace(/\s+/g, ' '));
});

// ── EE engine page ──────────────────────────────────────────────────────────────────────────────────────────────
await group('EE', async () => {
  const s = await open('/native-pentest?session=41&engagement=7', { wait: 3000 });
  const keys = [...new Set(s.log.map((e) => e.key))].filter(isEngine).sort();
  const wantKeys = ['GET /api/pentest/engagements/7/approvals', 'GET /api/pentest/engagements/7/approvals?status=pending', 'GET /api/pentest/engagements/7/coverage', 'GET /api/pentest/engagements/7/graph'];
  ok('EE1 ?engagement=7 loads that evaluation (graph, pending approvals, approvals, coverage)', JSON.stringify(keys) === JSON.stringify(wantKeys), JSON.stringify(keys));
  const shown = await s.page.evaluate(() => !!document.querySelector('[data-native-testing-surface]'));
  ok('EE2 the opened evaluation\'s panel is shown and the session stays selected', shown && s.errors.length === 0, JSON.stringify({ shown, errors: s.errors }));
  await close(s);
  const sets = [];
  for (const root of [base, baseline]) { const x = await open('/native-pentest?session=41', { root, wait: 3000 }); sets.push([...new Set(x.log.map((e) => e.key))].sort()); await close(x); }
  ok('EE3 without ?engagement= the page reads exactly what the start build reads', JSON.stringify(sets[0]) === JSON.stringify(sets[1]), JSON.stringify(sets[0]) === JSON.stringify(sets[1]) ? `${sets[0].length} requests` : JSON.stringify(sets));
  const bad = await open('/native-pentest?session=41&engagement=abc', { wait: 2500 });
  ok('EE4 a non-numeric engagement opens nothing', bad.log.filter((e) => isEngine(e.key)).length === 0, JSON.stringify(bad.log.filter((e) => isEngine(e.key)).map((e) => e.key)));
  await close(bad);
  const o = await open(`${LIVE}?view=overview`, { scn: SCN.full, wait: 2500 });
  await o.page.locator(`${SEC} [data-engine-open-detail]`).click({ timeout: LIMIT.act }).catch(() => {});
  await o.page.waitForTimeout(1500);
  ok('EE5 打开覆盖明细 goes to /native-pentest?session=41&engagement=7', /#\/native-pentest\?session=41&engagement=7$/.test(o.page.url()), o.page.url().split('#')[1]);
  await close(o);

  // 7 → 8 in the same mounted page (switchScn). Preconditions are checked and fail the check; they are never skipped.
  const w = await open('/native-pentest?session=41&engagement=7', { scn: switchScn(), wait: 3000 });
  const P = w.page;
  const text = () => P.evaluate(() => document.querySelector('[data-native-pentest]')?.innerText || '');
  const live15 = () => P.evaluate(() => Object.values(window.__active).filter((ms) => ms === 1500).length);
  const since = (i, f) => w.log.slice(i).map((e) => e.key).filter(f);
  const startBtn = () => P.getByRole('button', { name: '启动', exact: true });
  const setHash = (q) => P.evaluate((h) => { location.hash = h; }, '#/native-pentest' + q);
  const view = () => P.evaluate(() => ({
    surface: !!document.querySelector('[data-native-testing-surface]'), approvals: !!document.querySelector('[data-native-approvals]'),
    history: !!document.querySelector('[data-native-approval-history]'), alert: document.querySelector('[data-native-pentest] [role="alert"]')?.textContent || '',
    coverage: /Coverage \d/.test(document.querySelector('[data-native-testing-surface]')?.innerText || ''),
    none: (document.querySelector('[data-native-status]')?.innerText || '').includes('还没有 Engagement。'),
    startDisabled: [...document.querySelectorAll('[data-native-status] button')].find((b) => b.textContent.trim() === '启动')?.disabled ?? null,
    mark: document.querySelector('[data-native-pentest]')?.__eeMark || null,
  }));
  const t7 = await text();
  const pre7 = /Engagement #7/.test(t7) && t7.includes('mark-e7') && (await view()).approvals && (await view()).coverage;
  await P.evaluate(() => { document.querySelector('[data-native-pentest]').__eeMark = 'mounted-once'; });
  await startBtn().click({ timeout: LIMIT.act }).catch(() => {}); // the first start fails: an error is shown
  await P.waitForTimeout(800);
  const errBefore = (await view()).alert;
  const iStart = w.log.length;
  await startBtn().click({ timeout: LIMIT.act }).catch(() => {}); // the second start answers: the 1.5 s timer polls #7
  await P.waitForTimeout(3500);
  const timerBefore = await live15(); const polled7 = since(iStart, (k) => k === 'GET /api/pentest/engagements/7/graph').length;
  const iSwitch = w.log.length;
  await setHash('?session=41&engagement=8');
  await P.waitForTimeout(1000); // #8's graph answers after 2.5 s: this is the gap
  const gap = { ...(await view()), text: await text() };
  await P.waitForTimeout(4500);
  const after8 = { ...(await view()), text: await text() };
  const timerAfter = await live15();
  const keys8 = [...new Set(since(iSwitch, (k) => /\/engagements\/8\//.test(k)))].sort();
  const want8 = ['GET /api/pentest/engagements/8/approvals', 'GET /api/pentest/engagements/8/approvals?status=pending', 'GET /api/pentest/engagements/8/coverage', 'GET /api/pentest/engagements/8/graph'];
  const old7 = since(iSwitch, (k) => /\/engagements\/7(\/|$)/.test(k));
  const sessionsAgain = since(iSwitch, (k) => /^GET \/api\/pentest\/sessions\?limit=/.test(k)).length;
  ok('EE6 7 → 8 stays in the same mounted page (same root node, the session list is not read again)',
    pre7 && after8.mark === 'mounted-once' && sessionsAgain === 0 && /engagement=8$/.test(P.url()) && w.errors.length === 0,
    JSON.stringify({ before7: pre7, mark: after8.mark, sessionsAgain, url: P.url().split('#')[1], errors: w.errors }));
  ok('EE7 after the switch #8 is read (graph, pending approvals, approvals, coverage) and shown',
    JSON.stringify(keys8) === JSON.stringify(want8) && /Engagement #8/.test(after8.text) && after8.text.includes('mark-e8') && after8.coverage,
    JSON.stringify({ keys8, shown8: /Engagement #8/.test(after8.text), coverage: after8.coverage }));
  ok('EE8 the old 1.5 s timer is gone: it polled #7 before the switch; after it no #7 request for 5.5 s and no live 1.5 s interval',
    timerBefore === 1 && polled7 >= 1 && old7.length === 0 && timerAfter === 0,
    JSON.stringify({ liveBefore: timerBefore, polled7Before: polled7, requests7After: old7, liveAfter: timerAfter }));
  ok('EE9 while #8 is still being read nothing of #7 remains (graph, approvals, coverage, error)',
    !!errBefore && !/Engagement #8/.test(gap.text) && !gap.text.includes('mark-e7') && !/Engagement #7/.test(gap.text) && !gap.approvals && !gap.history && !gap.coverage && !gap.alert,
    JSON.stringify({ errorBefore: errBefore.slice(0, 60), gap: { e7: gap.text.includes('mark-e7') || /Engagement #7/.test(gap.text), e8Yet: /Engagement #8/.test(gap.text), approvals: gap.approvals, history: gap.history, coverage: gap.coverage, alert: gap.alert } }));

  // 8 (timer running) → invalid value, then 8 again (timer running) → no value.
  const toNothing = async (q) => {
    await startBtn().click({ timeout: LIMIT.act }).catch(() => {});
    await P.waitForTimeout(2000);
    const liveBefore = await live15();
    const i = w.log.length;
    await setHash(q);
    await P.waitForTimeout(4000); // #8's delayed graph reads that were in flight land in this window
    const v = await view();
    return { q, liveBefore, liveAfter: await live15(), engineAfter: since(i, isEngine), surface: v.surface, none: v.none, startDisabled: v.startDisabled, alert: v.alert, mark: v.mark };
  };
  const inv = await toNothing('?session=41&engagement=abc');
  await setHash('?session=41&engagement=8');
  await P.waitForTimeout(4500);
  const back8 = /Engagement #8/.test(await text());
  const empty = await toNothing('?session=41');
  const fine = (r) => r.liveBefore === 1 && r.liveAfter === 0 && r.engineAfter.length === 0 && !r.surface && r.none && r.startDisabled === true && !r.alert && r.mark === 'mounted-once';
  ok('EE10 to an invalid value, then (after #8 again) to no value: timer stopped, nothing loads, page as without the parameter',
    fine(inv) && back8 && fine(empty), JSON.stringify({ invalid: inv, back8, none: empty }));

  // 8 (its graph answers 2.5 s late) → 9 after 0.8 s: #8's late answer must not replace #9.
  await setHash('?session=41&engagement=8');
  await P.waitForTimeout(800);
  const i9 = w.log.length;
  await setHash('?session=41&engagement=9');
  await P.waitForTimeout(4500); // #8's graph has answered by now (and its remaining reads ran)
  const t9 = await text(); const v9 = await view();
  const keys9 = [...new Set(since(i9, (k) => /\/engagements\/9\//.test(k)))].sort();
  ok('EE11 a slower read of the previous evaluation does not overwrite the new one (8 answers 2.5 s late, 9 asked 0.8 s after 8)',
    /Engagement #9/.test(t9) && t9.includes('mark-e9') && !/Engagement #8/.test(t9) && !t9.includes('mark-e8') && keys9.length === 4 && v9.surface && /engagement=9$/.test(P.url()),
    JSON.stringify({ shows9: /Engagement #9/.test(t9), shows8: /Engagement #8/.test(t9) || t9.includes('mark-e8'), keys9, url: P.url().split('#')[1] }));
  await close(w);
});

// ── State screenshots (not counted) ─────────────────────────────────────────────────────────────────────────────
if (shots) {
  const CAP = [['reading', 'reading', SCN.reading], ['none', 'none', SCN.none], ['list-failed', 'failed', SCN.listFailed], ['denied', 'denied', SCN.denied],
    ['gone', 'gone', SCN.gone], ['partial', 'partial', SCN.partial], ['cells-0', 'empty', SCN.empty], ['full-running', 'ok', SCN.full],
    ['unclassified', 'ok', SCN.unclassified], ['classified', 'ok', SCN.classified]];
  for (const [st, err] of [['created', ''], ['paused', 'waiting_approval'], ['stopped', 'max_rounds:200'], ['done', ''], ['failed', 'planner crashed: KeyError(\'host\')\nTraceback ...'], ['archived', '']])
    CAP.push([`status-${st}${err === 'waiting_approval' ? '-approval' : err.startsWith('max') ? '-max-rounds' : ''}`, 'ok', { list: () => json({ engagements: [row(st, err)] }), coverage: () => json(coverage(7)) }]);
  let nShots = 0;
  for (const [name, state, scn] of CAP) for (const w of WIDTHS) for (const theme of ['light', 'dark']) {
    const s = await open(`${LIVE}?view=overview`, { scn, width: w, theme, wait: 600 });
    await section(s.page, state);
    const el = s.page.locator(SEC);
    if (await el.count()) { await el.screenshot({ path: path.join(shots, `engine-${name}-${w}-${theme}.png`), animations: 'disabled', timeout: LIMIT.act }).catch(() => {}); nShots++; }
    await close(s);
  }
  // stale needs the second read
  for (const w of WIDTHS) for (const theme of ['light', 'dark']) {
    const s = await open(`${LIVE}?view=overview`, { scn: SCN.stale, width: w, theme, wait: 600 });
    await s.page.waitForFunction((sel) => !!document.querySelector(`${sel} [data-engine-stale]`), SEC, { timeout: 12000 }).catch(() => {});
    const el = s.page.locator(SEC);
    if (await el.count()) { await el.screenshot({ path: path.join(shots, `engine-stale-${w}-${theme}.png`), animations: 'disabled', timeout: LIMIT.act }).catch(() => {}); nShots++; }
    await close(s);
  }
  // The whole overview with the section at the end (context): a tall viewport so the scroll container shows all of it.
  for (const w of WIDTHS) for (const theme of ['light', 'dark']) {
    const s = await open(`${LIVE}?view=overview`, { scn: SCN.full, width: w, theme, wait: 2500, height: 3200 });
    const el = s.page.locator('[data-overview]');
    if (await el.count()) { await el.screenshot({ path: path.join(shots, `overview-full-${w}-${theme}.png`), animations: 'disabled', timeout: LIMIT.act }).catch(() => {}); nShots++; }
    await close(s);
  }
  console.log(`state screenshots: ${nShots} → ${shots}`);
}

await browser.close();
const failed = results.filter((r) => !r.pass);
const groups = {}; for (const r of results) { const g = groupOf(r.name); groups[g] = groups[g] || [0, 0]; groups[g][1]++; if (r.pass) groups[g][0]++; }
if (out) fs.writeFileSync(path.join(out, 'report.engine-coverage.json'), JSON.stringify({ base, baseline, total: results.length, failed: failed.length, plan: PLAN, groups, results }, null, 1));
console.log('\n' + Object.entries(groups).map(([g, [p, t]]) => `${g} ${p}/${t}`).join('   '));
console.log(`${results.length - failed.length}/${results.length} engine coverage checks passed (fixtures)`);
process.exit(failed.length ? 1 : 0);
