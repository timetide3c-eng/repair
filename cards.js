// cards.js：客人登入後看得到的那一張紀錄，還有他的帳號。
import { OPEN, S, STATUS, TENANT, backend, device, dueOf, keyOf, multi, myName, now, nowT, okPhone, put, set, siteUrl, storeName, unself, up, warrantyEnd, isCare } from './core.js?v=38';
import { saleName } from './sales.js?v=38';
import { phoneName } from './phones.js?v=38';

// 客人不能直接讀維修單。後台把他自己的部分整理成一份放進 cards/{電話}，成本和店內備註都不會放進去。
// 帳號就是電話。第一次用查詢碼設密碼（keys/{電話}），設好查詢碼就作廢；密碼只有客人自己知道，店家只能重設。
// 在商城自己設密碼的（buyers/{電話}）只能預訂，不算設過，單子上照樣印查詢碼。

export function cardOf(c, rowsOf) {
  const rows = [], at = (x) => (multi() ? { shop: storeName(x.store) } : {}); // 有分店的時候，寫是哪一家
  for (const t of rowsOf.tickets) {
    const open = OPEN.includes(t.status);
    rows.push({ k: 'fix', at: t.createdAt || 0, no: t.no || '', title: device(t), text: [(t.issues || []).join('、') || t.desc || '', isCare(t) && !t.price && '保固維修，不收費'].filter(Boolean).join('，'), st: STATUS[t.status]?.name || '', open, amount: isCare(t) && !t.price ? null : t.price ?? null, due: open && t.price ? dueOf(t) : t.owe || null, until: warrantyEnd(t) || null, ...at(t) });
  }
  for (const x of rowsOf.sales) if (!x.voided) rows.push({ k: 'buy', at: x.createdAt || 0, title: saleName(x), text: '', st: '', open: false, amount: x.total, until: null, ...at(x) });
  for (const h of rowsOf.phones) if (h.status === 'sold') rows.push({ k: 'phone', at: h.soldAt || 0, title: phoneName(h), text: [h.color, h.kind].filter(Boolean).join('，'), st: '', open: false, amount: h.soldPrice ?? null, until: warrantyEnd(h) || null, ...at(h) });
  rows.sort((a, b) => b.at - a.at);
  return { name: c.name || '', phone: c.phone || '', spent: rows.reduce((a, r) => a + (r.open ? 0 : r.amount || 0), 0), rows: rows.slice(0, 300) };
}
const signature = (v) => { let h = 5381; const t = JSON.stringify(v); for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0; return `${t.length}.${h}`; };

