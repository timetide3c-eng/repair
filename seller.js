// seller.js：跟客人收二手機。賣家是誰、看過證件沒有、讓渡書。
import { Chips, Row, S, ask, backend, can, cleanPhone, cx, html, money, myName, nowT, okPhone, payName, save, shopAt, showPhone, showTime, toast, up, useState } from './core.js?v=18';
import { deedOut } from './paper.js?v=18';
import { SignView } from './check.js?v=18';
import { phoneName } from './phones.js?v=18';

// 這些是賣家的個資，放在 buys，只有老闆讀得到。寫的時候直接送到資料庫，不經過這台裝置的快取，所以一定要有網路。

export const DEED = ['這支手機是我本人的，來源正當，不是偷來、撿到或騙來的，也沒有分期沒繳完。', '我已經收到上面寫的價錢，手機從現在起歸店家，之後不會要求拿回來。', '手機裡的帳號已經登出，資料我自己處理好了，店家可以全部清除。', '上面寫的如果不是真的，我願意退還價錢，並負擔店家的損失和法律責任。', '我的姓名、證件號碼、電話和地址只用來證明手機的來源，店家保存 5 年，警察或法院依法來查才會提供。要查詢、更正或刪除，可以跟店家說。'].join('\n');
export const deedText = () => S.shop.deed || DEED;

// 收之前要看的。沒看證件、解不開鎖的手機，之後發現是贓物，店家也可能有事
const LOOK = [['id', '看過證件，是本人'], ['age', '滿 18 歲'], ['open', '他自己解得開螢幕鎖'], ['out', '已經登出 Apple ID、Google 帳號']];
const MUST = ['id', 'age', 'open'];
const PROOF = ['發票', '盒子', '保固卡', '沒有'];

// 身分證、居留證的檢查碼。打錯一個字就對不起來，只提醒，不擋（護照、駕照不是這個格式）
export function idLooksWrong(s) {
  const id = String(s).normalize('NFKC').toUpperCase().replace(/[\s-]/g, '');
  if (!/^[A-Z][A-D\d]\d{8}$/.test(id)) return false;
  const at = (c) => 'ABCDEFGHJKLMNPQRSTUVXYWZIO'.indexOf(c) + 10, a = at(id[0]), b = /\d/.test(id[1]) ? +id[1] : at(id[1]) % 10;
  return (Math.floor(a / 10) + (a % 10) * 9 + b * 8 + [...id.slice(2, 9)].reduce((n, d, i) => n + d * (7 - i), 0) + +id[9]) % 10 !== 0;
}
export const blankSeller = () => ({ name: '', idNo: '', phone: '', addr: '', ticks: {}, proof: '', sign: null });
export const sellerWrong = (f, price) => (!f.name.trim() ? '賣家的姓名要填' : f.idNo.trim().length < 6 ? '證件號碼要填' : !okPhone(f.phone) ? '賣家的電話好像不對' : !price ? '付給賣家多少要填' : '');
export const maskName = (n) => (n.trim() ? n.trim().slice(0, 1) + '○○' : '');

