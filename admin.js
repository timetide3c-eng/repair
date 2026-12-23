// admin.js：版面、進門、開始同步資料
import { HIDDEN, JOINED, dropCosts, joinCosts, leaked } from './costs.js?v=10';
import { AskBox, DEMO, ModelLists, Nav, READY, S, ToastBox, backend, can, cx, hooks, html, render, set, setBackend, toast, useStore } from './core.js?v=10';
import { mirrorOps } from './money.js?v=10';
import { Tickets } from './tickets.js?v=10';
import { Parts } from './stock.js?v=10';
import { Purchases, Vendors } from './purchases.js?v=10';
import { Ledger, Returns } from './ng.js?v=10';
import { Sales } from './sales.js?v=10';
import { Phones } from './phones.js?v=10';
import { Customers } from './customers.js?v=10';
import { autoLink, refreshCards, toConfirm } from './cards.js?v=10';
import { Daily } from './drawer.js?v=10';
import { Report } from './report.js?v=10';
import { Door, dozed, watchIdle } from './door.js?v=10';
import { PrintCard, Settings } from './settings.js?v=10';

function App() {
  useStore();
  const { route: r, step } = S;
  if (!READY) return html`<main class="door"><img src="logo-full.png" alt="拾機" /><h1>還沒接上資料庫</h1><p>config.js 裡的 Firebase 設定是空的。想先看畫面，可以進示範模式。</p><a class="btn" href="?demo">看示範</a></main>`;
  if (!step) return html`<p class="boot">${S.error || '開啟中…'}</p>`;
  if (step !== 'in') return html`<${Door} key=${step} /><${AskBox} />`;
  const loading = TABLES.some((k) => !S[k]), Till = can('report') ? Report : Daily;
  const Page = { t: Tickets, p: Parts, k: Sales, i: can('cost') ? Purchases : Parts, n: Returns, v: Vendors, l: Ledger, h: Phones, c: Customers, r: Till, d: Till, s: Settings }[r.tab];
  const wide = 'lrsd'.includes(r.tab);
  const strip = S.newer ? html`<p class="strip" role="status">後台有新版本<button onClick=${() => location.reload()}>更新</button></p>` : S.stuck ? html`<p class="strip" role="status">沒有網路，${S.waiting} 筆修改會在連上後自動存</p>` : DEMO ? html`<p class="strip">示範版，都是假資料，隨便點沒關係</p>` : backend.root ? html`<p class="strip">老闆備用入口，重新整理就會登出</p>` : null;
  return html`${strip}<div class=${cx('shell', r.id && !wide && 'open', strip && 'has-strip')} data-tab=${r.tab}><${Nav} tab=${r.tab} asks=${loading ? 0 : toConfirm().length} />
    ${loading ? html`<section class="list wide-page"><p class="boot">${S.error || '讀取資料中…'}</p></section>` : html`<${Page} id=${wide ? '' : r.id} q=${r.q} />`}</div>
    <${ModelLists} /><datalist id="vendors">${(S.vendors || []).map((v) => html`<option key=${v.id} value=${v.name} />`)}</datalist><${AskBox} /><${ToastBox} />`;
}

// ═════════ 同步資料 ═════════

const TABLES = ['tickets', 'parts', 'phones', 'customers', 'vendors', 'purchases', 'returns', 'moves', 'sales', 'drawer', 'closes', 'cash'];
const lists = {}, whole = {}, live = new Set(); // 資料庫給的原樣：沒刪掉的、連刪掉的、已經對過的
let names = [], costs = null;
const index = (rows) => new Map(rows.map((r) => [r.id, r]));

// 把資料放進畫面。看得到成本的人，成本是另外一份，兩邊都到了才接起來
function show(name) {
  const may = can('cost'), patch = {};
  if (name === 'costs') costs = index(lists.costs);
  if (may && !costs && JOINED.includes(name)) return;
  let { byPart } = S;
  const redo = name === 'costs' ? ['parts', ...JOINED.filter((t) => t !== 'parts')] : name === 'parts' && may ? ['parts', 'tickets', 'sales', 'returns'] : [name];
  for (const t of redo) {
    if (!lists[t]) continue;
    patch[t] = !JOINED.includes(t) || (!may && !HIDDEN.includes(t)) ? lists[t] : may ? joinCosts(t, lists[t], costs, (id) => byPart.get(id)?.cost) : dropCosts(t, lists[t]);
    if (t === 'parts') patch.byPart = byPart = index(patch.parts);
    if (t === 'customers') patch.byCustomer = new Map(patch.customers.map((c) => [c.id, { phone: '', ...c }]));
    if (t === 'vendors') patch.byVendor = index(patch.vendors);
  }
  set(patch);
}

