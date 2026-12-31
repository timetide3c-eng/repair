// money.js：錢的進出。報表和交班都從這裡算，兩邊的數字才會一樣。
import { ALL, OPEN, PAY_NAMES, S, backend, can, customerOf, dayAt, device, dueOf, gotOf, hereStore, inStore, isCash, midnight, money, multi, myName, myStores, now, nowT, payName, paysOf, put, showDate, storeAt, up, vendorName, ymd } from './core.js?v=41';
import { saleName } from './sales.js?v=41';
import { phoneName } from './phones.js?v=41';

// 只知道日期的：當天記的用記的時間，事後補記的算那天中午。日期打到未來的，當作記的那天
// 之後把日期改晚，記的時間也要跟著改成現在，不然會當成打到未來
export const redate = (date, made) => (date && made && date > ymd(made) ? { madeAt: nowT() } : {});
const dayOf = (date, made) => (date && (!made || date <= ymd(made)) ? date : ymd(made));
export const when = (date, made) => (made && ymd(made) <= date ? made : dayAt(date, 12));

const NONE = [];
let seen = [], list = [], part = {};
// 每一筆真的收到或付出的錢，新的在前面。
//   t 算在報表的哪一天　at 什麼時候進出錢櫃　bank 轉帳或刷卡，沒經過錢櫃
//   by 怎麼收的（現金以外的才有）　only 只動到錢櫃（放零錢、收走），不算收入也不算支出
//   quiet 沒有錢進出，只算張數　more 同一張單的另一筆錢，不重複算張數
//   store 是哪一家店收的、付的。轉過店的，照那個時間在哪一家算
export function everyMoney() {
  const { tickets, phones, sales, expenses = NONE, returns, purchases = NONE, drawer, cash } = S.all, keys = [tickets, phones, sales, expenses, returns, purchases, drawer, cash, S.me, S.byCustomer, S.byVendor];
  if (keys.every((k, i) => k === seen[i])) return list;
  const out = [], add = (own, { by, ...x }) => out.push({ in: 0, out: 0, who: '', note: '', at: x.t, ...(by !== undefined && { bank: !isCash(by), by }), store: storeAt(own, x.at ?? x.t), ...x });
  for (const t of tickets) {
    const it = { what: device(t), href: '#/t/' + t.id }, who = customerOf(t).name;
    if (t.deposit) add(t, { ...it, who, g: 'deposit', kind: '收訂金', t: t.depositAt || t.createdAt, in: t.deposit, by: t.depositBy });
    const pays = paysOf(t);
    for (const p of pays) add(t, { ...it, who, more: true, g: p.kind === 'deposit' ? 'deposit' : 'fix', kind: { deposit: p.amount < 0 ? '退訂金' : '加收訂金', refund: '退款給客人' }[p.kind] || (p.t === t.closedAt ? '維修' : '維修尾款'), t: p.t, in: p.amount, by: p.by, note: p.note || '' });
    if (!OPEN.includes(t.status) && t.closedAt) {
      const tail = t.paid ?? dueOf(t), before = gotOf({ ...t, pays: pays.filter((p) => p.t < t.closedAt) });
      add(t, { ...it, who, g: 'fix', kind: t.status === 'returned' ? (tail < 0 ? '退訂金' : '未修退回') : before ? '維修尾款' : '維修', t: t.closedAt, in: tail, by: t.payBy, quiet: !tail && !!before, note: t.deposit && t.price ? `總價 ${money(t.price)}，先收過訂金 ${money(t.deposit)}` : '' });
    }
    if (t.extraCost && (t.extraAt || t.closedAt)) add(t, { ...it, key: 'tickets_' + t.id, g: 'extra', kind: '外購料和其他', t: t.extraAt || t.closedAt, out: t.extraCost, by: t.extraBy });
    for (const x of t.extraMore || []) add(t, { ...it, more: true, key: `tickets_${t.id}_${x.t}`, g: 'extra', kind: '外購料和其他', t: x.t, out: x.amount, by: x.by });
  }
  for (const h of phones) {
    const it = { what: phoneName(h), href: '#/h/' + h.id }, made = h.madeAt || h.createdAt, day = dayOf(h.inAt, made);
    if (h.status === 'sold' && h.soldAt) add(h, { ...it, g: 'phone', kind: '賣手機', t: h.soldAt, who: customerOf(h).name, in: h.soldPrice || 0, by: h.payBy });
    if (h.cost) add(h, { ...it, key: 'phones_' + h.id, g: 'got', kind: '進手機', t: midnight(day), day: true, at: when(day, made), who: h.source || '', out: h.cost, by: h.costBy });
  }
  for (const x of sales) if (!x.voided) add(x, { g: 'goods', kind: '賣配件', t: x.at || x.createdAt, what: saleName(x), who: customerOf(x).name, in: x.total, by: x.payBy, href: '#/k/' + x.id });
  for (const x of returns) if (x.status === 'refund' && x.refund) add(x, { key: 'returns_' + x.id, g: 'refund', kind: '廠商退款', t: x.doneAt, what: x.name, who: vendorName(x), in: x.refund, by: x.payBy, href: '#/n/' + x.id });
  // 作廢時廠商退回來的現金放回錢櫃，不算收入
  for (const x of purchases) if (x.voided && x.backAt) add(x, { key: 'purchases_' + x.id, only: true, kind: '放進錢櫃', t: x.backAt, what: `廠商退款：${vendorName(x) || '沒填廠商'}`, in: x.total, href: '#/i/' + x.id });
  for (const x of purchases) if (x.voided && x.backAt && x.gone?.paid) add(x, { key: `purchases_${x.id}_was`, only: true, kind: `付過，${showDate(x.backAt)} 退回來了`, t: x.gone.paid, what: vendorName(x) || '沒填廠商', out: x.total, href: '#/i/' + x.id });
  for (const x of purchases) if (!x.voided && x.paidAt) add(x, { key: 'purchases_' + x.id, g: 'buy', kind: '進貨', t: x.paidAt, what: x.items.map((i) => (i.qty > 1 ? `${i.name}×${i.qty}` : i.name)).join('、'), who: vendorName(x), out: x.total, by: x.payBy, href: '#/i/' + x.id });
  for (const e of expenses) add(e, { g: 'misc', kind: e.cat, t: midnight(dayOf(e.date, e.madeAt || e.createdAt)), day: true, what: e.note, out: e.amount, by: 'bank', edit: { ...e, pay: 'bank' } });
  for (const e of drawer) {
    const made = e.madeAt || e.createdAt, at = when(e.date, made);
    if (e.kind === 'out') add(e, { g: 'misc', kind: e.cat, t: midnight(dayOf(e.date, made)), day: true, at, what: e.note, out: e.amount, edit: { ...e, pay: 'cash' } });
    else if (e.amount) add(e, { only: true, kind: e.kind === 'add' ? '放進錢櫃' : '從錢櫃收走', t: at, at, what: e.note, who: e.by, [e.kind === 'add' ? 'in' : 'out']: e.amount, edit: e });
    for (const u of e.undo || []) add(e, { only: true, kind: `收過，${showDate(at)} 退掉了`, t: u.t, what: e.note, in: u.v, store: u.s ?? (e.store || '') });
  }
  seen = keys;
  part = {};
  return (list = out.sort((a, b) => b.t - a.t || b.at - a.at));
}
// 現在這家店的。全部一起看就是每一家的
export const moneyOf = (id) => { const rows = everyMoney(); return !multi() || (id === ALL && S.role === 'owner') ? rows : (part[id] ||= rows.filter(id === ALL ? inStore : (e) => e.store === id)); };
export const allMoney = () => moneyOf(S.store);

