// paper.js：列印。收據（感熱紙或一般紙）、讓渡書、櫃檯立牌。標籤在 label.js
import { Logo, Modal, OPEN, Row, S, backend, buyOf, countOf, customerOf, device, dueOf, gotOf, html, money, nowT, pad, payName, paysOf, sameStore, set, shopAt, shopKey, showDate, showPhone, storeAt, tagOf, tail, toast, useEffect, useState, useStore, wall, warrantyEnd, isCare, isFree } from './core.js?v=39';
import { LabelButton, LabelSettings, SLIPS, Sizes, inkOf, makeCode, sideOf, slipTag, ticketTag, useLabel } from './label.js?v=39';
import { Ink, agreeText, checkRows } from './check.js?v=39';
import { batteryText, phoneName } from './phones.js?v=39';
import { checkSet, codeOf, linkOf, scanOf } from './cards.js?v=39';

// 用的是瀏覽器自己的列印，電腦裝得起來的印表機都能用。用什麼紙每台裝置自己記，因為每台接的印表機不一樣。

const KEY = shopKey('shiji-print'); // 印表機是這台裝置的事，示範版也用同一份
export const prefs = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
export const keep = (patch) => { try { localStorage.setItem(KEY, JSON.stringify({ ...prefs(), ...patch })); } catch {} set({}); };
const PAPERS = [['80', '感熱紙 80mm'], ['58', '感熱紙 58mm'], ['a4', '一般紙 A4'], ['big', '出貨單標籤'], ['tag', '精臣標籤機']], BIG = '100×150';
const paperName = ([k, name]) => (k === 'big' ? `${name} ${(prefs().big || BIG).split('×').map((x) => x / 10).join('×')} 公分` : name);
const full = (t) => { const d = wall(t); return `${d.getUTCFullYear()}/${d.getUTCMonth() + 1}/${d.getUTCDate()}`; };
const hour = (t) => { const d = wall(t); return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };

// ═════════ 印出來 ═════════

const frame = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
let page;
// w、h：紙多大（mm）。感熱紙是一捲，沒給 h 就量內容多長，不然會多吐一截白的、或被切掉。fit：字從多大縮到多小（pt），縮到剛好一張。area：放內容的地方多大，沒寫就是整張紙
export async function printOut(body, { w, h, margin = 0, fit, area = [w, h] } = {}) {
  page ||= document.head.appendChild(document.createElement('style'));
  set({ paper: body, papers: (S.papers || 0) + 1 });
  await frame();
  const box = document.querySelector('.print');
  await Promise.all([...box.querySelectorAll('img')].map((i) => i.decode().catch(() => {})));
  box.classList.add('measure');
  const one = box.firstElementChild, tall = () => (one.getBoundingClientRect().height * 25.4) / 96;
  if (fit) {
    one.style.width = `${area[0]}mm`;
    for (let f = fit[0]; f >= fit[1]; f -= 0.25) { one.style.setProperty('--f', `${f}pt`); if (tall() <= area[1] - 0.5) break; }
    let z = 1;
    while (tall() * z > area[1] - 0.5 && z > 0.4) { z -= 0.02; one.style.width = `${area[0] / z}mm`; one.style.setProperty('--z', z); }
    if (z < 1) one.style.zoom = z; // 字縮到最小還是放不下，就整張等比例縮
  }
  if (w && !h) h = Math.max(Math.ceil(tall()) + 6, w + 1);
  box.classList.remove('measure');
  page.textContent = `@page { size: ${w ? `${w}mm ${h}mm` : 'A4'}; margin: ${margin}mm }`;
  openPrint();
}
// iPhone、Mac 的 Safari 有個老毛病：跟資料庫連著線的時候，print() 會一直等，畫面完全沒反應（WebKit 136335）。execCommand 不會等。
// iPhone 版的 Chrome 把 print() 換成自己的，那就照它的走
const APPLE = /^Apple/.test(navigator.vendor), IPHONE = APPLE && navigator.maxTouchPoints > 0;
function openPrint() {
  let seen = false;
  const yes = () => { seen = true; };
  addEventListener('beforeprint', yes, { once: true });
  if (!(APPLE && /\[native code\]/.test(Function.prototype.toString.call(window.print)) && document.execCommand('print'))) print();
  if (IPHONE) setTimeout(() => { removeEventListener('beforeprint', yes); if (!seen) toast('沒有跳出列印？用 Safari 打開後台，再印一次', { bad: true }); }, 3500);
}
export function PrintRoom() {
  useStore();
  return html`<div class="print" key=${S.papers}>${S.paper}</div>`; // 每次都是新的一塊，上一張縮小過的不會留著
}

