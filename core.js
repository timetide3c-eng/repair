// core.js：後台各頁共用的工具、資料狀態、動作和小元件。
import { html, render, useState, useEffect, useMemo, useRef } from './lib-ui.js?v=41';
import { SHOP_NAME, SHORT, BRANDS, GUESS, ISSUES, MODELS, FIREBASE, OWNED, RENT, SELL_WORDS, TENANT, keyOf, pageUrl, shopKey, shopPage } from './config.js?v=41';
import { sees } from './pass.js?v=41';
import { firstOf, okLogo } from './shop.js?v=41';
import { finder, norm } from './find.js?v=41';
export { html, render, finder, norm, useState, useEffect, useMemo, useRef, SHOP_NAME, SHORT, BRANDS, GUESS, ISSUES, MODELS, FIREBASE, OWNED, RENT, SELL_WORDS, TENANT, keyOf, pageUrl, shopKey, shopPage };

export const DEMO = new URLSearchParams(location.search).has('demo') || !!window.SHIJI_DEMO;
export const READY = DEMO || !!FIREBASE.projectId;
export const HOME_URL = new URL('./', location.href.split(/[?#]/)[0]).href, ROOT_URL = new URL('./', import.meta.url).href; // ROOT_URL：程式放的地方。有自己資料夾的店，兩個不一樣
// 給客人的完整網址。租用的店會帶著是哪一家
export const siteUrl = (file = '', q = '') => HOME_URL + pageUrl(file, q).replace(/^\.\//, '');
// 印在標籤上的方塊碼：開的是首頁。店裡的裝置會直接跳到後台那一筆，客人掃到只會看到首頁。租用的店也用最短的網址（打開會自己轉過去）。
// 字越少、大寫越多，方塊碼的格子就越少，同樣大小的標籤每一格可以印大一點，標籤機才不會糊成一團。網域大小寫都通，後面的不行
export const tagUrl = (kind, id) => `${HOME_URL}${pageUrl('', DEMO ? 'demo' : '').replace(/^[^?]*/, '')}#${/^[A-Za-z0-9]{20}$/.test(id) ? kind + id : `/${kind}/${id}`}`.replace(/^https?:\/\/[^/]+/, (host) => host.toUpperCase());

// ═════════ 小工具 ═════════

export const digits = (s) => String(s ?? '').normalize('NFKC').replace(/\D/g, '');
export const cleanPhone = (s) => { const d = digits(s); return (d.length >= 11 ? d.replace(/^(00)?8860?/, '0') : d).slice(0, 10); };
export const showPhone = (p) => (/^09\d{8}$/.test(p || '') ? `${p.slice(0, 4)}-${p.slice(4, 7)}-${p.slice(7)}` : p || '');
// 手機要 09 開頭共 10 碼，市話要有區碼
export const okPhone = (p) => /^(09\d{8}|0[1-8]\d{7,8})$/.test(p || '');
export const tail = (p) => (p ? p.slice(-3) : '');
export const money = (n) => (n < 0 ? '-$' : '$') + Math.abs(Math.round(Number(n) || 0)).toLocaleString('en-US');
export const toNum = (s) => { const d = amt(s, 9).split('.')[0]; return d === '' ? null : Number(d); };
// 打金額用的：只留數字和小數點，貼上「$1,200.00」也對。小數算錢的時候不算（toNum）
export const amt = (s, max = 8) => { const [a, ...b] = String(s ?? '').normalize('NFKC').replace(/。/g, '.').replace(/[a-z]\./gi, '').replace(/[^\d.]/g, '').split('.'); return a.slice(0, max) + (b.length ? '.' + b.join('').slice(0, 2) : ''); };
export const pad = (n) => String(n).padStart(2, '0');
// 日期一律用台灣時間算。人在日本、手機時區不一樣，帳和報表也不會跑掉，兩台裝置算出來的才會一樣
const TW = 8 * 36e5;
export const wall = (t) => new Date(typeof t === 'string' ? Date.parse(t + 'T00:00:00Z') : +t + TW); // 拿來看年月日時，要用 getUTC…
export const tw = (y, m, d = 1) => Date.UTC(y, m, d) - TW;
export const dayAt = (date, hour = 0) => Date.parse(date + 'T00:00:00Z') - TW + hour * 36e5; // '2026-12-24' 那天幾點
// 現在幾點。這台的時間不準的話，差多少（S.off）開啟時會跟伺服器對好，記帳都照正確的時間
export const nowT = () => Date.now() - S.off;
export const ymd = (t = nowT()) => { const d = wall(t); return isNaN(d) ? '' : d.toISOString().slice(0, 10); };
export const notLater = (date) => (!date || date > ymd() ? ymd() : date); // 日期欄位不收未來的，不然錢櫃會卡到那一天
// 日期欄位。用鍵盤打年份，中間會先變成 0002、0020 年，那些先不理；沒打完就離開，變回原本的
// save：一改就存的那種，清空當作沒改。沒有 save 的（還沒存的表單），清空就是今天
export const DateIn = ({ value, onPick, save: now }) => { const [text, setText] = useState(null), take = (e) => { const v = e.target.value; setText(v); if (v >= '2000') onPick(notLater(v)); }; return html`<input type="date" max=${ymd()} value=${text ?? value} ...${now ? { onChange: take } : { onInput: take }} onBlur=${(e) => { setText(null); if (!e.target.value && !now) onPick(ymd()); else if (e.target.value !== value) e.target.value = value; }} />`; };
export const showDate = (t) => {
  if (!t) return '';
  const d = wall(t), y = d.getUTCFullYear();
  return (y === wall(nowT()).getUTCFullYear() ? '' : y + '/') + `${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
};
export const showTime = (t) => { const d = wall(t); return `${showDate(t)} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };
export const midnight = (t) => (typeof t === 'string' ? dayAt(t) : Math.floor((+t + TW) / 864e5) * 864e5 - TW);
export const daysAgo = (t) => Math.max(0, Math.round((midnight(nowT()) - midnight(t)) / 864e5));
export const ago = (t) => { const d = daysAgo(t || nowT()); return d === 0 ? '今天' : `${d} 天`; };
// 客人常常在現場等，今天的單寫等了多久
export const waited = (t) => { const m = Math.floor((nowT() - (t || nowT())) / 6e4); return daysAgo(t || nowT()) > 0 ? ago(t) : m < 1 ? '剛剛' : m < 60 ? `${m} 分` : `${Math.floor(m / 60)} 小時`; };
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
// 料件是修手機用的，配件是拿來賣的。存在同一份，照分類分成兩頁
export const isAcc = (p) => p?.cat === '配件';
export const partPath = (p) => `${isAcc(p) ? 'a' : 'p'}/${p.id}`;
// 名稱看得出來是賣的東西。長得像、其實是修手機用的（後殼、耳機孔、螢幕支架、充電排線）不算
const GOODS = /保護貼|玻璃貼|滿版|鏡頭貼|[亮霧]面貼|防窺|藍光貼|鋼化|水凝膜|保護膜|包膜|鏡頭圈|手機殼|保護[殼套]|[明摔軟硬吸膠]殼|空壓殼|手機套|皮套|掛繩|充電線|傳輸線|快充線|數據線|編織線|充電頭|豆腐頭|快充頭|[旅車]充|充電[器盤]|轉接[頭線]|耳機|耳塞|藍[牙芽]喇叭|行動電源|支架|指環扣|記憶卡|隨身碟|讀卡機|觸控筆|自拍/;
const INSIDE = /排線|總成|中框|(^|[^手])機殼|[後背中外底前]殼|耳機[孔插座]|(螢幕|液晶|鏡頭|電池|主板|喇叭|充電孔|尾插)支架|卡[座槽托]/;
export const guessCat = (name) => {
  if (GOODS.test(name) && !INSIDE.test(name)) return '配件';
  const rules = [
    [/^膠|膠(\(|（|$)|(電池|防水|液晶|背|框)膠/, '耗材'], [/側鍵|按鍵|開機鍵|音量鍵|home鍵|開機排/i, '按鍵'], [/螢幕|總成|面板|oled|lcd|tft|incell|高刷|液晶/i, '螢幕'], [/電池/, '電池'], [/尾插|充電|type-?c/i, '充電孔'],
    [/鏡頭/, '鏡頭'], [/背蓋|後蓋|背板|後玻璃|[後背]殼/, '背蓋'], [/聽筒|喇叭|麥克風|揚聲/, '聲音'], [/排線/, '排線'], [/膠|螺絲|膜|工具|清潔/, '耗材']];
  return (rules.find(([re]) => re.test(name)) || [0, '其他'])[1];
};
export const KINDS = ['二手', '全新', '福利品', '零件機'];
export const STORAGE = ['64GB', '128GB', '256GB', '512GB', '1TB', '2TB'];
export const MOVE = { first: '建檔', in: '進貨', come: '別家店調來', out: '調去別家店', use: '維修用掉', sale: '賣出', back: '退回庫存', ng: '標 NG', swap: '廠商換新', count: '盤點修正', void: '作廢' };

// ═════════ 資料與動作 ═════════

export const S = {
  step: '', me: null, role: '', door: {}, tickets: null, parts: null, phones: null, customers: null,
  vendors: null, purchases: null, returns: null, moves: null, sales: null, drawer: null, closes: null, cash: null, expenses: [],
  intakes: [], sells: [], orders: [], staff: [], // 客人剛送出、還沒處理的：維修單、回收同意書、商城預訂
  shop: {}, paper: null, toast: null, ask: null, dirty: null, waiting: 0, stuck: false, error: '', off: 0, slow: 0, cold: false,
  route: readRoute(), ui: document.documentElement.dataset.ui || 'slip', byCustomer: new Map(), byPart: new Map(), byVendor: new Map(),
  whole: {}, // 連刪掉的都在裡面
  lease: null, // 租用的店：租到哪一天
  all: {}, store: '', // 有分店的時候：S.tickets 這些只有現在這家店的，S.all 是每一家的。store 是現在在哪一家，'*' 是全部一起看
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
export const push = (...x) => ({ $push: x }); // 往清單後面加，不動原本的
export const myName = () => S.me?.name || '店員';
// 這個人能不能：cost 看成本和進貨、report 看報表、stock 改庫存、void 作廢和刪除。畫面照這個決定要不要顯示，真正擋的是資料庫規則
export const can = (p) => sees(S.me, p);
export const canStock = () => can('stock') || can('cost');

export let toastTimer;
export function toast(text, more = {}) {
  clearTimeout(toastTimer);
  set({ toast: { text, ...more } });
  toastTimer = setTimeout(() => set({ toast: null }), more.undo ? 7000 : more.bad || more.go ? 8000 : 2600);
}

export async function copy(text, msg) {
  try { await navigator.clipboard.writeText(text); } catch {
    const a = document.createElement('textarea'); a.value = text; document.body.append(a); a.select(); document.execCommand('copy'); a.remove();
  }
  toast(msg);
}

// 送出修改。畫面會先更新，資料在背景上傳；沒網路時 Firebase 會等連上再傳。
export let stuckTimer;
export const hooks = { saved: () => {}, store: () => {} };
// 租約到期超過 7 天，或拾機停用了：只能看、能匯出。真正擋的是資料庫規則（firestore-rent.rules），這裡是先講清楚
export const LATE = 7;
export const KEEP = 60;
export const locked = () => !!S.lease && (S.lease.off || S.lease.shut || nowT() > S.lease.until + LATE * 864e5);
const DOOR = new Set(['keys', 'knocks', 'guests', 'buyers', 'gates', 'devices', 'secrets', 'proofs', 'tries', 'sessions', 'staff']); // 誰能進門：到期以後還是可以改
// more：訊息旁邊再放一個按鈕，{ go: 去哪一頁, word: 按鈕上的字 }
export function save(ops, msg, undo, more) {
  if (locked() && !ops.every((o) => DOOR.has(o.path[0]))) return toast('租約到期了，現在只能看，不能改', { bad: true });
  set({ waiting: S.waiting + 1 });
  clearTimeout(stuckTimer);
  stuckTimer = setTimeout(() => S.waiting > 0 && set({ stuck: true }), 4000);
  backend.commit(ops).catch((e) => {
    console.error(e);
    toast(e.code === 'permission-denied' ? `沒存進去：別台剛剛先改過了${S.role === 'owner' ? '，看一下現在的樣子再改一次' : '，或是你的帳號沒有這個權限'}` : e.code === 'resource-exhausted' ? '沒存進去：今天的免費額度用完了，下午 4 點左右會恢復' : `沒存進去：${e.message || e.code}`, { bad: true });
  }).finally(() => { const waiting = S.waiting - 1; set({ waiting, stuck: waiting > 0 && S.stuck }); });
  hooks.saved();
  if (msg) toast(msg, { ...(undo && { undo: () => { save(undo()); toast('已復原'); } }), ...more });
}

// 換人或登出：先等還在上傳的存完。all：這台裝置也一起登出，客戶資料清掉
export async function quit(all) {
  // 同一台開著兩個分頁的話，另一個分頁還沒送完的也要等
  const count = async () => Math.max(S.waiting, await backend.unsent().catch(() => 0));
  let n = await count();
  for (const end = Date.now() + 5e3; n && Date.now() < end; n = await count()) await new Promise((ok) => setTimeout(ok, 200));
  if (n && !(await ask({ title: `還有 ${n} 筆修改沒上傳`, body: '現在離開，這些修改會不見。先連上網路等它存完比較好。', ok: '還是要離開', red: true }))) return;
  set({ step: '' });
  await backend.leave(all);
}

// still：按確定的那一刻再看一次。問的時候別台可能已經先處理完了，不能再做第二次
export const ask = ({ still, ...opts }) => new Promise((ok) => set({ ask: { ...opts, done: (v) => { set({ ask: null }); if (v && still && !still()) { toast('別台剛剛先改過了，看一下現在的樣子再決定', { bad: true }); v = null; } ok(v); } } }));

// ═════════ 分店 ═════════
// 只有一家店的時候，下面這些都等於沒有。店的名單在 config/shop 的 stores。
// 第一家（總店）的編號是空的：以前的資料沒有寫是哪一家，就是總店的。客戶、廠商、員工每家店共用，其他的分開
export const ALL = '*';
const SPLIT = new Set(['tickets', 'parts', 'phones', 'purchases', 'returns', 'moves', 'sales', 'drawer', 'closes', 'expenses', 'cash', 'intakes', 'sells', 'orders']);
export const stores = () => (S.shop.stores?.length > 1 ? S.shop.stores : []);
export const multi = () => stores().length > 0;
export const storeOf = (id) => stores().find((x) => x.id === (id || ''));
export const storeName = (id) => storeOf(id)?.name || '';
// 這個人能用哪幾家。沒有特別指定就是全部；關掉的店只有老闆還看得到
export const myStores = () => stores().filter((x) => (S.role === 'owner' || !x.off) && (S.role === 'owner' || !S.me?.stores?.length || S.me.stores.includes(x.id)));
export const splitUp = (col) => multi() && SPLIT.has(col);
// 「全部一起看」也只看得到他能用的那幾家
const some = () => S.role !== 'owner' && (S.me?.stores?.length > 0 || stores().some((x) => x.off));
export const inStore = (x) => !multi() || (S.store === ALL ? !some() || myStores().some((s) => s.id === (x.store || '')) : (x.store || '') === S.store);
// 別家店也有的同一種料件
export const elsewhere = (p) => (multi() ? S.all.parts.filter((x) => (x.store || '') !== (p.store || '') && x.qty > 0 && !storeOf(x.store)?.off && norm(x.name) === norm(p.name)) : []);
export const sameStore = (a, b) => !multi() || (a.store || '') === (b.store || '');
// 轉過店的：某個時間點在哪一家。之前收的、付的錢，還是算在當時那家店的錢櫃
export const storeAt = (x, t) => { let s = x.store || ''; for (const m of [...(x.moved || [])].reverse()) if (t < m.t) s = m.from; else break; return s; };
export const movedTo = (x, to) => ({ store: to, moved: push({ t: nowT(), from: x.store || '', to, by: myName() }) });
// 打開的這一筆，還有它是哪一家店的。新開的單、扣的庫存、退的錢都記在同一家
const PAGES = { t: 'tickets', p: 'parts', a: 'parts', o: 'parts', k: 'sales', i: 'purchases', n: 'returns', h: 'phones' };
export const opened = (r = S.route) => (r.id && r.id !== 'new' && PAGES[r.tab] && (S.all[PAGES[r.tab]] || []).find((x) => x.id === r.id)) || null;
export const hereStore = () => { if (!multi()) return ''; const x = opened(); return x ? x.store || '' : S.store === ALL ? '' : S.store; };
export function setStore(id) { try { localStorage.setItem(keyOf('shiji-store'), id); } catch {} set({ store: id }); hooks.store(); }
// 店名。租用的店用他們自己的；short 是放在「××後台」、匯出檔名前面的
export const brand = () => (TENANT ? S.shop.name || S.lease?.name || '' : SHOP_NAME);
export const short = () => (TENANT ? brand() : SHORT);
// 店名、電話、地址、營業時間。印單子、傳訊息都用那一筆自己的店
export function shopAt(x) {
  const s = storeOf(x ? x.store : S.store), own = s?.id ? s : S.shop;
  return { name: s ? `${brand()} ${s.name}` : brand(), tel: own.tel || S.shop.tel || '', addr: own.addr || '', hours: own.hours || S.shop.hours || '' };
}

export const up = (col, id, data) => ({ op: 'update', path: [col, id], data });
export const put = (col, id, data) => {
  if (SPLIT.has(col)) { const { store = hereStore(), ...rest } = data; data = store ? { ...rest, store } : rest; }
  return { op: 'set', path: [col, id], data };
};
// 進銷存紀錄：每一次庫存變動都寫一行，之後查得到是誰、為了什麼
// 記在料件自己那家店：轉過店的單拿掉料件，是還給原本那家
export const anyPart = (id) => S.byPart.get(id) || (S.whole.parts || []).find((p) => p.id === id); // 刪掉的也算：數量照樣要對，之後才救得回來
export const partMove = (partId, data) => { const p = anyPart(partId); return put('moves', backend.newId(), { partId, name: p?.name || '', ...(p && { store: p.store || '' }), ...data, by: myName(), at: now() }); };
// note：這一步順便記下來的事（改了什麼金額、原本收多少）
export const gone = () => ({ t: nowT(), by: myName() }); // 刪除、作廢時記下是誰、什麼時候
export const logged = (s, note) => push({ s, t: nowT(), by: myName(), ...(note && { note }) });

export const customerOf = (x) => S.byCustomer.get(x.customerId) || { name: x.name || '', phone: x.phone || '' };
export const extraOf = (t) => (t.extraCost || 0) + (t.extraMore || []).reduce((a, x) => a + x.amount, 0); // 外購料、外送工錢，可能分幾次付
export const partsCost = (t) => (t.parts || []).reduce((a, p) => a + (p.cost || 0) * p.qty, 0);
// 一張單的錢：deposit 第一次收的訂金、paid 結案時收的，其他的一筆一筆放在 pays
// （加收的訂金、尾款另一半用轉帳、之後補收、退款），每一筆有自己的時間和收法
// 收過、退過的每一筆。拿掉打錯的不是刪掉那筆，是再補一筆相反的（off），兩台同時改才不會蓋掉對方剛收的；看的時候兩筆都不算
export const paysOf = (t) => { const out = []; for (const p of t.pays || []) { const i = p.off ? out.findIndex((x) => x.t === p.t && x.by === p.by && x.amount === -p.amount) : -1; if (i >= 0) out.splice(i, 1); else out.push(p); } return out; };
export const gotOf = (t) => (t.deposit || 0) + (t.pays || []).reduce((a, p) => a + p.amount, 0);
export const dueOf = (t) => (t.price || 0) - gotOf(t);
export const isCash = (by) => !by || by === 'cash';
export const PAY_NAMES = { cash: '現金', bank: '轉帳', card: '刷卡', app: '行動支付' };
export const payName = (by) => PAY_NAMES[by] || '現金';
// 出保固的單照原本那張的到期日（until），不重新算
export const warrantyEnd = (t) => t.until || ((t.closedAt || t.soldAt) && t.warrantyDays ? midnight(t.closedAt || t.soldAt) + t.warrantyDays * 864e5 : 0);
// 出保固的單連著原單（redo）。後來發現是人為的、改成收費，off 會寫原因
export const isCare = (t) => !!t.redo && !t.redo.off;
export const isFree = (t) => isCare(t) && !t.price && !gotOf(t);
export const daysLeft = (end) => Math.round((end - midnight(nowT())) / 864e5);
export function warrantyText(x) {
  const end = warrantyEnd(x);
  if (!end) return '';
  const left = daysLeft(end);
  return left >= 0 ? `保固到 ${showDate(end)}（剩 ${left} 天）` : `保固已在 ${showDate(end)} 到期`;
}

export function nextNo(store = hereStore()) {
  const head = (storeOf(store)?.code || '') + ymd().slice(2).replace(/-/g, ''); // 分店的單號前面多一個字母，兩家店同時開單才不會同號
  const used = (S.whole.tickets || S.tickets).filter((t) => (t.no || '').startsWith(head)).map((t) => +t.no.split('-')[1] || 0);
  return `${head}-${pad(Math.max(0, ...used) + 1)}`;
}

// 維修單換狀態
export function moveOp(t, to, { note, at = nowT(), ...extra } = {}) {
  const data = { status: to, log: logged(to, note), ...extra };
  if (to === 'ready') data.readyAt = at;
  if (t.told && !['closed', 'returned'].includes(to)) data.told = null; // 上次通知的不算了
  if (to === 'closed' || to === 'returned') { data.closedAt = at; data.passcode = ''; } else if (t.closedAt) {
    // 重開不會動到收過的錢：結案時收的（或退的）搬到 pays，還是算在那一天，再結案只收差額
    const paid = t.paid ?? dueOf(t);
    Object.assign(data, { closedAt: null, paid: null, owe: null, ...(paid && { pays: push({ kind: paid < 0 ? 'deposit' : 'tail', amount: paid, by: t.payBy || 'cash', t: t.closedAt }) }) });
    if (t.status === 'returned' && t.was) Object.assign(data, t.was);
  }
  return up('tickets', t.id, data);
}

// 用料：維修單記一筆、庫存扣一個、料件紀錄寫一行，三件事同時成立
// 一次用料加一行，拿掉也是補一行負的，兩台同時改才不會蓋掉對方的；同一種料畫面上合在一起看
export const partsOf = (t) => [...(t.parts || []).reduce((m, p) => m.set(p.id, m.has(p.id) ? { ...m.get(p.id), qty: m.get(p.id).qty + p.qty } : { ...p }), new Map()).values()].filter((p) => p.qty > 0);
const partLine = (p, qty) => ({ id: p.id, name: p.name, cost: p.cost ?? null, qty, k: backend.newId().slice(0, 6) });
// 連點兩下只算一次：第一下做完那一行就不見了，下面那行會跳上來，第二下會按到別行
let tapped = 0, page = '';
export const single = (f) => () => { const t = Date.now(); if (t - tapped > 700 || page !== location.hash) { tapped = t; page = location.hash; f(); } };
export const lessPart = (t, p, n) => up('tickets', t.id, { parts: push(partLine(p, -n)) });
// listed：單子上本來就寫了，只扣庫存（倒回備份時拿掉的單又救回來）
export function takePartOps(t, part, qty, listed) {
  return [...(listed ? [] : [up('tickets', t.id, { parts: push(partLine(part, qty)) })]), up('parts', part.id, { qty: inc(-qty) }), partMove(part.id, { kind: 'use', delta: -qty, ticketId: t.id, ticketNo: t.no })];
}
export function returnPartOps(t, items) {
  if (!items.length) return [];
  const ops = [up('tickets', t.id, { parts: push(...items.map((p) => partLine(p, -p.qty))) })];
  for (const p of items) if (anyPart(p.id)) ops.push(up('parts', p.id, { qty: inc(p.qty) }), partMove(p.id, { kind: 'back', delta: p.qty, ticketId: t.id, ticketNo: t.no }));
  return ops;
}

// 廠商：名字一樣或包含就當成同一家；沒有就自動建檔
// 這個 NG 是哪一次進的貨。標的時候就知道的記在 bought，不然看標 NG 以前最近一次進這個料的單
export const buyOf = (r) => (r.bought ? { date: r.bought.at, no: r.bought.no } : S.purchases.filter((x) => !x.voided && (!r.createdAt || x.date <= ymd(r.createdAt)) && x.items.some((y) => y.partId === r.partId)).sort((a, b) => b.at - a.at)[0]);
export const vendorName = (x) => S.byVendor.get(x.vendorId)?.name || x.vendor || '';
export function findVendor(name) {
  const k = norm(name);
  if (!k) return null;
  // 「大聯電子」和「大聯電子零件行」是同一家；「阿華」和「阿華田手機批發」不是
  const near = (a, b) => { const [s, l] = a.length < b.length ? [a, b] : [b, a]; return l.includes(s) && (s.length >= 4 || s.length / l.length >= 0.6); };
  return S.vendors.find((v) => norm(v.name) === k) || (k.length >= 2 && S.vendors.find((v) => near(norm(v.name), k))) || null;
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
// 每家廠商寫的順序不一樣：「【軟OLED】Iphone15PRO-120Hz高刷-TT副廠」就是「【120Hz高刷】iPhone 15 Pro 總成(軟OLED)(TT副廠)」。
// 看是不是同一支 iPhone 的螢幕、電池、充電孔，等級、副廠原廠、顏色兩邊都有寫的時候要一樣
const traits = (name) => {
  const t = norm(name), m = /(?:iphone|ip)(\d{1,2})(promax|pm(?![a-z])|pro|plus|mini|max|air|e(?![a-z]))?/.exec(t), cat = guessCat(name);
  return m && ['螢幕', '電池', '充電孔'].includes(cat) && { what: `${m[1]}${(m[2] || '').replace('pm', 'promax')}${cat}`, panel: /tft|incell|lcd/.test(t) ? 'lcd' : /軟oled/.test(t) ? 'soft' : /硬oled/.test(t) ? 'hard' : '', made: /副[廠認]|tt/.test(t) ? 'copy' : /原廠|原裝|拆機|官方|正品|診斷/.test(t) ? 'real' : '', color: (t.replace(/白盒/g, '').match(/[黑白藍金銀紫綠紅粉灰]/g) || []).join('') };
};
const clash = (a, b) => ['panel', 'made', 'color'].some((k) => a[k] && b[k] && a[k] !== b[k]);
const codes = (t) => (String(t).toLowerCase().match(/pro|max|plus|mini|ultra|[a-z]*\d+[a-z]*/g) || []).sort().join();
// 單子上的品名對到庫存裡哪一個。sure：確定同一個；否則只是「看起來像」，要人點過才算
// but：不要找到這一個（問「還有沒有另一個一樣的」的時候用）
export function matchPart(name, but) {
  const k = norm(name), list = but ? S.parts.filter((p) => p.id !== but) : S.parts;
  const same = list.find((p) => norm(p.name) === k) || list.find((p) => p.alias?.includes(k)); // 名字一樣的優先
  if (same) return { part: same, sure: true };
  const mine = traits(name);
  let best = null, top = 0;
  for (const p of list) {
    const its = mine && traits(p.name), v = likeness(p.name, name);
    // 認得出來的照上面那樣比，字像不像只拿來挑；認不出來的才看字
    const n = mine && its ? (mine.what === its.what && !clash(mine, its) ? 1 + v : 0) : v > 0.7 && codes(p.name) === codes(name) ? v : 0;
    if (n > top) { top = n; best = p; }
  }
  return best && { part: best, sure: false };
}

// 找客戶：電話一樣就是同一個人
export const findByPhone = (phone) => (phone ? (S.customers || []).find((c) => c.phone === phone) : null);
// 這位客人不用這支電話了（換電話、合併、刪客人）：紀錄和密碼一起拿掉。還有另一份資料用同一支，就把帳號交給那一份，紀錄重新整理
// 在商城自己設密碼訂的（self）：帳號清掉以後誰都能用這支電話再開一個，記號不拿掉的話，他會看到前一個人訂的
export const unself = (phone) => (S.all.orders || []).filter((o) => o.phone === phone && o.self).map((o) => up('orders', o.id, { self: { $del: true } }));
// 預訂處理完了：在商城自己設的帳號也一起拿掉（還有別筆就先留著），電話才不會一直留在資料庫
export const orderDone = (id) => { const o = (S.all.orders || []).find((x) => x.id === id), more = o?.self && S.all.orders.some((x) => x.id !== id && x.self && x.phone === o.phone); return [{ op: 'delete', path: ['orders', id] }, ...(o?.self && !more ? ['buyers', 'knocks'].map((t) => ({ op: 'delete', path: [t, o.phone] })) : [])]; };
// 他忘記自己在商城設的密碼，或電話被別人先拿去設了：清掉就能再設
export const freshBuyer = (phone) => [...['buyers', 'knocks'].map((t) => ({ op: 'delete', path: [t, phone] })), ...unself(phone)];
export function dropPhone(phone, but) {
  if (!okPhone(phone)) return [];
  const left = S.customers.filter((x) => x.id !== but && x.phone === phone), me = S.customers.find((x) => x.id === but);
  if (!left.length) return [...['cards', 'keys', 'knocks', 'buyers'].map((col) => ({ op: 'delete', path: [col, phone] })), ...unself(phone)];
  return left.some((x) => x.code || x.set) || !(me?.code || me?.set) ? [] : [up('customers', left[0].id, { code: me.code || '', codeAt: me.codeAt || null, set: !!me.set, cardSig: '' })];
}
// 帳號重來：下次印單子、傳訊息的時候會有新的查詢碼
export const NO_LOGIN = { code: '', codeAt: null, set: false, cardSig: '' };
export function customerOps(f) {
  const old = f.customerId ? S.byCustomer.get(f.customerId) : findByPhone(f.phone);
  if (old) {
    const patch = {};
    if (f.name && f.name !== old.name) patch.name = f.name;
    if (f.line && f.line !== old.line) patch.line = f.line;
    if (f.phone && f.phone !== old.phone) Object.assign(patch, { phone: f.phone, ...NO_LOGIN });
    return { id: old.id, ops: [...(patch.phone ? dropPhone(old.phone, old.id) : []), ...(Object.keys(patch).length ? [up('customers', old.id, patch)] : [])] };
  }
  const id = backend.newId(); // 編號不能用電話：客人要求刪除資料時，編號是留著的
  return { id, ops: [put('customers', id, { name: f.name || '', phone: f.phone || '', line: f.line || '', note: '', createdAt: now() })] };
}

// 客人填的單沒有「聯絡電話」這一欄（資料庫只收固定的幾欄），放在說明的第一行，收件時再拆出來
export const splitContact = (desc) => { const m = /^聯絡電話 (0\d{8,9})(?:\n|$)/.exec(desc || ''); return m ? { contact: m[1], desc: desc.slice(m[0].length) } : { contact: '', desc: desc || '' }; };
// 手機還在店裡的時候打哪一支。沒有另外留，或手機已經拿回去了，就是空的，打本人的
export const reach = (t) => (OPEN.includes(t.status) && t.contact && t.contact !== customerOf(t).phone ? t.contact : '');

export function searchTickets(kw, from = S.tickets) {
  const k = norm(kw), num = /^\d+$/.test(k), hit = finder(kw);
  const out = [];
  for (const t of from) {
    const c = customerOf(t), ph = c.phone || '';
    let s = 0;
    if (num && ph.endsWith(k)) s = 100;
    else if (num && k.length >= 3 && (t.contact || '').endsWith(k)) s = 70;
    else if (num && ph.includes(k)) s = 60;
    if (!s && (norm(t.no).includes(k) || norm(t.imei).includes(k))) s = 50;
    if (!s && hit?.(c.name, ph, t.no, t.brand, t.model, (t.issues || []).join(), t.desc, t.note, isCare(t) && '出保固')) s = 40;
    if (s) out.push([s + (OPEN.includes(t.status) ? 5 : 0), t]);
  }
  return out.sort((a, b) => b[0] - a[0] || b[1].createdAt - a[1].createdAt).map((x) => x[1]);
}

// ═════════ 網址（手機的返回鍵才會正常） ═════════

export function readRoute() {
  const [path, qs = ''] = (location.hash.replace(/^#\/?/, '') || 't').split('?');
  const [tab, id] = path.split('/');
  return { tab: /^[tpaoknivlhmcrsd]$/.test(tab) ? tab : 't', id: id || '', q: new URLSearchParams(qs) };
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
// 金額和數量：點進去整個選起來，直接打就會換掉。不然 990 的欄位打 800 會變成 998000。再點一次才是移游標
const SUMS = 'input[inputmode="numeric"]:not([type="tel"]):not([aria-label="IMEI"])';
let justIn = null;
const whole = (el) => { try { el.setSelectionRange(0, el.value.length); } catch {} };
addEventListener('focusin', (e) => { justIn = e.target.matches?.(SUMS) ? e.target : null; if (justIn?.value) whole(justIn); });
addEventListener('click', (e) => { if (justIn && e.target === justIn) whole(justIn); justIn = null; }, true);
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
  m: html`<path d="M4 9.6 5.6 4h12.8L20 9.6V20H4z"/><path d="M4 9.6a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0M9.7 20v-4.8h4.6V20"/>`,
  c: html`<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c.8-4 3.7-6 7.5-6s6.7 2 7.5 6"/>`,
  d: html`<path d="M3.5 11h17v8.5h-17z"/><path d="M6.5 11V5h11v6M10 15.2h4"/>`,
  r: html`<path d="M4 4v16h16"/><path d="M8 16v-4M12.5 16V8M17 16v-6"/>`,
  s: html`<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>`,
};
export const Icon = ({ of }) => html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${ICON[of]}</svg>`;

// LOGO。拾機自己的是檔案；租用的店用他們放上去的圖，沒放就用店名第一個字
export function Logo({ home, big, full, alt = '' }) {
  if (!TENANT) return html`<img class=${home ? 'home' : ''} src=${full ? 'logo-full.png' : big ? 'logo.svg' : 'logo-small.svg'} alt=${alt && SHORT} />`;
  const pic = okLogo(S.shop.logo), name = brand();
  return pic ? html`<img class=${cx('plate', home && 'home')} src=${pic} alt=${alt && name} />` : name && html`<span class=${cx('plate one', home && 'home')} aria-hidden="true">${firstOf(name)}</span>`;
}

export function Nav({ tab }) {
  const items = [['t', '維修單'], ['p', '庫存'], ['h', '手機'], ['m', '商城'], ['c', '客戶'], can('report') ? ['r', '報表'] : ['d', '交班'], ['s', '設定']];
  const here = 'paoknivl'.includes(tab) ? 'p' : tab === 'd' && can('report') ? 'r' : tab, fresh = { t: S.intakes.length, h: S.sells.length, m: S.orders.filter((x) => x.status !== 'kept').length };
  return html`<nav class="nav" aria-label="主選單">
    <${Logo} home alt="1" />
    ${items.map(([k, name]) => html`<a key=${k} href=${'#/' + k} class=${k === 's' ? 'last' : ''} aria-current=${here === k ? 'page' : null}>
      <${Icon} of=${k} />${name}${fresh[k] > 0 && html`<span class="dot" aria-label=${`${fresh[k]} 件待確認`}>${fresh[k]}</span>`}</a>`)}
    <button class="now" onClick=${() => quit()}><b>${myName()}</b>換人</button>
  </nav>`;
}

// NG 走到哪一步：待退 wait、已送廠商 sent、處理完的 swap refund scrap。送出去只多記 sentAt，status 還是 wait，資料庫規則照舊
export const ngStage = (r) => (r.status === 'wait' && r.sentAt ? 'sent' : r.status);
export const countOf = (list) => list.reduce((n, r) => n + r.qty, 0);
// ── 用量、要放幾個、要叫幾個 ──
// 近 7 天、30 天用掉幾個：修手機用的加上賣掉的。退回、作廢、在單子上標 NG 的，從那一張單扣掉。rate：平均一天用幾個
// 用月平均算，突然一個禮拜用很多才不會跟著囤一堆。紀錄還不到 30 天的，照有紀錄的天數算（至少當 14 天）：剛開店、剛開始賣的新東西才不會算太少
export function usageOf(moves, t = nowT()) {
  const today = midnight(t), out = new Map(), jobs = new Map(), first = new Map(), worn = new Set((S.whole.returns || []).filter((r) => r.worn).map((r) => r.id));
  for (const m of moves) {
    const day = midnight(m.at || t), ago = Math.round((today - day) / 864e5), job = m.ticketId || m.saleId;
    if (!(first.get(m.partId) <= day)) first.set(m.partId, day);
    const n = ['use', 'sale', 'back', 'void'].includes(m.kind) ? m.delta : m.kind === 'ng' && !m.delta && !worn.has(m.returnId) ? m.qty || 0 : 0;
    if (ago >= 30 || !job || !n) continue;
    const u = jobs.get(m.partId + job) || { id: m.partId, d7: 0, d30: 0 };
    u.d30 -= n; if (ago < 7) u.d7 -= n;
    jobs.set(m.partId + job, u);
  }
  // 一張單一張單分開算，不到 0 的當 0：今天退回以前用的，才不會扣到別張單
  for (const x of jobs.values()) { const u = out.get(x.id) || { d7: 0, d30: 0 }, d7 = Math.max(0, x.d7); u.d7 += d7; u.d30 += Math.max(d7, x.d30); out.set(x.id, u); }
  for (const [id, u] of out) u.rate = u.d30 / Math.min(30, Math.max(14, Math.round((today - Math.min(first.get(id), midnight(S.byPart.get(id)?.createdAt || t))) / 864e5) + 1));
  return out;
}
const NONE = { d7: 0, d30: 0, rate: 0 };
let tally = { by: [] }; // 每一頁上面的數字都要用，資料沒變就不要重算
export function usage(p) {
  const by = [S.moves, S.whole.returns, S.byPart, midnight(nowT())];
  if (by.some((x, i) => x !== tally.by[i])) tally = { by, all: usageOf(S.moves || []) };
  return tally.all.get(p.id) || NONE;
}
// 建議放幾個：一個禮拜的量。廠商禮拜一到五都能叫，撐得過週末就夠，不用囤一個月。以前填過「剩幾個提醒」的，至少放到不會響
export const weekOf = (p) => usage(p).rate * 7;
export const adviseOf = (p) => Math.max(Math.ceil(weekOf(p) - 1e-6), p.min > 0 ? p.min + 1 : 0);
export const goalOf = (p) => p.keep ?? adviseOf(p); // keep：自己填的要放幾個。0 是不用囤，沒填就照建議
export const onWay = (p) => p.ordered?.qty || 0; // ordered：叫了還沒到的 { qty, at, by }。進貨的時候自己扣掉
export const lackOf = (p) => Math.max(0, goalOf(p) - Math.max(0, p.qty) - onWay(p));

// 庫存底下的分頁
export function StockTabs({ on }) {
  const wait = countOf((S.returns || []).filter((r) => ngStage(r) === 'wait')), lack = (S.parts || []).filter(lackOf).length;
  const ref = useRef();
  useEffect(() => { const el = ref.current?.querySelector('[aria-current]'); if (el) ref.current.scrollLeft = el.offsetLeft - 60; }, [on]);
  return html`<nav class="subs" ref=${ref} aria-label="庫存分頁">${[['p', '料件'], ['a', '配件'], ['o', '建議叫貨', lack], ['k', '銷售'], can('cost') && ['i', '進貨單'], ['n', 'NG 待退', wait], ['v', '廠商'], ['l', '進出紀錄']].filter(Boolean).map(([k, name, n]) => html`<a key=${k} href=${'#/' + k} aria-current=${on === k ? 'page' : null}>${name}${n > 0 && html`<span class="n">${n}</span>`}</a>`)}</nav>`;
}

// 現在看哪一家店。只能用一家的人就只寫店名
const pickStore = async (id) => { const { tab, id: on, q } = S.route; if (on === 'new' && (tab !== 't' || q.toString()) && !(await ask({ title: '換到別家店？', body: '這一頁打到一半的不會留著。', ok: '換店' }))) return set({}); if (on && !'cv'.includes(tab) && (on === 'new' ? q.toString() : id !== ALL)) replace(tab); setStore(id); };
const StoreSwitch = () => { const mine = myStores(); return !multi() ? null : mine.length > 1 ? html`<select class="shopat" aria-label="看哪一家店" value=${S.store} onChange=${(e) => pickStore(e.target.value)}>${mine.map((x) => html`<option key=${x.id} value=${x.id}>${x.name}${x.off ? '（已關店）' : ''}</option>`)}<option value=${ALL}>全部一起看</option></select>` : html`<p class="shopat">${storeName(S.store)}</p>`; };
// 全部一起看的時候，每一筆寫是哪一家店的
export const tagOf = (x) => (S.store === ALL && multi() ? storeName(x.store) : '');

// 換分頁就從頭看，不要停在剛剛捲到的地方
const toTop = (el) => { const box = el.closest('.list'); if (box) box.scrollTop = 0; scrollTo(0, 0); };
export function Head({ title, action, kw, setKw, hint, tabs, tab, setTab, sub, scan }) {
  return html`<div class="head">
    <${StoreSwitch} /><div class="head-top"><h1>${title}</h1>${action}</div>${sub && html`<${StockTabs} on=${sub} />`}
    ${setKw && html`<div class=${cx('find', scan && 'withscan')}><input type="search" enterkeyhint="search" autocomplete="off" aria-label=${'搜尋' + title} placeholder=${hint} value=${kw} onInput=${(e) => setKw(e.target.value)} />
      ${kw ? html`<button aria-label="清除搜尋" onClick=${() => setKw('')}>✕</button>` : scan}</div>`}
    ${tabs && !kw && html`<div class="tabs">${tabs.filter(Boolean).map(([k, name, count]) => html`<button key=${k} aria-pressed=${tab === k ? 'true' : 'false'} onClick=${(e) => { setTab(k); toTop(e.currentTarget); }}>${name}${count != null && html`<span class="n">${count}</span>`}</button>`)}</div>`}
  </div>`;
}

const dated = (x) => (typeof x === 'string' && /^(\d{4})\/(\d+\/\d+)$/.exec(x)) || [0, '', x]; // 去年以前的日期，年份另外放一行，不然那一格放不下
export const Slip = ({ href, on, tint, stub, zh, sub, title, right, children }) => { const [, y, d] = dated(stub), [, sy, sd] = dated(sub); return html`<a class="slip" data-tint=${tint} href=${href} aria-current=${on ? 'true' : null}>
  <span class="stub"><b class=${zh ? 'zh' : ''}>${d}</b>${y && html`<small>${y}</small>`}${sy && html`<small>${sy}</small>`}${sd && html`<small>${sd}</small>`}</span>
  <span class="in"><span class="l1"><strong>${title}</strong>${right && html`<span class="n">${right}</span>`}</span>${children}</span></a>`; };

export function Pane({ id, empty, children }) {
  const ref = useRef();
  useEffect(() => { if (ref.current) ref.current.scrollTop = 0; }, [id]);
  return id ? html`<section class="pane" ref=${ref}><div class="pane-in">${children}</div></section>` : html`<section class="pane pane-none"><p>${empty}</p></section>`;
}
export const BackBar = ({ to, children }) => html`<div class=${cx('bar', !children && !multi() && 'bare')}><button class="back" onClick=${back}><span aria-hidden="true">‹</span>${to}</button><span class="saved">${children}${multi() && (S.store !== ALL || opened()) && html`<b>${storeName(hereStore())}</b>`}</span></div>`;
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
export const PayBy = ({ value, onPick, out }) => html`<div class="payby"><${Chips} options=${out ? ['cash', 'bank'] : Object.keys(PAY_NAMES)} value=${isCash(value) ? 'cash' : value} onPick=${(v) => v && onPick(v)} names=${payName} /></div>`;

export const Loading = () => html`<p class="boot">讀取資料中…</p>`; // 剛重新整理，客人送來的那幾份還沒到
export function Modal({ title, onClose, children, end, wide }) {
  const ref = useRef(), down = useRef(null);
  useEffect(() => { const d = ref.current; d.showModal(); return () => d.open && d.close(); }, []);
  return html`<dialog ref=${ref} class=${wide ? 'broad' : ''} aria-label=${title} onCancel=${(e) => { e.preventDefault(); onClose(); }}
    onPointerDown=${(e) => { down.current = e.target; }} onClick=${(e) => { if (e.target === ref.current && down.current === ref.current) onClose(); }}>
    <div class="dlg"><header><h2>${title}</h2><button class="x" aria-label="關閉" onClick=${onClose}>✕</button></header><div class="body">${children}</div>${end && html`<div class="end">${end}</div>`}</div></dialog>`;
}

export function AskBox() {
  const a = S.ask;
  const [tick, setTick] = useState(true), [also, setAlso] = useState(false), [by, setBy] = useState('cash');
  useEffect(() => { setTick(a?.tick !== false); setAlso(false); setBy('cash'); }, [a]);
  if (!a) return null;
  return html`<${Modal} title=${a.title} onClose=${() => a.done(null)} end=${html`<button class="btn line" onClick=${() => a.done(a.alt ? { alt: true } : null)}>${a.alt || a.no || '先不要'}</button><button class=${cx('btn', a.red && 'red')} onClick=${() => a.done({ tick, also, by })}>${a.ok}</button>`}>
    ${a.body && html`<p>${a.body}</p>`}
    ${a.pay && html`<div style="padding-top:10px"><${PayBy} out=${a.pay === 'out'} value=${by} onPick=${setBy} /></div>`}
    ${a.check && html`<label style="display:flex;gap:10px;align-items:center;min-height:44px"><input type="checkbox" style="width:20px;height:20px" checked=${tick} onChange=${(e) => setTick(e.target.checked)} />${a.check}</label>`}
    ${a.also && html`<label style="display:flex;gap:10px;align-items:center;min-height:44px"><input type="checkbox" style="width:20px;height:20px" checked=${also} onChange=${(e) => setAlso(e.target.checked)} />${a.also}</label>`}</${Modal}>`;
}

export const ToastBox = () => S.toast && html`<div class=${cx('toast', S.toast.bad && 'bad')} role="status"><span>${S.toast.text}</span>${S.toast.undo && html`<button onClick=${S.toast.undo}>復原</button>`}${S.toast.go && html`<button onClick=${() => { const to = S.toast.go; set({ toast: null }); go(to); }}>${S.toast.word || '看'}</button>`}</div>`;

export const NumberDialog = ({ title, ok, label, start = '', extra, onDone, onClose, unit }) => {
  const [v, setV] = useState(String(start ?? ''));
  const n = toNum(v);
  const done = () => n != null && onDone(n);
  return html`<${Modal} title=${title} onClose=${onClose} end=${html`<button class="btn full" disabled=${n == null} onClick=${done}>${ok}</button>`}>
    <label><p style="margin-bottom:8px">${label}</p><input class="big-in" inputmode="numeric" autofocus value=${v} onInput=${(e) => setV(amt(e.target.value))} onKeyDown=${(e) => e.key === 'Enter' && done()} aria-label=${label} /></label>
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
  const past = picked ? (S.all.tickets || S.tickets).filter((t) => t.customerId === picked.id).length : 0;
  return html`<div>
    <${Row} label="電話" hint=${picked ? `老客戶，修過 ${past} 次` : ph && !okPhone(ph) ? '還沒打完' : ''}>
      <input class="n" type="tel" inputmode="numeric" autocomplete="off" placeholder="打末三碼可以找老客戶" value=${showPhone(ph)} onInput=${(e) => { const phone = cleanPhone(e.target.value); const same = findByPhone(phone); change(same ? { phone, customerId: same.id, name: same.name || f.name, line: same.line || f.line } : { phone, customerId: '' }); }} /></${Row}>
    ${hits.length > 0 && html`<div class="hits">${hits.map((c) => html`<button type="button" key=${c.id} onClick=${() => change({ customerId: c.id, phone: c.phone, name: c.name, line: c.line || '' })}><span>${c.name || '沒留姓名'}</span><small class="n">${showPhone(c.phone)}</small></button>`)}</div>`}
    <${Row} label="姓名" hint=${picked?.name && f.name.trim() && f.name.trim() !== picked.name ? `這支電話原本是「${picked.name}」，存了以前的單也會一起改成新的名字` : ''}><input autocomplete="off" placeholder="怎麼稱呼" maxlength="30" value=${f.name} onInput=${(e) => change({ name: e.target.value })} /></${Row}>
    ${line && html`<${Row} label="LINE"><input autocomplete="off" placeholder="選填" maxlength="40" value=${f.line} onInput=${(e) => change({ line: e.target.value })} /></${Row}>`}
  </div>`;
}

export const ModelInput = ({ brand, ...rest }) => html`<input autocomplete="off" list=${MODELS[brand] ? 'models-' + brand : null} ...${rest} />`;
export const ModelLists = () => Object.entries(MODELS).map(([b, list]) => html`<datalist key=${b} id=${'models-' + b}>${list.map((m) => html`<option key=${m} value=${m} />`)}</datalist>`);

