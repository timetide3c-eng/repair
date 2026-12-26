// lease.js：租用的店才有的：租到哪一天、快到期的提醒、店名和 LOGO、第一次用的約定。拾機自己用的時候都不會出現
import { okLogo } from './shop.js?v=18';
import { Auto, KEEP, LATE, Logo, Modal, OWNED, Row, S, html, locked, midnight, money, nowT, quit, save, showDate, toast, useRef, useState } from './core.js?v=18';


// 租約現在怎麼樣。until 是最後那一天的半夜。soon 快到了、late 過期但還能用、read 只能看、shut 整個鎖住
export function leaseOf(x = S.lease) {
  if (!x) return { state: 'ok', left: 99 };
  const left = Math.floor((x.until - midnight(nowT())) / 864e5), day = (n) => showDate(x.until + n * 864e5);
  const state = x.shut || left < -KEEP ? 'shut' : locked() ? 'read' : left < 0 ? 'late' : left <= 7 ? 'soon' : 'ok';
  return { state, left, end: showDate(x.until), last: day(LATE), what: x.trial ? '試用' : '租用' };
}
const how = html`<a href="#/s">怎麼續租</a>`;
// 最上面那一條。快到期只跟老闆說，店員不用知道；不能改了才大家都看得到
export function leaseStrip() {
  const { state, left, end, last, what } = leaseOf(), boss = S.role === 'owner';
  if (state === 'read') return html`<p class="strip" role="status">${S.lease.off ? '這家店停用了' : `${what}到期了`}，現在只能看${boss ? '和匯出' : ''}，不能改${boss ? how : '。請跟老闆說'}</p>`;
  if (!boss || state === 'ok') return null;
  return html`<p class="strip" role="status">${state === 'late' ? `${what}到 ${end} 為止，已經過期。${last} 以後只能看，不能改` : `${what}到 ${end}，${left ? `還有 ${left} 天` : '今天到期'}`}${how}</p>`;
}
// 只能看的時候要開新單、進貨
export const lockGate = (r) => locked() && r.id === 'new' && html`<section class="list wide-page"><div class="sheet pickstore"><div class="sec"><h2>現在只能看</h2><p>${S.lease.off ? '這家店停用了' : '租約到期了'}，不能新增東西。以前的資料都還在。</p><div class="acts" style="padding:12px 0 16px"><a class="btn line" href="#/s">${S.role === 'owner' ? '怎麼續租' : '看設定'}</a></div></div></div></section>`;
// 沒有這家店、整個鎖住
export const Gone = () => html`<main class="door"><${Logo} />${S.shop.name ? html`<h1>${S.shop.name}停用了</h1><p>資料先幫你留著。要繼續用，或要拿回資料，請聯絡拾機。</p>` : html`<h1>找不到這家店</h1><p>可能是網址少了幾個字。用自己店裡的書籤再開一次，還是不行就問拾機。</p>`}<p class="own">${OWNED}</p></main>`;
export const Shut = () => html`<main class="door"><${Logo} /><h1>這家店停用了</h1><p>資料先幫你留著。要繼續用，或要拿回資料，請聯絡拾機。</p>${S.role === 'owner' && S.lease.pay && html`<p class="says">${S.lease.pay}</p>`}<button class="btn line" onClick=${() => quit()}>登出</button><p class="own">${OWNED}</p></main>`;

// ═════════ 設定 ═════════

export function LeaseBox() {
  const [open, setOpen] = useState(false), { state, left, end, last, what } = leaseOf(), x = S.lease;
  if (!x) return null;
  return html`<div class="sheet"><div class="sec"><h3>租用</h3>
    <p><b>${x.off ? '停用中' : `${what}到 ${end}`}</b>${x.off ? '' : left > 0 ? `，還有 ${left} 天` : left === 0 ? '，今天到期' : `，過期 ${-left} 天`}${x.fee && !x.trial ? `。月費 ${money(x.fee)}` : ''}</p>
    ${x.pay && html`<p class="says">${x.pay}</p>`}
    <p class="fine">${state === 'read' ? '現在只能看和匯出。續租以後馬上就能照常用，不用重新設定。' : `到期後 7 天內照常用${left < 0 ? `（到 ${last}）` : ''}，之後只能看和匯出，60 天後整個鎖起來。`}店裡的資料是你的，在下面「匯出資料」隨時可以存一份。</p>
    <div class="acts" style="padding-bottom:16px"><button class="btn small line" onClick=${() => setOpen(true)}>看租用約定</button></div></div>${open && html`<${Deal} onClose=${() => setOpen(false)} />`}</div>`;
}

