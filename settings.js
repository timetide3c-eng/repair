// settings.js：設定、匯出、立牌
import { Auto, DEMO, FORM_URL, HOME_URL, Head, MOVE, Row, S, SHOP_NAME, STATUS, ask, backend, csv, customerOf, cx, device, download, html, myName, now, partsCost, put, save, set, showPhone, showTime, toast, useEffect, useState, vendorName, ymd } from './core.js?v=9';
import { copy } from './tickets.js?v=9';
import { saleName } from './sales.js?v=9';

// ═════════ 設定 ═════════

export function useQr(text) {
  const [svg, setSvg] = useState(null);
  useEffect(() => { let on = true; import('./lib-qr.js?v=9').then((m) => on && setSvg(m.qrSvg(text))); return () => { on = false; }; }, [text]);
  return svg && html`<svg viewBox=${`0 0 ${svg.size} ${svg.size}`} role="img" aria-label="客人填單 QR 碼" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff" /><path d=${svg.path} fill="#000" /></svg>`;
}

// 三種介面。每台裝置自己選；客人看到的頁面由店家統一選一種
const LOOKS = [['slip', '維修單', '像紙本聯單，左邊大字是末三碼'], ['board', '看板', '照進度一欄一欄排，字最大'], ['meter', '儀表', '深色不刺眼，一頁看最多筆']];
const MINI = {
  slip: html`<rect width="120" height="80" fill="#17556B"/><path d="M8 10h104v18H8zM8 32h104v18H8zM8 54h104v18H8z" fill="#fff"/><path d="M8 10h28v18H8z" fill="#D3E6F4"/><path d="M8 32h28v18H8z" fill="#FBE9A4"/><path d="M8 54h28v18H8z" fill="#CBEACD"/><path d="M15 19h14M15 41h14M15 63h14" stroke="#15242D" stroke-width="5"/><path d="M42 16h40M42 38h32M42 60h44" stroke="#15242D" stroke-width="3"/><path d="M42 22h56M42 44h48M42 66h52" stroke="#9FB0B8" stroke-width="2.5"/><path d="M36 10v62" stroke="#15242D" stroke-width="1" stroke-dasharray="1.5 2"/>`,
  board: html`<rect width="120" height="80" fill="#F4F3F0"/><rect x="7" y="8" width="32" height="10" rx="3" fill="#FFCB2E"/><rect x="44" y="8" width="32" height="10" rx="3" fill="#BFD3FF"/><rect x="81" y="8" width="32" height="10" rx="3" fill="#A9E2B4"/><path d="M7 26a3 3 0 0 1 3-3h26a3 3 0 0 1 3 3v18a3 3 0 0 1-3 3H10a3 3 0 0 1-3-3zM44 26a3 3 0 0 1 3-3h26a3 3 0 0 1 3 3v18a3 3 0 0 1-3 3H47a3 3 0 0 1-3-3zM44 55a3 3 0 0 1 3-3h26a3 3 0 0 1 3 3v18a3 3 0 0 1-3 3H47a3 3 0 0 1-3-3zM81 26a3 3 0 0 1 3-3h26a3 3 0 0 1 3 3v18a3 3 0 0 1-3 3H84a3 3 0 0 1-3-3z" fill="#fff"/><path d="M13 32h14M50 32h14M50 61h14M87 32h14" stroke="#1C1B1A" stroke-width="6"/><path d="M13 41h20M50 41h18M50 70h20M87 41h16" stroke="#B9B5AD" stroke-width="2.5"/>`,
  meter: html`<rect width="120" height="80" fill="#24272B"/><path d="M8 20h104M8 32h104M8 44h104M8 56h104M8 68h104" stroke="#3F444A" stroke-width="1"/><g fill="#7FB2FF"><circle cx="13" cy="14" r="2.6"/><circle cx="13" cy="26" r="2.6"/></g><circle cx="13" cy="38" r="2.6" fill="#F0C24B"/><circle cx="13" cy="50" r="2.6" fill="#6FD08C"/><circle cx="13" cy="62" r="2.6" fill="#6FD08C"/><path d="M21 14h14M21 26h14M21 38h14M21 50h14M21 62h14" stroke="#EDEAE2" stroke-width="5"/><path d="M44 14h34M44 26h26M44 38h38M44 50h30M44 62h36" stroke="#A9ADB2" stroke-width="2.5"/><path d="M96 14h14M99 26h11M96 38h14M101 50h9M96 62h14" stroke="#EDEAE2" stroke-width="3"/>`,
};
const lookName = (ui) => (LOOKS.find((x) => x[0] === ui) || LOOKS[0])[1];
const pickLook = (ui) => { try { localStorage.setItem('shiji-ui', ui); } catch {} document.documentElement.dataset.ui = ui; set({ ui }); };