export function useQr(text) {
  const [svg, setSvg] = useState(null);
  useEffect(() => { let on = true; import('./lib-qr.js?v=39').then((m) => on && setSvg(m.qrSvg(text))); return () => { on = false; }; }, [text]);
  return svg && html`<svg viewBox=${`0 0 ${svg.size} ${svg.size}`} role="img" aria-label="客人填單 QR 碼" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff" /><path d=${svg.path} fill="#000" /></svg>`;
}
// 單子上的方塊碼。一格要剛好是整數個點（收據機、標籤機都是一毫米 8 個點），印出來每格才會一樣寬。max：最寬幾毫米。字縮小的時候它不跟著縮（--z）
const qrOf = async (text) => {
  const code = await makeCode(text);
  return (max) => {
    const side = sideOf(code, max), u = (side * 8) / (code.n + 2), long = `calc(${side}mm / var(--z, 1))`;
    return html`<svg class="qrcode" viewBox=${`0 0 ${side * 8} ${side * 8}`} style=${`width:${long};height:${long}`} shape-rendering="crispEdges" aria-hidden="true"><path d=${inkOf(code, u).map(([x, y, w, h]) => `M${x + u} ${y + u}h${w}v${h}h-${w}z`).join('')} /></svg>`;
  };
};

// ═════════ 收據 ═════════

// sums：這一段是金額，靠右對齊、不換行。要自己標，不能看有沒有「$」：客人寫的說明裡也會有
const sums = (rows) => Object.assign(rows, { sums: true });
const Rows = ({ rows }) => html`<dl class=${rows.sums ? 'figs' : rows.nums ? 'nums' : ''}>${rows.filter((r) => r && r[1] !== '' && r[1] != null).map(([k, v, big]) => html`<dt>${k}</dt><dd class=${big ? 'big' : ''}>${v}</dd>`)}</dl>`;
function Receipt({ size, wide, title, no, blocks, words, sign, name, foot, code, of }) {
  const s = shopAt(of);
  return html`<div class="slipout" data-size=${size} data-code=${code ? '' : null} style=${wide ? `width:${wide}mm` : null}>
    <header><${Logo} /><div><h1>${s.name}</h1><p>${[s.tel, s.hours].filter(Boolean).map((x) => html`<span key=${x}>${x}</span> `)}</p><p>${s.addr}</p></div></header>
    <h2><span>${title}</span><b>${no}</b></h2>
    ${blocks.filter((b) => b.length).map((rows, i) => html`<${Rows} key=${i} rows=${rows} />`)}
    ${words && html`<div class="words">${words.split('\n').filter((x) => x.trim()).map((x, i) => html`<p key=${i}>${x}</p>`)}</div>`}
    ${sign !== undefined && html`<div class="signed"><span>${name || '客人'} 簽名</span>${sign ? html`<${Ink} sign=${sign} />` : html`<i></i>`}</div>`}
    ${code && html`<div class="look">${code.qr(size === 'big' ? Math.min(23.4, wide * 0.26) : size === '58' ? 23.4 : 27.2)}<div><p>掃碼看${size === 'big' ? '進度' : '維修進度、花費和保固'}</p><p>${code.text ? html`${size === 'big' ? '' : '第一次用，'}查詢碼 <b>${code.text}</b>` : '用你的電話和密碼登入'}</p></div></div>`}
    <footer>${[foot].flat().filter(Boolean).map((x, i) => html`<p key=${i}>${x}</p>`)}</footer></div>`;
}
// 標籤機要先畫成圖，回傳「怎麼畫」，按鈕再接著問大小、送出去
function slipOut(size, props) {
  if (size === 'tag') return (w, h, k) => slipTag({ ...props, shop: shopAt(props.of) }, w, h, k);
  const [w, h] = (prefs().big || BIG).split('×').map(Number), big = size === 'big';
  return printOut(html`<${Receipt} size=${size} wide=${big && w} ...${props} />`, big ? { w, h, fit: [12.5, 6.5] } : size === 'a4' ? { margin: 12, fit: [11.5, 8], area: [150, 273] } : { w: +size });
}
// 先問一下他設好密碼了沒（網路慢就不等），設好的就不用印查詢碼
async function lookup(who) {
  if (!linkOf(who)) return null;
  await Promise.race([checkSet(who), new Promise((ok) => setTimeout(ok, 1500))]);
  const c = S.byCustomer.get(who.id) || who;
  return { text: codeOf(c), link: linkOf(c), scan: scanOf(c), qr: await qrOf(scanOf(c)) };
}
const NOTE = '這張是明細，不是統一發票。';
const who = (c) => [c.name || '沒留姓名', c.phone && `末三碼 ${tail(c.phone)}`].filter(Boolean).join('　');
const gear = (t) => [['客人', who(customerOf(t))], ['手機', [device(t), t.color].filter(Boolean).join('　')], ['IMEI', t.imei]];

