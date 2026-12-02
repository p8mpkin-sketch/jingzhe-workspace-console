#!/usr/bin/env node
// Dev-only acceptance for the high-density visual rework (2026-12-02, decided by cz; not Phase 11), on fixtures.
// It must FAIL on the e930baa build and pass after the rework. Six groups:
//   LG  the structured log (运行 › 终端): columns and their alignment, levels (glyph + word + colour), group counts,
//       long JSON folded, 6,000 lines virtualised, select / Enter / Escape, the folding of the columns by width;
//   FR  the findings list: row height, the 15 px title, P0 the only priority with a ground, the selection tint with the
//       3 px brand bar, ticking a row only changes its checkbox;
//   GR  the evidence relation graph: category colour only on the rule and the icon, the selected node and its
//       relations, nothing dimmed;
//   TY  text roles: titles, names, buttons and main values in ink; muted only on small metadata;
//   CR  rendered contrast: text ≥ 4.5:1, glyphs and the focus ring ≥ 3:1;
//   ST  states: title and explanation, no retry on a refused read, the column header kept.
// Needs `npx vite preview --port 4173` (or --base). The 6,000 log lines come from a route override in this script; the
// shared fixtures are not changed. Usage: node scripts/check-density.mjs [--out dir] [--only LG1,FR] [--base url] [--json file]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import fs from 'node:fs';
import path from 'node:path';
import { resolve as fixture } from './fixtures/api.mjs';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:4173/v2/');
const out = arg('out', '');
const jsonOut = arg('json', '');
const only = arg('only', '').split(',').filter(Boolean);
if (out) fs.mkdirSync(out, { recursive: true });
const LIVE = '/projects/1/sessions/41';
const results = [];
let group = '';
const ok = (name, pass, detail = '') => { results.push({ group, name, pass: !!pass, detail: String(detail ?? '') }); console.log(`${pass ? 'ok  ' : 'FAIL'} ${group} ${name}${detail && !pass ? ' — ' + String(detail).slice(0, 400) : ''}`); };
const want = (g) => !only.length || only.some((o) => g === o || g.startsWith(o));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

import { HOOK_N as N, hookPage } from './fixtures/density.mjs';

const browser = await chromium.launch();
const contexts = new Set();
/** A group that cannot finish (a control it needs is missing, as on a build without the rework) fails and the next one runs. */
async function guard(name, fn) {
  try { await fn(); } catch (e) { group = group.startsWith(name) ? group : name; ok('the group ran to the end', false, String(e.message || e).split('\n')[0]); }
  for (const c of contexts) await c.close().catch(() => {}); contexts.clear();
}
const pageErrors = [];
async function open(route, { width = 1440, height = 900, theme = 'light', over = null, big = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, colorScheme: theme });
  contexts.add(ctx);
  await ctx.addInitScript((t) => { try { localStorage.setItem('token', 'fixture-token'); localStorage.setItem('apksec-theme', t); } catch {} }, theme);
  const page = await ctx.newPage();
  page.setDefaultTimeout(5000);
  page.on('pageerror', (e) => pageErrors.push(`${group}: ${e.message}`));
  await page.route('**/api/**', async (r) => {
    const req = r.request(); const url = new URL(req.url());
    if (/\/stream$|send_stream$/.test(url.pathname)) return r.fulfill({ status: 200, contentType: 'text/event-stream', body: '' });
    const own = over ? await over(req.method(), url) : undefined;
    if (own) return r.fulfill({ status: own.status || 200, contentType: 'application/json', body: JSON.stringify(own.body ?? {}) });
    if (big && req.method() === 'GET' && /\/sessions\/41\/events$/.test(url.pathname) && url.searchParams.get('source') === 'hook') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(hookPage(url)) });
    const body = fixture(req.method(), url);
    return r.fulfill(typeof body === 'string' ? { status: 200, contentType: 'text/plain; charset=utf-8', body } : { status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });
  await page.goto(base + '#' + route); await page.waitForTimeout(big ? 2600 : 1500);
  return { ctx, page };
}
const count = (page, sel) => page.locator(sel).count();
const shot = async (page, name) => { if (out) await page.screenshot({ path: path.join(out, name + '.png') }); };
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const token = (page, name) => page.evaluate((n) => { const p = document.createElement('i'); p.style.color = `rgb(var(${n}))`; document.body.appendChild(p); const c = getComputedStyle(p).color; p.remove(); return c; }, name);
const tokens = async (page, names) => Object.fromEntries(await Promise.all(names.map(async (n) => [n, await token(page, '--jz-' + n)])));
const style = (page, sel, props) => page.evaluate(([s, ps]) => { const e = document.querySelector(s); if (!e) return null; const c = getComputedStyle(e); return Object.fromEntries(ps.map((p) => [p, c[p]])); }, [sel, props]);
const styles = (page, sel, props) => page.evaluate(([s, ps]) => [...document.querySelectorAll(s)].map((e) => { const c = getComputedStyle(e); return Object.fromEntries(ps.map((p) => [p, c[p]])); }), [sel, props]);

