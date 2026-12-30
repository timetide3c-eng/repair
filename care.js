// care.js：出保固。保固期內、不是人為弄壞的，免費再修好：開一張連著原單的單子、換新的料、壞的退廠商。查出來是人為的就改成收費
import { ALL, Chips, Modal, OPEN, Row, S, amt, backend, canStock, customerOf, customerOps, daysAgo, daysLeft, device, go, gone, html, inc, isCare, lessPart, logged, money, multi, myName, nextNo, norm, now, nowT, partMove, partsOf, put, sameStore, save, showDate, splitContact, takePartOps, toNum, toast, up, useState, vendorName, warrantyEnd, warrantyText } from './core.js?v=40';
import { BAD, ngOps, tagNow } from './ng.js?v=40';
import { idFor } from './tickets.js?v=40';
import { GONE } from './customers.js?v=40';

const NOT = ['摔到', '泡水', '別家拆過', '別的地方壞了'];
const find = (id) => (S.all.tickets || S.tickets).find((t) => t.id === id);
// 原單的保固到哪一天。原單刪掉了就照這張記的
export const careEnd = (t) => { const old = find(t.redo?.id); return (old ? warrantyEnd(old) : t.until) || 0; };
// 這張出過的保固單，和保固單再出的保固單
export function claimsOf(t) {
  const all = S.all.tickets || S.tickets, out = [];
  for (let ids = new Set([t.id]), n = 0; ids.size && n < 9; n++) { const next = all.filter((x) => isCare(x) && ids.has(x.redo.id)); out.push(...next); ids = new Set(next.map((x) => x.id)); }
  return out;
}
// 最早的那張原單
export const rootOf = (t) => { for (let n = 0, o; isCare(t) && n < 9 && (o = find(t.redo.id)); n++) t = o; return t; };
// 保固改到哪一天：照這張算的保固單跟著改。自己「重新算」的那張不動，它後面的照它
export const untilOps = (t, end) => (S.all.tickets || S.tickets).filter((x) => isCare(x) && x.redo.id === t.id && !x.warrantyDays).flatMap((x) => [up('tickets', x.id, { until: end || null }), ...untilOps(x, end)]);
// 客人寫的型號常常省略（13 Pro、i13 pro 128G），只要一邊是另一邊的開頭就算
const short = (m) => norm(m).replace(/^(apple|蘋果|samsung|三星)+/, '').replace(/^(iphone|galaxy|i(?=\d))/, '').replace(/(.)(?:(?:16|32|64|128|256|512)gb?|[12]tb)$/, '$1');
export const alike = (a, b) => { const x = short(a), y = short(b); return !x || !y || x.startsWith(y) || y.startsWith(x); };
// 這張還在保固內嗎
export const inCare = (t) => t.status === 'closed' && !!warrantyEnd(t) && daysLeft(warrantyEnd(t)) >= 0;
const past = (end) => `保固 ${showDate(end)} 已經到期，過了 ${-daysLeft(end)} 天`;

// ═════════ 開單 ═════════