const recent = new Map(); // 剛剛存的，這一頁還開著就能印。之後只有老闆讀得到
// 存賣家資料。先存這個，成功了才加手機，兩邊才不會只有一半
export async function saveSeller(id, f, h, price, payBy) {
  const d = { name: f.name.trim(), idNo: f.idNo.trim().toUpperCase(), phone: f.phone, addr: f.addr.trim(), ticks: LOOK.filter(([k]) => f.ticks[k]).map((x) => x[1]).join('、'), proof: f.proof === '沒有' ? '' : f.proof, price, payBy: payBy || 'cash', title: [phoneName(h), h.color].filter(Boolean).join('　'), imei: h.imei || '', words: deedText(), path: f.sign?.path || '', box: f.sign?.box || '', t: nowT(), by: myName() };
  // 回覆掉在半路的話，同一份再送一次也收（規則只讓一模一樣的蓋過去）。已經有另一份的，老闆看得到，直接用那一份
  try { await backend.saveSeller(id, d); } catch (e) {
    const kept = e.code === 'permission-denied' && S.role === 'owner' && (await backend.seller(id).catch(() => null));
    if (!kept) throw e;
    return done(kept);
  }
  recent.set(id, d);
  return done(d);
}
const done = (d) => ({ t: d.t, by: d.by, who: maskName(d.name), signed: !!d.path });
export const sellerFail = (e) => (e.code === 'permission-denied' ? '沒存進去。這支手機可能已經有賣家資料了，請老闆看一下' : '沒存進去。賣家資料要有網路才能存，連上再按一次');
// 沒確認的先問一次
export async function sellerOk(f) {
  const miss = LOOK.filter(([k]) => MUST.includes(k) && !f.ticks[k]).map((x) => x[1]);
  return !miss.length || !!(await ask({ title: '還有沒確認的', body: `「${miss.join('」「')}」沒有打勾。來路不明的手機，之後發現是偷的，手機要還人家，店家也可能被告收贓物。`, ok: '還是要收', no: '回去看', red: true }));
}

// 讓渡書上寫保存 5 年，到期老闆的裝置會自動刪掉
export const oldSellerOps = () => (S.whole.phones || []).filter((h) => h.deed && h.deed.t < nowT() - 5 * 366 * 864e5).slice(0, 50).flatMap((h) => [{ op: 'delete', path: ['buys', h.id] }, up('phones', h.id, { deed: null })]);

export function SellerForm({ f, change, h, price, payBy }) {
  const [signing, setSigning] = useState(false), tick = (k) => (e) => change({ ticks: { ...f.ticks, [k]: e.target.checked } });
  const start = () => { const bad = sellerWrong(f, price); if (bad) return toast(bad, { bad: true }); setSigning(true); };
  return html`<div class="sec"><h3>賣家</h3><div class="rows">
      <${Row} label="姓名"><input autocomplete="off" maxlength="30" placeholder="照證件寫" value=${f.name} onInput=${(e) => change({ name: e.target.value, sign: null })} /></${Row}>
      <${Row} label="證件號碼" bad hint=${idLooksWrong(f.idNo) ? '檢查碼對不起來，看一下有沒有打錯' : ''}><input class="n" autocomplete="off" autocapitalize="characters" maxlength="20" placeholder="身分證、居留證" value=${f.idNo} onInput=${(e) => change({ idNo: e.target.value, sign: null })} /></${Row}>
      <${Row} label="電話" hint=${f.phone && !okPhone(f.phone) ? '還沒打完' : ''}><input class="n" type="tel" inputmode="numeric" autocomplete="off" value=${showPhone(f.phone)} onInput=${(e) => change({ phone: cleanPhone(e.target.value), sign: null })} /></${Row}>
      <${Row} label="地址"><input autocomplete="off" maxlength="80" placeholder="照證件寫" value=${f.addr} onInput=${(e) => change({ addr: e.target.value, sign: null })} /></${Row}>
      <${Row} group label="購買證明"><${Chips} options=${PROOF} value=${f.proof} onPick=${(proof) => change({ proof })} /></${Row}></div>
    <div class="ticks">${LOOK.map(([k, name]) => html`<label class="tick" key=${k}><input type="checkbox" checked=${!!f.ticks[k]} onChange=${tick(k)} /><span>${name}</span></label>`)}</div>
    <div class="acts" style="padding-bottom:12px">${f.sign ? html`<p class="static">簽好了</p>` : ''}<button type="button" class=${cx('btn small', f.sign && 'line')} onClick=${start}>${f.sign ? '重簽' : '請賣家簽讓渡書'}</button></div>
    <p class="fine">證件號碼和地址只有老闆看得到。沒簽名也可以先存，印出來再簽。</p>
    ${signing && html`<${SignView} title="手機讓渡書" who=${f.name.trim()} rows=${[['手機', [phoneName(h), h.color].filter(Boolean).join('　')], h.imei && ['IMEI', h.imei], ['價錢', `${money(price)}（${payName(payBy)}）`], ['賣方', `${f.name.trim()}　${f.idNo.trim().toUpperCase()}`], ['電話', showPhone(f.phone)], f.addr.trim() && ['地址', f.addr.trim()], ['買方', shopAt(h).name]].filter(Boolean)} words=${deedText()} onDone=${(sign) => { setSigning(false); change({ sign }); }} onClose=${() => setSigning(false)} />`}</div>`;
}