export function Settings() {
  const link = FORM_URL + (DEMO ? '?demo' : '');
  const qr = useQr(FORM_URL);
  const shop = (k) => (v) => save([put('config', 'shop', { ...S.shop, [k]: v })], '已儲存，客人的頁面會一起更新');
  const [mail, setMail] = useState(''), [who, setWho] = useState('');
  const gmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail.trim()), good = gmail || (!mail.trim() && who.trim());
  const addStaff = () => { const id = gmail ? mail.trim().toLowerCase() : 'n-' + backend.newId(); save([put('staff', id, { name: who.trim() || id.split('@')[0], addedAt: now() })], gmail ? `${id} 可以登入後台了` : `交班時選得到「${who.trim()}」了`); setMail(''); setWho(''); };
  const dropStaff = async (s) => { if (await ask({ title: `移除 ${s.name}？`, body: !s.id.includes('@') ? '交班時就選不到他了，以前的交班紀錄會留著。' : `${s.id} 之後讀不到、也改不了後台的資料。他的手機可能還留著之前看過的客戶資料，最好當面請他按登出。`, ok: '移除', red: true })) save([{ op: 'delete', path: ['staff', s.id] }], '已移除'); };
  const leave = async () => { if (S.waiting && !(await ask({ title: `還有 ${S.waiting} 筆修改沒上傳`, body: '現在登出，這些修改會不見。先連上網路等它存完比較好。', ok: '還是要登出', red: true }))) return; backend.signOut(); };

  return html`<section class="list wide-page"><${Head} title="設定" />
    <div class="cols">
      <div class="sheet"><div class="sec"><h3>介面</h3><div class="looks">${LOOKS.map(([k, name, about]) => html`<button key=${k} aria-pressed=${S.ui === k ? 'true' : 'false'} onClick=${() => pickLook(k)}><svg viewBox="0 0 120 80" aria-hidden="true">${MINI[k]}</svg><strong>${name}</strong><small>${about}</small></button>`)}</div>
        <p class="fine">只改這台裝置。客人看到的頁面現在是「${lookName(S.shop.ui)}」。${(S.shop.ui || 'slip') !== S.ui && html`<button class="plain" onClick=${() => shop('ui')(S.ui)}>客人的頁面也改成「${lookName(S.ui)}」</button>`}</p></div></div>
      <div class="sheet"><div class="sec"><h3>首頁網址</h3><p>記這一個就好。客人填單、客人查紀錄、店家後台，都從這裡進去。</p><p class="link"><a class="n" href=${HOME_URL + (DEMO ? '?demo' : '')} target="_blank" rel="noopener">${HOME_URL.replace(/^https?:\/\//, '')}</a></p><div class="acts" style="padding-bottom:16px"><button class="btn small" onClick=${() => copy(HOME_URL, '首頁網址已複製')}>複製網址</button></div></div></div>
      <div class="sheet"><div class="sec"><h3>填單 QR 碼</h3><div class="qr">${qr}<p>放在櫃檯，客人掃了直接填維修單。<br />填完會出現在「維修單」最上面。</p><a href=${link} target="_blank" rel="noopener">${FORM_URL.replace(/^https?:\/\//, '')}</a>
        <div class="acts" style="justify-content:center"><button class="btn small" onClick=${() => copy(FORM_URL, '填單網址已複製')}>複製填單網址</button><button class="btn small line" onClick=${() => print()}>列印立牌</button></div></div>
        <p class="fine">客人的手機壞到打不開，就用店裡的平板給他填。平板開「平板用網址」，不用登入，填完 30 秒會自動清空。那台平板不要登入後台，客人才點不到別人的資料。</p><div class="acts" style="padding-bottom:16px"><button class="btn small line" onClick=${() => copy(FORM_URL + '?counter', '平板用網址已複製')}>複製平板用網址</button></div></div></div>
      <div class="sheet"><div class="sec"><h3>店家資訊</h3><p class="fine">會顯示在首頁和填單頁的最下面，空著就不顯示。</p>
        ${[['tel', '電話', '門市或手機', 20], ['line', 'LINE ID', '例：@shiji', 40], ['ig', 'IG 帳號', '例：timetide_3c', 40], ['addr', '地址', '', 80], ['hours', '營業時間', '例：每天 12:00 到 21:00', 60]].map(([k, name, hint, max]) => html`<${Row} key=${k} label=${name}><${Auto} value=${S.shop[k]} maxlength=${max} placeholder=${hint} onSave=${shop(k)} /></${Row}>`)}</div></div>
      ${S.role === 'owner' && html`<div class="sheet"><div class="sec"><h3>員工和交班人員</h3><p class="fine">有填 Gmail 的可以登入後台，處理維修、庫存、客戶資料和交班，但看不到財務報表，也不能再加別人。只填名字的不能登入，交班時選得到人。</p>
        ${S.staff.map((s) => html`<div class="who-row" key=${s.id}><div><p>${s.name}</p><p>${s.id.includes('@') ? s.id : '只用在交班'}</p></div><button class="btn small line" onClick=${() => dropStaff(s)}>移除</button></div>`)}
        <div class="addstaff"><input type="email" autocomplete="off" placeholder="Gmail，不用登入就空著" aria-label="員工的 Gmail" value=${mail} onInput=${(e) => setMail(e.target.value)} /><input autocomplete="off" placeholder="名字" aria-label="員工名字" maxlength="20" value=${who} onInput=${(e) => setWho(e.target.value)} /><button class="btn" disabled=${!good} onClick=${addStaff}>加入員工</button></div></div></div>`}
      ${S.role === 'owner' && html`<div class="sheet"><div class="sec"><h3>匯出資料</h3><p class="fine">存到這台裝置。表格檔可以用 Excel 打開，裡面有客戶個資，請收好。</p><div class="acts" style="padding-bottom:16px">
        ${Object.entries(EXPORTS).map(([k, [name]]) => html`<button key=${k} class="btn small line" onClick=${() => exportCsv(k)}>${name}</button>`)}<button class="btn small" onClick=${exportAll}>完整備份</button></div></div></div>`}
      <div class="sheet"><div class="sec"><h3>帳號</h3><p>${myName()}<br /><span class="muted">${S.user.email}</span></p><p class="fine">登出時會把這台裝置上的客戶資料一起清掉。</p><div class="acts" style="padding-bottom:16px"><button class="btn small line" onClick=${leave}>${DEMO ? '重設示範資料' : '登出'}</button></div></div></div>
    </div></section>`;
}