// 收件時給客人的那一張
async function intakeSlip(size, t) {
  const c = customerOf(t), k = t.check, sheet = k?.sign ? await backend.signature(k.sign).catch(() => null) : null;
  return slipOut(size, {
    of: t, title: '維修單', no: t.no, name: c.name, code: await lookup(c),
    blocks: [[['收件', `${full(t.createdAt)} ${hour(t.createdAt)}`], ...gear(t), t.contact && ['聯絡電話', showPhone(t.contact)], ['故障', (t.issues || []).join('、')], ['說明', t.desc], isCare(t) && ['出保固', `原單 ${t.redo.no}`]], k ? checkRows(k) : [],
      sums([['報價', isFree(t) ? '保固內，不收費' : t.price == null ? '檢測後再通知' : money(t.price)], t.deposit > 0 && ['已收訂金', `${money(gotOf(t))}${paysOf(t).length ? '' : `（${payName(t.depositBy)}）`}`], t.price != null && gotOf(t) > 0 && ['尾款', money(dueOf(t)), true]])],
    words: sheet?.words || agreeText(), sign: sheet || null, foot: ['取件時報手機末三碼，或帶這一張。'],
  });
}
// 取件結案給客人的收據
async function doneSlip(size, t) {
  const got = (t.paid ?? dueOf(t)) + gotOf(t), end = warrantyEnd(t), back = t.status === 'returned', tailPaid = t.paid ?? dueOf(t);
  return slipOut(size, {
    of: t, title: back ? '退件單' : '維修收據', no: t.no, code: await lookup(customerOf(t)),
    blocks: [[['取件', `${full(t.closedAt)} ${hour(t.closedAt)}`], ...gear(t), [back ? '沒有維修' : '維修', (t.issues || []).filter((x) => x !== '其他').join('、') || t.desc]],
      sums([t.deposit > 0 && ['訂金', `${showDate(t.depositAt || t.createdAt)} ${payName(t.depositBy)} ${money(t.deposit)}`], ...paysOf(t).map((p) => [p.amount < 0 ? '退款' : p.kind === 'deposit' ? '加收訂金' : '收款', `${showDate(p.t)} ${payName(p.by)} ${money(p.amount)}`]), !!tailPaid && [tailPaid < 0 ? '退款' : '取件收', `${payName(t.payBy)} ${money(tailPaid)}`], ['總共', isFree(t) && !back ? '保固內，不收費' : money(got), true], t.owe > 0 && ['還欠', money(t.owe)]]),
      back ? [] : [['保固', end ? `到 ${full(end)}` : '沒有保固'], ['說明', end ? S.shop.terms : '']]],
    foot: [end && !back && '保固期間回來，報手機末三碼就可以。', NOTE],
  });
}
export async function saleSlip(size, x) {
  const c = customerOf(x), sum = x.items.reduce((a, i) => a + i.qty * i.price, 0);
  return slipOut(size, { of: x, title: '銷售收據', no: '', code: x.customerId ? await lookup(c) : null,
    blocks: [[['日期', `${full(x.at || x.createdAt)} ${hour(x.at || x.createdAt)}`], x.customerId && ['客人', who(c)]], sums(x.items.map((i) => [i.qty > 1 ? `${i.name} ×${i.qty}` : i.name, money(i.qty * i.price)])), sums([sum !== x.total && ['原價', money(sum)], ['總共', money(x.total), true], ['付款', payName(x.payBy)]])],
    foot: [NOTE] });
}
export async function phoneSlip(size, h) {
  const c = customerOf(h), end = warrantyEnd(h);
  return slipOut(size, { of: h, title: '手機銷售單', no: '', name: c.name, sign: null, code: h.customerId ? await lookup(c) : null,
    blocks: [[['日期', full(h.soldAt)], h.customerId && ['客人', who(c)], ['手機', phoneName(h)], ['顏色', h.color], ['版本', h.ver], ['機況', [h.kind, h.look, h.kind !== '全新' && batteryText(h) && `電池 ${batteryText(h)}`].filter(Boolean).join('　')], ['IMEI', h.imei]], sums([['售價', money(h.soldPrice), true], ['付款', payName(h.payBy)]]), [['保固', end ? `到 ${full(end)}` : '沒有保固'], ['說明', end ? S.shop.terms : '']]],
    foot: [NOTE] });
}

