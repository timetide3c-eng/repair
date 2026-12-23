// admin.js：登入、版面、開始同步資料
import { AskBox, DEMO, ModelLists, Nav, READY, S, ToastBox, backend, cx, hooks, html, render, set, setBackend, toast, useState, useStore } from './core.js?v=8';
import { Tickets } from './tickets.js?v=8';
import { Parts } from './stock.js?v=8';
import { Purchases, Vendors } from './purchases.js?v=8';
import { Ledger, Returns } from './ng.js?v=8';
import { Sales } from './sales.js?v=8';
import { Phones } from './phones.js?v=8';
import { Customers } from './customers.js?v=8';
import { autoLink, refreshCards, toConfirm } from './cards.js?v=8';
import { Daily } from './drawer.js?v=8';
import { Report } from './report.js?v=8';
import { PrintCard, Settings } from './settings.js?v=8';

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
  const loading = TABLES.some((k) => !S[k]);
  const Page = { t: Tickets, p: Parts, k: Sales, i: Purchases, n: Returns, v: Vendors, l: Ledger, h: Phones, c: Customers, r: role === 'owner' ? Report : Daily, d: role === 'owner' ? Report : Daily, s: Settings }[r.tab];
  const wide = 'lrsd'.includes(r.tab);
  const strip = S.newer ? html`<p class="strip" role="status">後台有新版本<button onClick=${() => location.reload()}>更新</button></p>` : S.stuck ? html`<p class="strip" role="status">沒有網路，${S.waiting} 筆修改會在連上後自動存</p>` : DEMO ? html`<p class="strip">示範版，都是假資料，隨便點沒關係</p>` : null;
  return html`${strip}<div class=${cx('shell', r.id && !wide && 'open', strip && 'has-strip')} data-tab=${r.tab}><${Nav} tab=${r.tab} asks=${loading ? 0 : toConfirm().length} />
    ${loading ? html`<section class="list wide-page"><p class="boot">${S.error || '讀取資料中…'}</p></section>` : html`<${Page} id=${wide ? '' : r.id} q=${r.q} />`}</div>
    <${ModelLists} /><datalist id="vendors">${(S.vendors || []).map((v) => html`<option key=${v.id} value=${v.name} />`)}</datalist><${AskBox} /><${ToastBox} />`;
}

const TABLES = ['tickets', 'parts', 'phones', 'customers', 'vendors', 'purchases', 'returns', 'moves', 'sales', 'drawer', 'closes'];
let started = false;
function startWatching() {
  if (started) return;
  started = true;
  const fail = (e) => { console.error(e); set({ error: e.code === 'permission-denied' ? '沒有讀取權限' : e.code === 'resource-exhausted' ? '今天的免費額度用完了，下午 4 點左右會恢復' : `資料讀取失敗：${e.code || e.message}` }); };
  for (const name of [...TABLES, ...(S.role === 'owner' ? ['expenses'] : [])]) {
    backend.watchAll(name, (rows) => {
      const patch = { [name]: rows };
      if (name === 'customers') patch.byCustomer = new Map(rows.map((c) => [c.id, { phone: '', ...c }]));
      if (name === 'parts') patch.byPart = new Map(rows.map((p) => [p.id, p]));
      if (name === 'vendors') patch.byVendor = new Map(rows.map((v) => [v.id, v]));
      set(patch);
      autoLink();
      refreshCards(3000);
    }, fail, name === 'moves' ? { days: 400 } : {});
  }
  // 開著後台時有新的進來才跳提醒，剛打開時不跳
  const notice = (key, text) => { let first = true; return (list) => { const fresh = !first && list.some((x) => !S[key].find((y) => y.id === x.id)); first = false; set({ [key]: list }); if (fresh) toast(text); if (key === 'links') autoLink(); }; };
  backend.watchIntakes(notice('intakes', '有客人送出新的維修單'), fail);
  backend.watchLinks(notice('links', '有客人要連結紀錄'), fail);
  // 沒有自己選過介面的裝置，下次打開就跟著店家選的
  backend.watchShop((shop) => { try { localStorage.setItem('shiji-shop-ui', shop.ui || 'slip'); } catch {} set({ shop }); }, fail);
  backend.watchStaff((staff) => set({ staff }), fail); // 日結要選人，店員也要知道自己登記的名字
}

// LINE 內建瀏覽器打不開 Google 登入，直接請 LINE 換到外面的瀏覽器
if (!DEMO && /Line\//.test(navigator.userAgent) && !location.search.includes('openExternalBrowser')) location.search = '?openExternalBrowser=1';

hooks.saved = () => refreshCards();

const { createBackend } = await (DEMO ? import('./demo.js?v=8') : import('./data.js?v=8'));
if (READY) {
  setBackend(createBackend());
  backend.onUser(async (user) => {
    // 在別的分頁登出、帳號被移除時，也要把這台裝置上的客戶資料清掉
    if (!user) return localStorage.getItem('shiji-role') ? backend.signOut() : set({ user: null, role: undefined });
    const cached = backend.cachedRole(user);
    set({ user, role: cached || undefined });
    if (cached) startWatching();
    try {
      const role = await backend.access(user);
      if (!role && cached) return backend.signOut();
      set({ role });
      if (role) startWatching();
    } catch { if (!cached) set({ error: '連不上網路，連上後重新整理這一頁。' }); }
  });
}
// 後台常常開著好幾天，隔一陣子看一下有沒有新版
const mine = new URL(import.meta.url).searchParams.get('v');
async function checkVersion() {
  if (DEMO || document.hidden) return;
  try { const live = (await (await fetch('admin.html', { cache: 'no-store' })).text()).match(/admin\.js\?v=(\d+)/)?.[1]; if (live && +live > +mine) set({ newer: true }); } catch {}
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
