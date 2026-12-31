// settings.js：設定、匯出、立牌
import { ALL, Auto, Chips, DEMO, Head, MOVE, OWNED, RENT, ROOT_URL, Row, S, SELL_WORDS, STATUS, TENANT, WARRANTY, ask, backend, brand, copy, csv, customerOf, daysAgo, device, dueOf, extraOf, goalOf, gotOf, html, keyOf, multi, myName, ngStage, nowT, partsCost, partsOf, payName, quit, save, set, shopAt, short, showDate, showPhone, showTime, siteUrl, storeName, stores, toast, useState, vendorName, ymd, isCare } from './core.js?v=41';
import { settle } from './money.js?v=41';
import { PaperSettings, standOut, useQr } from './paper.js?v=41';
import { TAG } from './label.js?v=41';
import { AGREE, agreeText, keepDays } from './check.js?v=41';
import { DEED, deedText, sellText } from './seller.js?v=41';
import { eachOf } from './ng.js?v=41';
import { saleName } from './sales.js?v=41';
import { PHONE_STATUS, batteryText } from './phones.js?v=41';
import { StoresBox } from './stores.js?v=41';
import { BrandBox, LeaseBox } from './lease.js?v=41';
import { idleMinutes, setIdle } from './door.js?v=41';
import { People, permText } from './people.js?v=41';
import { Trail } from './trail.js?v=41';
import { Restore, exportAll } from './restore.js?v=41';

// ═════════ 設定 ═════════

// 三種介面。每台裝置自己選；客人看到的頁面由店家統一選一種
const LOOKS = [['slip', '維修單', '像紙本聯單，左邊大字是末三碼'], ['board', '看板', '照進度一欄一欄排，字最大'], ['meter', '儀表', '深色不刺眼，一頁看最多筆']];
const MINI = {
  slip: html`<rect width="120" height="80" fill="#17556B"/><path d="M8 10h104v18H8zM8 32h104v18H8zM8 54h104v18H8z" fill="#fff"/><path d="M8 10h28v18H8z" fill="#D3E6F4"/><path d="M8 32h28v18H8z" fill="#FBE9A4"/><path d="M8 54h28v18H8z" fill="#CBEACD"/><path d="M15 19h14M15 41h14M15 63h14" stroke="#15242D" stroke-width="5"/><path d="M42 16h40M42 38h32M42 60h44" stroke="#15242D" stroke-width="3"/><path d="M42 22h56M42 44h48M42 66h52" stroke="#9FB0B8" stroke-width="2.5"/><path d="M36 10v62" stroke="#15242D" stroke-width="1" stroke-dasharray="1.5 2"/>`,
  board: html`<rect width="120" height="80" fill="#F4F3F0"/><rect x="7" y="8" width="32" height="10" rx="3" fill="#FFCB2E"/><rect x="44" y="8" width="32" height="10" rx="3" fill="#BFD3FF"/><rect x="81" y="8" width="32" height="10" rx="3" fill="#A9E2B4"/><path d="M7 26a3 3 0 0 1 3-3h26a3 3 0 0 1 3 3v18a3 3 0 0 1-3 3H10a3 3 0 0 1-3-3zM44 26a3 3 0 0 1 3-3h26a3 3 0 0 1 3 3v18a3 3 0 0 1-3 3H47a3 3 0 0 1-3-3zM44 55a3 3 0 0 1 3-3h26a3 3 0 0 1 3 3v18a3 3 0 0 1-3 3H47a3 3 0 0 1-3-3zM81 26a3 3 0 0 1 3-3h26a3 3 0 0 1 3 3v18a3 3 0 0 1-3 3H84a3 3 0 0 1-3-3z" fill="#fff"/><path d="M13 32h14M50 32h14M50 61h14M87 32h14" stroke="#1C1B1A" stroke-width="6"/><path d="M13 41h20M50 41h18M50 70h20M87 41h16" stroke="#B9B5AD" stroke-width="2.5"/>`,
  meter: html`<rect width="120" height="80" fill="#24272B"/><path d="M8 20h104M8 32h104M8 44h104M8 56h104M8 68h104" stroke="#3F444A" stroke-width="1"/><g fill="#7FB2FF"><circle cx="13" cy="14" r="2.6"/><circle cx="13" cy="26" r="2.6"/></g><circle cx="13" cy="38" r="2.6" fill="#F0C24B"/><circle cx="13" cy="50" r="2.6" fill="#6FD08C"/><circle cx="13" cy="62" r="2.6" fill="#6FD08C"/><path d="M21 14h14M21 26h14M21 38h14M21 50h14M21 62h14" stroke="#EDEAE2" stroke-width="5"/><path d="M44 14h34M44 26h26M44 38h38M44 50h30M44 62h36" stroke="#A9ADB2" stroke-width="2.5"/><path d="M96 14h14M99 26h11M96 38h14M101 50h9M96 62h14" stroke="#EDEAE2" stroke-width="3"/>`,
};
const lookName = (ui) => (LOOKS.find((x) => x[0] === ui) || LOOKS[0])[1];
const pickLook = (ui) => { try { localStorage.setItem(keyOf('shiji-ui'), ui); } catch {} document.documentElement.dataset.ui = ui; set({ ui }); };