// 看得到成本的裝置順手做的兩件事：留下「從錢櫃付過貨款」的記號、把舊版寫在外面的成本收起來
let chore, failed = 0;
function tidyUp() {
  clearTimeout(chore);
  if (!can('cost') || failed > 2) return;
  chore = setTimeout(async () => {
    if (S.step !== 'in' || S.waiting || !names.every((n) => live.has(n))) return;
    const old = (t) => whole[t].filter((r) => leaked(t, r)).map((r) => r.id);
    set({ dirty: HIDDEN.reduce((n, t) => n + old(t).length, 0) });
    try {
      const ops = mirrorOps();
      for (let i = 0; i < ops.length; i += 300) await backend.commit(ops.slice(i, i + 300));
      if (S.role === 'owner') for (const t of HIDDEN) { const ids = old(t); if (ids.length) await backend.tidy(t, ids); }
    } catch (e) { failed++; console.error('整理', e); }
  }, 1500);
}

let started = false;
function startWatching() {
  if (started) return;
  started = true;
  const fail = (e) => { console.error(e); set({ error: e.code === 'permission-denied' ? '沒有讀取權限' : e.code === 'resource-exhausted' ? '今天的免費額度用完了，下午 4 點左右會恢復' : `資料讀取失敗：${e.code || e.message}` }); };
  names = [...TABLES.filter((t) => t !== 'purchases' || can('cost')), ...(can('cost') ? ['costs'] : []), ...(can('report') ? ['expenses'] : [])];
  if (!can('cost')) set({ purchases: [] });
  for (const name of names) {
    backend.watchAll(name, (rows, more) => {
      lists[name] = rows; whole[name] = more.all;
      if (more.live) live.add(name);
      show(name);
      if (['tickets', 'sales', 'phones', 'customers'].includes(name)) { autoLink(); refreshCards(3000); }
      tidyUp();
    }, fail, name === 'moves' ? { days: 400 } : {});
  }
  // 開著後台時有新的進來才跳提醒，剛打開時不跳
  const notice = (key, text) => { let first = true; return (list) => { const fresh = !first && list.some((x) => !S[key].find((y) => y.id === x.id)); first = false; set({ [key]: list }); if (fresh) toast(text); if (key === 'links') autoLink(); }; };
  backend.watchIntakes(notice('intakes', '有客人送出新的維修單'), fail);
  backend.watchLinks(notice('links', '有客人要連結紀錄'), fail);
  // 沒有自己選過介面的裝置，下次打開就跟著店家選的
  backend.watchShop((shop) => { try { localStorage.setItem('shiji-shop-ui', shop.ui || 'slip'); } catch {} set({ shop }); }, fail);
  backend.watchList('staff', (staff) => set({ staff }), fail); // 交班要選人
}

// LINE 內建瀏覽器打不開 Google 登入，直接請 LINE 換到外面的瀏覽器
if (!DEMO && /Line\//.test(navigator.userAgent) && !location.search.includes('openExternalBrowser')) location.search = '?openExternalBrowser=1';

hooks.saved = () => refreshCards();

const { createBackend } = await (DEMO ? import('./demo.js?v=10') : import('./data.js?v=10'));
if (READY) {
  setBackend(createBackend());
  watchIdle();
  backend.start(({ step, me, ...door }) => {
    if (step === 'in' && dozed()) return backend.leave(false, 'idle');
    set({ step, me: me || null, role: me?.role || '', door });
    if (step === 'in') startWatching();
  }).catch((e) => { console.error(e); set({ step: 'offline', door: { error: e } }); });
}
// 後台常常開著好幾天，隔一陣子看一下有沒有新版
const mine = new URL(import.meta.url).searchParams.get('v');
async function checkVersion() {
  if (DEMO || document.hidden) return;
  try { const latest = (await (await fetch('admin.html', { cache: 'no-store' })).text()).match(/admin\.js\?v=(\d+)/)?.[1]; if (latest && +latest > +mine) set({ newer: true }); } catch {}
}
document.addEventListener('visibilitychange', checkVersion);
setInterval(checkVersion, 9e5);

const root = document.getElementById('app');
root.textContent = '';
render(html`<${App} />`, root);
const card = document.createElement('div');
document.body.append(card);
render(html`<${PrintCard} />`, card);
setInterval(() => !document.hidden && set({}), 6e4); // 讓「幾分鐘前」跟著時間走