// 手機內頁：跟誰收的
export function SellerSec({ h }) {
  const [f, setF] = useState(null), [seen, setSeen] = useState(null), [busy, setBusy] = useState(false), boss = S.role === 'owner', d = h.deed;
  const get = async () => { const v = recent.get(h.id) || (await backend.seller(h.id)); if (!v) throw new Error('none'); return { ...v, words: v.words || deedText() }; };
  const show = async () => { try { setSeen(await get()); } catch (e) { console.error(e); toast('讀不到，檢查一下網路', { bad: true }); } };
  const print = async () => { try { await deedOut(await get(), h); } catch (e) { console.error(e); toast('讀不到，檢查一下網路', { bad: true }); } };
  const done = async () => {
    const bad = sellerWrong(f, h.cost);
    if (bad) return toast(bad === '付給賣家多少要填' ? '先把上面的「進價」填好' : bad, { bad: true });
    if (busy || !(await sellerOk(f))) return;
    setBusy(true);
    try { const deed = await saveSeller(h.id, f, h, h.cost, h.costBy); save([up('phones', h.id, { deed, source: `跟客人收，${deed.who}` })], '賣家資料存好了'); setF(null); } catch (e) { console.error(e); toast(sellerFail(e), { bad: true }); }
    setBusy(false);
  };
  if (!d && (!can('cost') || h.status === 'sold')) return null;
  if (f) return html`<div><${SellerForm} f=${f} change=${(p) => setF((o) => ({ ...o, ...p }))} h=${h} price=${h.cost} payBy=${h.costBy} /><div class="acts after"><button class="btn small" disabled=${busy} onClick=${done}>${busy ? '存檔中…' : '存賣家資料'}</button><button class="btn small line" onClick=${() => setF(null)}>先不要</button></div></div>`;
  return html`<div class="sec"><h3>跟誰收的</h3>${d ? html`<p>跟 ${d.who} 收的，${showTime(d.t)} ${d.by}經手。${d.signed ? '讓渡書簽好了。' : html`<span class="alert">讓渡書還沒簽，印出來給他簽。</span>`}</p>
      ${seen && html`<dl class="facts">${[['姓名', seen.name], ['證件號碼', seen.idNo], ['電話', showPhone(seen.phone)], ['地址', seen.addr || '沒填'], ['價錢', money(seen.price)], ['購買證明', seen.proof || '沒有'], ['核對過', seen.ticks || '沒有勾選']].map(([a, b]) => html`<dt>${a}</dt><dd>${b}</dd>`)}</dl>`}
      <div class="acts" style="padding:10px 0 12px">${boss && html`<button class="btn small line" onClick=${() => (seen ? setSeen(null) : show())}>${seen ? '收起' : '看賣家資料'}</button>`}${(boss || recent.has(h.id)) && html`<button class="btn small line" onClick=${print}>印讓渡書</button>`}</div>`
    : html`<p class="fine">跟客人收的二手機，留下賣家資料和讓渡書比較有保障。</p><div class="acts" style="padding-bottom:12px"><button class="btn small line" onClick=${() => setF(blankSeller())}>補賣家資料</button></div>`}</div>`;
}