// 給客人掃的 QR 碼可以選掃了到哪一頁。立牌上的大字、小字，和這裡的說明
const DOORS = {
  form: ['填維修單', 'form.html', '維修請先掃碼填單', '填完跟店員報手機末三碼', '填完會出現在「維修單」最上面。'],
  sell: ['回收同意書', 'sell.html', '賣手機請先掃碼', '填完跟店員報手機末三碼，身分證請先準備好', '填完會出現在「手機」最上面。'],
  mall: ['商城', 'mall.html', '掃碼逛商城', '喜歡的先預訂，到店付錢拿貨', '客人預訂會出現在「商城」最上面。'],
  guest: ['客人專區', '', '掃碼進客人專區', '填維修單、查進度、賣手機', '上面這幾樣，客人自己選。'],
};

// 設定很長，最上面放一排按鈕：[標題的開頭, 按鈕上的字]。按了跳到那一塊，標題閃一下（電腦分兩欄，不閃會看錯邊）
const SPOTS = [['列印'], ['店家資訊'], ['給客人掃的', 'QR 碼'], ['員工帳號', '員工'], ['維修保固', '保固'], ['收件單', '同意書'], ['分店'], ['最近改過', '改過、刪掉的'], ['驗證過的裝置', '裝置'], ['匯出資料', '匯出、備份'], ['介面']];
function jump(start) {
  const h = [...document.querySelectorAll('.cols h3')].find((x) => x.textContent.startsWith(start));
  if (!h) return;
  h.style.scrollMarginTop = `${document.querySelector('.head').offsetHeight + 14}px`;
  h.tabIndex = -1; h.focus({ preventScroll: true }); h.scrollIntoView();
  h.classList.remove('here'); void h.offsetWidth; h.classList.add('here');
}

