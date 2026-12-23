// core.js：後台各頁共用的工具、資料狀態、動作和小元件。
import { html, render, useState, useEffect, useMemo, useRef } from './lib-ui.js?v=10';
import { SHOP_NAME, BRANDS, ISSUES, MODELS, FIREBASE, OWNED } from './config.js?v=10';
import { sees } from './pass.js?v=10';
export { html, render, useState, useEffect, useMemo, useRef, SHOP_NAME, BRANDS, ISSUES, MODELS, FIREBASE, OWNED };

export const DEMO = new URLSearchParams(location.search).has('demo') || !!window.SHIJI_DEMO;
export const READY = DEMO || !!FIREBASE.projectId;
export const HOME_URL = new URL('./', location.href.split(/[?#]/)[0]).href;
export const FORM_URL = HOME_URL + 'form.html';

// ═════════ 小工具 ═════════

export const digits = (s) => String(s ?? '').normalize('NFKC').replace(/\D/g, '');
export const cleanPhone = (s) => { const d = digits(s); return (d.length >= 11 ? d.replace(/^(00)?8860?/, '0') : d).slice(0, 10); };
export const showPhone = (p) => (/^09\d{8}$/.test(p || '') ? `${p.slice(0, 4)}-${p.slice(4, 7)}-${p.slice(7)}` : p || '');
// 手機要 09 開頭共 10 碼，市話要有區碼
export const okPhone = (p) => /^(09\d{8}|0[1-8]\d{7,8})$/.test(p || '');
export const tail = (p) => (p ? p.slice(-3) : '');
export const norm = (s) => String(s ?? '').toLowerCase().replace(/[\s\-－（）()／/]/g, '');
export const money = (n) => (n < 0 ? '-$' : '$') + Math.abs(Math.round(Number(n) || 0)).toLocaleString('en-US');
export const toNum = (s) => { const d = digits(String(s ?? '').normalize('NFKC').replace(/\.\d*\s*$/, '')); return d === '' ? null : Number(d.slice(0, 9)); };
export const pad = (n) => String(n).padStart(2, '0');
export const ymd = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export const showDate = (t) => {
  if (!t) return '';
  const d = typeof t === 'string' ? new Date(t + 'T00:00') : new Date(t);
  return (d.getFullYear() === new Date().getFullYear() ? '' : d.getFullYear() + '/') + `${d.getMonth() + 1}/${d.getDate()}`;
};
export const showTime = (t) => { const d = new Date(t); return `${showDate(t)} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export const midnight = (t) => { const d = typeof t === 'string' ? new Date(t + 'T00:00') : new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
export const daysAgo = (t) => Math.max(0, Math.round((midnight(Date.now()) - midnight(t)) / 864e5));
export const ago = (t) => { const d = daysAgo(t || Date.now()); return d === 0 ? '今天' : `${d} 天`; };
export const device = (x) => {
  const m = (x.model || '').trim(), b = (x.brand || '').trim();
  if (!m) return b ? `${b}（型號待確認）` : '型號待確認';
  return !b || b === '其他' || norm(m).startsWith(norm(b)) ? m : `${b} ${m}`;
};
export const cx = (...a) => a.filter(Boolean).join(' ');

// IMEI 最後一碼是檢查碼，打錯一個數字就對不起來
export const imeiLooksWrong = (s) => {
  const d = digits(s);
  if (d.length !== 15) return false;
  let sum = 0;
  for (let i = 0; i < 15; i++) { let n = +d[i]; if (i % 2) { n *= 2; if (n > 9) n -= 9; } sum += n; }
  return sum % 10 !== 0;
};

// ═════════ 選項 ═════════

export const STATUS = {
  check: { name: '待檢測', tint: 'blue' },
  wait: { name: '等料件', tint: 'yellow' },
  fix: { name: '維修中', tint: 'mat' },
  ready: { name: '可取件', tint: 'green' },
  closed: { name: '已取件', tint: 'grey' },
  returned: { name: '未修退回', tint: 'pink' },
};
export const FLOW = ['check', 'wait', 'fix', 'ready', 'closed'];
export const OPEN = ['check', 'wait', 'fix', 'ready'];
export const WARRANTY = [0, 30, 90, 180, 365];
export const PART_CATS = ['螢幕', '電池', '充電孔', '鏡頭', '背蓋', '聲音', '按鍵', '排線', '配件', '耗材', '其他'];
export const guessCat = (name) => {
  const rules = [
    [/保護貼|玻璃貼|滿版|鏡頭貼|手機殼|保護殼|皮套|充電線|傳輸線|快充線|充電頭|豆腐頭|耳機|行動電源|支架|記憶卡|充電器/, '配件'],
    [/^膠|膠(\(|（|$)|(電池|防水|液晶|背|框)膠/, '耗材'], [/側鍵|按鍵|開機鍵|音量鍵|home鍵|開機排/i, '按鍵'], [/螢幕|總成|面板|oled|lcd|液晶/i, '螢幕'], [/電池/, '電池'], [/尾插|充電|type-?c/i, '充電孔'],
    [/鏡頭/, '鏡頭'], [/背蓋|後蓋|背板|後玻璃/, '背蓋'], [/聽筒|喇叭|麥克風|揚聲/, '聲音'], [/排線/, '排線'], [/膠|螺絲|膜|工具|清潔/, '耗材']];
  return (rules.find(([re]) => re.test(name)) || [0, '其他'])[1];
};
export const KINDS = ['二手', '全新', '福利品', '零件機'];
export const STORAGE = ['64GB', '128GB', '256GB', '512GB', '1TB', '2TB'];
export const MOVE = { first: '建檔', in: '進貨', use: '維修用掉', sale: '賣出', back: '退回庫存', ng: '標 NG', swap: '廠商換新', count: '盤點修正', void: '作廢' };

// ═════════ 資料與動作 ═════════

export const S = {
  step: '', me: null, role: '', door: {}, tickets: null, parts: null, phones: null, customers: null,
  vendors: null, purchases: null, returns: null, moves: null, sales: null, drawer: null, closes: null, cash: null, expenses: [],
  intakes: [], links: [], staff: [], shop: {}, toast: null, ask: null, dirty: null, waiting: 0, stuck: false, error: '',
  route: readRoute(), ui: document.documentElement.dataset.ui || 'slip', byCustomer: new Map(), byPart: new Map(), byVendor: new Map(),
};
export const subs = new Set();
export const set = (patch) => { Object.assign(S, patch); subs.forEach((f) => f()); };
export function useStore() {
  const [, tick] = useState(0);
  useEffect(() => { const f = () => tick((n) => n + 1); subs.add(f); f(); return () => subs.delete(f); }, []);
}

export let backend;
export const setBackend = (b) => { backend = b; };
export const inc = (n) => ({ $inc: n });
export const now = () => ({ $now: true });
export const push = (x) => ({ $push: x });
export const myName = () => S.me?.name || '店員';
// 這個人能不能：cost 看成本和進貨、report 看報表、stock 改庫存、void 作廢和刪除。畫面照這個決定要不要顯示，真正擋的是資料庫規則
export const can = (p) => sees(S.me, p);
export const canStock = () => can('stock') || can('cost');

export let toastTimer;
export function toast(text, more = {}) {
  clearTimeout(toastTimer);
  set({ toast: { text, ...more } });
  toastTimer = setTimeout(() => set({ toast: null }), more.undo ? 7000 : more.bad ? 8000 : 2600);
}

// 送出修改。畫面會先更新，資料在背景上傳；沒網路時 Firebase 會等連上再傳。
export let stuckTimer;
export const hooks = { saved: () => {} };
export function save(ops, msg, undo) {
  set({ waiting: S.waiting + 1 });
  clearTimeout(stuckTimer);
  stuckTimer = setTimeout(() => S.waiting > 0 && set({ stuck: true }), 4000);
  backend.commit(ops).catch((e) => {
    console.error(e);
    toast(e.code === 'permission-denied' ? '沒存進去：你的帳號沒有這個權限' : e.code === 'resource-exhausted' ? '沒存進去：今天的免費額度用完了，下午 4 點左右會恢復' : `沒存進去：${e.message || e.code}`, { bad: true });
  }).finally(() => { const waiting = S.waiting - 1; set({ waiting, stuck: waiting > 0 && S.stuck }); });
  hooks.saved();
  if (msg) toast(msg, undo ? { undo: () => { save(undo()); toast('已復原'); } } : {});
}

// 換人或登出：先等還在上傳的存完。all：這台裝置也一起登出，客戶資料清掉
export async function quit(all) {
  for (let i = 0; S.waiting && i < 25; i++) await new Promise((ok) => setTimeout(ok, 200));
  if (S.waiting && !(await ask({ title: `還有 ${S.waiting} 筆修改沒上傳`, body: '現在離開，這些修改會不見。先連上網路等它存完比較好。', ok: '還是要離開', red: true }))) return;
  set({ step: '' });
  await backend.leave(all);
}

export const ask = (opts) => new Promise((ok) => set({ ask: { ...opts, done: (v) => { set({ ask: null }); ok(v); } } }));

export const up = (col, id, data) => ({ op: 'update', path: [col, id], data });
export const put = (col, id, data) => ({ op: 'set', path: [col, id], data });
// 進銷存紀錄：每一次庫存變動都寫一行，之後查得到是誰、為了什麼
export const partMove = (partId, data) => put('moves', backend.newId(), { partId, name: S.byPart.get(partId)?.name || '', ...data, by: myName(), at: now() });
export const logged = (s) => push({ s, t: Date.now(), by: myName() });

export const customerOf = (x) => S.byCustomer.get(x.customerId) || { name: x.name || '', phone: x.phone || '' };
export const partsCost = (t) => (t.parts || []).reduce((a, p) => a + (p.cost || 0) * p.qty, 0);
export const dueOf = (t) => (t.price || 0) - (t.deposit || 0);
export const warrantyEnd = (t) => (t.closedAt || t.soldAt) && t.warrantyDays ? midnight(t.closedAt || t.soldAt) + t.warrantyDays * 864e5 : 0;
export function warrantyText(x) {
  const end = warrantyEnd(x);
  if (!end) return '';
  const left = Math.round((end - midnight(Date.now())) / 864e5);
  return left >= 0 ? `保固到 ${showDate(end)}（剩 ${left} 天）` : `保固已在 ${showDate(end)} 到期`;
}

export function nextNo() {
  const head = ymd().slice(2).replace(/-/g, '');
  const used = S.tickets.filter((t) => (t.no || '').startsWith(head)).map((t) => +t.no.split('-')[1] || 0);
  return `${head}-${pad(Math.max(0, ...used) + 1)}`;
}

// 維修單換狀態
export function moveOp(t, to, extra = {}) {
  const data = { status: to, log: logged(to), ...extra };
  if (to === 'ready') data.readyAt = Date.now();
  if (to === 'closed' || to === 'returned') { data.closedAt = Date.now(); data.passcode = ''; } else if (t.closedAt) { data.closedAt = null; data.paid = null; if (t.status === 'returned' && t.was) Object.assign(data, t.was); }
  return up('tickets', t.id, data);
}

// 用料：維修單記一筆、庫存扣一個、料件紀錄寫一行，三件事同時成立
export function takePartOps(t, part, qty) {
  const list = (t.parts || []).map((p) => ({ ...p }));
  const same = list.find((p) => p.id === part.id);
  if (same) same.qty += qty; else list.push({ id: part.id, name: part.name, cost: part.cost ?? null, qty });
  return [up('tickets', t.id, { parts: list }), up('parts', part.id, { qty: inc(-qty) }), partMove(part.id, { kind: 'use', delta: -qty, ticketId: t.id, ticketNo: t.no })];
}
export function returnPartOps(t, items) {
  const back = new Set(items.map((p) => p.id));
  const ops = [up('tickets', t.id, { parts: (t.parts || []).filter((p) => !back.has(p.id)) })];
  for (const p of items) if (S.byPart.has(p.id)) ops.push(up('parts', p.id, { qty: inc(p.qty) }), partMove(p.id, { kind: 'back', delta: p.qty, ticketId: t.id, ticketNo: t.no }));
  return ops;
}

// 廠商：名字一樣或包含就當成同一家；沒有就自動建檔
export const vendorName = (x) => S.byVendor.get(x.vendorId)?.name || x.vendor || '';
export function findVendor(name) {
  const k = norm(name);
  if (!k) return null;
  return S.vendors.find((v) => norm(v.name) === k) || (k.length >= 2 && S.vendors.find((v) => { const n = norm(v.name); return n.length >= 2 && (n.includes(k) || k.includes(n)); })) || null;
}
export function vendorOps(name) {
  const text = (name || '').trim();
  if (!text) return { id: '', name: '', ops: [] };
  const old = findVendor(text);
  if (old) return { id: old.id, name: old.name, ops: [] };
  const id = backend.newId();
  return { id, name: text, ops: [put('vendors', id, { name: text, phone: '', line: '', note: '', createdAt: now() })] };
}

const pairs = (t) => { const m = new Map(); for (let i = 0; i < t.length - 1; i++) { const g = t.slice(i, i + 2); m.set(g, (m.get(g) || 0) + 1); } return m; };
export function likeness(a, b) {
  a = norm(a); b = norm(b);
  if (a.length < 2 || b.length < 2) return 0;
  const A = pairs(a), B = pairs(b);
  let hit = 0;
  for (const [g, c] of A) hit += Math.min(c, B.get(g) || 0);
  return (2 * hit) / (a.length + b.length - 2);
}
const codes = (t) => (String(t).toLowerCase().match(/[a-z]*\d+[a-z]*/g) || []).sort().join();
// 單子上的品名對到庫存裡哪一個。sure：確定同一個；否則只是「看起來像」，要人點過才算
export function matchPart(name) {
  const k = norm(name);
  const same = S.parts.find((p) => norm(p.name) === k || (p.alias || []).includes(k));
  if (same) return { part: same, sure: true };
  let best = null, top = 0.7;
  for (const p of S.parts) { const v = likeness(p.name, name); if (v > top && codes(p.name) === codes(name)) { top = v; best = p; } }
  return best && { part: best, sure: false };
}

// 找客戶：電話一樣就是同一個人
export const findByPhone = (phone) => (phone ? (S.customers || []).find((c) => c.phone === phone) : null);
export function customerOps(f) {
  const old = f.customerId ? S.byCustomer.get(f.customerId) : findByPhone(f.phone);
  if (old) {
    const patch = {};
    if (f.name && f.name !== old.name) { patch.name = f.name; if (old.name && old.accounts?.length) Object.assign(patch, { accounts: old.accounts.map((a) => ({ ...a, ok: false })), cardSig: '' }); }
    if (f.line && f.line !== old.line) patch.line = f.line;
    if (f.phone && f.phone !== old.phone) patch.phone = f.phone;
    return { id: old.id, ops: Object.keys(patch).length ? [up('customers', old.id, patch)] : [] };
  }
  const id = backend.newId();
  return { id, ops: [put('customers', id, { name: f.name || '', phone: f.phone || '', line: f.line || '', note: '', createdAt: now() })] };
}

export function searchTickets(kw) {
  const k = norm(kw), num = /^\d+$/.test(k);
  const out = [];
  for (const t of S.tickets) {
    const c = customerOf(t), ph = c.phone || '';
    let s = 0;
    if (num && ph.endsWith(k)) s = 100;
    else if (num && ph.includes(k)) s = 60;
    if (!s && (norm(t.no).includes(k) || norm(t.imei).includes(k))) s = 50;
    if (!s && norm([c.name, t.brand, t.model, (t.issues || []).join(), t.desc, t.note].join('|')).includes(k)) s = 40;
    if (s) out.push([s + (OPEN.includes(t.status) ? 5 : 0), t]);
  }
  return out.sort((a, b) => b[0] - a[0] || b[1].createdAt - a[1].createdAt).map((x) => x[1]);
}

// ═════════ 網址（手機的返回鍵才會正常） ═════════

export function readRoute() {
  const [path, qs = ''] = (location.hash.replace(/^#\/?/, '') || 't').split('?');
  const [tab, id] = path.split('/');
  return { tab: /^[tpknivlhcrsd]$/.test(tab) ? tab : 't', id: id || '', q: new URLSearchParams(qs) };
}
export let depth = 0, listY = 0;
export const go = (path) => { location.hash = '#/' + path; };
export const replace = (path) => { history.replaceState(null, '', '#/' + path); set({ route: readRoute() }); scrollTo(0, 0); };
export const back = () => { if (depth > 0) { depth--; history.back(); } else go(S.route.tab); };
addEventListener('click', (e) => { if (e.target.closest?.('a[href^="#/"]')) depth++; }, true);
addEventListener('hashchange', () => {
  const was = S.route, next = readRoute();
  if (!was.id && next.id) listY = scrollY;
  set({ route: next });
  if (was.id && !next.id) { depth = 0; requestAnimationFrame(() => scrollTo(0, was.tab === next.tab ? listY : 0)); } else scrollTo(0, 0);
});
// 切到別的 App 之前，把正在打的欄位先存起來
document.addEventListener('visibilitychange', () => { if (document.hidden && /INPUT|TEXTAREA/.test(document.activeElement?.tagName)) document.activeElement.blur(); });

// ═════════ 匯出 ═════════

// 客人填的內容如果是 = + - @ 開頭，Excel 會當成公式執行，前面補一個單引號擋掉
const cell = (v, asText) => {
  let t = v == null || v === false ? '' : String(v);
  if (asText && /^\d+$/.test(t)) return `"=""${t}"""`;
  if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(t)) t = "'" + t;
  return `"${t.replace(/"/g, '""')}"`;
};
export function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1e4);
}
export function csv(name, cols, rows) {
  const lines = [cols.map((c) => cell(c[0])).join(','), ...rows.map((r) => cols.map((c) => cell(c[1](r), c[2])).join(','))];
  download(`${name}.csv`, '\uFEFF' + lines.join('\r\n'), 'text/csv;charset=utf-8');
}