export const GROUPS = {
  in: [['fix', '維修', '張'], ['deposit', '收到的訂金', '筆'], ['phone', '賣手機', '支'], ['goods', '賣配件', '筆'], ['refund', '廠商退款', '筆']],
  out: [['buy', '進貨', '張'], ['got', '進手機', '支'], ['extra', '外購料和其他', '筆'], ['misc', '雜支', '筆']],
};
// 看得到成本的裝置負責留記號：什麼時候從錢櫃付過貨款，只有時間沒有金額。
// 看不到成本的人靠這個知道「這一班的該有多少，自己這邊算不準」
const marked = new Map(); // 這台寫過的記號。另一台算出來不一樣就算了，不要兩台一直互相改
export function mirrorOps() {
  const want = new Map(), ops = [], write = (id, v, op) => { if (marked.get(id) === v) return; marked.set(id, v); ops.push(op); };
  for (const e of everyMoney()) if (e.key && !e.bank && e.out !== e.in) want.set(e.key, e);
  // 該有的樣子跟這台上次寫的不一樣了（有人又改了怎麼付），下一次才會再寫
  for (const [id, v] of marked) { const e = want.get(id); if ((e ? `${e.at}${e.store}` : 0) !== v) marked.delete(id); }
  for (const c of S.all.cash) {
    const e = want.get(c.id);
    if (!e) write(c.id, 0, up('cash', c.id, { deleted: true }));
    else if (e.at === c.at && e.store === (c.store || '')) want.delete(c.id);
  }
  for (const [id, { at, store }] of want) write(id, `${at}${store}`, put('cash', id, { at, store }));
  // 員工交班時算不出來的那幾班，補算好存起來
  for (const c of counts(ALL)) if (c.secret && c.due != null && S.all.closes.find((x) => x.id === c.id).due == null) ops.push({ op: 'merge', path: ['costs', 'closes_' + c.id], data: { cashIn: c.cashIn, cashOut: c.cashOut, added: c.added, due: c.due, off: c.off, bankIn: c.bankIn, bankBy: c.bankBy } });
  return ops;
}

