// 拾機後台的所有畫面。
// 資料怎麼存在 data.js；示範模式（admin.html?demo）的假資料在 demo.js。
import { html, render, useState, useEffect, useMemo, useRef } from './lib-ui.js?v=2';
import { SHOP_NAME, BRANDS, ISSUES, MODELS, FIREBASE } from './config.js?v=2';

const DEMO = new URLSearchParams(location.search).has('demo') || !!window.SHIJI_DEMO;
const READY = DEMO || !!FIREBASE.projectId;
const FORM_URL = new URL('./', location.href.split(/[?#]/)[0]).href;

// ═════════ 小工具 ═════════

const digits = (s) => String(s ?? '').replace(/\D/g, '');
const cleanPhone = (s) => { const d = digits(s); return (d.length >= 11 ? d.replace(/^(00)?8860?/, '0') : d).slice(0, 10); };
const showPhone = (p) => (/^09\d{8}$/.test(p || '') ? `${p.slice(0, 4)}-${p.slice(4, 7)}-${p.slice(7)}` : p || '');
const tail = (p) => (p ? p.slice(-3) : '');
const norm = (s) => String(s ?? '').toLowerCase().replace(/[\s\-－（）()／/]/g, '');
const money = (n) => (n < 0 ? '-$' : '$') + Math.abs(Math.round(Number(n) || 0)).toLocaleString('en-US');
const toNum = (s) => { const d = digits(s); return d === '' ? null : Number(d.slice(0, 9)); };
const pad = (n) => String(n).padStart(2, '0');
const ymd = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const showDate = (t) => {
  if (!t) return '';
  const d = typeof t === 'string' ? new Date(t + 'T00:00') : new Date(t);
  return (d.getFullYear() === new Date().getFullYear() ? '' : d.getFullYear() + '/') + `${d.getMonth() + 1}/${d.getDate()}`;
};
const showTime = (t) => { const d = new Date(t); return `${showDate(t)} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const midnight = (t) => { const d = typeof t === 'string' ? new Date(t + 'T00:00') : new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const daysAgo = (t) => Math.max(0, Math.round((midnight(Date.now()) - midnight(t)) / 864e5));
const ago = (t) => { const d = daysAgo(t || Date.now()); return d === 0 ? '今天' : `${d} 天`; };
const device = (x) => {
  const m = (x.model || '').trim(), b = (x.brand || '').trim();
  if (!m) return b ? `${b}（型號待確認）` : '型號待確認';
  return !b || b === '其他' || norm(m).startsWith(norm(b)) ? m : `${b} ${m}`;
};
const cx = (...a) => a.filter(Boolean).join(' ');

// IMEI 最後一碼是檢查碼，打錯一個數字就對不起來
const imeiLooksWrong = (s) => {
  const d = digits(s);
  if (d.length !== 15) return false;
  let sum = 0;
  for (let i = 0; i < 15; i++) { let n = +d[i]; if (i % 2) { n *= 2; if (n > 9) n -= 9; } sum += n; }
  return sum % 10 !== 0;
};

// ═════════ 選項 ═════════

const STATUS = {
  check: { name: '待檢測', tint: 'blue' },
  wait: { name: '等料件', tint: 'yellow' },
  fix: { name: '維修中', tint: 'mat' },
  ready: { name: '可取件', tint: 'green' },
  closed: { name: '已取件', tint: 'grey' },
  returned: { name: '未修退回', tint: 'pink' },
};
const FLOW = ['check', 'wait', 'fix', 'ready', 'closed'];
const OPEN = ['check', 'wait', 'fix', 'ready'];
const WARRANTY = [0, 30, 90, 180, 365];
const PART_CATS = ['螢幕', '電池', '充電孔', '鏡頭', '背蓋', '聲音', '排線', '耗材', '其他'];
const guessCat = (name) => {
  const rules = [[/螢幕|總成|面板|oled|lcd/i, '螢幕'], [/電池/, '電池'], [/尾插|充電|type-?c/i, '充電孔'], [/鏡頭/, '鏡頭'], [/背蓋|後蓋|背板|後玻璃/, '背蓋'], [/聽筒|喇叭|麥克風/, '聲音'], [/排線/, '排線'], [/膠|螺絲|膜|工具|清潔/, '耗材']];
  return (rules.find(([re]) => re.test(name)) || [0, '其他'])[1];
};
const KINDS = ['二手', '全新', '福利品', '零件機'];
const STORAGE = ['64GB', '128GB', '256GB', '512GB', '1TB', '2TB'];
const MOVE = { in: '進貨', use: '維修用掉', back: '退回庫存', count: '盤點修正', first: '建檔' };

// ═════════ 資料與動作 ═════════

const S = {
  user: undefined, role: undefined, tickets: null, parts: null, phones: null, customers: null,
  intakes: [], staff: [], shop: {}, toast: null, ask: null, waiting: 0, stuck: false, error: '',
  route: readRoute(), byCustomer: new Map(), byPart: new Map(),
};
const subs = new Set();
const set = (patch) => { Object.assign(S, patch); subs.forEach((f) => f()); };
function useStore() {
  const [, tick] = useState(0);
  useEffect(() => { const f = () => tick((n) => n + 1); subs.add(f); f(); return () => subs.delete(f); }, []);
}

let backend;
const inc = (n) => ({ $inc: n });
const now = () => ({ $now: true });
const push = (x) => ({ $push: x });
const myName = () => S.user?.displayName || (S.user?.email || '').split('@')[0] || '店員';

let toastTimer;
function toast(text, more = {}) {
  clearTimeout(toastTimer);
  set({ toast: { text, ...more } });
  toastTimer = setTimeout(() => set({ toast: null }), more.undo ? 7000 : more.bad ? 8000 : 2600);
}

// 送出修改。畫面會先更新，資料在背景上傳；沒網路時 Firebase 會等連上再傳。
let stuckTimer;
function save(ops, msg, undo) {
  set({ waiting: S.waiting + 1 });
  clearTimeout(stuckTimer);
  stuckTimer = setTimeout(() => S.waiting > 0 && set({ stuck: true }), 4000);
  backend.commit(ops).catch((e) => {
    console.error(e);
    toast(e.code === 'permission-denied' ? '沒存進去：這個帳號沒有權限' : e.code === 'resource-exhausted' ? '沒存進去：今天的免費額度用完了，下午 4 點左右會恢復' : `沒存進去：${e.message || e.code}`, { bad: true });
  }).finally(() => { const waiting = S.waiting - 1; set({ waiting, stuck: waiting > 0 && S.stuck }); });
  if (msg) toast(msg, undo ? { undo: () => { save(undo()); toast('已復原'); } } : {});
}

const ask = (opts) => new Promise((ok) => set({ ask: { ...opts, done: (v) => { set({ ask: null }); ok(v); } } }));

const up = (col, id, data) => ({ op: 'update', path: [col, id], data });
const put = (col, id, data) => ({ op: 'set', path: [col, id], data });
const partMove = (partId, data) => ({ op: 'set', path: ['parts', partId, 'moves', backend.newId()], data: { ...data, by: myName(), at: now() } });
const logged = (s) => push({ s, t: Date.now(), by: myName() });

const customerOf = (x) => S.byCustomer.get(x.customerId) || { name: x.name || '', phone: x.phone || '' };
const partsCost = (t) => (t.parts || []).reduce((a, p) => a + (p.cost || 0) * p.qty, 0);
const dueOf = (t) => (t.price || 0) - (t.deposit || 0);
const warrantyEnd = (t) => (t.closedAt || t.soldAt) && t.warrantyDays ? midnight(t.closedAt || t.soldAt) + t.warrantyDays * 864e5 : 0;
function warrantyText(x) {
  const end = warrantyEnd(x);
  if (!end) return '';
  const left = Math.round((end - midnight(Date.now())) / 864e5);
  return left >= 0 ? `保固到 ${showDate(end)}（剩 ${left} 天）` : `保固已在 ${showDate(end)} 到期`;
}

function nextNo() {
  const head = ymd().slice(2).replace(/-/g, '');
  const used = S.tickets.filter((t) => (t.no || '').startsWith(head)).map((t) => +t.no.split('-')[1] || 0);
  return `${head}-${pad(Math.max(0, ...used) + 1)}`;
}

// 維修單換狀態
function moveOp(t, to, extra = {}) {
  const data = { status: to, log: logged(to), ...extra };
  if (to === 'ready') data.readyAt = Date.now();
  if (to === 'closed' || to === 'returned') { data.closedAt = Date.now(); data.passcode = ''; } else if (t.closedAt) { data.closedAt = null; data.paid = null; }
  return up('tickets', t.id, data);
}

// 用料：維修單記一筆、庫存扣一個、料件紀錄寫一行，三件事同時成立
function takePartOps(t, part, qty) {
  const list = (t.parts || []).map((p) => ({ ...p }));
  const same = list.find((p) => p.id === part.id);
  if (same) same.qty += qty; else list.push({ id: part.id, name: part.name, cost: part.cost || 0, qty });
  return [up('tickets', t.id, { parts: list }), up('parts', part.id, { qty: inc(-qty) }), partMove(part.id, { kind: 'use', delta: -qty, ticketId: t.id, ticketNo: t.no })];
}
function returnPartOps(t, items) {
  const back = new Set(items.map((p) => p.id));
  const ops = [up('tickets', t.id, { parts: (t.parts || []).filter((p) => !back.has(p.id)) })];
  for (const p of items) if (S.byPart.has(p.id)) ops.push(up('parts', p.id, { qty: inc(p.qty) }), partMove(p.id, { kind: 'back', delta: p.qty, ticketId: t.id, ticketNo: t.no }));
  return ops;
}

// 找客戶：電話一樣就是同一個人
const findByPhone = (phone) => (phone ? (S.customers || []).find((c) => c.phone === phone) : null);
function customerOps(f) {
  const old = f.customerId ? S.byCustomer.get(f.customerId) : findByPhone(f.phone);
  if (old) {
    const patch = {};
    if (f.name && f.name !== old.name) patch.name = f.name;
    if (f.line && f.line !== old.line) patch.line = f.line;
    if (f.phone && f.phone !== old.phone) patch.phone = f.phone;
    return { id: old.id, ops: Object.keys(patch).length ? [up('customers', old.id, patch)] : [] };
  }
  const id = backend.newId();
  return { id, ops: [put('customers', id, { name: f.name || '', phone: f.phone || '', line: f.line || '', note: '', createdAt: now() })] };
}

function searchTickets(kw) {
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

function readRoute() {
  const [path, qs = ''] = (location.hash.replace(/^#\/?/, '') || 't').split('?');
  const [tab, id] = path.split('/');
  return { tab: /^[tphcs]$/.test(tab) ? tab : 't', id: id || '', q: new URLSearchParams(qs) };
}
let depth = 0, listY = 0;
const go = (path) => { location.hash = '#/' + path; };
const replace = (path) => { history.replaceState(null, '', '#/' + path); set({ route: readRoute() }); };
const back = () => (depth > 0 ? history.back() : go(S.route.tab));
addEventListener('click', (e) => { if (e.target.closest?.('a[href^="#/"]')) depth++; }, true);
addEventListener('hashchange', () => {
  const was = S.route, next = readRoute();
  if (!was.id && next.id) listY = scrollY;
  set({ route: next });
  if (was.id && !next.id) { depth = 0; requestAnimationFrame(() => scrollTo(0, was.tab === next.tab ? listY : 0)); } else scrollTo(0, 0);
});
// 切到別的 App 之前，把正在打的欄位先存起來
document.addEventListener('visibilitychange', () => { if (document.hidden && /INPUT|TEXTAREA/.test(document.activeElement?.tagName)) document.activeElement.blur(); });

// ═════════ 共用元件 ═════════

const ICON = {
  t: html`<path d="M5 3h14v18l-2.3-1.6L14.3 21 12 19.4 9.7 21l-2.4-1.6L5 21z"/><path d="M9 8h6M9 12h6"/>`,
  p: html`<rect x="3" y="4" width="18" height="16" rx="1.5"/><path d="M3 12h18M10 8h4M10 16h4"/>`,
  h: html`<rect x="6.5" y="2.5" width="11" height="19" rx="2.4"/><path d="M10.5 18.5h3"/>`,
  c: html`<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c.8-4 3.7-6 7.5-6s6.7 2 7.5 6"/>`,
  s: html`<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>`,
};
const Icon = ({ of }) => html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${ICON[of]}</svg>`;

function Nav({ tab }) {
  const items = [['t', '維修單'], ['p', '料件'], ['h', '手機'], ['c', '客戶'], ['s', '設定']];
  return html`<nav class="nav" aria-label="主選單">
    <img class="home" src="logo-small.svg" alt="拾機" />
    ${items.map(([k, name]) => html`<a key=${k} href=${'#/' + k} class=${k === 's' ? 'last' : ''} aria-current=${tab === k ? 'page' : null}>
      <${Icon} of=${k} />${name}${k === 't' && S.intakes.length > 0 && html`<span class="dot" aria-label=${`${S.intakes.length} 張新單`}>${S.intakes.length}</span>`}</a>`)}
  </nav>`;
}

function Head({ title, action, kw, setKw, hint, tabs, tab, setTab }) {
  return html`<div class="head">
    <div class="head-top"><h1>${title}</h1>${action}</div>
    ${setKw && html`<div class="find"><input type="search" enterkeyhint="search" autocomplete="off" aria-label=${'搜尋' + title} placeholder=${hint} value=${kw} onInput=${(e) => setKw(e.target.value)} />
      ${kw && html`<button aria-label="清除搜尋" onClick=${() => setKw('')}>✕</button>`}</div>`}
    ${tabs && !kw && html`<div class="tabs">${tabs.filter(Boolean).map(([k, name, count]) => html`<button key=${k} aria-pressed=${tab === k ? 'true' : 'false'} onClick=${() => setTab(k)}>${name}${count != null && html`<span class="n">${count}</span>`}</button>`)}</div>`}
  </div>`;
}

const Slip = ({ href, on, tint, stub, zh, sub, title, right, children }) => html`<a class="slip" data-tint=${tint} href=${href} aria-current=${on ? 'true' : null}>
  <span class="stub"><b class=${zh ? 'zh' : ''}>${stub}</b>${sub && html`<small>${sub}</small>`}</span>
  <span class="in"><span class="l1"><strong>${title}</strong>${right && html`<span class="n">${right}</span>`}</span>${children}</span></a>`;

function Pane({ id, empty, children }) {
  const ref = useRef();
  useEffect(() => { if (ref.current) ref.current.scrollTop = 0; }, [id]);
  return id ? html`<section class="pane" ref=${ref}><div class="pane-in">${children}</div></section>` : html`<section class="pane pane-none"><p>${empty}</p></section>`;
}
const BackBar = ({ to, children }) => html`<div class=${cx('bar', !children && 'bare')}><button class="back" onClick=${back}><span aria-hidden="true">‹</span>${to}</button><span class="saved">${children}</span></div>`;
const Missing = ({ what, to }) => html`<${BackBar} to=${to} /><div class="empty"><p>找不到${what}，可能已經刪除了。</p></div>`;

const Row = ({ label, children, hint, bad, group }) => html`<${group ? 'div' : 'label'} class="row"><span class="lab">${label}</span><span class="val">${children}${hint && html`<small class=${cx('hint', bad && 'bad')}>${hint}</small>`}</span></${group ? 'div' : 'label'}>`;

// 改完離開欄位就自動存
function Auto({ value, onSave, number, clean, area, ...rest }) {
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
    if (show(out) !== show(old)) cb(out);
    setText(show(out));
  };
  useEffect(() => () => flush(), []);
  const props = { ...rest, value: text, autocomplete: 'off', onInput: (e) => { live.current.editing = true; live.current.text = e.target.value; setText(e.target.value); }, onBlur: flush };
  if (area) return html`<textarea ...${props}></textarea>`;
  return html`<input ...${props} class=${cx(rest.class, number && 'n')} inputmode=${number ? 'numeric' : rest.inputmode} onKeyDown=${(e) => e.key === 'Enter' && !e.isComposing && e.target.blur()} />`;
}

const Chips = ({ options, value, onPick, multi, names }) => html`<div class="chips">${options.map((o) => {
  const on = multi ? (value || []).includes(o) : value === o;
  return html`<button type="button" key=${o} aria-pressed=${on ? 'true' : 'false'} onClick=${() => onPick(multi ? (on ? value.filter((x) => x !== o) : [...(value || []), o]) : on ? '' : o)}>${names ? names(o) : o}</button>`;
})}</div>`;

function Modal({ title, onClose, children, end, wide }) {
  const ref = useRef(), down = useRef(null);
  useEffect(() => { const d = ref.current; d.showModal(); return () => d.open && d.close(); }, []);
  return html`<dialog ref=${ref} class=${wide ? 'wide' : ''} aria-label=${title} onCancel=${(e) => { e.preventDefault(); onClose(); }}
    onPointerDown=${(e) => { down.current = e.target; }} onClick=${(e) => { if (e.target === ref.current && down.current === ref.current) onClose(); }}>
    <div class="dlg"><header><h2>${title}</h2><button class="x" aria-label="關閉" onClick=${onClose}>✕</button></header><div class="body">${children}</div>${end && html`<div class="end">${end}</div>`}</div></dialog>`;
}

function AskBox() {
  const a = S.ask;
  const [tick, setTick] = useState(true);
  useEffect(() => setTick(true), [a]);
  if (!a) return null;
  return html`<${Modal} title=${a.title} onClose=${() => a.done(null)} end=${html`<button class="btn line" onClick=${() => a.done(null)}>先不要</button><button class=${cx('btn', a.red && 'red')} onClick=${() => a.done({ tick })}>${a.ok}</button>`}>
    ${a.body && html`<p>${a.body}</p>`}
    ${a.check && html`<label style="display:flex;gap:10px;align-items:center;min-height:44px"><input type="checkbox" style="width:20px;height:20px" checked=${tick} onChange=${(e) => setTick(e.target.checked)} />${a.check}</label>`}</${Modal}>`;
}

const ToastBox = () => S.toast && html`<div class=${cx('toast', S.toast.bad && 'bad')} role="status"><span>${S.toast.text}</span>${S.toast.undo && html`<button onClick=${S.toast.undo}>復原</button>`}</div>`;

const NumberDialog = ({ title, ok, label, start = '', extra, onDone, onClose, unit }) => {
  const [v, setV] = useState(String(start ?? ''));
  const n = toNum(v);
  const done = () => n != null && onDone(n);
  return html`<${Modal} title=${title} onClose=${onClose} end=${html`<button class="btn full" disabled=${n == null} onClick=${done}>${ok}</button>`}>
    <label><p style="margin-bottom:8px">${label}</p><input class="big-in" inputmode="numeric" autofocus value=${v} onInput=${(e) => setV(digits(e.target.value))} onKeyDown=${(e) => e.key === 'Enter' && done()} aria-label=${label} /></label>
    ${extra && extra(n)}</${Modal}>`;
};

// 電話＋姓名：打到一半就列出老客戶
function Who({ f, change, line = true }) {
  const ph = f.phone, picked = f.customerId ? S.byCustomer.get(f.customerId) : null;
  const hits = useMemo(() => {
    if (picked) return [];
    const k = ph.length >= 3 ? ph : '', nm = norm(f.name);
    if (!k && nm.length < 1) return [];
    return (S.customers || []).filter((c) => (k ? c.phone.startsWith(k) || c.phone.endsWith(k) : norm(c.name).includes(nm))).slice(0, 4);
  }, [ph, f.name, picked, S.customers]);
  const past = picked ? S.tickets.filter((t) => t.customerId === picked.id).length : 0;
  return html`<div>
    <${Row} label="電話" hint=${picked ? `老客戶，修過 ${past} 次` : ph && ph.length < 9 ? '還沒打完' : ''}>
      <input class="n" type="tel" inputmode="numeric" autocomplete="off" placeholder="09 開頭，或直接打末三碼找老客戶" value=${showPhone(ph)} onInput=${(e) => { const phone = cleanPhone(e.target.value); const same = findByPhone(phone); change(same ? { phone, customerId: same.id, name: same.name || f.name, line: same.line || f.line } : { phone, customerId: '' }); }} /></${Row}>
    ${hits.length > 0 && html`<div class="hits">${hits.map((c) => html`<button type="button" key=${c.id} onClick=${() => change({ customerId: c.id, phone: c.phone, name: c.name, line: c.line || '' })}><span>${c.name || '沒留姓名'}</span><small class="n">${showPhone(c.phone)}</small></button>`)}</div>`}
    <${Row} label="姓名"><input autocomplete="off" placeholder="怎麼稱呼" maxlength="30" value=${f.name} onInput=${(e) => change({ name: e.target.value })} /></${Row}>
    ${line && html`<${Row} label="LINE"><input autocomplete="off" placeholder="選填" maxlength="40" value=${f.line} onInput=${(e) => change({ line: e.target.value })} /></${Row}>`}
  </div>`;
}

const ModelInput = ({ brand, ...rest }) => html`<input autocomplete="off" list=${MODELS[brand] ? 'models-' + brand : null} ...${rest} />`;
const ModelLists = () => Object.entries(MODELS).map(([b, list]) => html`<datalist key=${b} id=${'models-' + b}>${list.map((m) => html`<option key=${m} value=${m} />`)}</datalist>`);

// ═════════ 維修單 ═════════

function TicketSlip({ t, on }) {
  const c = customerOf(t), st = STATUS[t.status] || STATUS.check;
  const when = t.status === 'ready' ? t.readyAt : OPEN.includes(t.status) ? t.createdAt : t.closedAt;
  const waited = t.status === 'ready' && daysAgo(when) >= 7;
  return html`<${Slip} href=${'#/t/' + t.id} on=${on} tint=${st.tint} stub=${tail(c.phone) || '沒留'} zh=${!c.phone} sub=${OPEN.includes(t.status) ? ago(when) : showDate(when)}
    title=${device(t)} right=${!t.price ? '' : t.status === 'ready' ? html`<small>尾款</small>${money(dueOf(t))}` : money(t.price)}>
    <span class="l2 wrap2">${(t.issues || []).join('、') || t.desc || '還沒寫故障狀況'}</span>
    <span class="l2">${c.name || '沒留姓名'}${waited ? html`，<span class="alert">修好 ${daysAgo(when)} 天還沒來拿</span>` : t.note && t.status === 'wait' ? `，${t.note}` : ''}</span></${Slip}>`;
}

function Tickets({ id, q }) {
  const [tab, setTab] = useState('open');
  const [kw, setKw] = useState('');
  const [max, setMax] = useState(60);
  const all = S.tickets || [];
  const count = useMemo(() => { const c = {}; for (const t of all) c[t.status] = (c[t.status] || 0) + 1; return c; }, [all]);
  const found = kw.trim() ? searchTickets(kw) : null;
  const rows = found || all.filter((t) => (tab === 'open' ? OPEN.includes(t.status) : tab === 'done' ? !OPEN.includes(t.status) : t.status === tab))
    .sort((a, b) => (tab === 'done' ? (b.closedAt || 0) - (a.closedAt || 0) : (a.status === 'ready' ? (a.readyAt || 0) - (b.readyAt || 0) : a.createdAt - b.createdAt)));
  const slip = (t) => html`<${TicketSlip} key=${t.id} t=${t} on=${t.id === id} />`;
  const openCount = OPEN.reduce((n, k) => n + (count[k] || 0), 0);
  const current = all.find((t) => t.id === id);

  return html`<section class="list">
    <${Head} title="維修單" kw=${kw} setKw=${setKw} hint="末三碼、姓名、型號、IMEI" tab=${tab} setTab=${(k) => { setTab(k); setMax(60); }}
      action=${html`<a class="btn" href="#/t/new">開新單</a>`}
      tabs=${[['open', '進行中', openCount], ...OPEN.map((k) => [k, STATUS[k].name, count[k] || 0]), ['done', '已結案']]} />
    ${!found && S.intakes.length > 0 && html`<div class="fresh"><h2>客人剛填的單，點開確認後收件</h2><div class="slips">${S.intakes.map((i) => html`<${Slip} key=${i.id} href=${'#/t/new?i=' + i.id} on=${id === 'new' && q.get('i') === i.id} tint="amber" stub=${tail(i.phone)} sub=${clock(i.createdAt)} title=${device(i)}>
      <span class="l2 wrap2">${i.issues || i.desc}</span><span class="l2">${i.name}</span></${Slip}>`)}</div></div>`}
    ${found && html`<p class="sum">找到 ${found.length} 張，包含已結案的</p>`}
    ${!found && tab === 'open' ? OPEN.map((k) => { const g = rows.filter((t) => t.status === k); return g.length > 0 && html`<div key=${k}><h2 class="group">${STATUS[k].name}<span class="n">${g.length}</span></h2><div class="slips">${g.map(slip)}</div></div>`; })
      : html`<div class="slips" style="margin-top:12px">${rows.slice(0, max).map(slip)}</div>`}
    ${(found || tab !== 'open') && rows.length > max && html`<button class="btn line more" onClick=${() => setMax(max + 100)}>再看 ${Math.min(100, rows.length - max)} 張</button>`}
    ${rows.length === 0 && !(tab === 'open' && !found && S.intakes.length) && html`<div class="empty"><p>${found ? '找不到符合的維修單。試試客人的末三碼或型號。' : tab === 'done' ? '還沒有結案的維修單。' : '目前沒有要處理的維修單。'}</p>${!found && tab === 'open' && html`<a class="btn" href="#/t/new">開第一張維修單</a>`}</div>`}
  </section>
  <${Pane} id=${id} empty="點左邊的維修單看內容">
    ${id === 'new' ? html`<${NewTicket} key=${'new' + q.toString()} intakeId=${q.get('i')} customerId=${q.get('c')} />` : current ? html`<${Ticket} key=${id} t=${current} />` : html`<${Missing} what="這張維修單" to="維修單" />`}
  </${Pane}>`;
}
const clock = (t) => { const m = Math.floor((Date.now() - t) / 6e4); return m < 1 ? '剛剛' : m < 60 ? `${m} 分鐘前` : m < 1440 ? `${Math.floor(m / 60)} 小時前` : showDate(t); };

function NewTicket({ intakeId, customerId }) {
  const intake = useRef(S.intakes.find((i) => i.id === intakeId)).current;
  const [f, setF] = useState(() => {
    const base = { customerId: '', phone: '', name: '', line: '', brand: 'iPhone', model: '', color: '', imei: '', issues: [], desc: '', passcode: '', price: '', deposit: '', note: '' };
    if (intake) {
      const phone = cleanPhone(intake.phone), old = findByPhone(phone);
      const known = String(intake.issues || '').split('、').filter(Boolean).slice(0, 14);
      Object.assign(base, { phone, name: old?.name || intake.name, line: intake.line || old?.line || '', customerId: old?.id || '', brand: intake.brand || '其他', model: intake.model || '', issues: known, desc: intake.desc || '' });
    } else if (customerId && S.byCustomer.has(customerId)) {
      const c = S.byCustomer.get(customerId);
      Object.assign(base, { customerId, phone: c.phone, name: c.name, line: c.line || '' });
    }
    return base;
  });
  const [err, setErr] = useState('');
  const change = (patch) => { setErr(''); setF((o) => ({ ...o, ...patch })); };
  if (intakeId && !intake) return html`<${Missing} what="這張客人填的單" to="維修單" />`;

  const submit = () => {
    if (!f.name.trim() && !f.phone) return setErr('至少要有姓名或電話，之後才找得到人');
    if (f.phone && f.phone.length < 9) return setErr('電話好像少打了幾碼');
    if (!f.model.trim() && !f.issues.length && !f.desc.trim()) return setErr('至少寫一下型號或故障狀況');
    const id = backend.newId();
    const who = customerOps({ ...f, name: f.name.trim(), line: f.line.trim() });
    const ops = [...who.ops, put('tickets', id, {
      no: nextNo(), status: 'check', customerId: who.id, name: f.name.trim(), phone: f.phone,
      brand: f.brand || '其他', model: f.model.trim(), color: f.color.trim(), imei: f.imei.trim(), issues: f.issues, desc: f.desc.trim(),
      passcode: f.passcode.trim(), note: f.note.trim(), parts: [], price: toNum(f.price), deposit: toNum(f.deposit), extraCost: null,
      warrantyDays: 180, from: intake ? 'web' : 'shop', log: [{ s: 'check', t: Date.now(), by: myName() }], createdAt: now(),
    })];
    if (intake) ops.push({ op: 'delete', path: ['intakes', intake.id] });
    save(ops, intake ? '收件了，維修單已建立' : '維修單已建立');
    replace('t/' + id);
  };
  const drop = async () => {
    if (!(await ask({ title: '刪掉這張客人填的單？', body: '刪掉就找不回來了，通常是重複送出或亂填的才刪。', ok: '刪掉', red: true }))) return;
    save([{ op: 'delete', path: ['intakes', intake.id] }], '已刪掉');
    go('t');
  };

  return html`<${BackBar} to="維修單" />
    <div class="sheet"><div class="top" data-tint=${intake ? 'amber' : 'blue'}><div class="top-row"><h2>${intake ? `${intake.name} 填的維修單` : '開新維修單'}</h2>${f.phone.length >= 9 && html`<span class="big">${tail(f.phone)}</span>`}</div>${intake && html`<p>${clock(intake.createdAt)}送出，確認內容後按收件</p>`}</div>
      <div class="sec"><h3>客人</h3><div class="rows"><${Who} f=${f} change=${change} /></div>${intake && f.customerId && intake.name !== f.name && html`<p class="fine">客人這次填的名字是「${intake.name}」</p>`}</div>
      <div class="sec"><h3>手機</h3>
        <${Row} group label="品牌"><${Chips} options=${BRANDS} value=${f.brand} onPick=${(brand) => change({ brand })} /></${Row}>
        <${Row} label="型號"><${ModelInput} brand=${f.brand} maxlength="40" placeholder=${f.brand === 'iPhone' ? '例：iPhone 13 Pro' : '例：Galaxy S24'} value=${f.model} onInput=${(e) => change({ model: e.target.value })} /></${Row}>
        <${Row} label="顏色"><input placeholder="選填" maxlength="20" value=${f.color} onInput=${(e) => change({ color: e.target.value })} /></${Row}>
        <${Row} label="螢幕密碼" hint=${f.passcode ? '取件結案時會自動清掉' : ''}><input class="n" autocomplete="off" placeholder="要測試才需要" maxlength="30" value=${f.passcode} onInput=${(e) => change({ passcode: e.target.value })} /></${Row}>
      </div>
      <div class="sec"><h3>故障狀況</h3><${Chips} multi options=${ISSUES} value=${f.issues} onPick=${(issues) => change({ issues })} />
        <${Row} label="說明"><textarea placeholder="例：摔到右上角，觸控會自己跳" maxlength="500" value=${f.desc} onInput=${(e) => change({ desc: e.target.value })}></textarea></${Row}></div>
      <div class="sec"><h3>金額</h3>
        <${Row} label="報價"><input class="n" inputmode="numeric" placeholder="還沒報可以空著" value=${f.price} onInput=${(e) => change({ price: digits(e.target.value) })} /></${Row}>
        <${Row} label="訂金"><input class="n" inputmode="numeric" placeholder="沒收就空著" value=${f.deposit} onInput=${(e) => change({ deposit: digits(e.target.value) })} /></${Row}>
      </div>
    </div>
    ${intake && html`<div class="foot"><button class="plain red" onClick=${drop}>不收，刪掉這張</button></div>`}
    <div class="submit">${err && html`<p class="alert" role="alert" style="padding:6px 4px">${err}</p>`}<button class="btn full" onClick=${submit}>${intake ? '收件，建立維修單' : '建立維修單'}</button></div>`;
}

function Ticket({ t }) {
  const [dlg, setDlg] = useState('');
  const [allIssues, setAllIssues] = useState(false);
  const c = customerOf(t), st = STATUS[t.status] || STATUS.check;
  const edit = (patch) => save([up('tickets', t.id, patch)], '已儲存');
  const cost = partsCost(t) + (t.extraCost || 0);

  const move = (to) => {
    if (to === t.status) return;
    if (to === 'closed') return setDlg('close');
    save([moveOp(t, to)], `改成「${STATUS[to].name}」`);
  };
  const giveBack = async () => {
    const used = (t.parts || []).length > 0;
    const r = await ask({ title: '沒修，把手機退回給客人？', body: '這張會結案，記成「未修退回」。', ok: '退回並結案', check: used ? '用掉的料件加回庫存' : '' });
    if (!r) return;
    const ops = used && r.tick ? returnPartOps(t, t.parts) : [];
    save([...ops, moveOp(t, 'returned', { warrantyDays: 0 })], '已結案，未修退回');
  };
  const remove = async () => {
    const used = (t.parts || []).length > 0;
    const r = await ask({ title: `刪除 ${device(t)} 這張維修單？`, body: '客戶紀錄裡也會一起消失，刪了就找不回來。', ok: '刪除', red: true, check: used ? '用掉的料件加回庫存' : '' });
    if (!r) return;
    const ops = used && r.tick ? returnPartOps(t, t.parts) : [];
    save([...ops, up('tickets', t.id, { deleted: true })], '已刪除');
    go('t');
  };
  const words = `${c.name || ''}您好，您的 ${device(t)} 修好了，可以來取件。\n到店報手機末三碼 ${tail(c.phone)} 就可以${dueOf(t) > 0 ? `，尾款 ${money(dueOf(t))}` : ''}。\n${SHOP_NAME}`;

  return html`<${BackBar} to="維修單">${t.no}</${BackBar}>
    <div class="sheet">
      <div class="top" data-tint=${st.tint}><div class="top-row"><span class=${cx('big', !c.phone && 'zh')}>${tail(c.phone) || '沒留電話'}</span>
        <div class="who"><h2>${device(t)}</h2><p>${c.name || '沒留姓名'}</p>${c.phone && html`<p><a class="n" href=${'tel:' + c.phone}>${showPhone(c.phone)}</a></p>`}</div></div></div>
      <div class="flow" role="group" aria-label="維修進度">${FLOW.map((k) => html`<button key=${k} aria-pressed=${t.status === k ? 'true' : 'false'} onClick=${() => move(k)}>${STATUS[k].name}</button>`)}</div>
      ${t.status === 'returned' && html`<div class="note warn" style="margin-top:8px"><p style="margin:0">這張記成「未修退回」。要重新處理的話，點上面任一個進度就會重開。</p></div>`}
      ${t.status === 'ready' && html`<div class="note" style="margin-top:8px"><p>修好了，通知客人來拿：</p><div class="acts">
        ${c.phone && html`<a class="btn small" href=${'tel:' + c.phone}>打電話</a><a class="btn small line" href=${`sms:${c.phone}${/iPhone|iPad|Mac/.test(navigator.userAgent) ? '&' : '?'}body=${encodeURIComponent(words)}`}>傳簡訊</a>`}
        <button class="btn small line" onClick=${() => copy(words, '通知文字已複製，貼到 LINE 就可以')}>複製文字</button></div></div>`}

      <div class="sec"><h3>故障狀況<button class="btn small line" onClick=${() => setAllIssues(!allIssues)}>${allIssues ? '收起' : '修改'}</button></h3>
        ${allIssues ? html`<${Chips} multi options=${[...new Set([...ISSUES, ...(t.issues || [])])]} value=${t.issues} onPick=${(issues) => edit({ issues })} />` : html`<p class="what">${(t.issues || []).join('、') || '還沒選'}</p>`}
        <${Row} label="說明"><${Auto} area value=${t.desc} maxlength="500" placeholder="客人怎麼說" onSave=${(desc) => edit({ desc })} /></${Row}>
        <${Row} label="店內備註"><${Auto} area value=${t.note} maxlength="1000" placeholder="例：螢幕已訂，週四到" onSave=${(note) => edit({ note })} /></${Row}>
        ${OPEN.includes(t.status) && html`<${Row} label="螢幕密碼" hint=${t.passcode ? '取件結案時會自動清掉' : ''}><${Auto} class="n" value=${t.passcode} maxlength="30" placeholder="要測試才需要" onSave=${(passcode) => edit({ passcode })} /></${Row}>`}</div>

      <div class="sec"><h3>用掉的料件<button class="btn small line" onClick=${() => setDlg('part')}>用料</button></h3>
        ${(t.parts || []).length === 0 ? html`<p class="fine">點「用料」選零件，庫存會自動扣。</p>` : html`<div style="padding-bottom:10px">${t.parts.map((p) => html`<div class="used" key=${p.id}><div><p>${p.name}</p><p class="n">${money(p.cost)}</p></div><span class="n">×${p.qty}</span><button class="btn small line" aria-label=${`把 ${p.name} 退回庫存`} onClick=${() => save(returnPartOps(t, [p]), `已退回庫存：${p.name}`)}>退回</button></div>`)}</div>`}</div>

      <div class="sec"><h3>金額</h3>
        <${Row} label="報價"><${Auto} number value=${t.price} placeholder="還沒報價" onSave=${(price) => edit({ price })} /></${Row}>
        <${Row} label="訂金"><${Auto} number value=${t.deposit} placeholder="沒收" onSave=${(deposit) => edit({ deposit })} /></${Row}>
        <${Row} label="其他成本"><${Auto} number value=${t.extraCost} placeholder="外購料、外送工錢" onSave=${(extraCost) => edit({ extraCost })} /></${Row}>
        <${Row} label="保固"><select value=${String(t.warrantyDays ?? 0)} onChange=${(e) => edit({ warrantyDays: +e.target.value })}>${[...new Set([...WARRANTY, t.warrantyDays ?? 0])].sort((a, b) => a - b).map((d) => html`<option key=${d} value=${String(d)}>${d ? `${d} 天` : '不保固'}</option>`)}</select></${Row}>
        <div class="due"><span>${t.status === 'closed' ? '已收' : '尾款'}</span><span class="n">${money(t.status === 'closed' ? (t.paid ?? dueOf(t)) + (t.deposit || 0) : dueOf(t))}</span></div>
        <p class="fine">成本 <span class="n">${money(cost)}</span>，毛利 <span class="n">${money((t.price || 0) - cost)}</span>${warrantyText(t) && html`<br />${warrantyText(t)}`}</p></div>

      <div class="sec"><h3>手機資料</h3>
        <${Row} label="型號"><${Auto} value=${t.model} maxlength="40" list=${MODELS[t.brand] ? 'models-' + t.brand : null} placeholder="型號" onSave=${(model) => edit({ model })} /></${Row}>
        <${Row} label="品牌"><select value=${t.brand} onChange=${(e) => edit({ brand: e.target.value })}>${[...new Set([t.brand, ...BRANDS])].filter(Boolean).map((b) => html`<option key=${b}>${b}</option>`)}</select></${Row}>
        <${Row} label="顏色"><${Auto} value=${t.color} maxlength="20" placeholder="選填" onSave=${(color) => edit({ color })} /></${Row}>
        <${Row} label="IMEI" bad=${true} hint=${imeiLooksWrong(t.imei) ? '檢查碼對不起來，可能打錯一碼' : ''}><${Auto} class="n" value=${t.imei} maxlength="24" inputmode="numeric" placeholder="撥 *#06# 可以查" onSave=${(imei) => edit({ imei })} /></${Row}></div>

      <div class="sec"><h3>進度紀錄</h3><ul class="log">${[...(t.log || [])].sort((a, b) => b.t - a.t).map((l, i) => html`<li key=${i}><span class="n">${showTime(l.t)}</span><span>${STATUS[l.s]?.name || l.s}<span class="muted">　${l.by}</span></span></li>`)}</ul></div>
    </div>
    <div class="foot">${OPEN.includes(t.status) ? html`<button class="plain" onClick=${giveBack}>沒修，退回給客人</button>` : html`<span></span>`}${t.customerId && S.byCustomer.has(t.customerId) && html`<a class="plain" href=${'#/c/' + t.customerId}>看這位客人的紀錄</a>`}<button class="plain red" onClick=${remove}>刪除</button></div>
    ${dlg === 'part' && html`<${PartPicker} t=${t} onClose=${() => setDlg('')} />`}
    ${dlg === 'close' && html`<${NumberDialog} title="取件結案" label="這次收的尾款" start=${Math.max(0, dueOf(t))} ok="收款並結案" onClose=${() => setDlg('')}
      extra=${(n) => html`<p style="padding-top:10px">${t.price == null ? '這張還沒填報價，會用收到的金額當作維修費。' : n != null && n !== dueOf(t) ? `跟應收的 ${money(dueOf(t))} 不一樣，報價會改成 ${money(n + (t.deposit || 0))}。` : `報價 ${money(t.price)}${t.deposit ? `，已收訂金 ${money(t.deposit)}` : ''}。`}${t.warrantyDays ? `保固從今天起 ${t.warrantyDays} 天。` : ''}</p>`}
      onDone=${(n) => { setDlg(''); save([moveOp(t, 'closed', { paid: n, price: n + (t.deposit || 0) })], '已結案'); }} />`}`;
}

async function copy(text, msg) {
  try { await navigator.clipboard.writeText(text); } catch {
    const a = document.createElement('textarea'); a.value = text; document.body.append(a); a.select(); document.execCommand('copy'); a.remove();
  }
  toast(msg);
}

function PartPicker({ t, onClose }) {
  const [kw, setKw] = useState('');
  const m = norm(t.model);
  const score = (p) => {
    if (!m) return 0;
    const text = norm(p.name + '|' + p.fit), i = text.indexOf(m);
    if (i < 0) return 0;
    return /[a-z0-9]/.test(text[i + m.length] || '') ? 1 : 2; // iPhone 13 不要先跳出 iPhone 13 Pro 的料
  };
  const k = norm(kw);
  const rows = S.parts.filter((p) => !k || norm([p.name, p.fit, p.cat, p.place].join('|')).includes(k))
    .map((p) => [score(p), p]).sort((a, b) => b[0] - a[0] || (b[1].qty > 0) - (a[1].qty > 0) || a[1].name.localeCompare(b[1].name, 'zh-Hant')).map((x) => x[1]).slice(0, 60);
  const take = (p) => {
    onClose();
    save(takePartOps(t, p, 1), `用了 1 個 ${p.name}，剩 ${p.qty - 1}`, () => { const cur = S.tickets.find((x) => x.id === t.id); const line = (cur?.parts || []).find((x) => x.id === p.id); if (!line) return []; const rest = cur.parts.map((x) => (x.id === p.id ? { ...x, qty: x.qty - 1 } : x)).filter((x) => x.qty > 0); return [up('tickets', t.id, { parts: rest }), up('parts', p.id, { qty: inc(1) }), partMove(p.id, { kind: 'back', delta: 1, ticketId: t.id, ticketNo: t.no })]; });
  };
  return html`<${Modal} title="用哪個料件" onClose=${onClose}>
    <div class="stick find" style="margin:0"><input type="search" placeholder="料件名稱、機型、位置" aria-label="搜尋料件" value=${kw} onInput=${(e) => setKw(e.target.value)} /></div>
    ${rows.map((p) => html`<button class="pick" key=${p.id} disabled=${p.qty <= 0} onClick=${() => take(p)}><span><strong>${p.name}</strong><small>${[p.cat, p.place && `放在 ${p.place}`].filter(Boolean).join('，')}</small></span><span class="n">${p.qty > 0 ? p.qty : html`<small>沒庫存</small>`}</span></button>`)}
    ${rows.length === 0 && html`<div class="empty"><p>${S.parts.length ? '找不到這個料件。' : '還沒有建料件庫存，先到「料件」新增。'}</p></div>`}
    <p class="fine" style="padding-top:12px">臨時跟別人調的料，不用建庫存，直接把金額填在「其他成本」。</p></${Modal}>`;
}

// ═════════ 料件庫存 ═════════

const isLow = (p) => p.qty <= (p.min ?? 0) && (p.min > 0 || p.qty <= 0);

function Parts({ id }) {
  const [tab, setTab] = useState('all');
  const [kw, setKw] = useState('');
  const [max, setMax] = useState(80);
  const [paste, setPaste] = useState(false);
  const all = S.parts || [];
  const cats = useMemo(() => PART_CATS.map((c) => [c, all.filter((p) => p.cat === c).length]).filter((x) => x[1]), [all]);
  const low = all.filter(isLow);
  const k = norm(kw);
  const rows = all.filter((p) => (k ? norm([p.name, p.fit, p.cat, p.place, p.vendor].join('|')).includes(k) : tab === 'all' || (tab === 'low' ? isLow(p) : p.cat === tab)))
    .sort((a, b) => PART_CATS.indexOf(a.cat) - PART_CATS.indexOf(b.cat) || a.name.localeCompare(b.name, 'zh-Hant', { numeric: true }));
  const current = all.find((p) => p.id === id);
  return html`<section class="list">
    <${Head} title="料件庫存" kw=${kw} setKw=${setKw} hint="料件名稱、機型、位置" tab=${tab} setTab=${(t) => { setTab(t); setMax(80); }}
      action=${html`<div class="acts"><button class="btn line" onClick=${() => setPaste(true)}>整批貼上</button><a class="btn" href="#/p/new">新增</a></div>`}
      tabs=${all.length > 0 && [['all', '全部', all.length], low.length > 0 && ['low', '該補貨', low.length], ...cats.map(([c, n]) => [c, c, n])]} />
    ${rows.length > 0 && html`<p class="sum"><span>共 <b>${rows.reduce((a, p) => a + Math.max(0, p.qty), 0).toLocaleString()}</b> 個</span><span>庫存成本 <b>${money(rows.reduce((a, p) => a + Math.max(0, p.qty) * (p.cost || 0), 0))}</b></span></p>`}
    <div class="slips">${rows.slice(0, max).map((p) => html`<${Slip} key=${p.id} href=${'#/p/' + p.id} on=${p.id === id} tint=${p.qty <= 0 ? 'pink' : isLow(p) ? 'yellow' : 'grey'} stub=${p.qty} sub=${p.qty <= 0 ? '沒貨' : isLow(p) ? '該補貨' : '個'} title=${p.name}>
      <span class="l2">${[p.place && `放在 ${p.place}`, p.cost != null && `進價 ${money(p.cost)}`, p.price ? `報價 ${money(p.price)}` : ''].filter(Boolean).join('，') || p.cat}</span></${Slip}>`)}</div>
    ${rows.length > max && html`<button class="btn line more" onClick=${() => setMax(max + 100)}>再看 ${Math.min(100, rows.length - max)} 項</button>`}
    ${rows.length === 0 && html`<div class="empty"><p>${all.length ? '找不到符合的料件。' : '還沒有料件。如果你有 Excel 或記事本清單，用「整批貼上」最快。'}</p></div>`}
  </section>
  <${Pane} id=${id} empty="點左邊的料件看內容和進出紀錄">
    ${id === 'new' ? html`<${NewPart} />` : current ? html`<${Part} key=${id} p=${current} />` : html`<${Missing} what="這個料件" to="料件庫存" />`}
  </${Pane}>
  ${paste && html`<${PasteParts} onClose=${() => setPaste(false)} />`}`;
}

const newPartOps = (f) => {
  const id = backend.newId(), qty = f.qty || 0;
  const ops = [put('parts', id, { name: f.name, cat: f.cat || guessCat(f.name), fit: f.fit || '', qty, min: f.min ?? 1, cost: f.cost ?? null, price: f.price ?? null, place: f.place || '', vendor: f.vendor || '', note: '', createdAt: now() })];
  if (qty) ops.push(partMove(id, { kind: 'first', delta: qty, cost: f.cost ?? null }));
  return { id, ops };
};

function NewPart() {
  const [f, setF] = useState({ name: '', cat: '', fit: '', qty: '', min: '1', cost: '', price: '', place: '', vendor: '' });
  const [err, setErr] = useState('');
  const change = (k) => (e) => { setErr(''); setF({ ...f, [k]: e.target.value }); };
  const n = (k) => (e) => setF({ ...f, [k]: digits(e.target.value) });
  const submit = () => {
    const name = f.name.trim();
    if (!name) return setErr('料件要有名稱');
    if (S.parts.some((p) => norm(p.name) === norm(name))) return setErr('已經有同名的料件了，直接到那一項按「進貨」');
    const made = newPartOps({ name, cat: f.cat, fit: f.fit.trim(), qty: toNum(f.qty), min: toNum(f.min), cost: toNum(f.cost), price: toNum(f.price), place: f.place.trim(), vendor: f.vendor.trim() });
    save(made.ops, '料件已新增');
    replace('p/' + made.id);
  };
  return html`<${BackBar} to="料件庫存" />
    <div class="sheet"><div class="top" data-tint="grey"><h2>新增料件</h2></div><div class="sec">
      <${Row} label="名稱"><input autofocus maxlength="80" placeholder="例：iPhone 13 螢幕（原廠拆機）" value=${f.name} onInput=${change('name')} /></${Row}>
      <${Row} group label="分類"><${Chips} options=${PART_CATS} value=${f.cat || (f.name ? guessCat(f.name) : '')} onPick=${(cat) => setF({ ...f, cat })} /></${Row}>
      <${Row} label="適用機型"><input maxlength="120" placeholder="例：iPhone 12、iPhone 12 Pro" value=${f.fit} onInput=${change('fit')} /></${Row}>
      <${Row} label="現有數量"><input class="n" inputmode="numeric" placeholder="0" value=${f.qty} onInput=${n('qty')} /></${Row}>
      <${Row} label="低於就提醒"><input class="n" inputmode="numeric" value=${f.min} onInput=${n('min')} /></${Row}>
      <${Row} label="進價"><input class="n" inputmode="numeric" value=${f.cost} onInput=${n('cost')} /></${Row}>
      <${Row} label="維修報價"><input class="n" inputmode="numeric" placeholder="選填，報價時參考" value=${f.price} onInput=${n('price')} /></${Row}>
      <${Row} label="放哪裡"><input maxlength="30" placeholder="例：A1 抽屜" value=${f.place} onInput=${change('place')} /></${Row}>
      <${Row} label="廠商"><input maxlength="40" placeholder="選填" value=${f.vendor} onInput=${change('vendor')} /></${Row}>
    </div></div>
    <div class="submit">${err && html`<p class="alert" role="alert" style="padding:6px 4px">${err}</p>`}<button class="btn full" onClick=${submit}>新增料件</button></div>`;
}

function Part({ p }) {
  const [dlg, setDlg] = useState('');
  const [log, setLog] = useState(null);
  const edit = (patch) => save([up('parts', p.id, patch)], '已儲存');
  useEffect(() => { let on = true; backend.moves(p.id).then((x) => on && setLog(x), () => on && setLog([])); return () => { on = false; }; }, [p.qty]);
  const remove = async () => {
    if (!(await ask({ title: `刪除「${p.name}」？`, body: p.qty > 0 ? `還有 ${p.qty} 個庫存，刪了就不會再列入。以前維修單上的用料紀錄會留著。` : '以前維修單上的用料紀錄會留著。', ok: '刪除', red: true }))) return;
    save([up('parts', p.id, { deleted: true })], '已刪除');
    go('p');
  };
  return html`<${BackBar} to="料件庫存" />
    <div class="sheet">
      <div class="top" data-tint=${p.qty <= 0 ? 'pink' : isLow(p) ? 'yellow' : 'grey'}><div class="top-row"><span class="big">${p.qty}<small>個</small></span><div class="who"><h2>${p.name}</h2>${isLow(p) && html`<p>${p.qty <= 0 ? '沒貨了' : `剩 ${p.qty} 個，低於提醒量 ${p.min}`}</p>`}</div></div></div>
      <div class="sec"><div class="acts" style="padding-bottom:12px"><button class="btn" onClick=${() => setDlg('in')}>進貨</button><button class="btn line" onClick=${() => setDlg('count')}>盤點修正</button></div>
        <${Row} label="名稱"><${Auto} value=${p.name} maxlength="80" onSave=${(name) => name && edit({ name })} /></${Row}>
        <${Row} label="分類"><select value=${p.cat} onChange=${(e) => edit({ cat: e.target.value })}>${PART_CATS.map((c) => html`<option key=${c}>${c}</option>`)}</select></${Row}>
        <${Row} label="適用機型"><${Auto} value=${p.fit} maxlength="120" placeholder="填了，用料時會優先跳出來" onSave=${(fit) => edit({ fit })} /></${Row}>
        <${Row} label="低於就提醒"><${Auto} number value=${p.min} placeholder="0" onSave=${(min) => edit({ min: min || 0 })} /></${Row}>
        <${Row} label="進價"><${Auto} number value=${p.cost} onSave=${(cost) => edit({ cost })} /></${Row}>
        <${Row} label="維修報價"><${Auto} number value=${p.price} placeholder="選填" onSave=${(price) => edit({ price })} /></${Row}>
        <${Row} label="放哪裡"><${Auto} value=${p.place} maxlength="30" placeholder="例：A1 抽屜" onSave=${(place) => edit({ place })} /></${Row}>
        <${Row} label="廠商"><${Auto} value=${p.vendor} maxlength="40" placeholder="選填" onSave=${(vendor) => edit({ vendor })} /></${Row}>
        <${Row} label="備註"><${Auto} area value=${p.note} maxlength="500" onSave=${(note) => edit({ note })} /></${Row}></div>
      <div class="sec"><h3>進出紀錄</h3>${!log ? html`<p class="fine">讀取中…</p>` : log.length === 0 ? html`<p class="fine">還沒有進出紀錄。</p>` : html`<ul class="log">${log.map((m) => html`<li key=${m.id}><span class="n">${showTime(m.at)}</span><span>${MOVE[m.kind] || m.kind} <b class="n">${m.delta > 0 ? '+' : ''}${m.delta}</b>${m.kind === 'in' && m.cost != null ? `，每個 ${money(m.cost)}` : ''}${m.ticketId ? html`，<a href=${'#/t/' + m.ticketId}>${m.ticketNo}</a>` : ''}<span class="muted">　${m.by}</span></span></li>`)}</ul>`}</div>
    </div>
    <div class="foot"><span></span><button class="plain red" onClick=${remove}>刪除這個料件</button></div>
    ${dlg === 'in' && html`<${StockIn} p=${p} onClose=${() => setDlg('')} />`}
    ${dlg === 'count' && html`<${NumberDialog} title="盤點修正" label="實際數到幾個" start=${p.qty} ok="改成這個數量" onClose=${() => setDlg('')}
      onDone=${(n) => { setDlg(''); if (n !== p.qty) save([up('parts', p.id, { qty: n }), partMove(p.id, { kind: 'count', delta: n - p.qty })], `庫存改成 ${n} 個`); }} />`}`;
}

function StockIn({ p, onClose }) {
  const [qty, setQty] = useState(''), [cost, setCost] = useState(String(p.cost ?? ''));
  const n = toNum(qty), c = toNum(cost);
  const done = () => { if (!n) return; onClose(); save([up('parts', p.id, { qty: inc(n), ...(c != null ? { cost: c } : {}) }), partMove(p.id, { kind: 'in', delta: n, cost: c })], `進貨 ${n} 個，現在有 ${p.qty + n} 個`); };
  return html`<${Modal} title=${`進貨：${p.name}`} onClose=${onClose} end=${html`<button class="btn full" disabled=${!n} onClick=${done}>加進庫存</button>`}>
    <label><p style="margin-bottom:8px">進了幾個</p><input class="big-in" inputmode="numeric" autofocus value=${qty} onInput=${(e) => setQty(digits(e.target.value).slice(0, 5))} onKeyDown=${(e) => e.key === 'Enter' && done()} /></label>
    <div class="rows" style="padding:12px 0"><${Row} label="這次進價" hint="會更新成這個料件的進價，之後算毛利用"><input class="n" inputmode="numeric" value=${cost} onInput=${(e) => setCost(digits(e.target.value))} /></${Row}></div></${Modal}>`;
}

// 從 Excel、Google 試算表或記事本整批貼上
const COLS = [['name', '名稱', /名稱|品名|料件|零件|項目/], ['qty', '數量', /數量|庫存/], ['cost', '進價', /進價|成本/], ['price', '維修報價', /售價|報價|維修價/], ['cat', '分類', /分類|類別/], ['fit', '適用機型', /機型|型號/], ['place', '放哪裡', /位置|放|櫃/]];
function readPaste(text) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim()).map((l) => (l.includes('\t') ? l.split('\t') : l.split(/[,，]/)).map((x) => x.trim()));
  if (!lines.length) return [];
  let order = COLS.map((c) => c[0]);
  const heads = lines[0].map((h) => (COLS.find((c) => c[2].test(h) && h.length <= 8) || [])[0]);
  if (heads.filter(Boolean).length >= 2) { order = heads; lines.shift(); }
  return lines.map((cells) => {
    const r = {};
    cells.forEach((v, i) => { const k = order[i]; if (k) r[k] = ['qty', 'cost', 'price'].includes(k) ? toNum(v.replace(/\.\d+$/, '')) : v.slice(0, 120); });
    if (r.cat && !PART_CATS.includes(r.cat)) r.cat = guessCat(r.cat + r.name);
    return r;
  }).filter((r) => r.name);
}
function PasteParts({ onClose }) {
  const [text, setText] = useState('');
  const rows = useMemo(() => readPaste(text), [text]);
  const have = new Set(S.parts.map((p) => norm(p.name)));
  const fresh = [], seen = new Set();
  for (const r of rows) { const k = norm(r.name); if (!have.has(k) && !seen.has(k)) { seen.add(k); fresh.push(r); } }
  const done = () => {
    onClose();
    const ops = fresh.flatMap((r) => newPartOps(r).ops);
    for (let i = 0; i < ops.length; i += 400) save(ops.slice(i, i + 400));
    toast(`新增了 ${fresh.length} 項料件`);
  };
  return html`<${Modal} wide title="整批貼上料件" onClose=${onClose} end=${html`<button class="btn full" disabled=${!fresh.length} onClick=${done}>${fresh.length ? `新增 ${fresh.length} 項` : '先貼上資料'}</button>`}>
    <p>從 Excel 或試算表選取後直接貼上，一行一項。欄位順序：名稱、數量、進價、維修報價、分類、適用機型、放哪裡。只有名稱也可以。第一行是欄位名稱的話會自動對應。</p>
    <textarea class="paste" aria-label="貼上料件清單" placeholder=${'iPhone 13 電池, 5, 360, 1290\niPhone 14 螢幕, 2, 1500, 3200'} value=${text} onInput=${(e) => setText(e.target.value)}></textarea>
    ${rows.length > 0 && html`<div class="tablewrap"><table><thead><tr><th>名稱</th><th class="r">數量</th><th class="r">進價</th><th class="r">報價</th><th>分類</th></tr></thead><tbody>${fresh.slice(0, 30).map((r, i) => html`<tr key=${i}><td>${r.name}</td><td class="r">${r.qty ?? 0}</td><td class="r">${r.cost ?? ''}</td><td class="r">${r.price ?? ''}</td><td>${r.cat || guessCat(r.name)}</td></tr>`)}</tbody></table></div>
      <p>${fresh.length > 30 ? `只列出前 30 項，總共 ${fresh.length} 項。` : ''}${rows.length > fresh.length ? `有 ${rows.length - fresh.length} 項名稱重複，會跳過。` : ''}</p>`}</${Modal}>`;
}

// ═════════ 手機庫存 ═════════

const PHONE_TINT = { stock: 'green', hold: 'yellow', sold: 'grey' };
const phoneName = (h) => [device(h), h.storage].filter(Boolean).join(' ');

function Phones({ id, q }) {
  const [tab, setTab] = useState('stock');
  const [kw, setKw] = useState('');
  const [max, setMax] = useState(60);
  const all = S.phones || [];
  const num = (s) => all.filter((h) => h.status === s).length;
  const k = norm(kw);
  const rows = all.filter((h) => (k ? norm([phoneName(h), h.color, h.kind, h.imei, h.note, h.source, customerOf(h).name, customerOf(h).phone].join('|')).includes(k) : h.status === tab))
    .sort((a, b) => (tab === 'sold' && !k ? (b.soldAt || 0) - (a.soldAt || 0) : b.createdAt - a.createdAt));
  const instock = rows.filter((h) => h.status !== 'sold');
  const current = all.find((h) => h.id === id);
  return html`<section class="list">
    <${Head} title="手機庫存" kw=${kw} setKw=${setKw} hint="型號、顏色、IMEI、買家" tab=${tab} setTab=${(t) => { setTab(t); setMax(60); }}
      action=${html`<a class="btn" href="#/h/new">新增手機</a>`} tabs=${[['stock', '在庫', num('stock')], ['hold', '保留中', num('hold')], ['sold', '已售出', num('sold')]]} />
    ${instock.length > 0 && html`<p class="sum"><span><b>${instock.length}</b> 支</span><span>成本 <b>${money(instock.reduce((a, h) => a + (h.cost || 0), 0))}</b></span><span>標價 <b>${money(instock.reduce((a, h) => a + (h.price || 0), 0))}</b></span></p>`}
    <div class="slips" style=${instock.length ? '' : 'margin-top:12px'}>${rows.slice(0, max).map((h) => html`<${Slip} key=${h.id} href=${'#/h/' + h.id} on=${h.id === id} tint=${PHONE_TINT[h.status]} zh=${h.battery == null || h.kind === '全新'} stub=${h.kind === '全新' ? '全新' : h.battery != null ? h.battery + '%' : h.kind || '二手'} sub=${h.kind === '全新' || h.battery == null ? '' : '電池'}
      title=${phoneName(h)} right=${money(h.status === 'sold' ? h.soldPrice : h.price)}>
      <span class="l2">${[h.color, h.kind !== '全新' && h.battery != null && h.kind, h.cost != null && `進價 ${money(h.cost)}`].filter(Boolean).join('，')}</span>
      <span class="l2 wrap2">${h.status === 'sold' ? `${showDate(h.soldAt)} 賣出${customerOf(h).name ? `，${customerOf(h).name}` : ''}` : [`放 ${daysAgo(h.inAt || h.createdAt)} 天`, h.note].filter(Boolean).join('，')}</span></${Slip}>`)}</div>
    ${rows.length > max && html`<button class="btn line more" onClick=${() => setMax(max + 100)}>再看 ${Math.min(100, rows.length - max)} 支</button>`}
    ${rows.length === 0 && html`<div class="empty"><p>${k ? '找不到符合的手機。' : tab === 'stock' ? '目前沒有在庫的手機。' : tab === 'hold' ? '沒有保留中的手機。' : '還沒有賣出的紀錄。'}</p></div>`}
  </section>
  <${Pane} id=${id} empty="點左邊的手機看內容">
    ${id === 'new' ? html`<${NewPhone} key=${q.get('like') || 'new'} like=${all.find((h) => h.id === q.get('like'))} />` : current ? html`<${Phone} key=${id} h=${current} />` : html`<${Missing} what="這支手機" to="手機庫存" />`}
  </${Pane}>`;
}

function NewPhone({ like }) {
  const [f, setF] = useState({ brand: like?.brand || 'iPhone', model: like?.model || '', storage: like?.storage || '', color: like?.color || '', kind: like?.kind || '二手', battery: '', imei: '', cost: String(like?.cost ?? ''), price: String(like?.price ?? ''), source: like?.source || '', note: '', inAt: ymd() });
  const [err, setErr] = useState('');
  const change = (patch) => { setErr(''); setF({ ...f, ...patch }); };
  const submit = () => {
    if (!f.model.trim()) return setErr('要有型號');
    const imei = digits(f.imei).length >= 14 ? digits(f.imei) : f.imei.trim();
    const dup = imei && S.phones.find((h) => h.imei === imei && h.status !== 'sold');
    if (dup) return setErr(`這個 IMEI 已經在庫存裡了（${phoneName(dup)}）`);
    const id = backend.newId();
    save([put('phones', id, { ...f, model: f.model.trim(), color: f.color.trim(), source: f.source.trim(), note: f.note.trim(), imei, battery: f.battery === '' ? null : Math.min(100, +f.battery), cost: toNum(f.cost), price: toNum(f.price), status: 'stock', createdAt: now() })], '手機已加入庫存');
    replace('h/' + id);
  };
  return html`<${BackBar} to="手機庫存" />
    <div class="sheet"><div class="top" data-tint="green"><h2>${like ? '再加一支同款' : '新增手機'}</h2></div><div class="sec">
      <${Row} group label="品牌"><${Chips} options=${BRANDS} value=${f.brand} onPick=${(brand) => change({ brand })} /></${Row}>
      <${Row} label="型號"><${ModelInput} brand=${f.brand} maxlength="40" placeholder=${f.brand === 'iPhone' ? '例：iPhone 14 Pro' : '例：Galaxy S24'} value=${f.model} onInput=${(e) => change({ model: e.target.value })} /></${Row}>
      <${Row} group label="容量"><${Chips} options=${STORAGE} value=${f.storage} onPick=${(storage) => change({ storage })} /></${Row}>
      <${Row} label="顏色"><input maxlength="20" value=${f.color} onInput=${(e) => change({ color: e.target.value })} /></${Row}>
      <${Row} group label="機況"><${Chips} options=${KINDS} value=${f.kind} onPick=${(kind) => change({ kind })} /></${Row}>
      <${Row} label="電池健康度"><input class="n" inputmode="numeric" placeholder="例：88" value=${f.battery} onInput=${(e) => change({ battery: digits(e.target.value).slice(0, 3) })} /></${Row}>
      <${Row} label="IMEI" bad=${true} hint=${imeiLooksWrong(f.imei) ? '檢查碼對不起來，可能打錯一碼' : ''}><input class="n" inputmode="numeric" maxlength="24" placeholder="撥 *#06# 可以查" value=${f.imei} onInput=${(e) => change({ imei: e.target.value })} /></${Row}>
      <${Row} label="進價"><input class="n" inputmode="numeric" value=${f.cost} onInput=${(e) => change({ cost: digits(e.target.value) })} /></${Row}>
      <${Row} label="標價"><input class="n" inputmode="numeric" value=${f.price} onInput=${(e) => change({ price: digits(e.target.value) })} /></${Row}>
      <${Row} label="進貨日"><input type="date" value=${f.inAt} onInput=${(e) => change({ inAt: e.target.value })} /></${Row}>
      <${Row} label="來源"><input maxlength="40" placeholder="例：廠商名、客人換購" value=${f.source} onInput=${(e) => change({ source: e.target.value })} /></${Row}>
      <${Row} label="備註"><textarea maxlength="500" placeholder="例：右下角小碰傷，附盒裝" value=${f.note} onInput=${(e) => change({ note: e.target.value })}></textarea></${Row}>
    </div></div>
    <div class="submit">${err && html`<p class="alert" role="alert" style="padding:6px 4px">${err}</p>`}<button class="btn full" onClick=${submit}>加入庫存</button></div>`;
}

function Phone({ h }) {
  const [sell, setSell] = useState(false);
  const edit = (patch, msg = '已儲存') => save([up('phones', h.id, patch)], msg);
  const buyer = customerOf(h);
  const undoSale = async () => {
    if (await ask({ title: '取消這筆售出？', body: '手機會回到在庫，買家的購買紀錄也會拿掉。', ok: '取消售出' })) edit({ status: 'stock', soldAt: null, soldPrice: null, customerId: '', warrantyDays: 0 }, '已回到在庫');
  };
  const remove = async () => {
    if (!(await ask({ title: `刪除 ${phoneName(h)}？`, body: '刪了就找不回來。賣掉的手機請用「賣出」，紀錄才會留著。', ok: '刪除', red: true }))) return;
    edit({ deleted: true }, '已刪除');
    go('h');
  };
  return html`<${BackBar} to="手機庫存" />
    <div class="sheet">
      <div class="top" data-tint=${PHONE_TINT[h.status]}><div class="top-row"><span class=${cx('big', (h.battery == null || h.kind === '全新') && 'zh')}>${h.kind === '全新' ? '全新' : h.battery != null ? html`${h.battery}%<small>電池</small>` : h.kind}</span><div class="who"><h2>${phoneName(h)}</h2><p>${{ stock: '在庫', hold: '保留中', sold: `${showDate(h.soldAt)} 已售出` }[h.status]}</p></div></div></div>
      ${h.status === 'sold' ? html`<div class="sec"><h3>售出紀錄</h3><div class="rows">
          <${Row} group label="賣給"><p class="static">${h.customerId && S.byCustomer.has(h.customerId) ? html`<a href=${'#/c/' + h.customerId}>${buyer.name || showPhone(buyer.phone)}</a>` : '沒留資料'}</p></${Row}>
          <${Row} group label="保固"><p class="static">${warrantyText(h) || '不保固'}</p></${Row}></div>
          <div class="due"><span>售價</span><span class="n">${money(h.soldPrice)}</span></div><p class="fine">毛利 <span class="n">${money((h.soldPrice || 0) - (h.cost || 0))}</span></p></div>`
        : html`<div class="sec"><div class="acts" style="padding-bottom:12px"><button class="btn" onClick=${() => setSell(true)}>賣出</button><button class="btn line" onClick=${() => edit({ status: h.status === 'hold' ? 'stock' : 'hold' }, h.status === 'hold' ? '取消保留' : '已保留')}>${h.status === 'hold' ? '取消保留' : '保留給客人'}</button><a class="btn line" href=${'#/h/new?like=' + h.id}>再加一支同款</a></div></div>`}
      <div class="sec"><h3>手機資料</h3>
        <${Row} label="型號"><${Auto} value=${h.model} maxlength="40" list=${MODELS[h.brand] ? 'models-' + h.brand : null} onSave=${(model) => model && edit({ model })} /></${Row}>
        <${Row} label="品牌"><select value=${h.brand} onChange=${(e) => edit({ brand: e.target.value })}>${[...new Set([h.brand, ...BRANDS])].filter(Boolean).map((b) => html`<option key=${b}>${b}</option>`)}</select></${Row}>
        <${Row} label="容量"><select value=${h.storage} onChange=${(e) => edit({ storage: e.target.value })}>${[...new Set(['', h.storage || '', ...STORAGE])].map((s) => html`<option key=${s} value=${s}>${s || '沒填'}</option>`)}</select></${Row}>
        <${Row} label="顏色"><${Auto} value=${h.color} maxlength="20" onSave=${(color) => edit({ color })} /></${Row}>
        <${Row} label="機況"><select value=${h.kind} onChange=${(e) => edit({ kind: e.target.value })}>${[...new Set([h.kind || '二手', ...KINDS])].map((x) => html`<option key=${x}>${x}</option>`)}</select></${Row}>
        <${Row} label="電池健康度"><${Auto} number value=${h.battery} placeholder="例：88" onSave=${(battery) => edit({ battery: battery == null ? null : Math.min(100, battery) })} /></${Row}>
        <${Row} label="IMEI" bad=${true} hint=${imeiLooksWrong(h.imei) ? '檢查碼對不起來，可能打錯一碼' : ''}><${Auto} class="n" value=${h.imei} maxlength="24" inputmode="numeric" placeholder="撥 *#06# 可以查" onSave=${(imei) => edit({ imei })} /></${Row}>
        <${Row} label="進價"><${Auto} number value=${h.cost} onSave=${(cost) => edit({ cost })} /></${Row}>
        <${Row} label="標價"><${Auto} number value=${h.price} onSave=${(price) => edit({ price })} /></${Row}>
        <${Row} label="進貨日"><input type="date" value=${h.inAt || ''} onChange=${(e) => edit({ inAt: e.target.value })} /></${Row}>
        <${Row} label="來源"><${Auto} value=${h.source} maxlength="40" onSave=${(source) => edit({ source })} /></${Row}>
        <${Row} label="備註"><${Auto} area value=${h.note} maxlength="500" onSave=${(note) => edit({ note })} /></${Row}></div>
    </div>
    <div class="foot">${h.status === 'sold' ? html`<button class="plain" onClick=${undoSale}>取消售出</button>` : html`<span></span>`}<button class="plain red" onClick=${remove}>刪除</button></div>
    ${sell && html`<${SellPhone} h=${h} onClose=${() => setSell(false)} />`}`;
}

function SellPhone({ h, onClose }) {
  const [price, setPrice] = useState(String(h.price ?? ''));
  const [days, setDays] = useState(h.kind === '全新' ? 365 : h.kind === '零件機' ? 0 : 90);
  const [f, setF] = useState({ phone: '', name: '', line: '', customerId: '' });
  const n = toNum(price), badPhone = f.phone && f.phone.length < 9;
  const done = () => {
    onClose();
    const who = f.phone || f.name.trim() ? customerOps({ ...f, name: f.name.trim() }) : { id: '', ops: [] };
    save([...who.ops, up('phones', h.id, { status: 'sold', soldAt: Date.now(), soldPrice: n, customerId: who.id, warrantyDays: days })], `已賣出，毛利 ${money(n - (h.cost || 0))}`);
  };
  return html`<${Modal} title=${`賣出 ${phoneName(h)}`} onClose=${onClose} end=${html`<button class="btn full" disabled=${n == null || badPhone} onClick=${done}>確認賣出</button>`}>
    <label><p style="margin-bottom:8px">實際賣多少</p><input class="big-in" inputmode="numeric" value=${price} onInput=${(e) => setPrice(digits(e.target.value))} /></label>
    <div class="rows" style="padding:10px 0"><${Row} label="保固"><select value=${String(days)} onChange=${(e) => setDays(+e.target.value)}>${WARRANTY.map((d) => html`<option key=${d} value=${String(d)}>${d ? `${d} 天` : '不保固'}</option>`)}</select></${Row}>
    <${Who} f=${f} change=${(patch) => setF((o) => ({ ...o, ...patch }))} line=${false} /></div>
    <p class="fine">買家可以不填。有填的話，客戶紀錄裡會看到這支手機。</p></${Modal}>`;
}

// ═════════ 客戶與維修紀錄 ═════════

function historyOf(id) {
  const list = S.tickets.filter((t) => t.customerId === id).map((t) => ({ at: t.createdAt, t }));
  for (const h of S.phones) if (h.customerId === id && h.status === 'sold') list.push({ at: h.soldAt, h });
  return list.sort((a, b) => b.at - a.at);
}

function Customers({ id }) {
  const [kw, setKw] = useState('');
  const [max, setMax] = useState(80);
  const all = S.customers || [];
  const past = useMemo(() => {
    const m = new Map();
    const add = (cid, at, what, kind) => { if (!cid) return; const o = m.get(cid) || { n: 0, buy: 0, last: 0, what: '' }; o[kind]++; if (at > o.last) { o.last = at; o.what = what; } m.set(cid, o); };
    for (const t of S.tickets || []) add(t.customerId, t.createdAt, device(t), 'n');
    for (const h of S.phones || []) if (h.status === 'sold') add(h.customerId, h.soldAt, `買 ${phoneName(h)}`, 'buy');
    return m;
  }, [S.tickets, S.phones]);
  const k = norm(kw), num = /^\d+$/.test(k);
  const rows = all.filter((c) => !k || (num ? c.phone.includes(k) : norm([c.name, c.line, c.note].join('|')).includes(k)))
    .sort((a, b) => (num ? b.phone.endsWith(k) - a.phone.endsWith(k) : 0) || (past.get(b.id)?.last || b.createdAt) - (past.get(a.id)?.last || a.createdAt));
  const current = all.find((c) => c.id === id);
  return html`<section class="list">
    <${Head} title="客戶" kw=${kw} setKw=${setKw} hint="末三碼、電話、姓名、LINE" action=${html`<span class="muted">共 <b class="n">${all.length}</b> 位</span>`} />
    <div class="slips" style="margin-top:12px">${rows.slice(0, max).map((c) => { const o = past.get(c.id); return html`<${Slip} key=${c.id} href=${'#/c/' + c.id} on=${c.id === id} tint="blue" stub=${tail(c.phone) || '沒留'} zh=${!c.phone} title=${c.name || '沒留姓名'}>
      <span class="l2">${o ? [o.n && `修過 ${o.n} 次`, o.buy && `買過 ${o.buy} 支`].filter(Boolean).join('，') : '還沒有紀錄'}</span>${o && html`<span class="l2">最近 ${showDate(o.last)}，${o.what}</span>`}</${Slip}>`; })}</div>
    ${rows.length > max && html`<button class="btn line more" onClick=${() => setMax(max + 100)}>再看 ${Math.min(100, rows.length - max)} 位</button>`}
    ${rows.length === 0 && html`<div class="empty"><p>${k ? '找不到這位客人。' : '開維修單或賣手機時，客人會自動存到這裡，不用另外建檔。'}</p></div>`}
  </section>
  <${Pane} id=${id} empty="點左邊的客人看維修紀錄">${current ? html`<${Customer} key=${id} c=${current} />` : html`<${Missing} what="這位客人" to="客戶" />`}</${Pane}>`;
}

function Customer({ c }) {
  const past = historyOf(c.id);
  const edit = (patch) => save([up('customers', c.id, patch)], '已儲存');
  const spent = past.reduce((a, x) => a + (x.t ? (x.t.status === 'closed' ? x.t.price || 0 : 0) : x.h.soldPrice || 0), 0);
  const remove = async () => {
    if (!(await ask({ title: `刪除 ${c.name || '這位客人'} 的資料？`, body: past.length ? `這位客人有 ${past.length} 筆紀錄。維修單會留著，但姓名電話會一起從維修單上清掉。` : '姓名和電話會刪掉，找不回來。', ok: '刪除客戶資料', red: true }))) return;
    // 客人要求刪除個資時，維修單上的姓名電話也要一起清掉
    const ops = past.map((x) => (x.t ? up('tickets', x.t.id, { customerId: '', name: '已刪除的客人', phone: '', passcode: '' }) : up('phones', x.h.id, { customerId: '' })));
    save([...ops.slice(0, 490), up('customers', c.id, { deleted: true, name: '', phone: '', line: '', note: '' })], '客戶資料已刪除');
    go('c');
  };
  return html`<${BackBar} to="客戶" />
    <div class="sheet">
      <div class="top" data-tint="blue"><div class="top-row"><span class=${cx('big', !c.phone && 'zh')}>${tail(c.phone) || '沒留電話'}</span><div class="who"><h2>${c.name || '沒留姓名'}</h2><p>${c.phone && html`<a class="n" href=${'tel:' + c.phone}>${showPhone(c.phone)}</a>`}</p></div></div></div>
      <div class="sec"><div class="acts" style="padding-bottom:12px"><a class="btn" href=${'#/t/new?c=' + c.id}>幫他開維修單</a>${c.phone && html`<a class="btn line" href=${'tel:' + c.phone}>打電話</a>`}</div>
        <${Row} label="姓名"><${Auto} value=${c.name} maxlength="30" onSave=${(name) => edit({ name })} /></${Row}>
        <${Row} label="電話"><${Auto} class="n" type="tel" inputmode="numeric" clean=${cleanPhone} value=${c.phone} maxlength="16" onSave=${(phone) => { const same = findByPhone(phone); if (same && same.id !== c.id) return toast(`這支電話已經是「${same.name}」的了`, { bad: true }); edit({ phone }); }} /></${Row}>
        <${Row} label="LINE"><${Auto} value=${c.line} maxlength="40" placeholder="選填" onSave=${(line) => edit({ line })} /></${Row}>
        <${Row} label="備註"><${Auto} area value=${c.note} maxlength="500" placeholder="例：習慣用 LINE 聯絡" onSave=${(note) => edit({ note })} /></${Row}></div>
    </div>
    <h2 class="group">維修與購買紀錄<span class="n">${past.length}</span></h2>
    ${spent > 0 && html`<p class="sum" style="margin-top:0">累計消費 <b>${money(spent)}</b></p>`}
    <div class="slips">${past.map(({ t, h }) => t ? html`<${Slip} key=${t.id} href=${'#/t/' + t.id} tint=${STATUS[t.status]?.tint} stub=${showDate(t.createdAt)} zh sub=${STATUS[t.status]?.name} title=${device(t)} right=${t.price ? money(t.price) : ''}>
        <span class="l2 wrap2">${(t.issues || []).join('、') || t.desc}</span>${warrantyText(t) && html`<span class="l2">${warrantyText(t)}</span>`}</${Slip}>`
      : html`<${Slip} key=${h.id} href=${'#/h/' + h.id} tint="grey" stub=${showDate(h.soldAt)} zh sub="買手機" title=${phoneName(h)} right=${money(h.soldPrice)}><span class="l2">${[h.color, h.kind].filter(Boolean).join('，')}</span>${warrantyText(h) && html`<span class="l2">${warrantyText(h)}</span>`}</${Slip}>`)}</div>
    ${past.length === 0 && html`<div class="empty"><p>還沒有維修或購買紀錄。</p></div>`}
    <div class="foot"><span></span><button class="plain red" onClick=${remove}>刪除客戶資料</button></div>`;
}

// ═════════ 設定 ═════════

function useQr(text) {
  const [svg, setSvg] = useState(null);
  useEffect(() => { let on = true; import('./lib-qr.js?v=2').then((m) => on && setSvg(m.qrSvg(text))); return () => { on = false; }; }, [text]);
  return svg && html`<svg viewBox=${`0 0 ${svg.size} ${svg.size}`} role="img" aria-label="客人填單 QR 碼" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff" /><path d=${svg.path} fill="#000" /></svg>`;
}

function Settings() {
  const link = FORM_URL + (DEMO ? '?demo' : '');
  const qr = useQr(FORM_URL);
  const shop = (k) => (v) => save([put('config', 'shop', { ...S.shop, [k]: v })], '已儲存，客人填單頁會一起更新');
  const [mail, setMail] = useState(''), [who, setWho] = useState('');
  const good = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail.trim());
  const addStaff = () => { const id = mail.trim().toLowerCase(); save([put('staff', id, { name: who.trim() || id.split('@')[0], addedAt: now() })], `${id} 可以登入後台了`); setMail(''); setWho(''); };
  const dropStaff = async (s) => { if (await ask({ title: `移除 ${s.name}？`, body: `${s.id} 會馬上看不到後台的資料。`, ok: '移除', red: true })) save([{ op: 'delete', path: ['staff', s.id] }], '已移除'); };
  const leave = async () => { if (S.waiting && !(await ask({ title: `還有 ${S.waiting} 筆修改沒上傳`, body: '現在登出，這些修改會不見。先連上網路等它存完比較好。', ok: '還是要登出', red: true }))) return; backend.signOut(); };

  return html`<section class="list wide-page"><${Head} title="設定" />
    <div class="cols">
      <div class="sheet"><div class="sec"><h3>客人填單</h3><div class="qr">${qr}<p>客人用手機掃這個碼，自己填維修單。<br />填完會出現在「維修單」最上面。</p><a href=${link} target="_blank" rel="noopener">${FORM_URL.replace(/^https?:\/\//, '')}</a>
        <div class="acts" style="justify-content:center"><button class="btn small" onClick=${() => copy(FORM_URL, '網址已複製')}>複製網址</button><button class="btn small line" onClick=${() => print()}>列印立牌</button></div></div></div></div>
      <div class="sheet"><div class="sec"><h3>店家資訊</h3><p class="fine">會顯示在客人填單頁的最下面，空著就不顯示。</p>
        ${[['tel', '電話', '門市或手機', 20], ['line', 'LINE ID', '例：@shiji', 40], ['ig', 'IG 帳號', '例：timetide_3c', 40], ['addr', '地址', '', 80], ['hours', '營業時間', '例：每天 12:00 到 21:00', 60]].map(([k, name, hint, max]) => html`<${Row} key=${k} label=${name}><${Auto} value=${S.shop[k]} maxlength=${max} placeholder=${hint} onSave=${shop(k)} /></${Row}>`)}</div></div>
      ${S.role === 'owner' && html`<div class="sheet"><div class="sec"><h3>員工帳號</h3><p class="fine">加進來的 Google 帳號可以看和改全部資料，但不能再加別人。</p>
        ${S.staff.map((s) => html`<div class="who-row" key=${s.id}><div><p>${s.name}</p><p>${s.id}</p></div><button class="btn small line" onClick=${() => dropStaff(s)}>移除</button></div>`)}
        <div class="addstaff"><input type="email" autocomplete="off" placeholder="員工的 Gmail" aria-label="員工的 Gmail" value=${mail} onInput=${(e) => setMail(e.target.value)} /><input autocomplete="off" placeholder="名字" aria-label="員工名字" maxlength="20" value=${who} onInput=${(e) => setWho(e.target.value)} /><button class="btn" disabled=${!good} onClick=${addStaff}>加入員工</button></div></div></div>`}
      <div class="sheet"><div class="sec"><h3>匯出資料</h3><p class="fine">存到這台裝置。表格檔可以用 Excel 打開，裡面有客戶個資，請收好。</p><div class="acts" style="padding-bottom:16px">
        <button class="btn small line" onClick=${() => exportCsv('tickets')}>維修單</button><button class="btn small line" onClick=${() => exportCsv('parts')}>料件</button><button class="btn small line" onClick=${() => exportCsv('phones')}>手機</button><button class="btn small line" onClick=${() => exportCsv('customers')}>客戶</button><button class="btn small" onClick=${exportAll}>完整備份</button></div></div></div>
      <div class="sheet"><div class="sec"><h3>帳號</h3><p>${myName()}<br /><span class="muted">${S.user.email}</span></p><p class="fine">登出時會把這台裝置上的客戶資料一起清掉。</p><div class="acts" style="padding-bottom:16px"><button class="btn small line" onClick=${leave}>${DEMO ? '重設示範資料' : '登出'}</button></div></div></div>
    </div></section>`;
}

const EXPORTS = {
  tickets: ['維修單', () => S.tickets, [['單號', (t) => t.no], ['狀態', (t) => STATUS[t.status]?.name], ['收件', (t) => ymd(t.createdAt)], ['結案', (t) => t.closedAt && ymd(t.closedAt)], ['姓名', (t) => customerOf(t).name], ['電話', (t) => showPhone(customerOf(t).phone)], ['手機', device], ['顏色', (t) => t.color], ['IMEI', (t) => t.imei, 1], ['故障', (t) => (t.issues || []).join('、')], ['說明', (t) => t.desc], ['備註', (t) => t.note], ['用料', (t) => (t.parts || []).map((p) => `${p.name}×${p.qty}`).join('、')], ['報價', (t) => t.price], ['訂金', (t) => t.deposit], ['成本', (t) => partsCost(t) + (t.extraCost || 0)], ['保固天數', (t) => t.warrantyDays]]],
  parts: ['料件', () => S.parts, [['名稱', (p) => p.name], ['分類', (p) => p.cat], ['適用機型', (p) => p.fit], ['數量', (p) => p.qty], ['提醒量', (p) => p.min], ['進價', (p) => p.cost], ['維修報價', (p) => p.price], ['位置', (p) => p.place], ['廠商', (p) => p.vendor], ['備註', (p) => p.note]]],
  phones: ['手機', () => S.phones, [['狀態', (h) => ({ stock: '在庫', hold: '保留中', sold: '已售出' })[h.status]], ['型號', device], ['容量', (h) => h.storage], ['顏色', (h) => h.color], ['機況', (h) => h.kind], ['電池', (h) => h.battery], ['IMEI', (h) => h.imei, 1], ['進價', (h) => h.cost], ['標價', (h) => h.price], ['進貨日', (h) => h.inAt], ['來源', (h) => h.source], ['售出日', (h) => h.soldAt && ymd(h.soldAt)], ['售價', (h) => h.soldPrice], ['買家', (h) => customerOf(h).name], ['買家電話', (h) => showPhone(customerOf(h).phone)], ['備註', (h) => h.note]]],
  customers: ['客戶', () => S.customers, [['姓名', (c) => c.name], ['電話', (c) => showPhone(c.phone)], ['LINE', (c) => c.line], ['備註', (c) => c.note], ['維修次數', (c) => S.tickets.filter((t) => t.customerId === c.id).length], ['建檔', (c) => ymd(c.createdAt)]]],
};
// 客人填的內容如果是 = + - @ 開頭，Excel 會當成公式執行，前面補一個單引號擋掉
const cell = (v, asText) => {
  let s = v == null || v === false ? '' : String(v);
  if (asText && /^\d+$/.test(s)) return `"=""${s}"""`;
  if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
};
function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1e4);
}
function exportCsv(kind) {
  const [name, rows, cols] = EXPORTS[kind];
  const lines = [cols.map((c) => cell(c[0])).join(','), ...rows().map((r) => cols.map((c) => cell(c[1](r), c[2])).join(','))];
  download(`拾機${name}_${ymd()}.csv`, '\uFEFF' + lines.join('\r\n'), 'text/csv;charset=utf-8');
  toast(`已匯出 ${rows().length} 筆${name}`);
}
function exportAll() {
  const { tickets, parts, phones, customers, shop } = S;
  download(`拾機備份_${ymd()}.json`, JSON.stringify({ at: new Date().toISOString(), tickets, parts, phones, customers, shop }, null, 1), 'application/json');
  toast('完整備份已下載');
}

