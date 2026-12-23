// money.js：錢的進出。報表和交班都從這裡算，兩邊的數字才會一樣。
import { OPEN, S, backend, can, customerOf, device, dueOf, midnight, money, myName, now, put, up, vendorName, ymd } from './core.js?v=10';
import { saleName } from './sales.js?v=10';
import { phoneName } from './phones.js?v=10';

const noon = (date) => new Date(date + 'T12:00').getTime();
// 只知道日期的：當天記的用記的時間，事後補記的算那天中午
const when = (date, made) => (made && ymd(made) === date ? made : noon(date));

let seen = [], list = [];
// 每一筆真的收到或付出的錢，新的在前面。
//   t 算在報表的哪一天　at 什麼時候進出錢櫃　bank 轉帳或刷卡，沒經過錢櫃
//   only 只動到錢櫃（放零錢、收走），不算收入也不算支出　quiet 沒有錢進出，只算張數
export function allMoney() {
  const keys = [S.tickets, S.phones, S.sales, S.expenses, S.returns, S.purchases, S.drawer, S.cash, S.me, S.byCustomer, S.byVendor];
  if (keys.every((k, i) => k === seen[i])) return list;
  const out = [], add = (x) => out.push({ in: 0, out: 0, who: '', note: '', at: x.t, ...x });
  for (const t of S.tickets) {
    const it = { what: device(t), href: '#/t/' + t.id }, who = customerOf(t).name;
    if (t.deposit) add({ ...it, who, g: 'deposit', kind: '收訂金', t: t.depositAt || t.createdAt, in: t.deposit, bank: t.depositBy === 'bank' });
    if (!OPEN.includes(t.status) && t.closedAt) {
      const tail = t.paid ?? dueOf(t);
      add({ ...it, who, g: 'fix', kind: t.status === 'returned' ? (tail < 0 ? '退訂金' : '未修退回') : t.deposit ? '維修尾款' : '維修', t: t.closedAt, in: tail, bank: t.payBy === 'bank', quiet: !tail && !!t.deposit, note: t.deposit && t.price ? `總價 ${money(t.price)}，先收過訂金 ${money(t.deposit)}` : '' });
    }
    if (t.extraCost && (t.extraAt || t.closedAt)) add({ ...it, key: 'tickets_' + t.id, g: 'extra', kind: '外購料和其他', t: t.extraAt || t.closedAt, out: t.extraCost, bank: t.extraBy === 'bank' });
  }
  for (const h of S.phones) {
    const it = { what: phoneName(h), href: '#/h/' + h.id }, day = h.inAt || ymd(h.createdAt);
    if (h.status === 'sold' && h.soldAt) add({ ...it, g: 'phone', kind: '賣手機', t: h.soldAt, who: customerOf(h).name, in: h.soldPrice || 0, bank: h.payBy === 'bank' });
    if (h.cost) add({ ...it, key: 'phones_' + h.id, g: 'got', kind: '進手機', t: midnight(day), day: true, at: when(day, h.madeAt || h.createdAt), who: h.source || '', out: h.cost, bank: h.costBy === 'bank' });
  }
  for (const x of S.sales) if (!x.voided) add({ g: 'goods', kind: '賣配件', t: x.at || x.createdAt, what: saleName(x), who: customerOf(x).name, in: x.total, bank: x.payBy === 'bank', href: '#/k/' + x.id });
  for (const x of S.returns) if (x.status === 'refund' && x.refund) add({ key: 'returns_' + x.id, g: 'refund', kind: '廠商退款', t: x.doneAt, what: x.name, who: vendorName(x), in: x.refund, bank: x.payBy === 'bank', href: '#/n/' + x.id });
  // 作廢時廠商退回來的現金放回錢櫃，不算收入
  for (const x of S.purchases) if (x.voided && x.backAt) add({ key: 'purchases_' + x.id, only: true, kind: '放進錢櫃', t: x.backAt, what: `廠商退款：${vendorName(x) || '沒填廠商'}`, in: x.total, href: '#/i/' + x.id });
  for (const x of S.purchases) if (!x.voided && x.paidAt) add({ key: 'purchases_' + x.id, g: 'buy', kind: '進貨', t: x.paidAt, what: x.items.map((i) => (i.qty > 1 ? `${i.name}×${i.qty}` : i.name)).join('、'), who: vendorName(x), out: x.total, bank: x.payBy === 'bank', href: '#/i/' + x.id });
  for (const e of S.expenses) add({ g: 'misc', kind: e.cat, t: midnight(e.date), day: true, at: noon(e.date), what: e.note, out: e.amount, bank: true, edit: { ...e, pay: 'bank' } });
  for (const e of S.drawer) {
    const at = when(e.date, e.madeAt || e.createdAt);
    if (e.kind === 'out') add({ g: 'misc', kind: e.cat, t: midnight(e.date), day: true, at, what: e.note, out: e.amount, edit: { ...e, pay: 'cash' } });
    else add({ only: true, kind: e.kind === 'add' ? '放進錢櫃' : '從錢櫃收走', t: at, at, what: e.note, who: e.by, [e.kind === 'add' ? 'in' : 'out']: e.amount, edit: e });
  }
  seen = keys;
  return (list = out.sort((a, b) => b.t - a.t || b.at - a.at));
}