const EXPORTS = {
  tickets: ['維修單', () => S.tickets, [['單號', (t) => t.no], ['狀態', (t) => STATUS[t.status]?.name], ['收件', (t) => ymd(t.createdAt)], ['結案', (t) => t.closedAt && ymd(t.closedAt)], ['姓名', (t) => customerOf(t).name], ['電話', (t) => showPhone(customerOf(t).phone)], ['手機', device], ['顏色', (t) => t.color], ['IMEI', (t) => t.imei, 1], ['故障', (t) => (t.issues || []).join('、')], ['說明', (t) => t.desc], ['備註', (t) => t.note], ['用料', (t) => (t.parts || []).map((p) => `${p.name}×${p.qty}`).join('、')], ['報價', (t) => t.price], ['訂金', (t) => t.deposit], ['成本', (t) => partsCost(t) + (t.extraCost || 0)], ['保固天數', (t) => t.warrantyDays]]],
  parts: ['料件', () => S.parts, [['名稱', (p) => p.name], ['分類', (p) => p.cat], ['適用機型', (p) => p.fit], ['數量', (p) => p.qty], ['剩幾個提醒', (p) => p.min], ['進價', (p) => p.cost], ['維修報價', (p) => p.price], ['位置', (p) => p.place], ['廠商', (p) => p.vendor], ['備註', (p) => p.note]]],
  phones: ['手機', () => S.phones, [['狀態', (h) => ({ stock: '在庫', hold: '保留中', sold: '已售出' })[h.status]], ['型號', device], ['容量', (h) => h.storage], ['顏色', (h) => h.color], ['機況', (h) => h.kind], ['電池', (h) => h.battery], ['IMEI', (h) => h.imei, 1], ['進價', (h) => h.cost], ['標價', (h) => h.price], ['進貨日', (h) => h.inAt], ['來源', (h) => h.source], ['售出日', (h) => h.soldAt && ymd(h.soldAt)], ['售價', (h) => h.soldPrice], ['買家', (h) => customerOf(h).name], ['買家電話', (h) => showPhone(customerOf(h).phone)], ['備註', (h) => h.note]]],
  sales: ['銷售', () => S.sales, [['時間', (x) => `${ymd(x.createdAt)} ${showTime(x.createdAt).split(' ')[1]}`], ['狀態', (x) => (x.voided ? '已作廢' : '')], ['品項', saleName], ['金額', (x) => x.total], ['成本', (x) => x.items.reduce((a, i) => a + i.qty * i.cost, 0)], ['客人', (x) => customerOf(x).name], ['電話', (x) => showPhone(customerOf(x).phone)], ['經手', (x) => x.by]]],
  purchases: ['進貨單', () => S.purchases.flatMap((x) => x.items.map((i) => ({ x, i }))), [['日期', (r) => r.x.date], ['廠商', (r) => vendorName(r.x)], ['單號', (r) => r.x.no], ['狀態', (r) => (r.x.voided ? '已作廢' : r.x.paidAt ? '已付' : '還沒付')], ['品項', (r) => r.i.name], ['數量', (r) => r.i.qty], ['單價', (r) => r.i.cost], ['小計', (r) => r.i.qty * (r.i.cost || 0)]]],
  returns: ['NG', () => S.returns, [['日期', (r) => ymd(r.createdAt)], ['品項', (r) => r.name], ['數量', (r) => r.qty], ['單價', (r) => r.cost], ['廠商', vendorName], ['問題', (r) => r.reason], ['維修單', (r) => r.ticketNo], ['結果', (r) => ({ wait: '待退', swap: '換新', refund: '退錢', scrap: '報廢' })[r.status]], ['退款', (r) => r.refund], ['處理日', (r) => r.doneAt && ymd(r.doneAt)]]],
  moves: ['進出紀錄', () => S.moves, [['時間', (m) => `${ymd(m.at)} ${showTime(m.at).split(' ')[1]}`], ['料件', (m) => m.name], ['類型', (m) => MOVE[m.kind]], ['增減', (m) => m.delta], ['單價', (m) => m.cost], ['廠商', (m) => m.vendor], ['維修單', (m) => m.ticketNo], ['經手', (m) => m.by]]],
  closes: ['交班', () => S.closes.filter((c) => c.kind === 'close'), [['日期', (c) => c.date], ['班別', (c) => c.shift], ['這班收現金', (c) => c.cashIn], ['這班收轉帳刷卡', (c) => c.bankIn], ['這班付現金', (c) => c.cashOut], ['時間', (c) => showTime(c.at).split(' ')[1]], ['狀態', (c) => (c.voided ? '已作廢' : '')], ['錢櫃該有', (c) => c.due], ['實際', (c) => c.count], ['差額', (c) => c.off], ['收走', (c) => c.take], ['留在錢櫃', (c) => c.keep], ['交班人員', (c) => c.who], ['登入帳號', (c) => c.mail], ['備註', (c) => c.note]]],
  customers: ['客戶', () => S.customers, [['姓名', (c) => c.name], ['電話', (c) => showPhone(c.phone)], ['LINE', (c) => c.line], ['備註', (c) => c.note], ['維修次數', (c) => S.tickets.filter((t) => t.customerId === c.id).length], ['建檔', (c) => ymd(c.createdAt)]]],
};
function exportCsv(kind) {
  const [name, rows, cols] = EXPORTS[kind];
  csv(`拾機${name}_${ymd()}`, cols, rows());
  toast(`已匯出 ${rows().length} 筆${name}`);
}
function exportAll() {
  const keep = ['tickets', 'customers', 'phones', 'parts', 'vendors', 'purchases', 'returns', 'sales', 'moves', 'expenses', 'drawer', 'closes', 'shop'];
  download(`拾機備份_${ymd()}.json`, JSON.stringify({ at: new Date().toISOString(), ...Object.fromEntries(keep.map((k) => [k, S[k]])) }, null, 1), 'application/json');
  toast('完整備份已下載');
}

export function PrintCard() {
  const qr = useQr(FORM_URL);
  return html`<div class="print"><img src="logo.svg" alt="" /><h1>維修請先掃碼填單</h1>${qr}<p>填完跟店員報手機末三碼</p><p><b>${SHOP_NAME}</b></p></div>`;
}