function PrintCard() {
  const qr = useQr(FORM_URL);
  return html`<div class="print"><img src="logo.svg" alt="" /><h1>維修請先掃碼填單</h1>${qr}<p>填完跟店員報手機末三碼</p><p><b>${SHOP_NAME}</b></p></div>`;
}

// ═════════ 進門 ═════════

const webview = /Line\/|FBAN|FBAV|Instagram|Threads|Barcelona/i.test(navigator.userAgent);

function Login() {
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const enter = async () => {
    setBusy(true); setErr('');
    try { await backend.signIn(); } catch (e) {
      setErr({ 'auth/popup-blocked': '瀏覽器擋住了登入視窗，允許彈出視窗後再按一次。', 'auth/popup-closed-by-user': '', 'auth/cancelled-popup-request': '', 'auth/unauthorized-domain': '這個網址還沒加進 Firebase 的授權網域。', 'auth/network-request-failed': '連不上網路，檢查一下再試。' }[e.code] ?? `登入失敗：${e.code || e.message}`);
    }
    setBusy(false);
  };
  return html`<main class="door"><img src="logo-full.png" alt="拾機" /><h1>拾機後台</h1>
    ${webview ? html`<p>這裡是 App 內建的瀏覽器，Google 不讓人在這裡登入。請點右上角選單，改用 Safari 或 Chrome 開啟。</p>` : html`<p>只有店裡授權的 Google 帳號進得來。</p><button class="btn" disabled=${busy} onClick=${enter}>${busy ? '等待登入…' : '用 Google 帳號登入'}</button>`}
    ${err && html`<p class="alert" role="alert">${err}</p>`}</main>`;
}

