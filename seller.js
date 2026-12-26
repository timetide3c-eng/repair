// seller.js：跟客人收二手機。賣家是誰、看過證件沒有、證件照片、讓渡書，還有客人自己填的回收同意書（sell.html）。
import { SIDES, idPhoto, markOf, okPic } from './idphoto.js?v=25';
import { Chips, Modal, Row, S, SELL_WORDS, ask, backend, can, cleanPhone, cx, html, money, myName, nowT, okPhone, payName, save, shopAt, showPhone, showTime, toast, up, useEffect, useState } from './core.js?v=25';
import { deedOut, formOut } from './paper.js?v=25';
import { Ink, SignView } from './check.js?v=25';
import { phoneName } from './phones.js?v=25';

// 這些是賣家的個資，放在 buys（照片在 idpics），只有老闆讀得到。寫的時候直接送到資料庫，不經過這台裝置的快取，所以一定要有網路。
// 客人自己填的先放在 sells，可以看成本的人看得到，才能核對；加入庫存以後就搬到 buys，那一份刪掉。

export const DEED = ['這支手機是我本人的，來源正當，不是偷來、撿到或騙來的，也沒有分期沒繳完。', '我已經收到上面寫的價錢，手機從現在起歸店家，之後不會要求拿回來。', '手機裡的帳號已經登出，資料我自己處理好了，店家可以全部清除。', '上面寫的如果不是真的，我願意退還價錢，並負擔店家的損失和法律責任。', '我的姓名、證件號碼、電話和地址只用來證明手機的來源，店家保存 5 年，警察或法院依法來查才會提供。要查詢、更正或刪除，可以跟店家說。'].join('\n');
export const deedText = () => S.shop.deed || DEED;
export const sellText = () => S.shop.sell || SELL_WORDS;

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
// shots：店員拍的證件照片。form：客人自己填的那一份，簽的當下是什麼樣子就存什麼樣子，上面的欄位之後改了也不會動到它
export const blankSeller = () => ({ name: '', idNo: '', phone: '', addr: '', ticks: {}, proof: '', sign: null, shots: {}, form: null });
export const sellerOf = (x) => ({ ...blankSeller(), name: x.name, phone: x.phone, addr: x.addr, form: { id: x.id, name: x.name, phone: x.phone, addr: x.addr, model: x.model, price: x.price ?? null, words: x.words, path: x.path, box: x.box, t: x.createdAt } });
const pictured = (f) => !!f.form || SIDES.every(([k]) => f.shots[k]);
export const sellerWrong = (f, price) => (!f.name.trim() ? '賣家的姓名要填' : f.idNo.trim().length < 6 && !(pictured(f) && !f.idNo.trim()) ? '證件號碼要填，或是拍證件正反面' : !okPhone(f.phone) ? '賣家的電話好像不對' : !price ? '付給賣家多少要填' : '');
export const maskName = (n) => (n.trim() ? n.trim().slice(0, 1) + '○○' : '');

const recent = new Map(); // 剛剛存的，這一頁還開著就能印。之後只有老闆讀得到
// 存賣家資料。先存這個，成功了才加手機，兩邊才不會只有一半
export async function saveSeller(id, f, h, price, payBy) {
  const d = { name: f.name.trim(), idNo: f.idNo.trim().toUpperCase(), phone: f.phone, addr: f.addr.trim(), ticks: LOOK.filter(([k]) => f.ticks[k]).map((x) => x[1]).join('、'), proof: f.proof === '沒有' ? '' : f.proof, price, payBy: payBy || 'cash', title: [phoneName(h), h.color].filter(Boolean).join('　'), imei: h.imei || '', words: deedText(), path: f.sign?.path || '', box: f.sign?.box || '', ...(f.form && { form: f.form }), pics: f.form ? f.form.id : Object.keys(f.shots).length ? id : '', t: nowT(), by: myName() };
  // 回覆掉在半路的話，同一份再送一次也收（規則只讓一模一樣的蓋過去）。已經有另一份的，老闆看得到，直接用那一份
  try { await backend.saveSeller(id, d, f.form ? {} : f.shots); } catch (e) {
    const kept = e.code === 'permission-denied' && S.role === 'owner' && (await backend.seller(id).catch(() => null));
    if (!kept) throw e;
    return done(kept);
  }
  recent.set(id, d);
  return done(d);
}
const done = (d) => ({ t: d.t, by: d.by, who: maskName(d.name), signed: !!(d.path || d.form), pics: d.pics || '', form: !!d.form });
export const sellerFail = (e) => (e.code === 'permission-denied' ? '沒存進去。這支手機可能已經有賣家資料了，請老闆看一下' : '沒存進去。賣家資料要有網路才能存，連上再按一次');
// 沒確認的先問一次
export async function sellerOk(f) {
  const miss = LOOK.filter(([k]) => MUST.includes(k) && !f.ticks[k]).map((x) => x[1]);
  return !miss.length || !!(await ask({ title: '還有沒確認的', body: `「${miss.join('」「')}」沒有打勾。來路不明的手機，之後發現是偷的，手機要還人家，店家也可能被告收贓物。`, ok: '還是要收', no: '回去看', red: true }));
}

