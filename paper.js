// paper.js：列印。收據（感熱紙或一般紙）、讓渡書、櫃檯立牌。標籤在 label.js
import { Logo, Modal, OPEN, Row, S, backend, customerOf, device, dueOf, gotOf, html, money, pad, payName, paysOf, set, shopAt, shopKey, showDate, showPhone, tail, toast, useEffect, useState, useStore, wall, warrantyEnd } from './core.js?v=16';
import { LabelButton, LabelSettings, ticketTag } from './label.js?v=16';
import { Ink, agreeText, checkRows } from './check.js?v=16';
import { batteryText, phoneName } from './phones.js?v=16';
import { checkSet, codeOf, linkOf } from './cards.js?v=16';

// 用的是瀏覽器自己的列印，電腦裝得起來的印表機都能用。用什麼紙每台裝置自己記，因為每台接的印表機不一樣。

const KEY = shopKey('shiji-print'); // 印表機是這台裝置的事，示範版也用同一份
export const prefs = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
export const keep = (patch) => { try { localStorage.setItem(KEY, JSON.stringify({ ...prefs(), ...patch })); } catch {} set({}); };
const PAPERS = { 80: '感熱紙 80mm', 58: '感熱紙 58mm', a4: '一般紙 A4' };
const full = (t) => { const d = wall(t); return `${d.getUTCFullYear()}/${d.getUTCMonth() + 1}/${d.getUTCDate()}`; };
const hour = (t) => { const d = wall(t); return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };

// ═════════ 印出來 ═════════

const frame = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
let page;
// w、h：紙多大（mm）。感熱紙是一捲，沒給 h 就量內容多長，不然會多吐一截白的、或被切掉
export async function printOut(body, { w, h, margin = 0 } = {}) {
  page ||= document.head.appendChild(document.createElement('style'));
  set({ paper: body });
  await frame();
  const box = document.querySelector('.print');
  await Promise.all([...box.querySelectorAll('img')].map((i) => i.decode().catch(() => {})));
  box.classList.add('measure');
  if (w && !h) h = Math.ceil((box.firstElementChild.getBoundingClientRect().height * 25.4) / 96) + 6;
  box.classList.remove('measure');
  page.textContent = `@page { size: ${w ? `${w}mm ${h}mm` : 'A4'}; margin: ${margin}mm }`;
  print();
}
export function PrintRoom() {
  useStore();
  return html`<div class="print">${S.paper}</div>`;
}

export function useQr(text) {
  const [svg, setSvg] = useState(null);
  useEffect(() => { let on = true; import('./lib-qr.js?v=16').then((m) => on && setSvg(m.qrSvg(text))); return () => { on = false; }; }, [text]);
  return svg && html`<svg viewBox=${`0 0 ${svg.size} ${svg.size}`} role="img" aria-label="客人填單 QR 碼" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff" /><path d=${svg.path} fill="#000" /></svg>`;
}
const qrOf = async (text) => { const { qrSvg } = await import('./lib-qr.js?v=16'), q = qrSvg(text); return html`<svg class="qrcode" viewBox=${`3 3 ${q.size - 6} ${q.size - 6}`} shape-rendering="crispEdges" aria-hidden="true"><path d=${q.path} /></svg>`; };

// ═════════ 收據 ═════════

// 有金額的那一段，金額靠右對齊
const Rows = ({ rows }) => html`<dl class=${rows.some((r) => r && /\$\d/.test(r[1])) ? 'figs' : ''}>${rows.filter((r) => r && r[1] !== '' && r[1] != null).map(([k, v, big]) => html`<dt>${k}</dt><dd class=${big ? 'big' : ''}>${v}</dd>`)}</dl>`;
function Receipt({ size, title, no, blocks, words, sign, name, foot, code, of }) {
  const s = shopAt(of);
  return html`<div class="slipout" data-size=${size}>
    <header><${Logo} /><div><h1>${s.name}</h1><p>${[s.tel, s.hours].filter(Boolean).map((x) => html`<span key=${x}>${x}</span> `)}</p><p>${s.addr}</p></div></header>
    <h2><span>${title}</span><b>${no}</b></h2>
    ${blocks.filter((b) => b.length).map((rows, i) => html`<${Rows} key=${i} rows=${rows} />`)}
    ${words && html`<div class="words">${words.split('\n').filter((x) => x.trim()).map((x, i) => html`<p key=${i}>${x}</p>`)}</div>`}
    ${sign !== undefined && html`<div class="signed"><span>${name || '客人'} 簽名</span>${sign ? html`<${Ink} sign=${sign} />` : html`<i></i>`}</div>`}
    ${code && html`<div class="look">${code.qr}<div><p>掃碼看維修進度、花費和保固</p><p>${code.text ? html`第一次用，查詢碼 <b>${code.text}</b>` : '用您的電話和密碼登入'}</p></div></div>`}
    <footer>${[foot].flat().filter(Boolean).map((x, i) => html`<p key=${i}>${x}</p>`)}</footer></div>`;
}
const slipOut = (size, props) => printOut(html`<${Receipt} size=${size} ...${props} />`, size === 'a4' ? { margin: 12 } : { w: +size });
// 先問一下他設好密碼了沒（網路慢就不等），設好的就不用印查詢碼
async function lookup(who) {
  if (!linkOf(who)) return null;
  await Promise.race([checkSet(who), new Promise((ok) => setTimeout(ok, 1500))]);
  const c = S.byCustomer.get(who.id) || who;
  return { text: codeOf(c), qr: await qrOf(linkOf(c)) };
}
const NOTE = '這張是明細，不是統一發票。';
const who = (c) => [c.name || '沒留姓名', c.phone && `末三碼 ${tail(c.phone)}`].filter(Boolean).join('　');
const gear = (t) => [['客人', who(customerOf(t))], ['手機', [device(t), t.color].filter(Boolean).join('　')], ['IMEI', t.imei]];