// 一包退給廠商的：裡面有哪幾件、什麼問題、哪天進的貨。放進袋子或貼在外面。不印金額
export function ngSlip(size, vendor, list) {
  const one = list.every((r) => sameStore(r, list[0])), name = (r) => `${one ? '' : `${tagOf(r)} `}${r.name}${r.qty > 1 ? ` ×${r.qty}` : ''}`, more = (r) => { const buy = buyOf(r); return [r.reason, buy && `${showDate(buy.date)} 進貨${buy.no ? `，單號 ${buy.no}` : ''}`].filter(Boolean).join('，'); };
  const head = [['退給', vendor, true], ['日期', full(nowT())]], d = { of: one ? list[0] : undefined, title: '退貨單', no: `共 ${countOf(list)} 件`, foot: ['處理好請跟我們說一聲，謝謝。'] };
  // 標籤紙：放得下幾件就寫幾件，問題和進貨日期放不下就不印
  if (size === 'tag') return (w, h, k) => { const most = Math.max(2, Math.floor((h - 14) / 3.4)), show = list.length > most ? list.slice(0, most - 1) : list; return slipTag({ ...d, foot: [], shop: shopAt(d.of), blocks: [head.map((x) => x.slice(0, 2)), [...show.flatMap((r, i) => [[`${i + 1}.`, name(r)], ['說明', more(r)]]), show.length < list.length && ['還有', `${countOf(list.slice(show.length))} 件`]]] }, w, h, k); };
  return slipOut(size, { ...d, blocks: [head, Object.assign(list.map((r, i) => [`${i + 1}.`, html`${name(r)}${more(r) && html`<small>${more(r)}</small>`}`]), { nums: true })] });
}

// ═════════ 讓渡書 ═════════