// intake：客人自己填的那張，一起收進來。onPaid：不算保固，照一般的開
export function ClaimDialog({ old, intake, onPaid, onClose }) {
  const end = warrantyEnd(old), ok = inCare(old), c = customerOf(old), had = (old.issues || []).filter((x) => x !== '其他'), sent = splitContact(intake?.desc);
  const told = String(intake?.issues || '').split('、').filter((x) => x && x !== '其他').slice(0, 14), list = [...new Set([...had, ...told])], other = told.length > 0 && !told.some((x) => had.includes(x)); // told：客人這次自己選的
  const [why, setWhy] = useState('good'), [issues, setIssues] = useState(told.length ? told : had.length === 1 ? had : []), [desc, setDesc] = useState(sent.desc), paid = why !== 'good';
  const done = () => {
    if (paid) { onClose(); return onPaid ? onPaid(why) : go(`t/new?like=${old.id}&why=${encodeURIComponent(why)}`); }
    if (intake && !S.intakes.some((i) => i.id === intake.id)) { onClose(); return toast('這張已經在別台收件了，回清單就看得到', { bad: true }); }
    onClose();
    // 單子開在現在這家店，手機放在哪裡就算哪裡的
    const store = multi() ? (S.store === ALL ? old.store || '' : S.store) : '', id = intake ? idFor(intake) : backend.newId();
    const gone = c.name === GONE && !c.phone; // 原本那位要求刪過個資
    const who = !c.phone && (gone || !c.name) ? { id: '', ops: [] } : customerOps({ customerId: S.byCustomer.has(old.customerId) ? old.customerId : '', phone: c.phone || '', name: gone ? '' : c.name || '', line: intake?.line || c.line || '' });
    save([...who.ops, put('tickets', id, {
      no: nextNo(store), status: 'check', redo: { id: old.id, no: old.no }, until: end || null, customerId: who.id, name: gone ? '' : c.name || '', phone: c.phone || '', ...(sent.contact && sent.contact !== c.phone && { contact: sent.contact }),
      brand: old.brand, model: old.model, color: old.color || '', imei: old.imei || intake?.imei || '', issues: issues.length ? issues : had, desc: desc.trim(), passcode: intake?.passcode || '', note: '', parts: [],
      price: 0, deposit: null, depositAt: null, depositBy: 'cash', extraCost: null, warrantyDays: 0, from: intake ? 'web' : 'shop', store,
      log: [{ s: 'check', t: nowT(), by: myName(), note: `出保固，原單 ${old.no}` }], createdAt: now(),
    }), ...(intake ? [{ op: 'delete', path: ['intakes', intake.id] }] : [])], '保固單開好了，不收錢');
    go('t/' + id);
  };
  return html`<${Modal} title="出保固" onClose=${onClose} end=${html`<button class="btn full" onClick=${done}>${paid ? '不算保固，照一般的開' : ok ? '開保固單，不收錢' : `${end ? '過保了' : '沒有保固'}，還是不收錢`}</button>`}>
    <p><b>${device(old)}</b>${c.name ? `，${c.name}` : ''}<br />原單 ${old.no}，${had.join('、') || old.desc || '沒寫修什麼'}</p>
    ${told.length > 0 && html`<p class=${other ? 'alert' : ''}>客人這次寫的是：${told.join('、')}${other ? '。跟上次修的不一樣，先看是不是同一個地方壞' : ''}</p>`}
    ${ok ? html`<p>${warrantyText(old)}</p>` : html`<p class="alert">${end ? past(end) : '這張沒有保固'}</p>`}
    <h3 class="askh">怎麼壞的</h3><${Chips} options=${['good', ...NOT]} value=${why} onPick=${(k) => k && setWhy(k)} names=${(k) => (k === 'good' ? '自己壞的' : k)} />
    ${paid ? html`<p class="fine">這種不在保固內。會帶著這支手機的資料開一張新的單，報價另外填。</p>` : html`
    ${list.length > 1 && html`<h3 class="askh">哪一個又壞了</h3><${Chips} multi options=${list} value=${issues} onPick=${setIssues} />`}
    <div class="rows" style="padding-top:8px"><${Row} label="客人怎麼說"><textarea maxlength="480" placeholder="例：充飽半天就沒電" value=${desc} onInput=${(e) => setDesc(e.target.value)}></textarea></${Row}></div>
    <p class="fine">還不確定也可以先開。檢查後發現是人為的，在單子上按「不算保固」改成收費。${S.shop.terms ? html`<br />店裡的保固：${S.shop.terms}` : ''}</p>`}</${Modal}>`;
}

// 開新單的時候，這位客人有還在保固內的單就提醒，才不會收到不該收的錢
export function CareHint({ f, intake }) {
  const [old, setOld] = useState(null);
  const rows = !f.customerId ? [] : (S.all.tickets || S.tickets).filter((t) => t.customerId === f.customerId && inCare(t) && alike(t.model, f.model) && !claimsOf(rootOf(t)).some((x) => OPEN.includes(x.status))).sort((a, b) => b.closedAt - a.closedAt).slice(0, 3);
  return html`${rows.map((t) => html`<div class="note" key=${t.id}><p><b>還在保固內</b>　${device(t)}，${(t.issues || []).join('、') || t.desc}，原單 ${t.no}，剩 ${daysLeft(warrantyEnd(t))} 天</p><div class="acts"><button type="button" class="btn small" onClick=${() => setOld(t)}>出保固</button></div></div>`)}
    ${old && html`<${ClaimDialog} old=${old} intake=${intake} onPaid=${() => {}} onClose=${() => setOld(null)} />`}`;
}

// ═════════ 換料 ═════════