export function Settings() {
  const [at, setAt] = useState(S.store === ALL ? '' : S.store), [to, setTo] = useState('form'); // QR 碼是哪一家店的、掃了到哪一頁
  const door = DOORS[to], desks = to === 'form' || to === 'sell'; // 平板只給客人填單用
  const formOf = (more) => siteUrl(door[1], [desks && multi() && `b=${at}`, more].filter(Boolean).join('&')) + (to === 'guest' ? '#guest' : ''), form = formOf(), desk = formOf('counter'), link = DEMO ? formOf(multi() ? 'demo&stores' : 'demo') : form;
  const qr = useQr(form);
  const shop = (k) => (v) => save([{ op: 'merge', path: ['config', 'shop'], data: { [k]: v } }], ['terms', 'review', 'warranty', 'agree', 'deed', 'keep', 'tag'].includes(k) ? '已儲存' : '已儲存，客人的頁面會一起更新');
  const boss = S.role === 'owner';
  const leave = async () => { if (await ask({ title: '登出這台裝置？', body: '這台裝置上的客戶資料會一起清掉，下次進來要重新用 Google 驗證。只是換人用的話，按「換人登入」就好。', ok: '登出' })) quit(true); };

  return html`<section class="list wide-page"><${Head} title="設定" tabs=${SPOTS.filter(([k]) => boss || ['列印', '給客人掃的', '介面'].includes(k)).map(([k, name]) => [k, name || k])} setTab=${jump} />
    <div class="cols">
      ${TENANT && boss && html`<${LeaseBox} />`}
      <div class="sheet"><div class="sec"><h3>現在是 ${myName()}</h3><p>${S.me.id && `帳號 ${S.me.id}，`}${permText(S.me)}</p>
        <div class="acts" style="padding:10px 0 12px"><button class="btn" onClick=${() => quit()}>換人登入</button><button class="btn line" onClick=${leave}>登出這台裝置</button></div>
        <${Row} label="沒人用就自動登出" hint="只改這台裝置。店裡共用的電腦建議打開"><select value=${String(idleMinutes())} onChange=${(e) => setIdle(+e.target.value)}>${[[0, '不用'], [5, '5 分鐘'], [15, '15 分鐘'], [60, '1 小時'], [240, '4 小時']].map(([m, name]) => html`<option key=${m} value=${String(m)}>${name}</option>`)}</select></${Row}></div></div>
      <div class="sheet"><div class="sec"><h3>介面</h3><div class="looks">${LOOKS.map(([k, name, about]) => html`<button key=${k} aria-pressed=${S.ui === k ? 'true' : 'false'} onClick=${() => pickLook(k)}><svg viewBox="0 0 120 80" aria-hidden="true">${MINI[k]}</svg><strong>${name}</strong><small>${about}</small></button>`)}</div>
        <p class="fine">只改這台裝置。客人看到的頁面現在是「${lookName(S.shop.ui)}」。${boss && (S.shop.ui || 'slip') !== S.ui && html`<button class="plain" onClick=${() => shop('ui')(S.ui)}>客人的頁面也改成「${lookName(S.ui)}」</button>`}</p></div></div>
      <${PaperSettings} />
      <div class="sheet"><div class="sec"><h3>首頁網址</h3><p>記這一個就好。客人填單、客人查紀錄、店家後台，都從這裡進去。</p><p class="link"><a class="n" href=${siteUrl('', DEMO ? 'demo' : '')} target="_blank" rel="noopener">${siteUrl().replace(/^https?:\/\//, '')}</a></p><div class="acts" style="padding-bottom:16px"><button class="btn small" onClick=${() => copy(siteUrl(), '首頁網址已複製')}>複製網址</button></div></div></div>
      <div class="sheet"><div class="sec"><h3>給客人掃的 QR 碼</h3><${Chips} options=${Object.keys(DOORS).filter((k) => k !== 'mall' || S.shop.mall)} names=${(k) => DOORS[k][0]} value=${to} onPick=${(k) => setTo(k || to)} />
        ${multi() && desks && html`<p class="fine">每家店用自己的，客人填的才會到對的店。</p><${Chips} options=${stores().filter((x) => !x.off).map((x) => x.id)} names=${storeName} value=${at} onPick=${(id) => setAt(id || at)} />`}<div class="qr">${qr}<p>放在櫃檯給客人掃。<br />${door[4]}</p><a href=${link} target="_blank" rel="noopener">${form.replace(/^https?:\/\//, '')}</a>
        <div class="acts" style="justify-content:center"><button class="btn small" onClick=${() => copy(form, '網址已複製')}>複製網址</button><button class="btn small line" onClick=${() => standOut(form, desks ? shopAt({ store: at }).name : brand(), door[2], door[3])}>列印立牌</button></div></div>
        ${desks && html`<p class="fine">${to === 'form' ? '客人的手機壞到打不開' : '客人的手機就是要賣的那支'}，就用店裡的平板給他填。平板開「平板用網址」，不用登入，填完 30 秒會自動清空。那台平板不要登入後台，客人才點不到別人的資料。</p><div class="acts" style="padding-bottom:16px"><button class="btn small line" onClick=${() => copy(desk, '平板用網址已複製')}>複製平板用網址</button></div>`}</div></div>
      ${TENANT && boss && html`<${BrandBox} />`}
      ${boss && html`<div class="sheet"><div class="sec"><h3>店家資訊</h3><p class="fine">會顯示在首頁和填單頁的最下面，空著就不顯示。</p>
        ${[['tel', '電話', '門市或手機', 20], ['line', 'LINE ID', '例：@shiji', 40], ['ig', 'IG 帳號', '例：timetide_3c', 40], ['addr', '地址', '', 80], ['hours', '營業時間', '例：每天 12:00 到 21:00', 60]].map(([k, name, hint, max]) => html`<${Row} key=${k} label=${name}><${Auto} value=${S.shop[k]} maxlength=${max} placeholder=${hint} onSave=${shop(k)} /></${Row}>`)}</div>
        <div class="sec"><h3>維修保固</h3><p class="fine">結案後傳給客人的「維修證明」會寫上這些。</p>
          <${Row} label="預設保固"><select value=${String(S.shop.warranty ?? 180)} onChange=${(e) => shop('warranty')(+e.target.value)}>${WARRANTY.map((d) => html`<option key=${d} value=${String(d)}>${d ? `${d} 天` : '不保固'}</option>`)}</select></${Row}>
          <${Row} label="保固說明"><${Auto} area value=${S.shop.terms} maxlength="200" placeholder="例：只保這次換的零件，摔到、泡水、別家拆過不算" onSave=${shop('terms')} /></${Row}>
          <${Row} label="評論網址"><${Auto} value=${S.shop.review} maxlength="200" placeholder="Google 評論的連結，選填" onSave=${shop('review')} /></${Row}></div></div>`}
      ${boss && html`<${StoresBox} />`}
      ${boss && html`<div class="sheet"><div class="sec words-in"><h3>收件單、同意書、標籤</h3><${Row} label="二手機標籤" hint="賣的手機，標籤最上面那一行。"><${Auto} value=${S.shop.tag || TAG} maxlength="14" onSave=${(v) => shop('tag')(v === TAG ? '' : v)} /></${Row}><p class="fine" style="padding-top:12px">下面是給客人簽名的內容，一行一條。這是一般的寫法，不是律師寫的，想更保險可以請人看過。</p>
          <p><b>收件時客人同意</b></p><${Auto} area aria-label="收件時客人同意的內容" class="paste" value=${agreeText()} maxlength="800" onSave=${(v) => shop('agree')(v === AGREE ? '' : v)} />
          <p><b>讓渡書：賣二手機給店裡的人同意</b></p><${Auto} area aria-label="讓渡書的內容" class="paste" value=${deedText()} maxlength="1200" onSave=${(v) => shop('deed')(v === DEED ? '' : v)} />
          <p><b>客人自己填的手機回收同意書</b></p><${Auto} area aria-label="手機回收同意書的內容" class="paste" value=${sellText()} maxlength="1500" onSave=${(v) => shop('sell')(v === SELL_WORDS ? '' : v)} />
          <${Row} label="收件照片" hint="免費空間有限，取件後放一陣子就自動刪。"><select value=${String(keepDays())} onChange=${(e) => shop('keep')(+e.target.value)}>${[30, 60, 90, 180].map((d) => html`<option key=${d} value=${String(d)}>取件後留 ${d} 天</option>`)}</select></${Row}></div></div>`}
      ${!TENANT && boss && (DEMO || RENT.projectId) && html`<div class="sheet"><div class="sec"><h3>租給同行</h3><p>幫同行開一家店、收月費、到期自動停用。他們的資料跟你的完全分開。</p><div class="acts" style="padding:10px 0 16px"><a class="btn small line" href=${`rent.html${DEMO ? '?demo' : ''}`} target="_blank" rel="noopener">打開租用管理</a></div></div></div>`}
      ${boss && html`<${Trail} />`}
      ${boss && html`<${People} />`}
      ${boss && html`<div class="sheet"><div class="sec"><h3>匯出資料</h3><p class="fine">存到這台裝置。表格檔可以用 Excel 打開，裡面有客戶個資，請收好。</p><div class="acts" style="padding-bottom:16px">
        ${Object.entries(EXPORTS).map(([k, [name]]) => html`<button key=${k} class="btn small line" onClick=${() => exportCsv(k)}>${name}</button>`)}<button class="btn small line" onClick=${sellersCsv}>收購登記</button></div>
        <h3>備份和還原</h3><p class="fine">${TENANT ? '拾機每幾個小時會自動幫你存一份。這裡也可以自己存一份，放在自己的地方最安心。' : '資料每小時會自動存一份到你的雲端硬碟。這裡也可以自己存一份到隨身碟。'}${owner()?.savedAt ? `上次在這裡存是 ${showDate(owner().savedAt)}。` : ''}</p><div class="acts" style="padding-bottom:16px"><button class="btn small" onClick=${() => exportAll()}>完整備份</button><${Restore} /></div></div></div>`}
      ${DEMO && html`<div class="sheet"><div class="sec"><h3>示範資料</h3><div class="acts" style="padding-bottom:16px"><button class="btn small line" onClick=${() => backend.reset()}>重設示範資料</button></div></div></div>`}
    </div>
    <p class="own">${OWNED}<br /><a href=${ROOT_URL + 'licenses.txt'} target="_blank" rel="noopener">使用的開源元件</a></p></section>`;
}