// ───────────────────────── LG · structured log ─────────────────────────
const RAW = `${LIVE}?view=raw`;
if (want('LG')) await guard('LG', async () => {
  const { ctx, page } = await open(RAW, { big: true });
  const tk = await tokens(page, ['ink', 'ink-2', 'muted', 'red', 'amber-ink', 'orange', 'teal-ink', 'brand', 'brand-soft']);
  group = 'LG1';
  const cols = await page.locator('[data-terminal-cols] > span').evaluateAll((els) => els.filter((e) => getComputedStyle(e).display !== 'none').map((e) => e.textContent.trim()));
  ok('six columns at 1440: 时间 级别 来源 类型 消息 详情', cols.join(',') === '时间,级别,来源,类型,消息,详情', cols.join(','));
  const align = await page.evaluate(() => {
    const head = [...document.querySelectorAll('[data-terminal-cols] > span')].map((e) => Math.round(e.getBoundingClientRect().left));
    const rows = [...document.querySelectorAll('[data-terminal-line]')].filter((r) => !r.className.includes('pl-7')).slice(0, 20);
    const msgX = new Set(rows.map((r) => Math.round(r.querySelector('.jz-log-msg')?.getBoundingClientRect().left ?? -1)));
    const lvX = new Set(rows.map((r) => Math.round(r.querySelector('.jz-log-level')?.getBoundingClientRect().left ?? -1)));
    return { head, msgX: [...msgX], lvX: [...lvX], n: rows.length };
  });
  ok('columns line up: every row starts its level and message at the same x as the header', align.n > 5 && align.msgX.length === 1 && align.lvX.length === 1 && align.msgX[0] === align.head[4] && align.lvX[0] === align.head[1], JSON.stringify(align));
  group = 'LG2';
  const cnt = (await page.locator('[data-terminal-count]').innerText().catch(() => '')).trim();
  const dom = await page.evaluate(() => document.querySelectorAll('[data-terminal-line], [data-terminal-group]').length);
  ok('6,000 lines read and listed', /(^|\s)6000 行$/.test(cnt), cnt);
  ok('virtualised: at most 80 rows in the DOM for 6,000 lines', dom > 0 && dom <= 80, `${dom} rows`);
  group = 'LG3';
  const lv = await page.locator('[data-terminal-level-toggle]').evaluateAll((els) => els.map((e) => ({ k: e.getAttribute('data-terminal-level-toggle'), t: e.innerText.replace(/\s+/g, ' ').trim(), svg: !!e.querySelector('svg'), n: Number((e.innerText.match(/(\d+)\s*$/) || [])[1]) })));
  ok('six level switches, each a glyph, a word and its count', lv.length === 6 && lv.every((x) => x.svg) && lv.map((x) => x.t.replace(/\s*\d+$/, '')).join(',') === '错误,警告,发现,成功,信息,调试', JSON.stringify(lv));
  ok('the level counts add up to the lines read', lv.reduce((s, x) => s + (x.n || 0), 0) === 6000, lv.map((x) => `${x.k}:${x.n}`).join(' '));
  const marks = await page.evaluate(() => Object.fromEntries(['error', 'warning', 'finding', 'success', 'info', 'debug'].map((k) => {
    const m = document.querySelector(`[data-terminal-level-toggle="${k}"] [data-level]`); const g = m?.querySelector('svg');
    return [k, m ? { word: m.textContent.trim(), ink: getComputedStyle(g || m).color } : null];
  })));
  const want6 = { error: ['错误', tk.red], warning: ['警告', tk['amber-ink']], finding: ['发现', tk.orange], success: ['成功', tk['teal-ink']], info: ['信息', tk['ink-2']], debug: ['调试', tk.muted] };
  ok('level glyph colours: 错误 red, 警告 amber (its ink tone), 发现 orange, 成功 teal (its ink tone), 信息 ink-2, 调试 muted', Object.entries(want6).every(([k, [w, c]]) => marks[k] && marks[k].word.includes(w) && marks[k].ink === c), JSON.stringify(marks));
  const rowLv = await page.locator('[data-terminal-line]').evaluateAll((els) => [...new Set(els.map((e) => e.getAttribute('data-log-level')))]);
  ok('every row states its level', rowLv.length >= 3 && rowLv.every((x) => /^(error|warning|finding|success|info|debug)$/.test(x || '')), rowLv.join(','));
  group = 'LG4';
  const typo = await page.evaluate(() => {
    const r = [...document.querySelectorAll('[data-terminal-line]')].find((e) => e.querySelector('.jz-log-msg')); if (!r) return null;
    const f = (s) => { const e = r.querySelector(s); if (!e) return null; const c = getComputedStyle(e); return [c.fontSize, c.lineHeight, c.color]; };
    return { msg: f('.jz-log-msg'), time: f('.jz-log-time') || f('time') || f('span'), type: f('.jz-log-type'), h: Math.round(r.getBoundingClientRect().height) };
  });
  ok('message 13/18 in ink; the other cells 12/16', typo && typo.msg[0] === '13px' && typo.msg[1] === '18px' && typo.msg[2] === tk.ink && typo.type && typo.type[0] === '12px' && typo.type[1] === '16px', JSON.stringify(typo));
  group = 'LG5';
  const g = await page.locator('[data-terminal-group]').evaluateAll((els) => els.map((e) => ({ n: Number(e.getAttribute('data-log-group-count')), open: e.getAttribute('aria-expanded'), lv: e.querySelector('[data-level]')?.getAttribute('data-level') })));
  ok('quiet runs fold into groups of at least 8 lines (10 heartbeats, 12 hook calls)', g.length >= 2 && g.every((x) => x.n >= 8 && (x.n === 10 || x.n === 12)), JSON.stringify(g.slice(0, 6)));
  ok('only 信息 and 调试 fold: no group is an error, a warning or a finding', g.length > 0 && g.every((x) => x.lv === 'info' || x.lv === 'debug'), JSON.stringify(g.slice(0, 6)));
  const loud = await page.locator('[data-terminal-line][data-log-level="error"], [data-terminal-line][data-log-level="warning"], [data-terminal-line][data-log-level="finding"]').count();
  ok('errors, warnings and findings are listed as rows of their own', loud >= 3, `${loud}`);
  const merged = await page.locator('[data-terminal-line]').evaluateAll((els) => els.map((e) => e.innerText).filter((t) => /×3/.test(t)).length);
  ok('identical neighbours are one row with ×n', merged >= 1, `${merged}`);
  const last = await page.evaluate(() => { const hs = [...document.querySelectorAll('[data-terminal-group]')]; const h = hs[hs.length - 1]; return h ? h.getAttribute('aria-expanded') : null; });
  ok('following: the last, growing group stays open', last === 'true', String(last));
  group = 'LG6';
  const js = await page.evaluate(() => { const r = [...document.querySelectorAll('[data-terminal-line]')].find((e) => e.querySelector('[data-log-fields]') && /hook_payload/.test(e.textContent)); return r ? { det: r.querySelector('[data-log-fields]').textContent.trim(), h: Math.round(r.getBoundingClientRect().height), text: r.innerText.length } : null; });
  ok('a long JSON record is folded to “详情 · N 个字段” on one row', js && /^详情 · 1[0-9] 个字段$/.test(js.det) && js.h <= 30 && !/okhttp3\.RealCall/.test(js.det), JSON.stringify(js));
  group = 'LG7';
  await page.fill('[data-terminal-find] input, input[data-terminal-find]', '心跳 1234'); await page.waitForTimeout(300);
  await page.press('[data-terminal-find] input, input[data-terminal-find]', 'Enter'); await page.waitForTimeout(400);
  const f = await page.evaluate(() => ({ hits: document.querySelector('[data-terminal-hits]')?.getAttribute('data-terminal-hits'), closed: document.querySelectorAll('[data-terminal-group][aria-expanded="false"]').length, cur: !!document.querySelector('[data-terminal-line][data-current]') }));
  ok('a search opens every group and still counts its matches', f.hits === '1' && f.closed === 0 && f.cur, JSON.stringify(f));
  await page.locator('[data-terminal-only-hits]').check(); await page.waitForTimeout(250);
  ok('只列匹配行 lists the one matching line', (await count(page, '[data-terminal-line]')) === 1);
  await page.locator('[data-terminal-only-hits]').uncheck(); await page.fill('[data-terminal-find] input, input[data-terminal-find]', ''); await page.waitForTimeout(300);
  await page.click('[data-terminal-level-toggle="success"]'); await page.waitForTimeout(300);
  const lf = await page.evaluate(() => ({ closed: document.querySelectorAll('[data-terminal-group][aria-expanded="false"]').length, cnt: document.querySelector('[data-terminal-count]')?.textContent.trim() }));
  ok('a level filter opens every group and states the filtered count', lf.closed === 0 && /^\d+ \/ 6000 行$/.test(lf.cnt || ''), JSON.stringify(lf));
  await page.click('[data-terminal-levels-all]').catch(() => {}); await page.waitForTimeout(300);
  group = 'LG8';
  const row = page.locator('[data-terminal-line][data-log-level="error"]').first();
  await row.focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(350);
  const sel = await page.evaluate(() => { const r = document.querySelector('[data-terminal-line][data-log-selected]'); const c = r && getComputedStyle(r); const j = document.querySelector('[data-log-pane] [data-log-json]'); const jc = j && getComputedStyle(j);
    return { pane: !!document.querySelector('[data-log-pane] [data-log-detail]'), cur: r?.getAttribute('aria-current'), bg: c?.backgroundColor, bar: c?.boxShadow, json: jc ? [jc.overflowX, jc.whiteSpace, jc.fontSize, jc.lineHeight] : null, txt: j?.textContent.includes('\n  "') }; });
  ok('Enter opens the detail beside the list with the record as formatted JSON in a code panel', sel.pane && sel.txt && sel.json && sel.json[0] === 'auto' && sel.json[1] === 'pre' && sel.json[2] === '12px' && sel.json[3] === '18px', JSON.stringify(sel));
  ok('the selected row: selection tint, 3 px brand bar, aria-current', sel.cur === 'true' && sel.bg === tk['brand-soft'] && /inset/.test(sel.bar || '') && (sel.bar || '').includes('3px') && (sel.bar || '').includes(tk.brand), JSON.stringify(sel));
  ok('no page-level horizontal scroll with the detail open', (await overflow(page)) <= 1);
  await shot(page, 'lg-1440-light-detail');
  await page.keyboard.press('Escape'); await page.waitForTimeout(250);
  const esc = await page.evaluate(() => ({ pane: !!document.querySelector('[data-log-pane]'), focus: !!document.activeElement?.closest('[data-terminal-line], [data-terminal-scroller]') }));
  ok('Escape closes the detail and focus stays in the list', !esc.pane && esc.focus, JSON.stringify(esc));
  group = 'LG9';
  const fold = async (w) => {
    await page.setViewportSize({ width: w, height: 900 }); await page.waitForTimeout(450);
    return page.evaluate(() => {
      const vis = (s) => { const e = document.querySelector(s); return !!e && getComputedStyle(e).display !== 'none'; };
      const r = document.querySelector('[data-terminal-line]');
      return { src: vis('[data-terminal-line] .jz-log-src'), type: vis('[data-terminal-line] .jz-log-type'), h: r ? Math.round(r.getBoundingClientRect().height) : 0,
        over: document.documentElement.scrollWidth - document.documentElement.clientWidth };
    });
  };
  const w1024 = await fold(1024); const w760 = await fold(760); const w390 = await fold(390);
  ok('1024: the source column folds, the type stays', w1024.src === false && w1024.type === true && w1024.over <= 1, JSON.stringify(w1024));
  ok('760: source and type fold', w760.src === false && w760.type === false && w760.over <= 1, JSON.stringify(w760));
  ok('390: a row is a two-line card (64 px), no horizontal scroll', w390.h === 64 && w390.over <= 1, JSON.stringify(w390));
  await shot(page, 'lg-390-light');
  for (const w of [1280, 1680]) { await page.setViewportSize({ width: w, height: 900 }); await page.waitForTimeout(300); ok(`${w}: no horizontal overflow`, (await overflow(page)) <= 1); }
  await ctx.close();
  // Dark: the level colours follow the dark tokens.
  { group = 'LG10'; const { ctx, page } = await open(RAW, { big: true, theme: 'dark' });
    const t = await tokens(page, ['red', 'amber-ink', 'orange', 'teal-ink', 'ink']);
    const m = await page.evaluate(() => Object.fromEntries(['error', 'warning', 'finding', 'success'].map((k) => [k, getComputedStyle(document.querySelector(`[data-terminal-level-toggle="${k}"] [data-level] svg`) || document.body).color])));
    ok('dark: level glyphs use the dark tokens', m.error === t.red && m.warning === t['amber-ink'] && m.finding === t.orange && m.success === t['teal-ink'], JSON.stringify(m));
    const msg = await style(page, '[data-terminal-line] .jz-log-msg', ['color']);
    ok('dark: messages in ink', msg && msg.color === t.ink, JSON.stringify(msg));
    await shot(page, 'lg-1440-dark'); await ctx.close(); }
});