function App() {
  useStore();
  const { route: r, user, role } = S;
  if (!READY) return html`<main class="door"><img src="logo-full.png" alt="拾機" /><h1>還沒接上資料庫</h1><p>config.js 裡的 Firebase 設定是空的。想先看畫面，可以進示範模式。</p><a class="btn" href="?demo">看示範</a></main>`;
  if (user === undefined || (user && role === undefined)) return html`<p class="boot">${S.error || '開啟中…'}</p>`;
  if (!user) return html`<${Login} />`;
  if (!role) return html`<main class="door"><img src="logo-full.png" alt="拾機" /><h1>這個帳號沒有權限</h1><p>${user.email} 不在員工名單裡。請老闆到「設定」的「員工帳號」加入這個信箱。</p><button class="btn" onClick=${() => backend.signOut()}>換一個帳號</button></main>`;
  const loading = !S.tickets || !S.parts || !S.phones || !S.customers;
  const Page = { t: Tickets, p: Parts, h: Phones, c: Customers, s: Settings }[r.tab];
  const strip = S.stuck ? html`<p class="strip" role="status">沒有網路，${S.waiting} 筆修改會在連上後自動存</p>` : DEMO ? html`<p class="strip">示範版，都是假資料，隨便點沒關係</p>` : null;
  return html`${strip}<div class=${cx('shell', r.id && r.tab !== 's' && 'open', strip && 'has-strip')}><${Nav} tab=${r.tab} />
    ${loading ? html`<section class="list wide-page"><p class="boot">${S.error || '讀取資料中…'}</p></section>` : html`<${Page} id=${r.tab === 's' ? '' : r.id} q=${r.q} />`}</div>
    <${ModelLists} /><${AskBox} /><${ToastBox} />`;
}