// 圖縮到放得下，存成文字放在店家資訊裡。背景是透明的就留著透明
async function smallLogo(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const w = img.naturalWidth || 300, h = img.naturalHeight || 300;
    for (const k of [1, 0.7, 0.5]) {
      const s = Math.min(1, (420 * k) / w, (200 * k) / h), cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.round(w * s)); cv.height = Math.max(1, Math.round(h * s));
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      for (const out of [cv.toDataURL('image/png'), cv.toDataURL('image/webp', 0.85), cv.toDataURL('image/jpeg', 0.85)]) if (out.length < 45e3 && okLogo(out)) return out;
    }
    throw new Error('big');
  } finally { URL.revokeObjectURL(url); }
}
export function BrandBox() {
  const [busy, setBusy] = useState(false), pick = useRef();
  const store = (data, msg) => save([{ op: 'merge', path: ['config', 'shop'], data }], msg);
  const take = async (e) => {
    const [f] = e.target.files; e.target.value = '';
    if (!f) return;
    setBusy(true);
    try { store({ logo: await smallLogo(f) }, 'LOGO 換好了'); } catch (x) { console.error(x); toast('這張圖打不開，換一張 PNG 或 JPG 試試', { bad: true }); }
    setBusy(false);
  };
  return html`<div class="sheet"><div class="sec"><h3>店名和 LOGO</h3><p class="fine">客人的頁面、單子、收據、你自己的後台都用這個。</p>
    <${Row} label="店名"><${Auto} value=${S.shop.name} maxlength="20" onSave=${(name) => (name ? store({ name }, '店名換好了') : false)} /></${Row}>
    <${Row} group label="LOGO" hint=${okLogo(S.shop.logo) ? '' : '還沒放圖，先用店名的第一個字'}><div class="brandrow"><${Logo} /><span class="acts tight"><button class="btn small line" disabled=${busy || locked()} onClick=${() => pick.current.click()}>${busy ? '處理中…' : okLogo(S.shop.logo) ? '換一張' : '放一張圖'}</button>${okLogo(S.shop.logo) && html`<button class="btn small line" onClick=${() => store({ logo: '' }, 'LOGO 拿掉了')}>拿掉</button>`}</span><input ref=${pick} type="file" accept="image/*" hidden onChange=${take} /></div></${Row}></div></div>`;
}

// ═════════ 租用約定 ═════════
// 第一次設定老闆帳號的時候要勾同意，誰、什麼時候、哪一版會記在 config/deal。改內容的時候 DEAL_V 要加 1

export const DEAL_V = 1;
const DEAL = [
  '系統是拾機手機現場快速維修做的，著作權是拾機的。你租的是使用權：不能複製、改作、轉租、轉賣，也不能照著做一套一樣的。',
  '你店裡的資料（客戶、維修單、庫存、帳）是你的，在「設定」隨時可以整份匯出。',
  '資料放在 Google 的雲端，由拾機代管和備份。拾機不會拿去用，也不會給別人。要修問題、一定得看到的時候，會先跟你說。',
  '客人的個資是你的店收的。客人要看、要改、要刪，由你處理，系統裡都有按鈕。拾機只照你的意思保管。',
  '月費先付。到期後 7 天內照常用，之後只能看和匯出，60 天後整個鎖起來，90 天後資料會刪掉。不租了就用到付過的那一天。',
  'Google 或網路故障、停電、裝置壞掉造成的損失，拾機不負責。系統本身有問題，拾機會盡快修好。',
];
export const Deal = ({ onClose }) => html`<${Modal} title="租用約定" onClose=${onClose} end=${html`<button class="btn full" onClick=${onClose}>看完了</button>`}><ol class="deal">${DEAL.map((x, i) => html`<li key=${i}>${x}</li>`)}</ol></${Modal}>`;