// 整張的文件（讓渡書、同意書、立牌）：平常印 A4。單據用紙選「出貨單標籤」的店沒有一般印表機，就縮成剛好一張標籤
const onBig = () => prefs().slip === 'big';
const sheet = (margin, fit) => { const [w, h] = (prefs().big || BIG).split('×').map(Number); return onBig() ? { w, h, fit } : { margin, fit: [12, 8.5], area: [210 - 2 * margin, 297 - 2 * margin] }; };
// 調到別家店以後再印，買方還是當時收的那一家
const bought = (h) => shopAt({ store: storeAt(h, h.madeAt || h.createdAt) });
export const deedOut = (d, h) => printOut(html`<div class="deedout" data-size=${onBig() ? 'big' : null}><h1>手機讓渡書</h1>
  <p>${d.name}（以下稱賣方）把下面這支手機賣給 ${bought(h).name}（以下稱店家）：</p>
  <${Rows} rows=${[['手機', d.title], ['IMEI', d.imei || '沒有填'], ['價錢', `${money(d.price)}（${payName(d.payBy)}）`], ['日期', full(d.t)], ['購買證明', d.proof || '沒有']]} />
  <h2>賣方確認</h2><ol>${String(d.words || '').split('\n').filter((x) => x.trim()).map((x, i) => html`<li key=${i}>${x}</li>`)}</ol>
  <h2>賣方資料</h2><${Rows} rows=${[['姓名', d.name], ['證件號碼', d.idNo || (d.pics ? '看證件照片' : '沒有填')], ['電話', showPhone(d.phone)], ['住址', d.addr || '沒有填'], ['店家核對', (d.ticks || '').split('、').filter(Boolean).join('、') || '沒有勾選']]} />
  <div class="sides"><div><span>賣方簽名</span>${d.path ? html`<${Ink} sign=${d} />` : html`<i></i>`}</div><div><span>店家經手</span><b>${d.by}</b></div></div>
  <footer>${[bought(h).name, bought(h).addr, bought(h).tel].filter(Boolean).map((x) => html`<span key=${x}>${x}</span> `)}</footer></div>`, sheet(18, [11, 6.5]));

// 客人自己填的回收同意書：上面是他簽的當下寫的，下面才是店家後來登記的，兩邊分開才不會變成他沒簽過的內容
export const formOut = (d, h) => printOut(html`<div class="deedout" data-size=${onBig() ? 'big' : null}><h1>手機回收同意書</h1>
  <p>${d.form.name}（以下稱賣方）要把手機賣給 ${bought(h).name}（以下稱店家）：</p>
  <${Rows} rows=${[['手機', d.form.model], ['價錢', d.form.price ? money(d.form.price) : '簽的時候還沒寫'], ['日期', `${full(d.form.t)} ${hour(d.form.t)}`], ['姓名', d.form.name], ['電話', showPhone(d.form.phone)], ['住址', d.form.addr]]} />
  <h2>賣方同意</h2><ol>${String(d.form.words || '').split('\n').filter((x) => x.trim()).map((x, i) => html`<li key=${i}>${x}</li>`)}</ol>
  <div class="sides"><div><span>賣方簽名</span><${Ink} sign=${d.form} /></div><div><span>店家經手</span><b>${d.by}</b></div></div>
  <h2>店家登記</h2><${Rows} rows=${[['手機', d.title], ['IMEI', d.imei || '沒有填'], ['付給賣方', `${money(d.price)}（${payName(d.payBy)}）`], ['收購日', full(d.t)], ['證件號碼', d.idNo || (d.pics ? '看證件照片' : '沒有填')], ['店家核對', (d.ticks || '').split('、').filter(Boolean).join('、') || '沒有勾選']]} />
  <footer>${[bought(h).name, bought(h).addr, bought(h).tel].filter(Boolean).map((x) => html`<span key=${x}>${x}</span> `)}</footer></div>`, sheet(18, [11, 6.5]));

// ═════════ 立牌 ═════════

const Stand = ({ qr, name, title, sub }) => html`<div class="card"><${Logo} big /><h1>${title}</h1>${qr}<p>${sub}</p><p><b>${name}</b></p></div>`;
export const standOut = async (url, name, title, sub) => { const { path, size } = (await import('./lib-qr.js?v=39')).qrSvg(url), qr = html`<svg viewBox=${`3 3 ${size - 6} ${size - 6}`} shape-rendering="crispEdges" aria-hidden="true"><path d=${path} /></svg>`; return printOut(html`<${Stand} qr=${qr} name=${name} title=${title} sub=${sub} />`, sheet(10, [12, 12])); }; // 這一張的方塊碼很大，跟著整張縮放就好

// ═════════ 按鈕和設定 ═════════