// 讓渡書上寫保存 5 年，到期老闆的裝置會自動刪掉
const dropPics = (of) => (of ? SIDES.map(([k]) => ({ op: 'delete', path: ['idpics', `${of}-${k}`] })) : []);
export const oldSellerOps = () => (S.whole.phones || []).filter((h) => h.deed && h.deed.t < nowT() - 5 * 366 * 864e5).slice(0, 50).flatMap((h) => [{ op: 'delete', path: ['buys', h.id] }, ...dropPics(h.deed.pics), up('phones', h.id, { deed: null })]);
// 客人自己填的，7 天沒收就刪掉（同意書上這樣寫的）
export const dropSell = (id) => [{ op: 'delete', path: ['sells', id] }, ...dropPics(id)];
export const oldSellOps = () => (S.all.sells || []).filter((x) => x.createdAt < nowT() - 7 * 864e5).slice(0, 30).flatMap((x) => dropSell(x.id));

// ═════════ 證件照片 ═════════

const album = new Map(); // 看過的先留在記憶體，關掉這一頁就沒了，不會存在這台裝置
function Face({ img, name, note, onOpen }) {
  return html`<button type="button" class="thumb card" aria-label=${`放大證件${name}`} disabled=${!img} onClick=${onOpen}>${img ? html`<img src=${img} alt=${`證件${name}`} />` : html`<small>${note}</small>`}</button>`;
}
export function IdPics({ of }) {
  const [pics, setPics] = useState(album.get(of) || null), [big, setBig] = useState('');
  useEffect(() => {
    let on = true;
    if (!album.has(of)) Promise.all(SIDES.map(([k]) => backend.idPic(`${of}-${k}`).then(okPic))).then(([a, b]) => { album.set(of, { a, b }); if (on) setPics({ a, b }); }, (e) => { console.error(e); if (on) setPics({ bad: true }); });
    return () => { on = false; };
  }, [of]);
  return html`<div class="cards">${SIDES.map(([k, name]) => html`<${Face} key=${k} img=${pics?.[k]} name=${name} note=${!pics ? '讀取中' : pics.bad ? '讀不到，檢查一下網路' : `${name}沒有照片`} onOpen=${() => setBig(k)} />`)}</div>
    ${big && html`<${Modal} wide title=${`證件${SIDES.find((x) => x[0] === big)[1]}`} onClose=${() => setBig('')} end=${html`<button class="btn line" onClick=${() => setBig(big === 'a' ? 'b' : 'a')}>看${big === 'a' ? '反面' : '正面'}</button>`}><img class="whole" src=${pics[big]} alt="證件" /></${Modal}>`}`;
}
// 店員自己拍：客人的手機就是要賣的那支、或不方便自己填的時候
function IdShots({ shots, onShot, shop }) {
  const [busy, setBusy] = useState('');
  const take = (k) => async (e) => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    setBusy(k);
    try { onShot(k, await idPhoto(file, markOf(shop))); } catch (x) { console.error(x); toast('這張照片打不開，再拍一次看看', { bad: true }); }
    setBusy('');
  };
  return html`<div class="cards">${SIDES.map(([k, name]) => html`<label key=${k} class="thumb card snap"><input type="file" accept="image/*" capture="environment" aria-label=${`拍證件${name}`} onChange=${take(k)} />${shots[k] ? html`<img src=${shots[k]} alt=${`證件${name}`} /><span class="again">重拍</span>` : html`<small>${busy === k ? '蓋浮水印中…' : `拍證件${name}`}</small>`}</label>`)}</div>`;
}