// 收件時給客人的那一張
async function intakeSlip(size, t) {
  const c = customerOf(t), k = t.check, sheet = k?.sign ? await backend.signature(k.sign).catch(() => null) : null;
  await slipOut(size, {
    of: t, title: '維修單', no: t.no, name: c.name, code: await lookup(c),
    blocks: [[['收件', `${full(t.createdAt)} ${hour(t.createdAt)}`], ...gear(t), ['故障', (t.issues || []).join('、')], ['說明', t.desc], t.redo && ['回修', `原單 ${t.redo.no}`]], k ? checkRows(k) : [],
      [['報價', t.price == null ? '檢測後再通知' : money(t.price)], t.deposit > 0 && ['已收訂金', `${money(gotOf(t))}（${payName(t.depositBy)}）`], t.price != null && gotOf(t) > 0 && ['尾款', money(dueOf(t)), true]]],
    words: sheet?.words || agreeText(), sign: sheet || null, foot: ['取件時報手機末三碼，或帶這一張。'],
  });
}
// 取件結案給客人的收據
async function doneSlip(size, t) {
  const got = (t.paid ?? dueOf(t)) + gotOf(t), end = warrantyEnd(t), back = t.status === 'returned', tailPaid = t.paid ?? dueOf(t);
  await slipOut(size, {
    of: t, title: back ? '退件單' : '維修收據', no: t.no, code: await lookup(customerOf(t)),
    blocks: [[['取件', `${full(t.closedAt)} ${hour(t.closedAt)}`], ...gear(t), [back ? '沒有維修' : '維修', (t.issues || []).filter((x) => x !== '其他').join('、') || t.desc]],
      [t.deposit > 0 && ['訂金', `${showDate(t.depositAt || t.createdAt)} ${payName(t.depositBy)} ${money(t.deposit)}`], ...paysOf(t).map((p) => [p.amount < 0 ? '退款' : p.kind === 'deposit' ? '加收訂金' : '收款', `${showDate(p.t)} ${payName(p.by)} ${money(p.amount)}`]), !!tailPaid && [tailPaid < 0 ? '退款' : '取件收', `${payName(t.payBy)} ${money(tailPaid)}`], ['總共', money(got), true], t.owe > 0 && ['還欠', money(t.owe)]],
      back ? [] : [['保固', end ? `到 ${full(end)}` : '沒有保固'], ['說明', end ? S.shop.terms : '']]],
    foot: [end && !back && '保固期間回來，報手機末三碼就可以。', NOTE],
  });
}
export async function saleSlip(size, x) {
  const c = customerOf(x), sum = x.items.reduce((a, i) => a + i.qty * i.price, 0);
  await slipOut(size, { of: x, title: '銷售收據', no: '', code: x.customerId ? await lookup(c) : null,
    blocks: [[['日期', `${full(x.at || x.createdAt)} ${hour(x.at || x.createdAt)}`], x.customerId && ['客人', who(c)]], x.items.map((i) => [i.qty > 1 ? `${i.name} ×${i.qty}` : i.name, money(i.qty * i.price)]), [sum !== x.total && ['原價', money(sum)], ['總共', money(x.total), true], ['付款', payName(x.payBy)]]],
    foot: [NOTE] });
}
export async function phoneSlip(size, h) {
  const c = customerOf(h), end = warrantyEnd(h);
  await slipOut(size, { of: h, title: '手機銷售單', no: '', name: c.name, sign: null, code: h.customerId ? await lookup(c) : null,
    blocks: [[['日期', full(h.soldAt)], h.customerId && ['客人', who(c)], ['手機', phoneName(h)], ['顏色', h.color], ['版本', h.ver], ['機況', [h.kind, h.look, h.kind !== '全新' && batteryText(h) && `電池 ${batteryText(h)}`].filter(Boolean).join('　')], ['IMEI', h.imei]], [['售價', money(h.soldPrice), true], ['付款', payName(h.payBy)], ['保固', end ? `到 ${full(end)}` : '沒有保固'], ['說明', end ? S.shop.terms : '']]],
    foot: [NOTE] });
}