// ── 查詢碼 ──
const newCode = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 1e6).padStart(6, '0');
const twinsOf = (phone) => S.customers.filter((x) => x.phone === phone);
const fresh = new Map(), stuck = new Set(); // fresh：剛產生、資料庫還沒回覆的。stuck：這支電話已經有密碼、產生不了的，不要一直試
// 這位客人的查詢碼。還沒有的當場產生一組，馬上就能印、能傳。設好密碼的就不用了
export function codeOf(c) {
  if (!c?.id || !okPhone(c.phone)) return '';
  const all = [c, ...twinsOf(c.phone)], had = all.find((x) => x.code)?.code || fresh.get(c.phone) || '';
  if (all.some((x) => x.set)) return '';
  if (had || stuck.has(c.phone)) return had;
  const code = newCode();
  fresh.set(c.phone, code);
  backend.commit([put('keys', c.phone, { code, hash: '', at: now() }), up('customers', c.id, { code, codeAt: now() })]).then(() => refreshCards(200), (e) => { console.warn('查詢碼', e); stuck.add(c.phone); fresh.delete(c.phone); set({}); }).finally(() => fresh.delete(c.phone)); // 沒存成的不能用，畫面上的要收掉
  return code;
}
// 設過密碼了沒。設過就不會再有查詢碼
export const isSet = (c) => !!c?.id && okPhone(c.phone) && twinsOf(c.phone).some((x) => x.set);
// 點了直接到「設密碼」，電話和查詢碼都填好；設過密碼的就到登入，電話填好。放在 # 後面，不會送到任何伺服器
export const linkOf = (c) => { if (!c?.id || !okPhone(c.phone)) return ''; const code = codeOf(c); return `${siteUrl('my.html')}#${c.phone}${code && `-${code}`}`; };
// 印成方塊碼的用短一點的：不寫 .html，電話和查詢碼連在一起全是數字。格子少，每一格印得大，標籤機才不會糊。市話 9 碼的照原本的
export const scanOf = (c) => linkOf(c).replace(/\.html(\?[^#]*)?#(0\d{9})(?:-(\d{6}))?$/, '$1#$2$3');
export const resetOps = (c) => { const code = newCode(); stuck.delete(c.phone); return [put('keys', c.phone, { code, hash: '', at: now(), by: myName() }), { op: 'delete', path: ['knocks', c.phone] }, { op: 'delete', path: ['buyers', c.phone] }, ...unself(c.phone), ...twinsOf(c.phone).map((x) => up('customers', x.id, { code: x.id === c.id ? code : '', codeAt: now(), set: false }))]; };

// 客人登入過沒有，最近一次是什麼時候。重設以前的不算
export const joined = async (c) => { const t = await backend.joined(c.phone); return t && t > (c.codeAt || 0) ? t : null; };
// 設好密碼的客人，單子和連結就不用再帶查詢碼。知道了就記在客戶資料（set），以後不用再問
const looked = new Map();
export async function checkSet(c) {
  const all = c?.id && okPhone(c.phone) ? twinsOf(c.phone) : [], main = all.find((x) => x.code);
  if (!main || all.some((x) => x.set) || nowT() - (looked.get(c.phone) || 0) < 6e4) return;
  looked.set(c.phone, nowT());
  if (await joined(main).catch(() => null)) await markSet(c);
}
export async function markSet(c) {
  const all = twinsOf(c.phone);
  if (!all.some((x) => x.set)) await backend.commit(all.map((x) => up('customers', x.id, { set: true })), true).catch((e) => console.warn('查詢碼', e));
}

// ── 整理紀錄 ──
// 有查詢碼或設過密碼的客人，資料有變動就重新整理一次；內容一樣就不寫。
// 同一份內容這台只寫一次：兩台算出來不一樣的話（版本不同），才不會一直互相蓋掉，把一天的額度用完
let timer = 0, due = 0;
const wrote = new Map();
export function refreshCards(wait = 1500) {
  // 這台自己改的等 1.5 秒就寫，別台看到已經寫了就不用再寫。不能被隨後進來的通知往後延，不然每台會同一秒一起寫
  if (timer && wait > 1500 && due <= Date.now() + wait) return;
  clearTimeout(timer);
  due = Date.now() + wait;
  timer = setTimeout(() => {
    timer = 0;
    if (!S.all.tickets || !S.all.sales || !S.all.phones || !S.customers) return;
    const people = new Map();
    for (const c of S.customers) if (okPhone(c.phone)) people.set(c.phone, [...(people.get(c.phone) || []), c]);
    const group = (list) => list.reduce((m, x) => { if (x.customerId) { if (!m.has(x.customerId)) m.set(x.customerId, []); m.get(x.customerId).push(x); } return m; }, new Map());
    let made;
    const ops = [];
    for (const [phone, list] of people) {
      const main = list.find((c) => c.code || c.set);
      if (!main) continue;
      made ||= { tickets: group(S.all.tickets), sales: group(S.all.sales), phones: group(S.all.phones) };
      const card = cardOf(main, Object.fromEntries(Object.entries(made).map(([k, m]) => [k, list.flatMap((c) => m.get(c.id) || [])]))), sig = signature(card);
      if (sig === main.cardSig || (main.cardSig && wrote.get(phone) === sig)) continue;
      wrote.set(phone, sig);
      ops.push(put('cards', phone, { ...card, updatedAt: now() }), up('customers', main.id, { cardSig: sig }));
    }
    for (let i = 0; i < ops.length; i += 300) backend.commit(ops.slice(i, i + 300), true).catch((e) => console.error('cards', e));
  }, wait);
}

// 第 11 版是用 Google 連結的，留下來的信箱和舊紀錄用不到了，老闆打開時清掉。每台只查一次
export async function sweepOld() {
  const KEY = keyOf('shiji-swept'), done = () => { try { return localStorage.getItem(KEY); } catch { return '1'; } };
  if (TENANT || done()) return; // 租用的店沒有舊版的東西
  const [links, cards] = await Promise.all(['links', 'cards'].map((t) => backend.whole(t))), drop = (t, rows) => rows.map((r) => ({ op: 'delete', path: [t, r.id] }));
  const ops = [...drop('links', links), ...drop('cards', cards.filter((r) => !okPhone(r.id))), ...S.customers.filter((x) => x.accounts).map((x) => up('customers', x.id, { accounts: { $del: true } }))];
  for (let i = 0; i < ops.length; i += 300) await backend.commit(ops.slice(i, i + 300), true);
  try { localStorage.setItem(KEY, '12'); } catch {}
}