// ═════════ 表單 ═════════

export function SellerForm({ f, change, h, price, payBy }) {
  const [signing, setSigning] = useState(false), tick = (k) => (e) => change({ ticks: { ...f.ticks, [k]: e.target.checked } });
  const start = () => { const bad = sellerWrong(f, price); if (bad) return toast(bad, { bad: true }); setSigning(true); }, own = f.form;
  return html`<div class="sec"><h3>賣家</h3>
    ${own ? html`<p class="fine">客人自己填的，${showTime(own.t)} 簽名。跟他拿出來的證件對一下，是本人再收。</p><${IdPics} of=${own.id} /><p class="fine">他的簽名</p><div class="his"><${Ink} sign=${own} /></div>${own.words !== sellText() && html`<p class="alert">他簽的內容跟店裡現在的不一樣：${own.words || '（空的）'}</p>`}` : ''}
    <div class="rows">
      <${Row} label="姓名"><input autocomplete="off" maxlength="30" placeholder="照證件寫" value=${f.name} onInput=${(e) => change({ name: e.target.value, sign: null })} /></${Row}>
      <${Row} label="證件號碼" bad hint=${idLooksWrong(f.idNo) ? '檢查碼對不起來，看一下有沒有打錯' : ''}><input class="n" autocomplete="off" autocapitalize="characters" maxlength="20" placeholder=${pictured(f) ? '選填，照片上有' : '身分證、居留證'} value=${f.idNo} onInput=${(e) => change({ idNo: e.target.value, sign: null })} /></${Row}>
      <${Row} label="電話" hint=${f.phone && !okPhone(f.phone) ? '還沒打完' : ''}><input class="n" type="tel" inputmode="numeric" autocomplete="off" value=${showPhone(f.phone)} onInput=${(e) => change({ phone: cleanPhone(e.target.value), sign: null })} /></${Row}>
      <${Row} label="地址"><input autocomplete="off" maxlength="80" placeholder="照證件寫" value=${f.addr} onInput=${(e) => change({ addr: e.target.value, sign: null })} /></${Row}>
      <${Row} group label="購買證明"><${Chips} options=${PROOF} value=${f.proof} onPick=${(proof) => change({ proof })} /></${Row}></div>
    ${!own && html`<${IdShots} shots=${f.shots} shop=${shopAt(h).name} onShot=${(k, img) => change({ shots: { ...f.shots, [k]: img } })} /><p class="fine">證件照片會在這台裝置上先蓋好浮水印才存。</p>`}
    <div class="ticks">${LOOK.map(([k, name]) => html`<label class="tick" key=${k}><input type="checkbox" checked=${!!f.ticks[k]} onChange=${tick(k)} /><span>${name}</span></label>`)}</div>
    ${own && html`<p class=${own.price && price && own.price !== price ? 'alert' : 'fine'}>${own.price && price && own.price !== price ? `他在同意書上寫的是 ${money(own.price)}，跟進價不一樣，先問清楚。` : own.price ? `同意書簽好了，上面寫 ${money(own.price)}。` : '同意書簽好了，上面沒寫價錢。想更保險，可以再請他簽一份有價錢的讓渡書。'}</p>`}
    <div class="acts" style="padding-bottom:12px">${f.sign ? html`<p class="static">${own ? '讓渡書也簽好了' : '簽好了'}</p>` : ''}<button type="button" class=${cx('btn small', (f.sign || own) && 'line')} onClick=${start}>${f.sign ? '重簽' : own ? '再簽讓渡書' : '請賣家簽讓渡書'}</button></div>
    <p class="fine">證件${own || Object.keys(f.shots).length ? '照片、' : ''}號碼和地址，存好以後只有老闆看得到。${own ? '' : '沒簽名也可以先存，印出來再簽。'}</p>
    ${signing && html`<${SignView} title="手機讓渡書" who=${f.name.trim()} rows=${[['手機', [phoneName(h), h.color].filter(Boolean).join('　')], h.imei && ['IMEI', h.imei], ['價錢', `${money(price)}（${payName(payBy)}）`], ['賣方', [f.name.trim(), f.idNo.trim().toUpperCase()].filter(Boolean).join('　')], ['電話', showPhone(f.phone)], f.addr.trim() && ['地址', f.addr.trim()], ['買方', shopAt(h).name]].filter(Boolean)} words=${deedText()} onDone=${(sign) => { setSigning(false); change({ sign }); }} onClose=${() => setSigning(false)} />`}</div>`;
}