// ═════════ 讓渡書 ═════════

export const deedOut = (d, h) => printOut(html`<div class="deedout"><h1>手機讓渡書</h1>
  <p>${d.name}（以下稱賣方）把下面這支手機賣給 ${shopAt(h).name}（以下稱店家）：</p>
  <${Rows} rows=${[['手機', d.title], ['IMEI', d.imei || '沒有填'], ['價錢', `${money(d.price)}（${payName(d.payBy)}）`], ['日期', full(d.t)], ['購買證明', d.proof || '沒有']]} />
  <h2>賣方確認</h2><ol>${String(d.words || '').split('\n').filter((x) => x.trim()).map((x, i) => html`<li key=${i}>${x}</li>`)}</ol>
  <h2>賣方資料</h2><${Rows} rows=${[['姓名', d.name], ['證件號碼', d.idNo], ['電話', showPhone(d.phone)], ['地址', d.addr || '沒有填'], ['店家核對', (d.ticks || '').split('、').filter(Boolean).join('、') || '沒有勾選']]} />
  <div class="sides"><div><span>賣方簽名</span>${d.path ? html`<${Ink} sign=${d} />` : html`<i></i>`}</div><div><span>店家經手</span><b>${d.by}</b></div></div>
  <footer>${[shopAt(h).name, shopAt(h).addr, shopAt(h).tel].filter(Boolean).join('　')}</footer></div>`, { margin: 18 });

// ═════════ 立牌 ═════════

const Stand = ({ qr, name }) => html`<div class="card"><${Logo} big /><h1>維修請先掃碼填單</h1>${qr}<p>填完跟店員報手機末三碼</p><p><b>${name}</b></p></div>`;
export const standOut = async (url, name) => printOut(html`<${Stand} qr=${await qrOf(url)} name=${name} />`, { margin: 10 });

// ═════════ 按鈕和設定 ═════════

// 第一次按的時候先問用什麼紙，之後就直接印
export function PrintButton({ label, job }) {
  const [ask, setAsk] = useState(false);
  const go = async (size) => { try { await job(size); } catch (e) { console.error('列印', e); toast('印不出來，檢查一下網路再試一次', { bad: true }); } };
  return html`<button type="button" class="btn small line" onClick=${() => { const size = prefs().slip; if (size) go(size); else setAsk(true); }}>${label}</button>${ask && html`<${Modal} title="用什麼紙印？" onClose=${() => setAsk(false)}>
    <div class="stack">${Object.entries(PAPERS).map(([k, name]) => html`<button key=${k} class="btn line full" onClick=${() => { keep({ slip: k }); setAsk(false); go(k); }}>${name}</button>`)}</div>
    <p class="fine" style="padding-top:12px">這台裝置會記住，之後在「設定」的「列印」可以改。</p></${Modal}>`}`;
}
export function PaperSettings() {
  const t = S.tickets.find((x) => x.status !== 'closed') || S.tickets[0];
  return html`<div class="sheet"><div class="sec"><h3>列印</h3><p class="fine">只改這台裝置。</p>
    <${Row} label="收據的紙" hint="先在電腦裝好印表機，列印視窗裡的紙張大小選一樣的。"><select value=${prefs().slip || ''} onChange=${(e) => keep({ slip: e.target.value })}><option value="">印的時候再問</option>${Object.entries(PAPERS).map(([k, name]) => html`<option key=${k} value=${k}>${name}</option>`)}</select></${Row}>
    ${t && html`<div class="acts" style="padding:10px 0 14px"><${PrintButton} label="試印收據" job=${(s) => intakeSlip(s, t)} /></div>`}
    <${LabelSettings} t=${t} /></div></div>`;
}
const tag = (t) => (w, h, k) => ticketTag(t, w, h, k);
export const TicketPrints = ({ t }) => (OPEN.includes(t.status) ? html`<${PrintButton} label="印維修單" job=${(s) => intakeSlip(s, t)} /><${LabelButton} name=${`${t.no} ${device(t)}`} draw=${tag(t)} />` : html`<${PrintButton} label="印收據" job=${(s) => doneSlip(s, t)} />`);
