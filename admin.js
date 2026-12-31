// admin.js：版面、進門、開始同步資料
import { HIDDEN, JOINED, dropCosts, joinCosts, leaked } from './costs.js?v=41';
import { DEMO_NAME, getShop, keepBrand, lastBrand, tabIcon } from './shop.js?v=41';
import { ALL, AskBox, DEMO, Logo, ModelLists, Nav, READY, S, TENANT, ToastBox, backend, can, cx, hooks, html, inStore, keyOf, locked, multi, myStores, pageUrl, render, set, setBackend, short, splitUp, toast, useStore } from './core.js?v=41';
import { mirrorOps } from './money.js?v=41';
import { PrintRoom } from './paper.js?v=41';
import { oldShotOps } from './check.js?v=41';
import { oldSellOps, oldSellerOps } from './seller.js?v=41';
import { Tickets } from './tickets.js?v=41';
import { Parts } from './stock.js?v=41';
import { Purchases, Vendors } from './purchases.js?v=41';
import { Orders } from './order.js?v=41';
import { Ledger, Returns } from './ng.js?v=41';
import { Sales } from './sales.js?v=41';
import { Phones } from './phones.js?v=41';
import { Customers } from './customers.js?v=41';
import { refreshCards, sweepOld } from './cards.js?v=41';
import { gateOf } from './stores.js?v=41';
import { Mall, oldMallOps, oldOrderOps, refreshShelf } from './shelf.js?v=41';
import { Gone, Shut, leaseOf, leaseStrip, lockGate } from './lease.js?v=41';
import { Daily } from './drawer.js?v=41';
import { Report } from './report.js?v=41';
import { Door, dozed, watchIdle } from './door.js?v=41';
import { Settings } from './settings.js?v=41';

const spell = (ms) => (ms < 72e5 ? `${Math.round(ms / 6e4)} 分鐘` : ms < 1728e5 ? `${Math.round(ms / 36e5)} 小時` : `${Math.round(ms / 864e5)} 天`);
function App() {
  useStore();
  const { route: r, step } = S;
  if (!READY) return html`<main class="door"><${Logo} full /><h1>還沒接上資料庫</h1><p>config.js 裡的 Firebase 設定是空的。想先看畫面，可以進示範模式。</p><a class="btn" href="?demo">看示範</a></main>`;
  if (step === 'gone') return html`<${Gone} />`;
  if (!step) return html`<p class="boot">${S.error || '開啟中…'}</p>`;
  if (step === 'flush') return html`<p class="boot">上次還有 ${S.door.left} 筆修改沒上傳。連上網路就會自己存好，存完會請你重新登入。</p>`;
  if (step !== 'in') return html`<${Door} key=${step} /><${AskBox} />`;
  if (leaseOf().state === 'shut') return html`<${Shut} /><${AskBox} /><${ToastBox} />`;
  const loading = TABLES.some((k) => !S[k]), Till = can('report') ? Report : Daily;
  const gate = !loading && (lockGate(r) || gateOf(r)); // 有分店的時候：先選哪一家店，或這一筆是別家店的
  const Page = { t: Tickets, p: Parts, a: Parts, o: Orders, m: Mall, k: Sales, i: can('cost') ? Purchases : Parts, n: Returns, v: Vendors, l: Ledger, h: Phones, c: Customers, r: Till, d: Till, s: Settings }[r.tab];
  const wide = 'lrsd'.includes(r.tab);
  const strip = S.newer ? html`<p class="strip" role="status">後台有新版本<button onClick=${() => location.reload()}>更新</button></p>`
    : S.stuck ? html`<p class="strip" role="status">連不上資料庫（沒網路，或今天的免費額度用完了），${S.waiting} 筆修改會在連上後自動存</p>`
    : S.error && !loading ? html`<p class="strip" role="status">${S.error}，畫面可能不是最新的<button onClick=${() => location.reload()}>重新整理</button></p>`
    : S.cold && !loading ? html`<p class="strip" role="status">連不上資料庫（沒網路，或今天的免費額度用完了），看到的是這台上次存的資料</p>`
    : Math.abs(S.off) > 18e4 ? html`<p class="strip" role="status">這台的時間${S.off > 0 ? '快' : '慢'}了 ${spell(Math.abs(S.off))}，後台照正確的時間記帳。到這台的設定把日期時間改成自動</p>` : leaseStrip() || (DEMO ? html`<p class="strip">示範版，都是假資料，隨便點沒關係</p>` : backend.root ? html`<p class="strip">老闆備用入口，重新整理就會登出</p>` : null);
  return html`${strip}<div class=${cx('shell', r.id && !wide && !gate && 'open', strip && 'has-strip')} data-tab=${r.tab}><${Nav} tab=${r.tab} />
    ${loading ? html`<section class="list wide-page"><p class="boot">${S.error || ['讀取資料中…', '這台第一次用，要先下載全部資料，大約 1 分鐘，先不要關掉。', '還沒下載完。可能是網路慢，或今天的免費額度用完了（下午 4 點左右恢復）。放著就好，連上會自己繼續。'][S.slow]}</p></section>` : gate || html`<${Page} key=${S.store + (r.tab === 'a' ? '~a' : '')} id=${wide ? '' : r.id} q=${r.q} />`}</div>
    <${ModelLists} /><datalist id="vendors">${(S.vendors || []).map((v) => html`<option key=${v.id} value=${v.name} />`)}</datalist><${AskBox} /><${ToastBox} />`;
}