// 收入分別是怎麼收的，對轉帳、刷卡、行動支付的帳用
export const splitText = (by) => Object.keys(PAY_NAMES).filter((k) => by[k]).map((k) => `${payName(k)} ${money(by[k])}`).join('，');

// 一段期間的收支。只看錢實際收到、付出的那天：進貨付款當天就是支出，賣掉只加收入，進價不會再扣一次。
// 所以進貨多的那天是負的很正常，要看週報和月報。
export function tally(from, to, rows = allMoney()) {
  const r = { rows: [], n: {}, v: {}, in: 0, out: 0, bankIn: 0, bankOut: 0, by: {} };
  for (const e of rows) {
    if (e.only || e.t < from || e.t >= to) continue;
    r.rows.push(e);
    if (!e.more) r.n[e.g] = (r.n[e.g] || 0) + 1;
    r.v[e.g] = (r.v[e.g] || 0) + e.in + e.out;
    r.in += e.in; r.out += e.out;
    if (e.in) { const k = isCash(e.by) ? 'cash' : e.by; r.by[k] = (r.by[k] || 0) + e.in; }
    if (e.bank) { r.bankIn += e.in; r.bankOut += e.out; }
  }
  r.left = r.in - r.out;
  return r;
}

// ── 錢櫃 ──
// 每次數完錢櫃記一筆（交班，或第一次填的開店金額），新的在前面
// 時間不能比存進資料庫的時間晚太多（裝置時間快了，或有一筆日期打到未來），不然之後收的錢都不會算進來
const tallies = (id) => S.all.closes.filter((c) => !c.voided && (!multi() || (c.store || '') === id)).map((c) => (c.at > c.createdAt + 6e5 ? { ...c, at: c.createdAt } : c)).sort((a, b) => b.at - a.at || b.createdAt - a.createdAt);
// 一段時間錢櫃的進出
function flow(id, after, until = Infinity) {
  const fresh = moneyOf(id).filter((e) => !e.quiet && e.at > after && e.at <= until), rows = fresh.filter((e) => !e.bank), sum = (f) => rows.reduce((a, e) => a + f(e), 0);
  // open：看不到成本的人也看得到的那部分，廠商退款、付貨款都不算在裡面
  const seen = fresh.filter((e) => !e.key), part = (f) => seen.reduce((a, e) => a + f(e), 0), split = (list) => list.reduce((o, e) => { if (e.bank && e.in) o[e.by] = (o[e.by] || 0) + e.in; return o; }, {});
  const open = { cashIn: part((e) => (e.bank || e.only ? 0 : e.in)), cashOut: part((e) => (e.bank || e.only ? 0 : e.out)), added: part((e) => (!e.bank && e.only ? e.in : 0)), bankIn: part((e) => (e.bank ? e.in : 0)), bankBy: split(seen) };
  const d = { rows, open, in: sum((e) => (e.only ? 0 : e.in)), out: sum((e) => (e.only ? 0 : e.out)), add: sum((e) => (e.only ? e.in : 0)), take: sum((e) => (e.only ? e.out : 0)), bankIn: fresh.reduce((a, e) => a + (e.bank ? e.in : 0), 0), bankBy: split(fresh) };
  return { ...d, change: d.in - d.out + d.add - d.take };
}
// 從錢櫃付過貨款的那一班（secret），員工只記下數到多少；該有多少、差多少，看得到成本的人這邊補算
export function settle(c) {
  if (c.kind !== 'close' || !c.secret || c.due != null || !can('cost')) return c;
  const id = c.store || '', last = tallies(id).find((x) => x.at < c.at), d = flow(id, last ? last.at : midnight(c.at) - 1, c.at), due = c.start + d.change;
  return { ...c, cashIn: d.in, cashOut: d.out, added: d.add, due, off: c.count - due, bankIn: d.bankIn, bankBy: d.bankBy };
}
export const counts = (id = S.store) => (multi() && id === ALL ? myStores().flatMap((x) => counts(x.id)).sort((a, b) => b.at - a.at) : tallies(id).map(settle));
export const closeOf = (date) => counts().find((c) => c.kind === 'close' && c.date === date);
// 半夜五點前打烊，算前一天的
export const bizDay = () => ymd(nowT() - 5 * 36e5);
export const SOON = 6e5; // 裝置時間誤差最多容忍十分鐘
// 錢櫃現在該有多少：上次數完留下的，加上之後收的現金，減掉之後付的現金
export function drawerNow(id = S.store) {
  const base = tallies(id)[0] || null, since = base ? base.at : midnight(nowT()) - 1, d = flow(id, since), keep = base ? base.keep : 0;
  const marks = can('cost') ? d.rows.filter((e) => e.key) : S.all.cash.filter((c) => c.at > since && (!multi() || (c.store || '') === id));
  // secret：這段時間從錢櫃付過貨款
  return { ...d, base, keep, due: keep + d.change, marks, secret: marks.length > 0 };
}
export const gapOf = (c) => (c.off == null && c.secret ? '差多少由老闆對' : gapText(c.off));
export const gapText = (off) => (off == null ? '' : off === 0 ? '剛剛好' : off < 0 ? `少 ${money(-off)}` : `多 ${money(off)}`);

