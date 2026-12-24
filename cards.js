// cards.js：客人用 Google 登入後看得到的那一張紀錄。
import { OPEN, S, STATUS, backend, device, dueOf, findByPhone, now, put, save, up, warrantyEnd } from './core.js?v=11';
import { saleName } from './sales.js?v=11';
import { phoneName } from './phones.js?v=11';

// 客人不能直接讀維修單，後台把他自己的部分整理成一份放進 cards/{他的帳號}，成本和店內備註都不會放進去。

export function cardOf(c, rowsOf) {
  const rows = [];
  for (const t of rowsOf.tickets) {
    const open = OPEN.includes(t.status);
    rows.push({ k: 'fix', at: t.createdAt || 0, no: t.no || '', title: device(t), text: (t.issues || []).join('、') || t.desc || '', st: STATUS[t.status]?.name || '', open, amount: t.price ?? null, due: open && t.price ? dueOf(t) : t.owe || null, until: warrantyEnd(t) || null });
  }
  for (const x of rowsOf.sales) if (!x.voided) rows.push({ k: 'buy', at: x.createdAt || 0, title: saleName(x), text: '', st: '', open: false, amount: x.total, until: null });
  for (const h of rowsOf.phones) if (h.status === 'sold') rows.push({ k: 'phone', at: h.soldAt || 0, title: phoneName(h), text: [h.color, h.kind].filter(Boolean).join('，'), st: '', open: false, amount: h.soldPrice ?? null, until: warrantyEnd(h) || null });
  rows.sort((a, b) => b.at - a.at);
  return { name: c.name || '', phone: c.phone || '', spent: rows.reduce((a, r) => a + (r.open ? 0 : r.amount || 0), 0), rows: rows.slice(0, 300) };
}
const signature = (v) => { let h = 5381; const t = JSON.stringify(v); for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0; return `${t.length}.${h}`; };

// 資料有變動時，把有連結帳號的客人重新整理一次；內容一樣就不寫。
// 同一份內容這台只寫一次：兩台算出來不一樣的話（版本不同），才不會一直互相蓋掉，把一天的額度用完
let timer;
const wrote = new Map();
export function refreshCards(wait = 1500) {
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (!S.tickets || !S.sales || !S.phones || !S.customers) return;
    const linked = S.customers.filter((c) => c.accounts?.length);
    for (const id of [...wrote.keys()]) if (!linked.some((c) => c.id === id)) wrote.delete(id); // 解除過連結的，再連回來要重寫
    if (!linked.length) return;
    const group = (list) => list.reduce((m, x) => { if (x.customerId) { if (!m.has(x.customerId)) m.set(x.customerId, []); m.get(x.customerId).push(x); } return m; }, new Map());
    const tickets = group(S.tickets), sales = group(S.sales), phones = group(S.phones), ops = [];
    for (const c of linked) {
      const card = cardOf(c, { tickets: tickets.get(c.id) || [], sales: sales.get(c.id) || [], phones: phones.get(c.id) || [] });
      const sig = signature([card, c.accounts.map((a) => [a.uid, a.ok])]);
      if (sig === c.cardSig || (c.cardSig && wrote.get(c.id) === sig)) continue;
      wrote.set(c.id, sig);
      // 店家還沒確認是本人的帳號，只給一張空的，不放任何紀錄
      for (const a of c.accounts) ops.push(put('cards', a.uid, { ...(a.ok ? card : { name: a.name, phone: a.phone || '', spent: 0, rows: [], wait: card.rows.length > 0 }), updatedAt: now() }));
      ops.push(up('customers', c.id, { cardSig: sig }));
    }
    for (let i = 0; i < ops.length; i += 300) backend.commit(ops.slice(i, i + 300)).catch((e) => console.error('cards', e));
  }, wait);
}

// 把 Google 帳號連到客人，一個帳號只會連到一位。ok：店家確認過是本人（收件或按「是本人」）
export function linkOps(req, customerId, ok = true) {
  const ops = [];
  for (const c of S.customers) if (c.id !== customerId && c.accounts?.some((a) => a.uid === req.uid)) ops.push(up('customers', c.id, { accounts: c.accounts.filter((a) => a.uid !== req.uid), cardSig: '' }));
  const mine = S.byCustomer.get(customerId)?.accounts || [];
  ops.push(up('customers', customerId, { accounts: [...mine.filter((a) => a.uid !== req.uid), { uid: req.uid, email: req.email || '', name: req.name || '', phone: req.phone || '', ok }], cardSig: '' }));
  ops.push({ op: 'delete', path: ['links', req.uid] });
  return ops;
}
export const hasPast = (cid) => S.tickets.some((t) => t.customerId === cid) || S.sales.some((x) => x.customerId === cid) || S.phones.some((h) => h.customerId === cid);

// 電話還沒有任何紀錄的，直接連起來，但先記成「沒確認過」：
// 之後這支電話一有紀錄，就會請店家點一次「是本人」。不然有人先拿別人的電話登記，等本人來修手機就會被看光
const handled = new Set();
export function autoLink() {
  if (!S.tickets || !S.sales || !S.phones || !S.customers) return;
  for (const r of S.links) {
    if (handled.has(r.id)) continue;
    const old = findByPhone(r.phone);
    // 已經連好的帳號又送一次同一支電話，不用再問
    if (old?.accounts?.some((a) => a.uid === r.id && a.ok)) { handled.add(r.id); save([{ op: 'delete', path: ['links', r.id] }]); continue; }
    if (old && (hasPast(old.id) || old.accounts?.length)) continue;
    handled.add(r.id);
    const req = { uid: r.id, email: r.email, name: r.name, phone: r.phone };
    if (old) { save(linkOps(req, old.id, false)); continue; }
    // 用這次登入的編號，兩台後台同時開著也只會建一位
    const own = 'g' + r.id, id = (S.whole.customers || S.customers).some((c) => c.id === own) ? backend.newId() : own;
    const move = linkOps(req, id, false).filter((o) => o.path[1] !== id); // 這位是新客人，下面直接建好
    save([put('customers', id, { name: '', phone: r.phone, line: '', note: r.name ? `網路上自己填的名字：${r.name}` : '', accounts: [{ ...req, ok: false }], cardSig: '', createdAt: now() }), ...move]);
  }
}
// 要請店家確認的：有紀錄的電話來申請、或沒確認過的連結開始有紀錄
export function toConfirm() {
  const out = S.links.map((r) => ({ key: r.id, req: { uid: r.id, email: r.email, name: r.name, phone: r.phone }, c: findByPhone(r.phone), phone: r.phone, link: true })).filter((x) => x.c);
  for (const c of S.customers) for (const a of c.accounts || []) if (!a.ok && hasPast(c.id)) out.push({ key: a.uid, req: a, c, phone: c.phone, link: false });
  return out;
}
export const refuseOps = (x) => (x.link ? [up('links', x.req.uid, { status: 'no' })] : [...unlinkOps(x.c, x.req.uid), put('links', x.req.uid, { name: x.req.name || '', phone: x.phone, email: x.req.email || '', status: 'no', createdAt: now() })]);

export function unlinkOps(c, uid) {
  return [up('customers', c.id, { accounts: c.accounts.filter((a) => a.uid !== uid), cardSig: '' }), { op: 'delete', path: ['cards', uid] }];
}