// ───────────────────────── FR · findings list ─────────────────────────
const FIND = `${LIVE}?view=findings`;
if (want('FR')) await guard('FR', async () => {
  for (const theme of ['light', 'dark']) {
    const { ctx, page } = await open(FIND, { theme });
    const tk = await tokens(page, ['ink', 'ink-2', 'muted', 'orange', 'orange-soft', 'amber-ink', 'teal-ink', 'brand', 'brand-soft']);
    group = 'FR1';
    const rows = await page.locator('[data-finding-row]').evaluateAll((els) => els.map((e) => {
      const t = e.querySelector('[data-finding-title]'); const tc = getComputedStyle(t); const rule = e.querySelector('[data-finding-rule]'); const rc = rule && getComputedStyle(rule);
      const sev = e.querySelector('[data-severity]'); const lab = sev?.querySelector('[data-p-label]');
      return { p: e.getAttribute('data-row-priority-level'), h: Math.round(e.getBoundingClientRect().height), title: [tc.fontSize, tc.lineHeight, tc.fontWeight, tc.color], rule: rc ? [rc.fontSize, rc.fontFamily.includes('Mono'), rc.color] : null,
        meta: rule ? getComputedStyle(rule.parentElement).color : null, sevBg: sev ? getComputedStyle(sev).backgroundColor : null, lab: lab ? [getComputedStyle(lab).color, getComputedStyle(lab).fontWeight] : null,
        bg: getComputedStyle(e).backgroundColor, bar: getComputedStyle(e).boxShadow, cur: e.getAttribute('aria-current'),
        st: (() => { const r = e.querySelector('[data-review]'); return r ? { k: r.getAttribute('data-review'), fs: getComputedStyle(r).fontSize, c: getComputedStyle(r).color, g: getComputedStyle(r.querySelector('svg')).color } : null; })(),
        conf: (() => { const c = e.querySelector('[data-confidence]'); return c ? [getComputedStyle(c).fontSize, getComputedStyle(c).color] : null; })() };
    }));
    ok(`${theme}: every row is 64 px, two lines`, rows.length === 7 && rows.every((r) => r.h === 64), rows.map((r) => r.h).join(','));
    ok(`${theme}: titles 15/20 semibold ink`, rows.every((r) => r.title[0] === '15px' && r.title[1] === '20px' && Number(r.title[2]) >= 600 && r.title[3] === tk.ink), JSON.stringify(rows[0]?.title));
    ok(`${theme}: second line: the rule id 12 mono ink-2, the metadata 12 muted`, rows.every((r) => r.rule && r.rule[0] === '12px' && r.rule[1] && r.rule[2] === tk['ink-2'] && r.meta === tk.muted), JSON.stringify(rows[0]?.rule) + ' ' + rows[0]?.meta);
    const stInk = { pending: tk['ink-2'], excluded: tk['ink-2'], confirmed: tk['teal-ink'], mixed: tk['amber-ink'] };
    ok(`${theme}: status 13 ink with its glyph: 待复核 / 已排除 ink-2, 已确认 teal, 部分确认 amber; confidence 13 ink-2`, rows.every((r) => r.st && r.st.fs === '13px' && r.st.c === tk.ink && r.st.g === stInk[r.st.k] && r.conf && r.conf[0] === '13px' && r.conf[1] === tk['ink-2']), JSON.stringify(rows.map((r) => r.st)));
    group = 'FR2';
    const clear = (c) => c === 'rgba(0, 0, 0, 0)' || c === 'transparent';
    ok(`${theme}: P0 is the only priority on a ground (light orange)`, rows.filter((r) => r.p === 'P0').every((r) => r.sevBg === tk['orange-soft']) && rows.filter((r) => r.p !== 'P0').every((r) => clear(r.sevBg)), rows.map((r) => `${r.p}:${r.sevBg}`).join(' '));
    const inkOf = { P0: tk.orange, P1: tk.orange, P2: tk['amber-ink'], P3: tk['ink-2'] };
    ok(`${theme}: P labels: P0 / P1 orange semibold, P2 amber ink, P3 ink-2, regular`, rows.every((r) => r.lab && r.lab[0] === inkOf[r.p] && (Number(r.lab[1]) >= 600) === (r.p === 'P0' || r.p === 'P1')), rows.map((r) => `${r.p}:${r.lab}`).join(' '));
    group = 'FR3';
    const cur = rows.filter((r) => r.cur === 'true');
    ok(`${theme}: the current row: selection tint, 3 px brand bar inside the orange line, aria-current`, cur.length === 1 && cur[0].bg === tk['brand-soft'] && /inset/.test(cur[0].bar) && cur[0].bar.includes('3px') && cur[0].bar.includes(tk.brand), JSON.stringify(cur));
    ok(`${theme}: the other rows have no tint`, rows.filter((r) => r.cur !== 'true').every((r) => clear(r.bg)), rows.map((r) => r.bg).join(' '));
    const before = await page.locator('[data-finding-row]').nth(4).evaluate((e) => getComputedStyle(e).backgroundColor);
    await page.locator('[data-finding-row]').nth(4).locator('[data-finding-check]').check(); await page.mouse.move(5, 5); await page.waitForTimeout(200);
    const after = await page.locator('[data-finding-row]').nth(4).evaluate((e) => [getComputedStyle(e).backgroundColor, e.getAttribute('aria-selected'), e.querySelector('[data-finding-check]').checked]);
    ok(`${theme}: ticking a row only ticks its checkbox; the row keeps its ground`, after[0] === before && after[1] === 'true' && after[2] === true, JSON.stringify([before, after]));
    group = 'FR4';
    const head = await styles(page, '[data-findings-grid] [role="columnheader"] button, [data-findings-grid] [role="columnheader"]:not(:has(button))', ['fontSize', 'fontWeight', 'color']);
    ok(`${theme}: column headers 12 semibold ink-2`, head.length >= 6 && head.filter((h) => h.fontSize === '12px').every((h) => Number(h.fontWeight) >= 600 && h.color === tk['ink-2']) && head.filter((h) => h.fontSize === '12px').length >= 6, JSON.stringify(head.slice(0, 3)));
    const d = await page.evaluate(() => {
      const pane = document.querySelector('[data-findings-pane]'); const t = pane?.querySelector('[data-finding-title]'); const c = t && getComputedStyle(t);
      const dt = pane?.querySelector('dt'); const dd = pane?.querySelector('dd'); const h4 = pane?.querySelector('[role="tabpanel"] h4');
      const f = (e) => e ? [getComputedStyle(e).fontSize, getComputedStyle(e).lineHeight, getComputedStyle(e).fontWeight, getComputedStyle(e).color] : null;
      return { title: c ? [c.fontSize, c.lineHeight, c.fontWeight, c.color] : null, dt: f(dt), dd: f(dd), h4: f(h4) };
    });
    ok(`${theme}: detail title 18/24 semibold ink`, d.title && d.title[0] === '18px' && d.title[1] === '24px' && Number(d.title[2]) >= 600 && d.title[3] === tk.ink, JSON.stringify(d.title));
    ok(`${theme}: detail keys 12 ink-2, values 13 ink, sub-sections 13/18 semibold ink`, d.dt && d.dt[0] === '12px' && d.dt[3] === tk['ink-2'] && d.dd && d.dd[0] === '13px' && d.dd[3] === tk.ink && d.h4 && d.h4[0] === '13px' && d.h4[1] === '18px' && Number(d.h4[2]) >= 600 && d.h4[3] === tk.ink, JSON.stringify(d));
    await page.click('[data-findings-pane] [role="tab"]:nth-child(2)'); await page.waitForTimeout(200);
    const pres = await page.evaluate(() => [...document.querySelectorAll('[data-findings-pane] pre')].map((p) => [p.hasAttribute('data-code-block'), getComputedStyle(p).fontSize, getComputedStyle(p).lineHeight]));
    ok(`${theme}: evidence slices are code panels 12/18`, pres.length > 0 && pres.every((p) => p[0] && p[1] === '12px' && p[2] === '18px'), JSON.stringify(pres));
    ok(`${theme}: no horizontal overflow`, (await overflow(page)) <= 1);
    await shot(page, `fr-1440-${theme}`);
    await ctx.close();
  }
});