let started = false;
function startWatching() {
  if (started) return;
  started = true;
  const fail = (e) => { console.error(e); set({ error: e.code === 'permission-denied' ? '沒有讀取權限' : e.code === 'resource-exhausted' ? '今天的免費額度用完了，下午 4 點左右會恢復' : `資料讀取失敗：${e.code || e.message}` }); };
  for (const name of ['tickets', 'parts', 'phones', 'customers']) {
    backend.watchAll(name, (rows) => {
      const patch = { [name]: rows };
      if (name === 'customers') patch.byCustomer = new Map(rows.map((c) => [c.id, { phone: '', ...c }]));
      if (name === 'parts') patch.byPart = new Map(rows.map((p) => [p.id, p]));
      set(patch);
    }, fail);
  }
  backend.watchIntakes((intakes) => {
    if (S.intakes.length && intakes.some((i) => !S.intakes.find((x) => x.id === i.id))) toast('有客人送出新的維修單');
    set({ intakes });
  }, fail);
  backend.watchShop((shop) => set({ shop }), fail);
  if (S.role === 'owner') backend.watchStaff((staff) => set({ staff }), fail);
}

// LINE 內建瀏覽器打不開 Google 登入，直接請 LINE 換到外面的瀏覽器
if (!DEMO && /Line\//.test(navigator.userAgent) && !location.search.includes('openExternalBrowser')) location.search = '?openExternalBrowser=1';

const { createBackend } = await (DEMO ? import('./demo.js?v=2') : import('./data.js?v=2'));
if (READY) {
  backend = createBackend();
  backend.onUser(async (user) => {
    if (!user) return set({ user: null, role: undefined });
    const cached = backend.cachedRole(user);
    set({ user, role: cached || undefined });
    if (cached) startWatching();
    try {
      const role = await backend.access(user);
      set({ role });
      if (role) startWatching();
    } catch { if (!cached) set({ error: '連不上網路，連上後重新整理這一頁。' }); }
  });
}
const root = document.getElementById('app');
root.textContent = '';
render(html`<${App} />`, root);
const card = document.createElement('div');
document.body.append(card);
render(html`<${PrintCard} />`, card);
setInterval(() => !document.hidden && set({}), 6e4); // 讓「幾分鐘前」跟著時間走