// 手機內頁：跟誰收的
export function SellerSec({ h }) {
  const [f, setF] = useState(null), [seen, setSeen] = useState(null), [busy, setBusy] = useState(false), boss = S.role === 'owner', d = h.deed;
  const get = async () => { const v = recent.get(h.id) || (await backend.seller(h.id)); if (!v) throw new Error('none'); return { ...v, words: v.words || deedText() }; };
  const show = async () => { try { setSeen(await get()); } catch (e) { console.error(e); toast('讀不到，檢查一下網路', { bad: true }); } };
  const print = (out) => async () => { try { await out(await get(), h); } catch (e) { console.error(e); toast('讀不到，檢查一下網路', { bad: true }); } };
  const dropShots = async () => { if (await ask({ title: '刪掉證件照片？', body: '客人要求刪除，或你覺得不用留的時候再刪。刪了就找不回來，姓名、電話那些還會留著。', ok: '刪掉照片', red: true })) { album.delete(d.pics); save([...dropPics(d.pics), up('phones', h.id, { deed: { ...d, pics: '' } })], '證件照片刪掉了'); } };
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
  return html`<div class="sec"><h3>跟誰收的</h3>${d ? html`<p>跟 ${d.who} 收的，${showTime(d.t)} ${d.by}經手。${d.signed ? (d.form ? '同意書簽好了。' : '讓渡書簽好了。') : html`<span class="alert">讓渡書還沒簽，印出來給他簽。</span>`}</p>
      ${seen && html`<dl class="facts">${[['姓名', seen.name], ['證件號碼', seen.idNo || (d.pics ? '看證件照片' : '沒填')], ['電話', showPhone(seen.phone)], ['地址', seen.addr || '沒填'], ['價錢', money(seen.price)], ['購買證明', seen.proof || '沒有'], ['核對過', seen.ticks || '沒有勾選'], seen.form && ['同意書', `${showTime(seen.form.t)} 客人自己填的，寫「${seen.form.model}」${seen.form.price ? money(seen.form.price) : '，沒寫價錢'}`]].filter(Boolean).map(([a, b]) => html`<dt>${a}</dt><dd>${b}</dd>`)}</dl>${d.pics && html`<${IdPics} of=${d.pics} />`}`}
      <div class="acts" style="padding:10px 0 12px">${boss && html`<button class="btn small line" onClick=${() => (seen ? setSeen(null) : show())}>${seen ? '收起' : '看賣家資料'}</button>`}${(boss || recent.has(h.id)) && html`${d.form && html`<button class="btn small line" onClick=${print(formOut)}>印同意書</button>`}<button class="btn small line" onClick=${print(deedOut)}>印讓渡書</button>`}${boss && seen && d.pics && html`<button class="btn small line" onClick=${dropShots}>刪掉證件照片</button>`}</div>`
    : html`<p class="fine">跟客人收的二手機，留下賣家資料和讓渡書比較有保障。</p><div class="acts" style="padding-bottom:12px"><button class="btn small line" onClick=${() => setF(blankSeller())}>補賣家資料</button></div>`}</div>`;
}