// ───────────────────────── GR · evidence relation graph ─────────────────────────
const GRAPH = `${LIVE}?view=graph`;
if (want('GR')) await guard('GR', async () => {
  for (const theme of ['light', 'dark']) {
    const { ctx, page } = await open(GRAPH, { theme });
    const tk = await tokens(page, ['ink-2', 'border', 'border-strong', 'node-entry', 'node-config', 'orange', 'amber', 'brand', 'brand-soft', 'surface', 'red']);
    group = 'GR1';
    await page.click('[data-ev-view="full"]'); await page.waitForTimeout(500);
    const cards = await page.locator('[data-ev-full] [data-ev-node]').evaluateAll((els) => els.map((e) => { const c = getComputedStyle(e); const ic = e.querySelector('[data-node-mark] svg'); return {
      id: e.getAttribute('data-ev-node'), type: e.getAttribute('data-node-type'), w: Math.round(e.getBoundingClientRect().width), h: Math.round(e.getBoundingClientRect().height), r: c.borderTopLeftRadius,
      l: [c.borderLeftColor, c.borderLeftWidth], t: c.borderTopColor, bg: c.backgroundColor, ic: ic ? getComputedStyle(ic).color : null }; }));
    ok(`${theme}: node cards are 208 × 56 with the card radius (10 px)`, cards.length > 20 && cards.every((c) => c.w === 208 && c.h === 56 && c.r === '10px'), JSON.stringify(cards.slice(0, 2)));
    const by = (t) => cards.filter((c) => c.type === t);
    const rule = { deeplink: tk['node-entry'], api: tk['node-entry'], key: tk['node-config'], component: tk['border-strong'], app: tk['border-strong'], approval: tk.amber, finding: tk.orange };
    ok(`${theme}: category rules: 入口 (deep links, interfaces) plum, 配置 slate blue, 结构 (app, components) neutral, 审批 amber, 发现 orange`, Object.entries(rule).every(([t, c]) => by(t).length > 0 && by(t).every((x) => x.l[0] === c && (t === 'finding' ? /^[23]px$/.test(x.l[1]) : x.l[1] === '3px'))), JSON.stringify(Object.fromEntries(Object.keys(rule).map((t) => [t, by(t)[0]?.l]))));
    const icon = { deeplink: tk['node-entry'], api: tk['node-entry'], key: tk['node-config'], component: tk['ink-2'] };
    ok(`${theme}: the type icon carries the category colour`, Object.entries(icon).every(([t, c]) => by(t).every((x) => x.ic === c)), JSON.stringify(Object.fromEntries(Object.keys(icon).map((t) => [t, by(t)[0]?.ic]))));
    ok(`${theme}: colour only on the rule and the icon: the other edges are the neutral hairline, the ground is the surface`, cards.every((c) => c.t === tk.border && c.bg === tk.surface), JSON.stringify(cards.find((c) => c.t !== tk.border || c.bg !== tk.surface) || {}));
    group = 'GR2';
    await page.click('[data-ev-full] [data-ev-node="comp:PayActivity"]'); await page.waitForTimeout(400);
    const s = await page.evaluate(() => { const e = document.querySelector('[data-ev-full] [data-ev-node="comp:PayActivity"]'); const c = getComputedStyle(e);
      return { pressed: e.getAttribute('aria-pressed'), n: document.querySelectorAll('[data-ev-full] [data-ev-node][aria-pressed="true"]').length, outline: [c.outlineStyle, c.outlineWidth, c.outlineColor], bg: c.backgroundColor }; });
    ok(`${theme}: the selected node: 2 px brand outline on the selection tint, aria-pressed, the only one`, s.pressed === 'true' && s.n === 1 && s.outline[0] === 'solid' && s.outline[1] === '2px' && s.outline[2] === tk.brand && s.bg === tk['brand-soft'], JSON.stringify(s));
    const e = await page.evaluate(() => { const ps = [...document.querySelectorAll('[data-ev-full] svg path[data-ev-edge]')]; const on = ps.map((p, i) => [p.getAttribute('data-ev-edge') === 'on', i]);
      const firstOn = on.findIndex((x) => x[0]); const lastOff = on.map((x) => x[0]).lastIndexOf(false);
      return { on: ps.filter((p) => p.getAttribute('data-ev-edge') === 'on').map((p) => [getComputedStyle(p).stroke, getComputedStyle(p).strokeWidth]), off: [...new Set(ps.filter((p) => p.getAttribute('data-ev-edge') !== 'on').map((p) => `${getComputedStyle(p).stroke}|${getComputedStyle(p).strokeWidth}`))], top: firstOn > lastOff }; });
    ok(`${theme}: its relations: brand 2 px, drawn on top`, e.on.length >= 1 && e.on.every((x) => x[0] === tk.brand && x[1] === '2px') && e.top, JSON.stringify(e));
    ok(`${theme}: the other relations: border-strong 1 px`, e.off.length === 1 && e.off[0] === `${tk['border-strong']}|1px`, JSON.stringify(e.off));
    const dim = await page.evaluate((red) => { const els = [...document.querySelectorAll('[data-evidence="graph"] *')];
      return { dim: els.filter((n) => { const c = getComputedStyle(n); return Number(c.opacity) < 1 || Number(c.strokeOpacity) < 1 || Number(c.fillOpacity) < 1; }).filter((n) => !n.closest('button:disabled')).length,
        red: els.filter((n) => { const c = getComputedStyle(n); return [c.color, c.backgroundColor, c.borderLeftColor, c.stroke, c.fill].includes(red); }).length }; }, tk.red);
    ok(`${theme}: nothing dimmed, nothing red`, dim.dim === 0 && dim.red === 0, JSON.stringify(dim));
    group = 'GR3';
    const insp = await page.evaluate(() => { const p = document.querySelector('[data-ev-panel]'); if (!p) return null; const h = p.querySelector('[data-pane-header] h3'); const dl = p.querySelector('[data-property-list]');
      const f = (e) => e ? [getComputedStyle(e).fontSize, getComputedStyle(e).fontWeight, getComputedStyle(e).color] : null; return { h: f(h), dt: f(dl?.querySelector('dt')), dd: f(dl?.querySelector('dd')), sub: f(p.querySelector('section h4')) }; });
    const t2 = await tokens(page, ['ink', 'ink-2']);
    ok(`${theme}: the inspector: pane header 18 ink, property keys 12 ink-2, values 13 ink, sub-heads 13 semibold ink`, insp && insp.h?.[0] === '18px' && insp.h[2] === t2.ink && insp.dt?.[0] === '12px' && insp.dt[2] === t2['ink-2'] && insp.dd?.[0] === '13px' && insp.dd[2] === t2.ink && insp.sub?.[0] === '13px' && Number(insp.sub[1]) >= 600 && insp.sub[2] === t2.ink, JSON.stringify(insp));
    await page.click('[data-ev-view="overview"]'); await page.waitForTimeout(300);
    await page.click('[data-ev-lane="component"] [data-ev-lane-toggle]').catch(() => {}); await page.waitForTimeout(200);
    const lane = await page.evaluate(() => { const b = document.querySelector('[data-ev-lanes] [data-ev-node][aria-pressed="true"]'); return b ? [getComputedStyle(b).backgroundColor, getComputedStyle(b).boxShadow] : null; });
    ok(`${theme}: the selected lane entry: selection tint with the 3 px brand bar`, lane && lane[0] === tk['brand-soft'] && lane[1].includes('3px'), JSON.stringify(lane));
    await shot(page, `gr-1440-${theme}`);
    group = 'GR4';
    await page.goto(base + '#' + `${LIVE}?view=structure`); await page.waitForTimeout(1600);
    const st = await page.evaluate(() => [...document.querySelectorAll('[data-node-id^="comp:"]')].slice(0, 3).map((e) => { const c = getComputedStyle(e); return [c.borderLeftColor === c.borderTopColor, c.borderLeftWidth]; }));
    ok(`${theme}: the app structure keeps its layout and gets no category rules`, st.length >= 1 && st.every((x) => x[0]), JSON.stringify(st));
    await ctx.close();
  }
});