// ═════════ 同步資料 ═════════

const INBOX = ['intakes', 'sells', 'orders']; // 客人自己送進來、還沒處理的
const LATER = 2500 + Math.random() * 2500; // 別台改的，等改的那一台先整理客人的紀錄；每台等的時間不一樣，才不會一起寫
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
    let rows = !JOINED.includes(t) || (!may && !HIDDEN.includes(t)) ? lists[t] : may ? joinCosts(t, lists[t], costs, (id) => byPart.get(id)?.cost) : dropCosts(t, lists[t]);
    if (t === 'parts' && may) rows = rows.map((p) => (p.cost == null && p.like && costs.get('parts_' + p.like)?.cost != null ? { ...p, cost: costs.get('parts_' + p.like).cost } : p)); // 看不到進價的人從別家店調來的，照原本那個算
    S.all[t] = rows;
    patch[t] = splitUp(t) ? rows.filter(inStore) : rows;
    if (t === 'parts') patch.byPart = byPart = index(rows);
    if (t === 'customers') patch.byCustomer = new Map(patch.customers.map((c) => [c.id, { phone: '', ...c }]));
    if (t === 'vendors') patch.byVendor = index(patch.vendors);
  }
  set(patch);
}

// 換一家店看，或店的名單變了：每一份重新挑一次
function sortOut() {
  const mine = myStores();
  if (multi() && !(S.store === ALL ? mine.length > 1 : mine.some((x) => x.id === S.store))) S.store = mine.length ? mine[0].id : '-'; // '-'：他上班的店都關了，什麼都不給看
  const patch = {};
  for (const t of [...names, ...INBOX]) if (S.all[t]) patch[t] = splitUp(t) ? S.all[t].filter(inStore) : S.all[t];
  set(patch);
}

// 看得到成本的裝置順手做的兩件事：留下「從錢櫃付過貨款」的記號、把舊版寫在外面的成本收起來
let chore, failed = 0;
const ready = () => S.step === 'in' && names.every((n) => live.has(n));
// 付款的當下就留記號，不能等：老闆記完馬上鎖手機，員工交班會變成少錢
function markNow() {
  if (!can('cost') || !ready()) return;
  const ops = mirrorOps();
  if (ops.length) backend.commit(ops, true).catch((e) => console.error('記號', e));
}
function tidyUp() {
  clearTimeout(chore);
  if (!can('cost') || failed > 2) return;
  chore = setTimeout(async () => {
    if (S.waiting || !ready()) return;
    const old = (t) => whole[t].filter((r) => leaked(t, r)).map((r) => r.id);
    set({ dirty: HIDDEN.reduce((n, t) => n + old(t).length, 0) });
    try {
      const ops = mirrorOps();
      for (let i = 0; i < ops.length; i += 300) await backend.commit(ops.slice(i, i + 300), true);
      if (S.role === 'owner') for (const t of HIDDEN) { const ids = old(t); if (ids.length) await backend.tidy(t, ids); }
      if (S.role === 'owner') for (const ops of oldShotOps()) await backend.commit(ops, true); // 取件很久的照片
      if (S.role === 'owner' && oldSellerOps().length) await backend.commit(oldSellerOps(), true); // 滿 5 年的賣家資料
      if (oldSellOps().length) await backend.commit(oldSellOps(), true); // 7 天沒收的回收同意書
      if (S.role === 'owner') for (const ops of oldMallOps()) await backend.commit(ops, true); // 賣掉很久的商品照片
      if (S.role === 'owner' && oldOrderOps().length) await backend.commit(oldOrderOps(), true);
      if (S.role === 'owner') await sweepOld();
    } catch (e) { failed++; console.error('整理', e); }
  }, 1500);
}