// ═════════ 共用元件 ═════════

export const ICON = {
  t: html`<path d="M5 3h14v18l-2.3-1.6L14.3 21 12 19.4 9.7 21l-2.4-1.6L5 21z"/><path d="M9 8h6M9 12h6"/>`,
  p: html`<rect x="3" y="4" width="18" height="16" rx="1.5"/><path d="M3 12h18M10 8h4M10 16h4"/>`,
  h: html`<rect x="6.5" y="2.5" width="11" height="19" rx="2.4"/><path d="M10.5 18.5h3"/>`,
  c: html`<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c.8-4 3.7-6 7.5-6s6.7 2 7.5 6"/>`,
  d: html`<path d="M3.5 11h17v8.5h-17z"/><path d="M6.5 11V5h11v6M10 15.2h4"/>`,
  r: html`<path d="M4 4v16h16"/><path d="M8 16v-4M12.5 16V8M17 16v-6"/>`,
  s: html`<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>`,
};
export const Icon = ({ of }) => html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${ICON[of]}</svg>`;

export function Nav({ tab, asks = 0 }) {
  const items = [['t', '維修單'], ['p', '料件'], ['h', '手機'], ['c', '客戶'], can('report') ? ['r', '報表'] : ['d', '交班'], ['s', '設定']];
  const here = 'pknivl'.includes(tab) ? 'p' : tab === 'd' && can('report') ? 'r' : tab, fresh = S.intakes.length + asks;
  return html`<nav class="nav" aria-label="主選單">
    <img class="home" src="logo-small.svg" alt="拾機" />
    ${items.map(([k, name]) => html`<a key=${k} href=${'#/' + k} class=${k === 's' ? 'last' : ''} aria-current=${here === k ? 'page' : null}>
      <${Icon} of=${k} />${name}${k === 't' && fresh > 0 && html`<span class="dot" aria-label=${`${fresh} 件待確認`}>${fresh}</span>`}</a>`)}
    <button class="now" onClick=${() => quit()}><b>${myName()}</b>換人</button>
  </nav>`;
}

// 料件底下的分頁
export function StockTabs({ on }) {
  const wait = (S.returns || []).filter((r) => r.status === 'wait').reduce((n, r) => n + r.qty, 0);
  const ref = useRef();
  useEffect(() => { const el = ref.current?.querySelector('[aria-current]'); if (el) ref.current.scrollLeft = el.offsetLeft - 60; }, [on]);
  return html`<nav class="subs" ref=${ref} aria-label="料件分頁">${[['p', '庫存'], ['k', '銷售'], can('cost') && ['i', '進貨單'], ['n', 'NG 待退', wait], ['v', '廠商'], ['l', '進出紀錄']].filter(Boolean).map(([k, name, n]) => html`<a key=${k} href=${'#/' + k} aria-current=${on === k ? 'page' : null}>${name}${n > 0 && html`<span class="n">${n}</span>`}</a>`)}</nav>`;
}

export function Head({ title, action, kw, setKw, hint, tabs, tab, setTab, sub }) {
  return html`<div class="head">
    <div class="head-top"><h1>${title}</h1>${action}</div>${sub && html`<${StockTabs} on=${sub} />`}
    ${setKw && html`<div class="find"><input type="search" enterkeyhint="search" autocomplete="off" aria-label=${'搜尋' + title} placeholder=${hint} value=${kw} onInput=${(e) => setKw(e.target.value)} />
      ${kw && html`<button aria-label="清除搜尋" onClick=${() => setKw('')}>✕</button>`}</div>`}
    ${tabs && !kw && html`<div class="tabs">${tabs.filter(Boolean).map(([k, name, count]) => html`<button key=${k} aria-pressed=${tab === k ? 'true' : 'false'} onClick=${() => setTab(k)}>${name}${count != null && html`<span class="n">${count}</span>`}</button>`)}</div>`}
  </div>`;
}

export const Slip = ({ href, on, tint, stub, zh, sub, title, right, children }) => html`<a class="slip" data-tint=${tint} href=${href} aria-current=${on ? 'true' : null}>
  <span class="stub"><b class=${zh ? 'zh' : ''}>${stub}</b>${sub && html`<small>${sub}</small>`}</span>
  <span class="in"><span class="l1"><strong>${title}</strong>${right && html`<span class="n">${right}</span>`}</span>${children}</span></a>`;

export function Pane({ id, empty, children }) {
  const ref = useRef();
  useEffect(() => { if (ref.current) ref.current.scrollTop = 0; }, [id]);
  return id ? html`<section class="pane" ref=${ref}><div class="pane-in">${children}</div></section>` : html`<section class="pane pane-none"><p>${empty}</p></section>`;
}
export const BackBar = ({ to, children }) => html`<div class=${cx('bar', !children && 'bare')}><button class="back" onClick=${back}><span aria-hidden="true">‹</span>${to}</button><span class="saved">${children}</span></div>`;
export const Missing = ({ what, to }) => html`<${BackBar} to=${to} /><div class="empty"><p>找不到${what}，可能已經刪除了。</p></div>`;

export const Row = ({ label, children, hint, bad, group }) => html`<${group ? 'div' : 'label'} class="row"><span class="lab">${label}</span><span class="val">${children}${hint && html`<small class=${cx('hint', bad && 'bad')}>${hint}</small>`}</span></${group ? 'div' : 'label'}>`;

// 改完離開欄位就自動存
export function Auto({ value, onSave, number, clean, area, ...rest }) {
  const show = (v) => (v == null ? '' : String(v));
  const [text, setText] = useState(show(value));
  const live = useRef({});
  live.current = { ...live.current, text, value, onSave };
  useEffect(() => { if (!live.current.editing) setText(show(value)); }, [value]);
  const flush = () => {
    const { text: raw, value: old, onSave: cb, editing } = live.current;
    live.current.editing = false;
    if (!editing) return;
    const out = number ? toNum(raw) : clean ? clean(raw) : raw.trim();
    setText(show(show(out) !== show(old) && cb(out) === false ? old : out)); // onSave 回傳 false 代表沒存，欄位要變回來
  };
  useEffect(() => () => flush(), []);
  const props = { ...rest, value: text, autocomplete: 'off', onInput: (e) => { live.current.editing = true; live.current.text = e.target.value; setText(e.target.value); }, onBlur: flush };
  if (area) return html`<textarea ...${props}></textarea>`;
  return html`<input ...${props} class=${cx(rest.class, number && 'n')} inputmode=${number ? 'numeric' : rest.inputmode} onKeyDown=${(e) => e.key === 'Enter' && !e.isComposing && e.target.blur()} />`;
}

export const Chips = ({ options, value, onPick, multi, names }) => html`<div class="chips">${options.map((o) => {
  const on = multi ? (value || []).includes(o) : value === o;
  return html`<button type="button" key=${o} aria-pressed=${on ? 'true' : 'false'} onClick=${() => onPick(multi ? (on ? value.filter((x) => x !== o) : [...(value || []), o]) : on ? '' : o)}>${names ? names(o) : o}</button>`;
})}</div>`;

// 錢怎麼收、怎麼付。只有現金會進出錢櫃，沒選過的都當現金
export const PayBy = ({ value, onPick, out }) => html`<div class="payby"><${Chips} options=${['cash', 'bank']} value=${value === 'bank' ? 'bank' : 'cash'} onPick=${(v) => v && onPick(v)} names=${(k) => (k === 'cash' ? '現金' : out ? '轉帳' : '轉帳或刷卡')} /></div>`;

export function Modal({ title, onClose, children, end, wide }) {
  const ref = useRef(), down = useRef(null);
  useEffect(() => { const d = ref.current; d.showModal(); return () => d.open && d.close(); }, []);
  return html`<dialog ref=${ref} class=${wide ? 'wide' : ''} aria-label=${title} onCancel=${(e) => { e.preventDefault(); onClose(); }}
    onPointerDown=${(e) => { down.current = e.target; }} onClick=${(e) => { if (e.target === ref.current && down.current === ref.current) onClose(); }}>
    <div class="dlg"><header><h2>${title}</h2><button class="x" aria-label="關閉" onClick=${onClose}>✕</button></header><div class="body">${children}</div>${end && html`<div class="end">${end}</div>`}</div></dialog>`;
}

export function AskBox() {
  const a = S.ask;
  const [tick, setTick] = useState(true);
  useEffect(() => setTick(a?.tick !== false), [a]);
  if (!a) return null;
  return html`<${Modal} title=${a.title} onClose=${() => a.done(null)} end=${html`<button class="btn line" onClick=${() => a.done(null)}>先不要</button><button class=${cx('btn', a.red && 'red')} onClick=${() => a.done({ tick })}>${a.ok}</button>`}>
    ${a.body && html`<p>${a.body}</p>`}
    ${a.check && html`<label style="display:flex;gap:10px;align-items:center;min-height:44px"><input type="checkbox" style="width:20px;height:20px" checked=${tick} onChange=${(e) => setTick(e.target.checked)} />${a.check}</label>`}</${Modal}>`;
}

export const ToastBox = () => S.toast && html`<div class=${cx('toast', S.toast.bad && 'bad')} role="status"><span>${S.toast.text}</span>${S.toast.undo && html`<button onClick=${S.toast.undo}>復原</button>`}</div>`;

export const NumberDialog = ({ title, ok, label, start = '', extra, onDone, onClose, unit }) => {
  const [v, setV] = useState(String(start ?? ''));
  const n = toNum(v);
  const done = () => n != null && onDone(n);
  return html`<${Modal} title=${title} onClose=${onClose} end=${html`<button class="btn full" disabled=${n == null} onClick=${done}>${ok}</button>`}>
    <label><p style="margin-bottom:8px">${label}</p><input class="big-in" inputmode="numeric" autofocus value=${v} onInput=${(e) => setV(digits(e.target.value))} onKeyDown=${(e) => e.key === 'Enter' && done()} aria-label=${label} /></label>
    ${extra && extra(n)}</${Modal}>`;
};

// 電話＋姓名：打到一半就列出老客戶
export function Who({ f, change, line = true }) {
  const ph = f.phone, picked = f.customerId ? S.byCustomer.get(f.customerId) : null;
  const hits = useMemo(() => {
    if (picked) return [];
    const k = ph.length >= 3 ? ph : '', nm = norm(f.name);
    if (!k && nm.length < 1) return [];
    return (S.customers || []).filter((c) => (k ? c.phone.startsWith(k) || c.phone.endsWith(k) : norm(c.name).includes(nm))).slice(0, 4);
  }, [ph, f.name, picked, S.customers]);
  const past = picked ? S.tickets.filter((t) => t.customerId === picked.id).length : 0;
  return html`<div>
    <${Row} label="電話" hint=${picked ? `老客戶，修過 ${past} 次${(picked.accounts || []).filter((a) => a.ok).map((a) => `，${a.email} 登入看得到這筆`).join('')}` : ph && !okPhone(ph) ? '還沒打完' : ''}>
      <input class="n" type="tel" inputmode="numeric" autocomplete="off" placeholder="打末三碼可以找老客戶" value=${showPhone(ph)} onInput=${(e) => { const phone = cleanPhone(e.target.value); const same = findByPhone(phone); change(same ? { phone, customerId: same.id, name: same.name || f.name, line: same.line || f.line } : { phone, customerId: '' }); }} /></${Row}>
    ${hits.length > 0 && html`<div class="hits">${hits.map((c) => html`<button type="button" key=${c.id} onClick=${() => change({ customerId: c.id, phone: c.phone, name: c.name, line: c.line || '' })}><span>${c.name || '沒留姓名'}</span><small class="n">${showPhone(c.phone)}</small></button>`)}</div>`}
    <${Row} label="姓名"><input autocomplete="off" placeholder="怎麼稱呼" maxlength="30" value=${f.name} onInput=${(e) => change({ name: e.target.value })} /></${Row}>
    ${line && html`<${Row} label="LINE"><input autocomplete="off" placeholder="選填" maxlength="40" value=${f.line} onInput=${(e) => change({ line: e.target.value })} /></${Row}>`}
  </div>`;
}

export const ModelInput = ({ brand, ...rest }) => html`<input autocomplete="off" list=${MODELS[brand] ? 'models-' + brand : null} ...${rest} />`;
export const ModelLists = () => Object.entries(MODELS).map(([b, list]) => html`<datalist key=${b} id=${'models-' + b}>${list.map((m) => html`<option key=${m} value=${m} />`)}</datalist>`);