export const GROUPS = {
  in: [['fix', '維修', '張'], ['deposit', '收到的訂金', '筆'], ['phone', '賣手機', '支'], ['goods', '賣配件', '筆'], ['refund', '廠商退款', '筆']],
  out: [['buy', '進貨', '張'], ['got', '進手機', '支'], ['extra', '外購料和其他', '筆'], ['misc', '雜支', '筆']],
};
// 看得到成本的裝置負責留記號：什麼時候從錢櫃付過貨款，只有時間沒有金額。
// 看不到成本的人靠這個知道「這一班的該有多少，自己這邊算不準」
export function mirrorOps() {
  const want = new Map(), ops = [];
  for (const e of allMoney()) if (e.key && !e.bank && e.out !== e.in) want.set(e.key, e.at);
  for (const c of S.cash) {
    if (!want.has(c.id)) ops.push(up('cash', c.id, { deleted: true }));
    else if (want.get(c.id) === c.at) want.delete(c.id);
  }
  for (const [id, at] of want) ops.push(put('cash', id, { at }));
  // 員工交班時算不出來的那幾班，補算好存起來
  for (const c of counts()) if (c.secret && c.due != null && S.closes.find((x) => x.id === c.id).due == null) ops.push({ op: 'merge', path: ['costs', 'closes_' + c.id], data: { cashOut: c.cashOut, added: c.added, due: c.due, off: c.off } });
  return ops;
}

// 一段期間的收支。只看錢實際收到、付出的那天：進貨付款當天就是支出，賣掉只加收入，進價不會再扣一次。
// 所以進貨多的那天是負的很正常，要看週報和月報。
export function tally(from, to) {
  const r = { rows: [], n: {}, v: {}, in: 0, out: 0, bankIn: 0, bankOut: 0 };
  for (const e of allMoney()) {
    if (e.only || e.t < from || e.t >= to) continue;
    r.rows.push(e);
    r.n[e.g] = (r.n[e.g] || 0) + 1;
    r.v[e.g] = (r.v[e.g] || 0) + e.in + e.out;
    r.in += e.in; r.out += e.out;
    if (e.bank) { r.bankIn += e.in; r.bankOut += e.out; }
  }
  r.left = r.in - r.out;
  return r;
}

// ── 錢櫃 ──
// 每次數完錢櫃記一筆（交班，或第一次填的開店金額），新的在前面
const tallies = () => S.closes.filter((c) => !c.voided).sort((a, b) => b.at - a.at || b.createdAt - a.createdAt);
// 一段時間錢櫃的進出
function flow(after, until = Infinity) {
  const fresh = allMoney().filter((e) => !e.quiet && e.at > after && e.at <= until), rows = fresh.filter((e) => !e.bank), sum = (f) => rows.reduce((a, e) => a + f(e), 0);
  const d = { rows, in: sum((e) => (e.only ? 0 : e.in)), out: sum((e) => (e.only ? 0 : e.out)), add: sum((e) => (e.only ? e.in : 0)), take: sum((e) => (e.only ? e.out : 0)), bankIn: fresh.reduce((a, e) => a + (e.bank ? e.in : 0), 0) };
  return { ...d, change: d.in - d.out + d.add - d.take };
}
// 從錢櫃付過貨款的那一班（secret），員工只記下數到多少；該有多少、差多少，看得到成本的人這邊補算
export function settle(c) {
  if (c.kind !== 'close' || !c.secret || c.due != null || !can('cost')) return c;
  const last = tallies().find((x) => x.at < c.at), d = flow(last ? last.at : midnight(c.at) - 1, c.at), due = c.start + d.change;
  return { ...c, cashOut: d.out, added: d.add, due, off: c.count - due };
}
export const counts = () => tallies().map(settle);
export const closeOf = (date) => counts().find((c) => c.kind === 'close' && c.date === date);
// 半夜五點前打烊，算前一天的
export const bizDay = () => ymd(Date.now() - 5 * 36e5);
// 錢櫃現在該有多少：上次數完留下的，加上之後收的現金，減掉之後付的現金
export function drawerNow() {
  const base = tallies()[0] || null, since = base ? base.at : midnight(Date.now()) - 1, d = flow(since), keep = base ? base.keep : 0;
  const marks = can('cost') ? d.rows.filter((e) => e.key) : S.cash.filter((c) => c.at > since);
  // secret：這段時間從錢櫃付過貨款。open 是大家都看得到的那部分
  const sum = (f) => d.rows.reduce((a, e) => a + (e.key ? 0 : f(e)), 0);
  return { ...d, base, keep, due: keep + d.change, marks, secret: marks.length > 0, open: { cashOut: sum((e) => (e.only ? 0 : e.out)), added: sum((e) => (e.only ? e.in : 0)) } };
}
export const gapOf = (c) => (c.off == null && c.secret ? '差多少由老闆對' : gapText(c.off));
export const gapText = (off) => (off == null ? '' : off === 0 ? '剛剛好' : off < 0 ? `少 ${money(-off)}` : `多 ${money(off)}`);

// 只動錢櫃的進出：放零錢、老闆收走、退現金給客人
export const cashOp = (kind, amount, note, cat = '') => put('drawer', backend.newId(), { kind, amount, note, cat, date: ymd(), by: myName(), madeAt: Date.now(), createdAt: now() });
// 這筆現金已經算進之前的交班了嗎？算過的話，作廢時錢要從現在的錢櫃拿
export const counted = (at) => { const base = tallies()[0]; return !!base && at <= base.at; };