let started = false;
function startWatching() {
  if (started) return;
  started = true;
  // 哪一份資料出錯了。接回來就拿掉，橫條才會消失
  const bad = new Map(), tell = () => set({ error: [...bad.values()][0] || '' });
  const well = (key) => { if (bad.delete(key)) tell(); };
  const fail = (key) => (e) => { console.error(key, e); bad.set(key, e.code === 'permission-denied' ? '沒有讀取權限' : e.code === 'resource-exhausted' ? '今天的免費額度用完了，下午 4 點左右會恢復' : '資料庫斷線了'); tell(); };
  for (const [ms, slow] of [[5e3, 1], [9e4, 2]]) setTimeout(() => TABLES.some((k) => !S[k]) && set({ slow }), ms);
  // 斷線一下下很正常，超過 12 秒才說
  let since;
  const heat = (cold) => { if (cold) since ||= setTimeout(() => set({ cold: true }), 12e3); else { clearTimeout(since); since = 0; if (S.cold) set({ cold: false }); } };
  heat(true);
  names = [...TABLES.filter((t) => t !== 'purchases' || can('cost')), ...(can('cost') ? ['costs'] : []), ...(can('report') ? ['expenses'] : [])];
  if (!can('cost')) set({ purchases: [] });
  for (const name of names) {
    backend.watchAll(name, (rows, more) => {
      lists[name] = rows; whole[name] = more.all;
      if (more.live) { live.add(name); well(name); }
      if (name === 'tickets') heat(more.cold);
      S.whole[name] = more.all;
      show(name);
      if (['tickets', 'sales', 'phones', 'customers'].includes(name)) refreshCards(LATER);
      if (['phones', 'parts'].includes(name) && live.has('phones') && live.has('parts')) refreshShelf();
      tidyUp();
    }, fail(name), name === 'moves' ? { days: 400 } : {});
  }
  // 開著後台時有新的進來才跳提醒，剛打開時不跳
  const notice = (key, text, go) => {
    let first = true;
    return (every) => {
      well(key);
      S.all[key] = every;
      const list = every.filter(inStore), fresh = !first && list.some((x) => !S[key].find((y) => y.id === x.id));
      first = false;
      set({ [key]: list });
      if (fresh) toast(text, { go });
      const n = INBOX.reduce((a, k) => a + S[k].filter((x) => x.status !== 'kept').length, 0);
      document.title = `${n ? `（${n}）` : ''}${short()}後台`;
      if (key === 'sells') tidyUp();
    };
  };
  backend.watchInbox('intakes', notice('intakes', '有客人送出新的維修單', 't'), fail('intakes'));
  if (can('cost')) backend.watchInbox('sells', notice('sells', '有客人送出手機回收同意書', 'h'), fail('sells'));
  backend.watchInbox('orders', notice('orders', '有客人在商城預訂', 'm'), fail('orders'));
  // 沒有自己選過介面的裝置，下次打開就跟著店家選的
  backend.watchShop((shop) => { const was = JSON.stringify(S.shop.stores || []); keepStores(shop); well('shop'); set({ shop }); if (live.has('phones') && live.has('parts')) refreshShelf(); if (JSON.stringify(shop.stores || []) !== was) sortOut(); }, fail('shop'));
  if (TENANT) backend.watchLease((lease) => {
    const was = leaseOf().state;
    well('lease'); set({ lease });
    if (was === 'shut' && leaseOf().state !== 'shut') location.reload(); // 解鎖了，每張表要重新接
  }, fail('lease'));
  backend.watchList('staff', (staff) => { well('staff'); set({ staff }); }, fail('staff')); // 交班要選人
}