// 第一次按的時候先問用什麼紙，之後就直接印
export function PrintButton({ label, job, name = label }) {
  const [ask, setAsk] = useState(false), tag = useLabel(name.replace(/^印/, ''), 'slipSize');
  const go = async (size) => { try { const draw = await job(size); if (draw) tag.start(draw); } catch (e) { console.error('列印', e); toast('印不出來，檢查一下網路再試一次', { bad: true }); } };
  return html`<button type="button" class="btn small line" disabled=${tag.busy} onClick=${() => { const size = prefs().slip; if (size) go(size); else setAsk(true); }}>${tag.busy ? '準備中…' : label}</button>${ask && html`<${Modal} title="用什麼紙印？" onClose=${() => setAsk(false)}>
    <div class="stack">${PAPERS.map((x) => html`<button key=${x[0]} class="btn line full" onClick=${() => { keep({ slip: x[0] }); setAsk(false); go(x[0]); }}>${paperName(x)}</button>`)}</div>
    <p class="fine" style="padding-top:12px">${IPHONE ? 'iPhone 只找得到支援 AirPrint 的印表機。用精臣的話選最下面那個。' : ''}這台裝置會記住，要換紙按「列印設定」。</p></${Modal}>`}${tag.box}`;
}
// test：要不要放試印的按鈕
function PaperRows({ test }) {
  const t = S.tickets.find((x) => x.status !== 'closed') || S.tickets[0], p = prefs();
  return html`<${Row} label="單據用紙" hint=${p.slip === 'tag' ? '維修單、收據整理成標籤大小，放不下的不印。怎麼印跟下面的標籤一樣。' : '印維修單、收據用的。先在電腦裝好印表機，列印視窗裡的紙張大小選一樣的。'}><select value=${p.slip || ''} onChange=${(e) => keep({ slip: e.target.value })}><option value="">印的時候再問</option>${PAPERS.map((x) => html`<option key=${x[0]} value=${x[0]}>${paperName(x)}</option>`)}</select></${Row}>
    ${p.slip === 'big' && html`<${Row} group label="貼紙多大" hint="拿尺量一張貼紙的寬和高。"><${Sizes} list=${[BIG, '100×100', '100×180']} top=${[120, 300]} value=${p.big || BIG} onPick=${(big) => keep({ big })} /></${Row}>`}
    ${p.slip === 'tag' && html`<${Row} group label="印在多大的標籤"><${Sizes} list=${SLIPS} value=${p.slipSize} onPick=${(slipSize) => keep({ slipSize })} /></${Row}>`}
    ${test && t && html`<div class="acts" style="padding:10px 0 14px"><${PrintButton} label="試印收據" job=${(s) => intakeSlip(s, t)} /></div>`}
    <${LabelSettings} t=${t} test=${test} />`;
}
export const PaperSettings = () => html`<div class="sheet"><div class="sec"><h3>列印</h3><p class="fine">只改這台裝置。</p><${PaperRows} test /></div></div>`;
// 放在印的按鈕旁邊：紙選錯了就在這裡換，不用到「設定」裡找
export function PrintSetup() {
  const [on, setOn] = useState(false), close = () => setOn(false);
  return html`<button type="button" class="plain" onClick=${() => setOn(true)}>列印設定</button>${on && html`<${Modal} title="列印設定" onClose=${close} end=${html`<button class="btn full" onClick=${close}>好了</button>`}><p class="fine">只改這台裝置，改了就記住。</p><${PaperRows} /></${Modal}>`}`;
}
const tag = (t) => (w, h, k) => ticketTag(t, w, h, k);
export const TicketPrints = ({ t }) => html`${OPEN.includes(t.status) ? html`<${PrintButton} label="印維修單" name=${`維修單 ${t.no}`} job=${(s) => intakeSlip(s, t)} /><${LabelButton} name=${`${t.no} ${device(t)}`} draw=${tag(t)} />` : html`<${PrintButton} label="印收據" name=${`維修收據 ${t.no}`} job=${(s) => doneSlip(s, t)} />`}<${PrintSetup} />`;