const EXPORTS = {
  tickets: ['維修單', () => S.tickets, [['單號', (t) => t.no], ['狀態', (t) => STATUS[t.status]?.name], ['收件', (t) => ymd(t.createdAt)], ['結案', (t) => t.closedAt && ymd(t.closedAt)], ['姓名', (t) => customerOf(t).name], ['電話', (t) => showPhone(customerOf(t).phone), 1], ['聯絡電話', (t) => t.contact && showPhone(t.contact), 1], ['手機', device], ['顏色', (t) => t.color], ['IMEI', (t) => t.imei, 1], ['故障', (t) => (t.issues || []).join('、')], ['說明', (t) => t.desc], ['備註', (t) => t.note], ['用料', (t) => partsOf(t).map((p) => `${p.name}×${p.qty}`).join('、')], ['報價', (t) => t.price], ['訂金', (t) => t.deposit], ['已收', (t) => gotOf(t) + (t.closedAt ? t.paid ?? dueOf(t) : 0)], ['還欠', (t) => t.owe], ['怎麼收的', (t) => (t.closedAt ? payName(t.payBy) : '')], ['成本', (t) => partsCost(t) + extraOf(t)], ['保固天數', (t) => t.warrantyDays], ['出保固，原單', (t) => (isCare(t) ? t.redo.no : '')]]],
  parts: ['料件和配件', () => S.parts, [['名稱', (p) => p.name], ['分類', (p) => p.cat], ['適用機型', (p) => p.fit], ['數量', (p) => p.qty], ['要放幾個', (p) => goalOf(p)], ['進價', (p) => p.cost], ['維修報價', (p) => p.price], ['位置', (p) => p.place], ['廠商', (p) => p.vendor], ['備註', (p) => p.note]]],
  phones: ['手機', () => S.phones, [['狀態', (h) => PHONE_STATUS[h.status]], ['要整理', (h) => (h.status === 'fix' ? h.todo : '')], ['型號', device], ['容量', (h) => h.storage], ['顏色', (h) => h.color], ['版本', (h) => h.ver], ['新舊', (h) => h.kind], ['機況', (h) => h.look], ['電池', batteryText], ['系統', (h) => h.os], ['循環次數', (h) => h.cycles], ['換過的零件', (h) => h.swapped], ['序號', (h) => h.serial, 1], ['IMEI', (h) => h.imei, 1], ['進價', (h) => h.cost], ['標價', (h) => h.price], ['進貨日', (h) => h.inAt], ['來源', (h) => h.source], ['售出日', (h) => h.soldAt && ymd(h.soldAt)], ['售價', (h) => h.soldPrice], ['買家', (h) => customerOf(h).name], ['買家電話', (h) => showPhone(customerOf(h).phone), 1], ['備註', (h) => h.note]]],
  sales: ['銷售', () => S.sales, [['時間', (x) => `${ymd(x.createdAt)} ${showTime(x.createdAt).split(' ')[1]}`], ['狀態', (x) => (x.voided ? '已作廢' : '')], ['品項', saleName], ['金額', (x) => x.total], ['怎麼收的', (x) => payName(x.payBy)], ['成本', (x) => x.items.reduce((a, i) => a + i.qty * (i.cost || 0), 0)], ['客人', (x) => customerOf(x).name], ['電話', (x) => showPhone(customerOf(x).phone), 1], ['經手', (x) => x.by]]],
  purchases: ['進貨單', () => S.purchases.flatMap((x) => [...x.items, ...(x.extras || []).map((e) => ({ name: e.name, qty: 1, cost: e.amount }))].map((i) => ({ x, i }))), [['日期', (r) => r.x.date], ['廠商', (r) => vendorName(r.x)], ['單號', (r) => r.x.no, 1], ['狀態', (r) => (r.x.voided ? '已作廢' : r.x.paidAt ? '已付' : '還沒付')], ['品項', (r) => r.i.name], ['數量', (r) => r.i.qty], ['單價', (r) => r.i.cost], ['小計', (r) => r.i.qty * (r.i.cost || 0)]]],
  returns: ['NG', () => S.returns, [['日期', (r) => ymd(r.createdAt)], ['品項', (r) => r.name], ['數量', (r) => r.qty], ['單價', (r) => r.cost], ['廠商', vendorName], ['問題', (r) => r.reason], ['維修單', (r) => r.ticketNo], ['送出日', (r) => r.sentAt && ymd(r.sentAt)], ['結果', (r) => ({ wait: '待退', sent: '已送廠商', swap: '換新', refund: '退錢', scrap: '報廢' })[ngStage(r)]], ['退款', (r) => r.refund], ['處理日', (r) => r.doneAt && ymd(r.doneAt)]]],
  moves: ['進出紀錄', () => S.moves, [['時間', (m) => `${ymd(m.at)} ${showTime(m.at).split(' ')[1]}`], ['料件', (m) => m.name], ['類型', (m) => MOVE[m.kind]], ['增減', (m) => m.delta], ['單價', eachOf], ['廠商', (m) => m.vendor], ['維修單', (m) => m.ticketNo], ['經手', (m) => m.by]]],
  closes: ['交班', () => S.closes.filter((c) => c.kind === 'close').map(settle), [['日期', (c) => c.date], ['班別', (c) => c.shift], ['這班收現金', (c) => c.cashIn], ['這班收轉帳刷卡', (c) => c.bankIn], ['這班付現金', (c) => c.cashOut], ['時間', (c) => showTime(c.at).split(' ')[1]], ['狀態', (c) => (c.voided ? '已作廢' : '')], ['錢櫃該有', (c) => c.due], ['實際', (c) => c.count], ['差額', (c) => c.off], ['收走', (c) => c.take], ['留在錢櫃', (c) => c.keep], ['交班人員', (c) => c.who], ['登入帳號', (c) => c.acct || c.mail], ['備註', (c) => c.note]]],
  customers: ['客戶', () => S.customers, [['姓名', (c) => c.name], ['電話', (c) => showPhone(c.phone), 1], ['LINE', (c) => c.line], ['備註', (c) => c.note], ['維修次數', (c) => S.all.tickets.filter((t) => t.customerId === c.id).length], ['建檔', (c) => ymd(c.createdAt)]]],
};
function exportCsv(kind) {
  const [name, rows, all] = EXPORTS[kind], cols = multi() && kind !== 'customers' ? [['店', (r) => storeName((r.x || r).store)], ...all] : all;
  csv(`${short()}${name}_${ymd()}`, cols, rows());
  toast(`已匯出 ${rows().length} 筆${name}`);
}
// 二手機的賣家資料，平常不在這台上，要的時候才抓。警察來查的時候用
async function sellersCsv() {
  try {
    const rows = (await backend.whole('buys')).sort((a, b) => b.t - a.t);
    csv(`${short()}收購登記_${ymd()}`, [['日期', (d) => ymd(d.t)], ['手機', (d) => d.title], ['IMEI', (d) => d.imei, 1], ['價錢', (d) => d.price], ['姓名', (d) => d.name], ['證件號碼', (d) => d.idNo, 1], ['電話', (d) => showPhone(d.phone), 1], ['住址', (d) => d.addr], ['購買證明', (d) => d.proof], ['核對過', (d) => d.ticks], ['簽名', (d) => (d.path || d.form?.path ? '簽了' : '')], ['經手', (d) => d.by]], rows);
    toast(`已匯出 ${rows.length} 筆收購登記`);
  } catch (e) { console.error(e); toast('讀不到，檢查一下網路', { bad: true }); }
}
// 免費方案沒有自動備份，所以記得老闆上次什麼時候下載過，太久就在報表頁提醒
const owner = () => S.staff.find((x) => x.role === 'owner');
export const backupDue = () => { const o = owner(); return S.role === 'owner' && o && !(o.savedAt > nowT() - 30 * 864e5) ? (o.savedAt ? `資料 ${daysAgo(o.savedAt)} 天沒有備份了` : '資料還沒有備份過') : ''; };