// LINE 內建瀏覽器打不開 Google 登入，直接請 LINE 換到外面的瀏覽器
if (!DEMO && /Line\//.test(navigator.userAgent) && !location.search.includes('openExternalBrowser')) location.search = pageUrl('', 'openExternalBrowser=1').split('?')[1];

hooks.saved = () => { refreshCards(); markNow(); };
hooks.store = sortOut;
// 店的名單在這台留一份，下次打開不用等資料庫就知道要看哪一家
function keepStores(shop) { try { localStorage.setItem(keyOf('shiji-shop-ui'), shop.ui || 'slip'); localStorage.setItem(keyOf('shiji-stores'), JSON.stringify(shop.stores || [])); } catch {} if (TENANT) { keepBrand(shop); tabIcon(shop); } }
try { S.store = localStorage.getItem(keyOf('shiji-store')) || ''; S.shop = { stores: JSON.parse(localStorage.getItem(keyOf('shiji-stores'))) || [] }; } catch {}
// 租用的店：登入畫面就要用他們的店名和 LOGO。先用上次看過的，再去問一次；沒有這家店就停在這裡
if (TENANT) {
  S.shop = { ...S.shop, ...lastBrand(), ...(DEMO && { name: DEMO_NAME }) };
  tabIcon(S.shop);
  if (READY && !DEMO) getShop().then((s) => (s.gone || (s.shut && S.step !== 'in') ? set({ step: 'gone', shop: { ...S.shop, name: s.name || '', logo: s.logo || '' } }) : set({ shop: { ...S.shop, name: s.name || '', logo: s.logo || '' } }))).catch(() => {});
}

const { createBackend } = await (DEMO ? import('./demo.js?v=41') : import('./data.js?v=41'));
if (READY) {
  const b = createBackend(), send = b.commit;
  // 租約到期的店，自動整理的那些也不用送，送了也會被擋下來
  if (TENANT) b.commit = (ops, auto) => (locked() && auto && !ops.every((o) => o.op === 'delete' && ['sells', 'idpics'].includes(o.path[0])) ? Promise.resolve() : send.call(b, ops, auto));
  setBackend(b);
  watchIdle();
  backend.start(({ step, me, left, flushed, lost, ...door }) => {
    if (S.step === 'gone') return;
    if (step === 'in' && dozed()) { // 太久沒人用要登出，但上次的修改要先送完
      if (!left) return backend.leave(false, 'idle');
      set({ step: 'flush', door: { left } });
      return flushed.then(() => backend.leave(false, 'idle'));
    }
    set({ step, me: me || null, role: me?.role || '', door });
    if (step === 'in') sortOut();
    if (step === 'in') startWatching();
    if (step === 'in' && left) { // 上次沒送完的，算進還沒上傳的筆數，換人的時候才會提醒
      set({ waiting: S.waiting + left });
      const t = setTimeout(() => set({ stuck: true }), 4000);
      lost.then((n) => n && toast(`上次沒網路時改的，有 ${n} 筆沒存進去。可能是別台先改過了，看一下現在的樣子`, { bad: true }));
      flushed.then(() => { clearTimeout(t); const waiting = Math.max(0, S.waiting - left); set({ waiting, stuck: waiting > 0 && S.stuck }); });
    }
  }).catch((e) => { console.error(e); set({ step: 'offline', door: { error: e } }); });
}
// 後台常常開著好幾天，隔一陣子看一下有沒有新版
const mine = new URL(import.meta.url).searchParams.get('v');
// 新舊兩版同時開著會算出不一樣的錢，所以切到別的視窗、手上又沒有打到一半的東西時，自己換成新版
const busy = () => S.waiting || S.ask || document.querySelector('dialog') || /\/new/.test(location.hash) || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);
const HOP = keyOf('shiji-hop');
const hop = () => {
  if (!S.newer || !document.hidden || busy() || sessionStorage.getItem(HOP) === S.newer) return;
  sessionStorage.setItem(HOP, S.newer); // 同一版只自動換一次，換不成就留給人按
  location.reload();
};
document.addEventListener('visibilitychange', hop);
let looked = 0;
async function checkVersion() {
  if (DEMO || (document.hidden && Date.now() - looked < 36e5)) return; // 放在背景的分頁也要換成新版，一小時看一次就好
  looked = Date.now();
  try {
    const t = Date.now(), r = await fetch('admin.html', { cache: 'no-store' }), latest = (await r.text()).match(/admin\.js\?v=(\d+)/)?.[1];
    if (latest && +latest > +mine) { set({ newer: latest }); hop(); }
    // 順便跟伺服器對時，不然時間不準的那台，錢會算到別班去。拖太久的（電腦剛好睡著）量不準，不能用
    if (Date.now() - t > 5e3) return;
    const real = Date.parse(r.headers.get('date') || ''), gap = Math.round((t + Date.now()) / 2 - real - 500), off = Math.abs(gap) > 4e3 ? gap : 0;
    if (real && Math.abs(off - S.off) > 2e3) set({ off });
  } catch {}
}
document.addEventListener('visibilitychange', checkVersion);
addEventListener('online', checkVersion);
checkVersion();
setInterval(checkVersion, 9e5);
// 開著的時候有人去改這台的時間，馬上重新對
let wall = Date.now(), run = performance.now();
setInterval(() => { const a = Date.now(), b = performance.now(); if (Math.abs(a - wall - (b - run)) > 3e3) checkVersion(); wall = a; run = b; }, 1e4);

const root = document.getElementById('app');
root.textContent = '';
render(html`<${App} />`, root);
window.appReady = true; document.getElementById('late')?.remove();
const card = document.createElement('div');
document.body.append(card);
render(html`<${PrintRoom} />`, card);
setInterval(() => !document.hidden && set({}), 6e4); // 讓「幾分鐘前」跟著時間走