// 原單換上去的料。保固單又出保固的話，往前找到有換料的那一張
export function fitted(t) {
  for (let x = find(t.redo?.id), n = 0; x && n < 9; x = find(x.redo?.id), n++) { const list = partsOf(x).filter((p) => S.byPart.get(p.id)?.cat !== '耗材'); if (list.length) return list.map((p) => ({ ...p, from: x })); }
  return [];
}
export function OldParts({ t }) {
  const [dlg, setDlg] = useState(null), list = fitted(t), used = partsOf(t);
  return html`${list.map((p) => html`<div class="used" key=${p.id}><div><p>${p.name}</p><p>${showDate(p.from.closedAt || p.from.createdAt)} 換上去的，原單 ${p.from.no}</p></div><span class="n">×${p.qty}</span>${used.some((u) => u.id === p.id || norm(u.name) === norm(p.name)) ? html`<span class="muted">換過了</span>` : html`<button class="btn small" onClick=${() => setDlg(p)}>換新的</button>`}</div>`)}
    ${dlg && html`<${SwapDialog} t=${t} p=${dlg} onClose=${() => setDlg(null)} />`}`;
}
const GUESS = [[/觸控/, '觸控失靈'], [/沒畫面|螢幕|顯示/, '顯示異常'], [/充不進/, '充不進電'], [/電池|不耐用|不開機/, '電量異常'], [/背蓋|外觀/, '外觀損傷']];
// 換一個新的，壞的那個一起記到 NG 待退。庫存沒有了，也可以先記壞的
function SwapDialog({ t, p, onClose }) {
  const own = S.byPart.get(p.id), part = own && sameStore(own, t) ? own : S.all.parts.find((y) => sameStore(y, t) && norm(y.name) === norm(p.name)), left = part?.qty || 0, mayNg = canStock();
  const buy = S.purchases.filter((x) => !x.voided && x.items.some((i) => i.partId === p.id) && x.at <= (p.from.closedAt || nowT())).sort((a, b) => b.at - a.at)[0];
  const [f, setF] = useState({ back: mayNg, vendor: vendorName(buy || own || p), reason: GUESS.find(([re]) => (t.issues || []).some((i) => re.test(i)))?.[1] || '' }), change = (patch) => setF((o) => ({ ...o, ...patch }));
  const done = () => {
    onClose();
    const cur = find(t.id), rid = backend.newId();
    if (!cur || !OPEN.includes(cur.status)) return toast('這張已經在別台結案了', { bad: true });
    if (partsOf(cur).some((u) => u.id === (part || p).id)) return toast('別台剛剛換過了', { bad: true });
    save([...(left > 0 ? takePartOps(t, part, 1) : []), ...(f.back ? ngOps(part ? { ...p, id: part.id } : p, { id: rid, qty: 1, vendor: f.vendor, reason: f.reason, ticket: t, worn: true, buy }) : [])],
      [left > 0 && `換了 1 個 ${p.name}，剩 ${left - 1}`, f.back && `壞的${left > 0 ? '' : ` ${p.name} `}記到 NG 待退了`].filter(Boolean).join('，'),
      () => { const x = find(t.id), line = x && partsOf(x).find((u) => u.id === part?.id); return [...(left > 0 && line ? [lessPart(x, line, 1), up('parts', part.id, { qty: inc(1) }), partMove(part.id, { kind: 'back', delta: 1, ticketId: t.id, ticketNo: t.no })] : []), ...(f.back ? [up('returns', rid, { deleted: true, gone: gone() })] : [])]; }, f.back ? tagNow(rid) : null);
  };
  return html`<${Modal} title=${`換新的：${p.name}`} onClose=${onClose} end=${html`<button class="btn full" disabled=${left <= 0 && !f.back} onClick=${done}>${left > 0 ? '換好了，庫存扣 1 個' : '先記壞的'}</button>`}>
    <p>${left > 0 ? `庫存還有 ${left} 個${part.place ? `，放在 ${part.place}` : ''}。` : '庫存沒有了。壞的可以先記起來，新的到貨再按「用料」。'}</p>
    ${mayNg ? html`<label class="tick"><input type="checkbox" checked=${f.back} onChange=${(e) => change({ back: e.target.checked })} /><span>壞的那個退給廠商，記到 NG 待退</span></label>
    ${f.back && html`<div class="rows"><${Row} label="廠商"><input list="vendors" maxlength="40" placeholder="廠商名稱" value=${f.vendor} onInput=${(e) => change({ vendor: e.target.value })} /></${Row}>
      <${Row} group label="問題"><${Chips} options=${BAD} value=${f.reason} onPick=${(reason) => change({ reason })} /><input maxlength="80" aria-label="問題" placeholder="或自己寫" value=${f.reason} onInput=${(e) => change({ reason: e.target.value })} /></${Row}></div>
      ${buy && html`<p class="fine">這個料是 ${showDate(buy.at)} 進的貨${buy.no ? `，單號 ${buy.no}` : ''}，到今天 ${daysAgo(buy.at)} 天。</p>`}`}` : html`<p class="fine">壞的那個先留著，請管庫存的人記到 NG 待退。</p>`}</${Modal}>`;
}

// ═════════ 改成收費 ═════════

export function PaidDialog({ t, onClose }) {
  const [why, setWhy] = useState(''), [v, setV] = useState(''), n = toNum(v);
  const done = () => { onClose(); save([up('tickets', t.id, { redo: { ...t.redo, off: why }, until: null, warrantyDays: S.shop.warranty ?? 180, price: n, log: logged('edit', `不算保固（${why}），改成收費${n ? ` ${money(n)}` : ''}`) })], '改成收費了'); };
  return html`<${Modal} title="不算保固" onClose=${onClose} end=${html`<button class="btn full" disabled=${!why} onClick=${done}>${why ? '改成收費' : '先選原因'}</button>`}>
    <p style="margin-bottom:8px">為什麼不算</p><${Chips} options=${NOT} value=${why} onPick=${setWhy} />
    <label><p style="margin:14px 0 8px">報價多少，還不知道就空著</p><input class="big-in" inputmode="numeric" value=${v} onInput=${(e) => setV(amt(e.target.value))} aria-label="報價多少" /></label>
    <p class="fine" style="padding-top:10px">傳報價給客人的時候，會寫上原因。</p></${Modal}>`;
}
export const backToCare = (t) => save([up('tickets', t.id, { redo: { ...t.redo, off: '' }, until: careEnd(t) || null, warrantyDays: 0, price: 0, log: logged('edit', '改回出保固，不收錢') })], '改回出保固了');