// 只動錢櫃的進出：放零錢、老闆收走、退現金給客人
// undo：退的是以前哪幾筆 [{ t 那時候的時間, v 金額, s 哪一家店 }]。那時候錢真的有進錢櫃，之前那一班才對得起來
export const cashOp = (kind, amount, note, undo) => put('drawer', backend.newId(), { kind, amount, note, cat: '', date: ymd(), by: myName(), madeAt: nowT(), createdAt: now(), ...(undo && { undo }) });
// 這筆現金已經算進之前的交班了嗎？算過的話，作廢時錢要從現在的錢櫃拿
// 這個時間點的現金，已經不算在現在的錢櫃裡了（交過班，或還沒開始用錢櫃以前的）
export const passed = (at, id = hereStore()) => at <= (tallies(id)[0]?.at ?? midnight(nowT()) - 1);
// 交班以後才補記、改過的帳：照現在的帳重算那一班該有多少。跟當時一樣就是 null
export function recount(c) {
  if (c.kind !== 'close' || c.due == null || !can('cost')) return null;
  const id = c.store || '', last = tallies(id).find((x) => x.at < c.at), due = c.start + flow(id, last ? last.at : midnight(c.at) - 1, c.at).change;
  if (S.all.closes.some((x) => x.voided && x.gone?.t > c.at && (x.store || '') === id && x.at < c.at && x.at > (last ? last.at : 0))) return null; // 中間那班之後才作廢的，接不起來
  return due === c.due || (last ? last.keep : 0) !== c.start ? null : { due, off: c.count - due };
}
export const counted = (at) => { const base = tallies(hereStore())[0]; return !!base && at <= base.at; };