// ───────────────────────── TY · text roles and type tokens ─────────────────────────
if (want('TY')) await guard('TY', async () => {
  const { ctx, page } = await open(FIND);
  group = 'TY1';
  const v = await page.evaluate(() => { const c = getComputedStyle(document.documentElement); const g = (n) => c.getPropertyValue('--jz-' + n).trim();
    return { page: [g('text-page'), g('leading-page')], section: [g('text-section'), g('leading-section')], body: [g('text-body'), g('leading-body')], data: [g('text-data'), g('leading-data')], name: [g('text-name'), g('leading-name')],
      meta: [g('text-meta'), g('leading-meta')], mono: [g('text-mono'), g('leading-mono')], log: [g('text-log'), g('leading-log')], code: [g('text-code'), g('leading-code')], label: [g('text-label'), g('leading-label')],
      radius: ['tag', 'control', 'card', 'panel', 'dialog'].map((k) => g('radius-' + k)) }; });
  const exp = { page: ['24px', '30px'], section: ['16px', '22px'], body: ['14px', '20px'], data: ['13px', '18px'], name: ['15px', '20px'], meta: ['12px', '16px'], mono: ['12px', '16px'], log: ['13px', '18px'], code: ['12px', '18px'], label: ['13px', '18px'] };
  ok('type scale: page 24/30, section 16/22, sub-head 13/18, body 14/20, data 13/18, name 15/20, meta and mono 12/16, log 13/18, code 12/18', Object.entries(exp).every(([k, x]) => v[k][0] === x[0] && v[k][1] === x[1]), JSON.stringify(v));
  ok('radii: tag 4, control 6, card 10, panel 12, dialog 12', v.radius.join(',') === '4px,6px,10px,12px,12px', v.radius.join(','));
  const lift = await page.evaluate(() => { const c = getComputedStyle(document.documentElement); return ['canvas', 'surface', 'border', 'divider', 'teal-soft', 'amber-soft', 'orange-soft', 'red-soft', 'brand-soft', 'node-entry', 'node-config'].map((k) => [k, c.getPropertyValue('--jz-' + k).trim()]); });
  ok('tokens: a soft ground for brand, teal, amber, orange and red; the hairline and divider; two graph category colours', lift.every(([, x]) => /^\d+ \d+ \d+$/.test(x)), JSON.stringify(lift.filter(([, x]) => !/^\d+ \d+ \d+$/.test(x))));
  group = 'TY2';
  const tk = await tokens(page, ['ink', 'ink-2', 'muted']);
  const roles = await page.evaluate(() => {
    const col = (s) => [...document.querySelectorAll(s)].map((e) => getComputedStyle(e).color);
    return { tabs: col('[role="tab"][aria-selected="false"]'), titles: col('[data-finding-title]'), buttons: [...document.querySelectorAll('[data-findings] button:not(:disabled), [data-wb-root] [role="tab"]')].filter((b) => b.textContent.trim()).map((b) => getComputedStyle(b).color),
      dd: col('[data-findings-pane] dd'), heads: col('[data-findings-pane] h3, [data-findings-pane] h4') };
  });
  ok('titles and object names are ink', roles.titles.length > 0 && roles.titles.every((c) => c === tk.ink), [...new Set(roles.titles)].join(' '));
  ok('page tabs are ink (selected and not)', roles.tabs.length > 0 && roles.tabs.every((c) => c === tk.ink), [...new Set(roles.tabs)].join(' '));
  ok('property values and headings in the detail are ink', roles.dd.length > 0 && roles.dd.every((c) => c === tk.ink) && roles.heads.length > 0 && roles.heads.every((c) => c === tk.ink), JSON.stringify({ dd: [...new Set(roles.dd)], h: [...new Set(roles.heads)] }));
  ok('no button label is muted', roles.buttons.length > 0 && roles.buttons.every((c) => c !== tk.muted), `${roles.buttons.filter((c) => c === tk.muted).length} muted`);
  group = 'TY3';
  const surf = async (route, opts = {}) => { await page.goto(base + '#' + route); await page.waitForTimeout(opts.wait || 1500);
    return page.evaluate((muted) => { const own = (e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      return [...document.querySelectorAll('[data-jz-surface] *')].filter((e) => own(e) && getComputedStyle(e).color === muted && e.getClientRects().length)
        .map((e) => ({ t: e.textContent.trim().slice(0, 30), fs: parseFloat(getComputedStyle(e).fontSize) })); }, tk.muted); };
  for (const [name, route] of [['findings', FIND], ['graph', GRAPH], ['terminal', RAW]]) {
    const m = await surf(route);
    const big = m.filter((x) => x.fs > 12);
    ok(`${name}: muted is only small metadata (12 px and below), never primary text`, big.length === 0, JSON.stringify(big.slice(0, 6)));
  }
  await ctx.close();
});

// ───────────────────────── CR · rendered contrast ─────────────────────────
if (want('CR')) await guard('CR', async () => {
  const measure = (page, scope) => page.evaluate((scope) => {
    const rgb = (s) => { const m = s.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
    const over = (f, b) => ({ r: f.r * f.a + b.r * (1 - f.a), g: f.g * f.a + b.g * (1 - f.a), b: f.b * f.a + b.b * (1 - f.a), a: 1 });
    const bgOf = (e) => { const stack = []; for (let n = e; n; n = n.parentElement) { const c = rgb(getComputedStyle(n).backgroundColor); if (c && c.a > 0) { stack.push(c); if (c.a >= 1) break; } } let b = { r: 255, g: 255, b: 255, a: 1 }; for (let i = stack.length - 1; i >= 0; i--) b = over(stack[i], b); return b; };
    const L = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
    const ratio = (a, b) => { const x = L(a), y = L(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    const own = (e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    const text = []; const glyph = [];
    for (const e of document.querySelectorAll(scope + ' *')) {
      if (!e.getClientRects().length || e.closest('[aria-hidden="true"]:not(svg)') || e.closest(':disabled') || e.closest('.sr-only')) continue;
      const cs = getComputedStyle(e); if (cs.visibility === 'hidden') continue;
      if (own(e)) { const f = rgb(cs.color); if (f) text.push({ r: ratio(over(f, bgOf(e)), bgOf(e)), t: e.textContent.trim().slice(0, 24) }); }
      if (e.tagName === 'svg' && (e.closest('[data-level]') || e.closest('[data-severity]') || e.closest('[data-review]'))) { const f = rgb(cs.color); if (f) glyph.push({ r: ratio(over(f, bgOf(e.parentElement)), bgOf(e.parentElement)), t: e.parentElement.textContent.trim().slice(0, 12) }); }
    }
    const worst = (a) => a.sort((x, y) => x.r - y.r)[0];
    return { text: { n: text.length, min: worst([...text]), fail: text.filter((x) => x.r < 4.5).slice(0, 5) }, glyph: { n: glyph.length, min: worst([...glyph]), fail: glyph.filter((x) => x.r < 3).slice(0, 5) } };
  }, scope);
  for (const theme of ['light', 'dark']) {
    for (const [name, route, scope, big] of [['findings', FIND, '[data-findings]', false], ['terminal', RAW, '[data-terminal]', true], ['graph', GRAPH, '[data-evidence="graph"]', false]]) {
      const { ctx, page } = await open(route, { theme, big });
      if (name === 'graph') { await page.click('[data-ev-view="full"]'); await page.waitForTimeout(400); await page.click('[data-ev-full] [data-ev-node="comp:PayActivity"]').catch(() => {}); await page.waitForTimeout(300); }
      group = 'CR';
      const m = await measure(page, scope);
      ok(`${theme} ${name}: every text ≥ 4.5:1 against its rendered ground (${m.text.n} texts, worst ${m.text.min?.r.toFixed(2)})`, m.text.n > 10 && m.text.fail.length === 0, JSON.stringify(m.text.fail));
      if (m.glyph.n) ok(`${theme} ${name}: level, severity and status glyphs ≥ 3:1 (${m.glyph.n} glyphs, worst ${m.glyph.min?.r.toFixed(2)})`, m.glyph.fail.length === 0, JSON.stringify(m.glyph.fail));
      if (name === 'findings') {
        await page.locator('[data-finding-row]').first().focus(); await page.keyboard.press('ArrowDown'); await page.waitForTimeout(150);
        const f = await page.evaluate(() => { const e = document.activeElement; const c = getComputedStyle(e); return [c.outlineStyle, c.outlineColor, c.outlineWidth]; });
        ok(`${theme} findings: the focus ring is drawn (${f.join(' ')})`, f[0] !== 'none' && parseFloat(f[2]) >= 2, f.join(' '));
      }
      await ctx.close();
    }
  }
});

// ───────────────────────── ST · states ─────────────────────────
if (want('ST')) await guard('ST', async () => {
  const grouped = (fn) => (m, u) => (m === 'GET' && /\/sessions\/41\/vulns\/grouped$/.test(u.pathname) ? fn() : undefined);
  const check = async (name, over, kind) => {
    const { ctx, page } = await open(FIND, { over });
    const tk = await tokens(page, ['ink', 'ink-2']);
    const s = await page.evaluate((kind) => { const b = document.querySelector(`[data-findings] [data-state="${kind}"]`); if (!b) return null; const t = b.querySelector('.text-section') || b.children[1]; const p = b.querySelector('p');
      const f = (e) => e ? [getComputedStyle(e).fontSize, getComputedStyle(e).lineHeight, getComputedStyle(e).color] : null;
      return { title: f(t), msg: f(p), retry: [...b.querySelectorAll('button')].some((x) => /重试/.test(x.textContent)), head: !!document.querySelector('[data-findings-head-static]'), headText: document.querySelector('[data-findings-head-static]')?.textContent || '' }; }, kind);
    group = 'ST';
    ok(`${name}: the column header stays above the state block`, s && s.head && /优先级.*标题/.test(s.headText), JSON.stringify(s));
    ok(`${name}: title 16/22 ink, explanation 14/20 ink-2`, s && s.title?.[0] === '16px' && s.title[1] === '22px' && s.title[2] === tk.ink && s.msg?.[0] === '14px' && s.msg[1] === '20px' && s.msg[2] === tk['ink-2'], JSON.stringify(s));
    if (kind === 'permission') ok(`${name}: a refused read offers no retry`, s && !s.retry, JSON.stringify(s));
    if (kind === 'error') ok(`${name}: a failed read offers a retry`, s && s.retry, JSON.stringify(s));
    await shot(page, `st-${name}`); await ctx.close();
  };
  await check('findings 403', grouped(() => ({ status: 403, body: { detail: 'fixture: forbidden' } })), 'permission');
  await check('findings 500', grouped(() => ({ status: 500, body: { detail: 'fixture failure' } })), 'error');
  await check('findings empty', grouped(() => ({ body: { status: 'ok', cards: [] } })), 'empty');
  { const { ctx, page } = await open(RAW, { over: (m, u) => (m === 'GET' && /\/sessions\/41\/events$/.test(u.pathname) ? { status: 403, body: { detail: 'fixture: forbidden' } } : undefined) });
    const s = await page.evaluate(() => { const b = document.querySelector('[data-terminal] [data-state="forbidden"]'); return b ? { retry: [...b.querySelectorAll('button')].some((x) => /重试/.test(x.textContent)), t: b.textContent.slice(0, 40) } : null; });
    ok('terminal 403: a permission state without a retry', s && !s.retry, JSON.stringify(s)); await ctx.close(); }
});

await browser.close();
const fail = results.filter((r) => !r.pass);
const byGroup = {};
for (const r of results) { const g = r.group.replace(/\d+$/, ''); byGroup[g] = byGroup[g] || [0, 0]; byGroup[g][0] += r.pass ? 1 : 0; byGroup[g][1] += 1; }
console.log(`\ncheck-density: ${results.length - fail.length}/${results.length} passed · ${Object.entries(byGroup).map(([g, [p, n]]) => `${g} ${p}/${n}`).join(' · ')} · page errors ${pageErrors.length}`);
if (pageErrors.length) console.log(pageErrors.slice(0, 5).join('\n'));
if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify({ results, pageErrors }, null, 1));
process.exit(fail.length || pageErrors.length ? 1 : 0);
