// phones.js：手機庫存
import { Auto, BRANDS, BackBar, Chips, DateIn, GUESS, Head, KINDS, Loading, MODELS, Missing, Modal, ModelInput, Pane, PayBy, Row, S, STORAGE, Slip, WARRANTY, Who, amt, ask, backend, can, canStock, customerOf, customerOps, cx, daysAgo, device, digits, findByPhone, finder, go, gone, html, imeiLooksWrong, isCash, logged, money, now, nowT, okPhone, orderDone, payName, put, replace, save, showDate, showPhone, tagOf, tail, toNum, toast, up, useRef, useState, warrantyText, ymd, useEffect } from './core.js?v=37';
import { cashOp, counted, redate } from './money.js?v=37';
import { ScanButton } from './camera.js?v=37';
import { ON_PC, PhonePaste, PhoneSnap, openWith, readAny, takeKept, usePaste } from './readphone.js?v=37';
import { PrintButton, PrintSetup, phoneSlip } from './paper.js?v=37';
import { LabelButton, phoneTag } from './label.js?v=37';
import { SellerForm, SellerSec, blankSeller, dropSell, saveSeller, sellerFail, sellerOf, sellerOk, sellerWrong } from './seller.js?v=37';
import { FindScan, clock } from './tickets.js?v=37';
import { MarketButton } from './market.js?v=37';
import { SendPhone, mayMovePhone } from './stores.js?v=37';
import { MallSec } from './shelf.js?v=37';

// ═════════ 手機庫存 ═════════

// fix 待整理：收進來還要修、要清的，先不能賣
export const PHONE_TINT = { fix: 'blue', stock: 'green', hold: 'yellow', sold: 'grey' };
export const PHONE_STATUS = { fix: '待整理', stock: '在庫', hold: '保留中', sold: '已售出' };
export const phoneName = (h) => [device(h), h.storage].filter(Boolean).join(' ');
// 電池可以是健康度（數字），也可以寫字，例如換過的「副認0」
export const batteryText = (h) => (h.battery == null || h.battery === '' ? '' : typeof h.battery === 'number' ? `${h.battery}%` : h.battery);
const batteryOf = (s) => { const t = String(s ?? '').trim(); return /^\d{1,3}\s*%?$/.test(t) ? Math.min(100, parseInt(t, 10)) : t || null; };
const VERSIONS = ['台版', '港版', '美版', '日版', '陸版'];
// 客人在同意書上寫的「iPhone 13 128GB 藍色」，拆成品牌、型號、容量、顏色
export function readModel(text) {
  const size = /(\d{2,3})\s*gb?(?![a-z0-9])|\b([12])\s*tb?(?![a-z0-9])/i.exec(text), storage = size ? (size[1] ? `${size[1]}GB` : `${size[2]}TB`) : '', known = STORAGE.includes(storage);
  const rest = (known ? text.replace(size[0], ' ') : text).replace(/[，、,\s]+/g, ' ').trim(), color = /^(.+?) ?([\u4e00-\u9fff]{0,4}(?:色|黑|白|藍|紅|綠|紫|粉|金|銀|灰|黃))$/.exec(rest);
  // 換成店裡的寫法，之後才找得到、比得出來：「iphone13」是「iPhone 13」，「三星 s23」是 Samsung 的「S23」
  const brand = (GUESS.find(([, re]) => re.test(text)) || ['其他'])[0], plain = (x) => x.toLowerCase().replace(/[\s-]+/g, '');
  let model = (color ? color[1] : rest).slice(0, 40);
  if (brand !== '其他') model = model.replace(new RegExp(`^(三星|華碩|google pixel|google|pixel|${brand === '小米' ? '小米' : brand})\\s*(?=.)`, 'i'), (word) => (/^iphone/i.test(word) ? word : ''));
  if (model === model.toLowerCase()) model = model.replace(/^ipad/, 'iPad').replace(/(^|\s)([a-z])(?=[a-z\d])/g, (all, gap, c) => gap + c.toUpperCase());
  model = (MODELS[brand] || []).find((m) => plain(m) === plain(model)) || model;
  return { brand, model, storage: known ? storage : '', color: color ? color[2] : '' };
}

export function Phones({ id, q }) {
  const [tab, setTab] = useState('stock');
  const [kw, setKw] = useState('');
  const [max, setMax] = useState(60);
  const all = S.phones || [];
  const num = (s) => all.filter((h) => h.status === s).length;
  const k = finder(kw);
  const rows = all.filter((h) => (k ? k(phoneName(h), h.color, h.kind, h.ver, h.look, h.imei, h.note, h.source, customerOf(h).name, customerOf(h).phone) : h.status === tab))
    .sort((a, b) => (tab === 'sold' && !k ? (b.soldAt || 0) - (a.soldAt || 0) : b.createdAt - a.createdAt));
  const instock = rows.filter((h) => h.status !== 'sold');
  const current = all.find((h) => h.id === id), cost = can('cost');
  usePaste((x) => { if (id || !canStock()) return false; openWith(x); return true; }); // 清單開著就按 Ctrl+V，直接開「新增手機」
  return html`<section class="list">
    <${Head} title="手機" kw=${kw} setKw=${setKw} hint="型號、顏色、IMEI、買家" scan=${html`<${FindScan} kind="h" onText=${setKw} />`} tab=${tab} setTab=${(t) => { setTab(t); setMax(60); }}
      action=${canStock() && html`<div class="acts"><${PhoneSnap} /><${PhonePaste} /><a class="btn line" href="#/h/new">手動</a></div>`} tabs=${[['fix', '待整理', num('fix')], ['stock', '在庫', num('stock')], ['hold', '保留中', num('hold')], ['sold', '已售出', num('sold')]]} />
    ${S.sells.length > 0 && html`<div class="fresh"><h2>客人剛填的回收同意書，點開核對後收進來</h2><div class="slips">${S.sells.map((x) => html`<${Slip} key=${x.id} href=${'#/h/new?s=' + encodeURIComponent(x.id)} on=${id === 'new' && q.get('s') === x.id} tint="amber" stub=${tail(x.phone)} sub=${clock(x.createdAt)} title=${x.model} right=${x.price ? money(x.price) : ''}><span class="l2">${x.name}</span></${Slip}>`)}</div></div>`}
    ${instock.length > 0 && html`<p class="sum"><span><b>${instock.length}</b> 支</span>${cost && instock.some((h) => h.cost) && html`<span>成本 <b>${money(instock.reduce((a, h) => a + (h.cost || 0), 0))}</b></span>`}<span>標價 <b>${money(instock.reduce((a, h) => a + (h.price || 0), 0))}</b></span>${cost && instock.some((h) => !h.cost) && html`<span>${instock.filter((h) => !h.cost).length} 支沒填進價</span>`}</p>`}
    <div class="slips" style=${instock.length ? '' : 'margin-top:12px'}>${rows.slice(0, max).map((h) => html`<${Slip} key=${h.id} href=${'#/h/' + h.id} on=${h.id === id} tint=${PHONE_TINT[h.status]} zh=${typeof h.battery !== 'number' || h.kind === '全新'} stub=${h.kind === '全新' ? '全新' : batteryText(h) || h.kind || '二手'} sub=${h.kind === '全新' || !batteryText(h) ? '' : '電池'}
      title=${phoneName(h)} right=${h.status === 'sold' ? money(h.soldPrice) : h.price ? money(h.price) : '沒標價'}>
      <span class="l2">${[tagOf(h), h.color, h.kind !== '全新' && batteryText(h) && h.kind, h.ver !== '台版' && h.ver, cost && h.cost != null && `進價 ${money(h.cost)}`].filter(Boolean).join('，')}</span>
      <span class="l2 wrap2">${h.status === 'sold' ? `${showDate(h.soldAt)} 賣出${customerOf(h).name ? `，${customerOf(h).name}` : ''}` : [h.status === 'fix' && (h.todo ? `要整理：${h.todo}` : '待整理'), `放 ${daysAgo(h.inAt || h.createdAt)} 天`, h.look, h.note].filter(Boolean).join('，')}</span></${Slip}>`)}</div>
    ${rows.length > max && html`<button class="btn line more" onClick=${() => setMax(max + 100)}>再看 ${Math.min(100, rows.length - max)} 支</button>`}
    ${rows.length === 0 && html`<div class="empty"><p>${k ? '找不到符合的手機。' : tab === 'fix' ? '沒有待整理的手機。收進來還要修、要清的，新增的時候選「待整理」就會在這裡。' : tab === 'stock' ? '目前沒有在庫的手機。' : tab === 'hold' ? '沒有保留中的手機。' : '還沒有賣出的紀錄。'}</p></div>`}
  </section>
  <${Pane} id=${id} empty="點左邊的手機看內容">
    ${id === 'new' && q.get('s') && can('cost') && !S.all.sells ? html`<${Loading} />` : id === 'new' && canStock() ? html`<${NewPhone} key=${'new' + q.toString()} like=${all.find((h) => h.id === q.get('like'))} sellId=${q.get('s')} shot=${!!q.get('p')} />` : current ? html`<${Phone} key=${id} h=${current} />` : html`<${Missing} what="這支手機" to="手機庫存" />`}
  </${Pane}>`;
}

const twin = (imei, id) => imei && S.all.phones.find((x) => x.imei === imei && x.id !== id && x.status !== 'sold');
// 拍照、從愛思助手讀到的才有的欄位：循環次數、序號、換過的零件
const EXTRA = [['cycles', '循環次數', { class: 'n', inputmode: 'numeric', maxlength: 5 }], ['swapped', '換過的零件', { maxlength: 80 }], ['serial', '序號', { class: 'n', maxlength: 20 }]];
const GOT = { model: '型號', storage: '容量', color: '顏色', ver: '版本', battery: '電池', cycles: '循環次數', os: '系統', imei: 'IMEI', swapped: '換過的零件', serial: '序號' };
const ON_DEED = ['brand', 'model', 'storage', 'color', 'imei', 'cost', 'costBy']; // 寫在讓渡書上的：簽名以後改了這幾樣要重簽
export function NewPhone({ like, sellId, shot }) {
  const sell = useRef(S.sells.find((x) => x.id === sellId)).current, told = sell ? readModel(sell.model) : like || {}; // sell：客人自己填的回收同意書
  const [f, setF] = useState({ brand: told.brand || 'iPhone', model: told.model || '', storage: told.storage || '', color: told.color || '', status: sell ? 'fix' : 'stock', todo: '', kind: like?.kind || '二手', ver: like?.ver || '', os: '', look: '', battery: '', imei: '', cost: String(sell?.price ?? like?.cost ?? ''), price: String(like?.price ?? ''), source: like?.deed ? '' : like?.source || '', note: '', inAt: '', costBy: 'cash', cycles: '', swapped: '', serial: '' });
  const [err, setErr] = useState(''), [from, setFrom] = useState(sell ? 'person' : 'shop'), [who, setWho] = useState(() => (sell ? sellerOf(sell) : blankSeller())), [busy, setBusy] = useState(false), own = useRef(sell?.id || backend.newId()); // 從同意書收的，手機就用同意書的編號：兩台同時收同一份，也只會進來一支
  const [reading, setReading] = useState(shot), [got, setGot] = useState(null);
  const change = (patch) => { setErr(''); if (from === 'person' && ON_DEED.some((k) => k in patch && patch[k] !== f[k])) setWho((w) => (w.sign ? { ...w, sign: null } : w)); setF((o) => ({ ...o, ...patch })); };
  const read = async (x) => {
    setReading(true); setGot(null);
    const { patch: { born, shared, ...patch }, fail, more } = await readAny(x, (images) => backend.readPhone(images)).catch((e) => { console.error(e); return { patch: {}, fail: '照片打不開，換一張試試。' }; });
    const dup = twin(patch.imei);
    // 換一支拍了：上一支讀到、這次沒讀到的先清掉，才不會混在一起
    const other = got?.patch && ['model', 'imei', 'serial'].some((k) => patch[k] && got.patch[k] && patch[k] !== got.patch[k]);
    setReading(false); setGot({ list: Object.keys(GOT).filter((k) => patch[k]).map((k) => GOT[k]), born, shared, fail, more: more && !(patch.storage || (!other && got?.patch.storage)) ? more : '', patch: { ...(!other && got?.patch), ...patch }, note: born || (!other && got?.note) || '' });
    change({ ...(other && Object.fromEntries(Object.keys(got.patch).map((k) => [k, k === 'brand' ? 'iPhone' : '']))), ...patch });
    if (other && got.note) setF((o) => ({ ...o, note: o.note.split('，').filter((x) => x !== got.note).join('，') }));
    if (born) setF((o) => ({ ...o, note: o.note.includes(born) ? o.note : [o.note, born].filter(Boolean).join('，') }));
    if (dup) setErr(`這個 IMEI 已經在庫存裡了（${phoneName(dup)}）`);
  };
  useEffect(() => { if (!shot) return; const x = takeKept(); if (x) read(x); else setReading(false); }, []);
  usePaste((x) => { if (reading || !canStock()) return false; read(x); return true; });
  if (sellId && !sell) return html`<${Missing} what="這份同意書" to="手機庫存" />`;
  const submit = async () => {
    if (reading) return;
    if (!f.model.trim()) return setErr('要有型號');
    if (sell && !S.sells.some((x) => x.id === sell.id)) return setErr('這份已經在別台收進來了，回清單就看得到');
    const imei = digits(f.imei).length >= 14 ? digits(f.imei) : f.imei.trim();
    const dup = twin(imei);
    if (dup) return setErr(`這個 IMEI 已經在庫存裡了（${phoneName(dup)}）`);
    const id = own.current, h = { ...f, inAt: f.inAt || ymd(), model: f.model.trim(), color: f.color.trim(), source: f.source.trim(), note: f.note.trim(), imei, battery: batteryOf(f.battery), os: f.os.trim(), look: f.look.trim(), cycles: toNum(f.cycles), swapped: f.swapped.trim(), serial: f.serial.trim(), cost: toNum(f.cost), price: toNum(f.price), todo: f.status === 'fix' ? f.todo.trim() : '', madeAt: nowT(), createdAt: now() };
    if (from === 'person') {
      const bad = sellerWrong(who, h.cost);
      if (bad) return setErr(bad === '付給賣家多少要填' ? '付給賣家多少要填在「進價」' : bad);
      if (busy || !(await sellerOk(who))) return;
      setBusy(true);
      try { h.deed = await saveSeller(id, who, h, h.cost, f.costBy); } catch (e) { setBusy(false); console.error(e); return setErr(sellerFail(e)); }
      h.source = `跟客人收，${h.deed.who}`;
    }
    save([put('phones', id, h), ...(sell ? [{ op: 'delete', path: ['sells', sell.id] }] : [])], f.status === 'fix' ? '收進來了，放在待整理' : '手機已加入庫存');
    replace('h/' + id);
  };
  const drop = async () => {
    if (!(await ask({ title: '不收這支，刪掉同意書？', body: '他填的資料和證件照片會一起刪掉，找不回來。', ok: '刪掉', red: true }))) return;
    save(dropSell(sell.id), '已刪掉');
    go('h');
  };
  // 客人自己填的，先核對證件再填手機；其他的放在最後面
  const seller = html`<${SellerForm} f=${who} change=${(patch) => { setErr(''); setWho((o) => ({ ...o, ...patch })); }} h=${f} price=${toNum(f.cost)} payBy=${f.costBy} />`;
  return html`<${BackBar} to="手機庫存" />
    <div class="sheet"><div class="top" data-tint="green"><h2>${sell ? `跟${sell.name}收手機` : like ? '再加一支同款' : '新增手機'}</h2>${sell && html`<p>他寫的是「${sell.model}」${sell.price ? `，${money(sell.price)}` : ''}</p>`}</div>${sell && seller}
      ${reading ? html`<div class="note" style="margin-top:12px"><p role="status" style="margin:0">正在讀，大概 10 秒…</p></div>` : got ? html`<div class=${cx('note', (got.fail || !got.list.length) && 'warn')} style="margin-top:12px"><p role="status">${got.list.length ? html`讀到了：${got.list.join('、')}。${got.shared ? (got.list.includes('版本') ? '版本先選台版，料號 ZP/A 港版也可能是這一組。' : '料號 ZP/A，台版、港版都有可能，版本自己選。') : ''}${got.born ? `料號看起來是 ${got.born}。` : ''}對一下再存。` : got.fail ? '' : '沒讀到手機資料。要的是手機「設定」裡的畫面，或愛思助手的「設備詳情」，字要清楚。'}${got.fail}${got.more}</p><div class="acts"><${PhoneSnap} small label="再拍" onFiles=${(files) => read({ files })} /><${PhonePaste} small onGet=${read} /></div></div>` : html`<div class="sec"><div class="acts" style="padding:4px 0 2px"><${PhoneSnap} small label="拍設定畫面，自動填" onFiles=${(files) => read({ files })} /><${PhonePaste} small onGet=${read} /></div>${ON_PC && html`<p class="fine" style="padding-bottom:4px">手機接著電腦的話：愛思助手的「設備詳情」按「截圖到剪貼板」，回來這裡按 Ctrl+V 就會填好。</p>`}</div>`}<div class="sec">
      <${Row} group label="品牌"><${Chips} options=${BRANDS} value=${f.brand} onPick=${(brand) => change({ brand })} /></${Row}>
      <${Row} label="型號"><${ModelInput} brand=${f.brand} maxlength="40" placeholder=${f.brand === 'iPhone' ? '例：iPhone 14 Pro' : '例：Galaxy S24'} value=${f.model} onInput=${(e) => { const model = e.target.value, hit = GUESS.find(([, re]) => re.test(model))?.[0]; change({ model, ...(hit && (f.brand === 'iPhone' || hit === 'iPhone') && { brand: hit }) }); }} /></${Row}>
      <${Row} group label="容量"><${Chips} options=${STORAGE} value=${f.storage} onPick=${(storage) => change({ storage })} /></${Row}>
      <${Row} label="顏色"><input maxlength="20" value=${f.color} onInput=${(e) => change({ color: e.target.value })} /></${Row}>
      <${Row} group label="新舊"><${Chips} options=${KINDS} value=${f.kind} onPick=${(kind) => change({ kind })} /></${Row}>
      <${Row} group label="版本"><${Chips} options=${VERSIONS} value=${f.ver} onPick=${(ver) => change({ ver })} /></${Row}>
      <${Row} label="電池"><input maxlength="12" placeholder="例：88，換過的寫「副認0」" value=${f.battery} onInput=${(e) => change({ battery: e.target.value })} /></${Row}>
      <${Row} label="系統"><input class="n" maxlength="12" placeholder="例：26.2" value=${f.os} onInput=${(e) => change({ os: e.target.value })} /></${Row}>
      ${EXTRA.filter(([k, name]) => f[k] || got?.list.includes(name)).map(([k, name, more]) => html`<${Row} key=${k} label=${name}><input ...${more} value=${f[k]} onInput=${(e) => change({ [k]: e.target.value })} /></${Row}>`)}
      <${Row} label="機況"><input maxlength="20" placeholder="例：漂亮、頂規副廠 OLED" value=${f.look} onInput=${(e) => change({ look: e.target.value })} /></${Row}>
      <${Row} group label="IMEI" bad=${true} hint=${imeiLooksWrong(f.imei) ? '檢查碼對不起來，可能打錯一碼' : ''}><span class="withbtn"><input class="n" aria-label="IMEI" inputmode="numeric" maxlength="24" placeholder="撥 *#06# 可以查" value=${f.imei} onInput=${(e) => change({ imei: e.target.value })} /><${ScanButton} onCode=${(imei) => { change({ imei }); const dup = twin(imei); if (dup) setErr(`這個 IMEI 已經在庫存裡了（${phoneName(dup)}）`); }} /></span></${Row}>
      ${can('cost') && html`<${Row} group label="進價"><input class="n" aria-label="進價" inputmode="numeric" value=${f.cost} onInput=${(e) => change({ cost: amt(e.target.value) })} />${toNum(f.cost) > 0 && html`<${PayBy} out value=${f.costBy} onPick=${(costBy) => change({ costBy })} />`}</${Row}>`}
      <${Row} group label="標價"><span class="withbtn"><input class="n" aria-label="標價" inputmode="numeric" value=${f.price} onInput=${(e) => change({ price: amt(e.target.value) })} /><${MarketButton} h=${f} onUse=${(n) => change({ price: String(n) })} /></span></${Row}>
      <${Row} label="進貨日" hint=${toNum(f.cost) ? `支出 ${money(toNum(f.cost))} 會記在${f.inAt && f.inAt !== ymd() ? ` ${showDate(f.inAt)}` : '今天'}` : ''}><${DateIn} value=${f.inAt || ymd()} onPick=${(day) => change({ inAt: day === ymd() ? '' : day })} /></${Row}>
      ${can('cost') && !sell && html`<${Row} group label="跟誰收"><${Chips} options=${['shop', 'person']} names=${(k) => ({ shop: '廠商、同行', person: '一般客人' })[k]} value=${from} onPick=${(k) => { if (!k) return; setFrom(k); if (k !== from && !f.todo) change({ status: k === 'person' ? 'fix' : 'stock' }); }} /></${Row}>`}
      ${from === 'shop' && html`<${Row} label="來源"><input maxlength="40" placeholder="例：廠商名、客人換購" value=${f.source} onInput=${(e) => change({ source: e.target.value })} /></${Row}>`}
      <${Row} group label="先放在"><${Chips} options=${['fix', 'stock']} names=${(k) => ({ fix: '待整理', stock: '在庫，可以賣' })[k]} value=${f.status} onPick=${(status) => status && change({ status })} /></${Row}>
      ${f.status === 'fix' && html`<${Row} label="要整理什麼"><textarea rows="2" maxlength="60" placeholder="例：換螢幕、換電池、清資料" value=${f.todo} onInput=${(e) => change({ todo: e.target.value })}></textarea></${Row}>`}
      <${Row} label="備註"><textarea maxlength="500" placeholder="例：右下角小碰傷，附盒裝" value=${f.note} onInput=${(e) => change({ note: e.target.value })}></textarea></${Row}>
    </div>${from === 'person' && !sell && seller}</div>
    <div class="submit">${err && html`<p class="alert" role="alert" style="padding:6px 4px">${err}</p>`}<button class="btn full" disabled=${busy || reading} onClick=${submit}>${busy ? '存檔中…' : reading ? '讀取中…' : '加入庫存'}</button></div>${sell && html`<div class="foot"><span></span><button class="plain red" onClick=${drop}>不收了，刪掉同意書</button></div>`}`;
}

// 這支是幫商城預訂的客人留的：那筆預訂還在的話，要一起處理
const orderOf = (h) => (h.hold?.order && (S.all.orders || []).some((o) => o.id === h.hold.order) ? orderDone(h.hold.order) : []);
export function Phone({ h }) {
  const [sell, setSell] = useState(false), [send, setSend] = useState(false), cost = can('cost'), stock = canStock();
  const edit = (patch, msg = '已儲存') => save([up('phones', h.id, patch)], msg);
  const buyer = customerOf(h);
  const release = async () => {
    const ops = orderOf(h);
    if (ops.length && !(await ask({ title: '取消保留？', body: `這支是${h.hold.name}在商城預訂的，那筆預訂會一起取消。`, ok: '取消保留' }))) return;
    save([up('phones', h.id, { status: 'stock', hold: null }), ...ops], '取消保留');
  };
  const undoSale = async () => {
    const old = isCash(h.payBy) && h.soldPrice > 0 && counted(h.soldAt);
    const r = await ask({ still: () => S.phones.find((x) => x.id === h.id)?.status === 'sold', title: '取消這筆售出？', body: '手機會回到在庫，買家的購買紀錄也會拿掉。', ok: '取消售出', check: old ? `從錢櫃退 ${money(h.soldPrice)} 現金給客人` : '' });
    if (r) save([up('phones', h.id, { status: 'stock', soldAt: null, soldPrice: null, customerId: '', warrantyDays: 0, back: gone() }), ...(old && r.tick ? [cashOp('take', h.soldPrice, `退客人：${phoneName(h)}`.slice(0, 60), [{ t: h.soldAt, v: h.soldPrice }])] : [])], '已回到在庫');
  };
  const remove = async () => {
    const gonePay = [h.cost > 0 && cost && `進價 ${money(h.cost)} 的支出`, h.status === 'sold' && h.soldPrice > 0 && `賣掉收的 ${money(h.soldPrice)}`].filter(Boolean).join('、');
    if (!(await ask({ still: () => S.phones.some((x) => x.id === h.id), title: `刪除 ${phoneName(h)}？`, body: `打錯、重複建的才刪。${gonePay ? `${gonePay}也會從報表和錢櫃拿掉。` : !cost && S.all.cash.some((x) => x.id === 'phones_' + h.id) ? '買它付的錢也會從帳上拿掉，先問過老闆再刪。' : ''}${h.status === 'sold' ? '客人退回來的，請按「取消售出」。' : '賣掉的請按「賣出」，不要刪。'}`, ok: '刪除', red: true }))) return;
    edit({ deleted: true, gone: gone() }, '已刪除');
    go('h');
  };
  return html`<${BackBar} to="手機庫存" />
    <div class="sheet">
      <div class="top" data-tint=${PHONE_TINT[h.status]}><div class="top-row"><span class=${cx('big', (typeof h.battery !== 'number' || h.kind === '全新') && 'zh')}>${h.kind === '全新' ? '全新' : batteryText(h) ? html`${batteryText(h)}<small>電池</small>` : h.kind}</span><div class="who"><h2>${phoneName(h)}</h2><p>${h.status === 'sold' ? `${showDate(h.soldAt)} 已售出` : PHONE_STATUS[h.status]}</p></div></div></div>
      ${h.status === 'sold' ? html`<div class="sec"><h3>售出紀錄</h3><div class="rows">
          <${Row} group label="賣給"><p class="static">${h.customerId && S.byCustomer.has(h.customerId) ? html`<a href=${'#/c/' + h.customerId}>${buyer.name || showPhone(buyer.phone)}</a>` : '沒留資料'}</p></${Row}>
          <${Row} group label="保固"><p class="static">${warrantyText(h) || '不保固'}</p></${Row}>
          <${Row} group label="怎麼收的"><${PayBy} value=${h.payBy} onPick=${(payBy) => edit({ payBy, log: logged('edit', `收法從${payName(h.payBy)}改成${payName(payBy)}`) })} /></${Row}></div>
          <div class="due"><span>售價</span><span class="n">${money(h.soldPrice)}</span></div>${cost && html`<p class="fine">毛利 <span class="n">${money((h.soldPrice || 0) - (h.cost || 0))}</span></p>`}<div class="acts" style="padding:10px 0 12px"><${PrintButton} label="印銷售單" job=${(s) => phoneSlip(s, h)} /><${PrintSetup} /></div></div>`
        : html`<div class="sec">${h.status === 'hold' && h.hold && html`<p style="padding-top:12px">${h.hold.name} 在商城預訂的，<a class="n" href=${'tel:' + h.hold.phone}>${showPhone(h.hold.phone)}</a></p>`}${h.status === 'fix' && html`<div class="rows"><${Row} label="要整理什麼"><${Auto} area rows="2" value=${h.todo} maxlength="60" placeholder="例：換螢幕、換電池、清資料" onSave=${(todo) => edit({ todo })} /></${Row}></div>`}
          <div class="acts" style="padding-bottom:12px">${h.status === 'fix' ? html`<button class="btn" onClick=${() => edit({ status: 'stock' }, '整理好了，放到在庫')}>整理好了，可以賣</button><button class="btn line" onClick=${() => setSell(true)}>直接賣出</button>`
            : html`<button class="btn" onClick=${() => setSell(true)}>賣出</button><button class="btn line" onClick=${h.status === 'hold' ? release : () => edit({ status: 'hold' }, '已保留')}>${h.status === 'hold' ? '取消保留' : '保留給客人'}</button>${h.status === 'stock' && html`<button class="btn line" onClick=${() => edit({ status: 'fix' }, '放到待整理')}>放到待整理</button>`}`}${stock && html`<a class="btn line" href=${'#/h/new?like=' + h.id}>再加一支同款</a>`}<${LabelButton} small=${false} name=${phoneName(h)} draw=${(w, H, k) => phoneTag(h, w, H, k)} />${mayMovePhone() && html`<button class="btn line" onClick=${() => setSend(true)}>調到別家店</button>`}<${PrintSetup} /></div></div>`}
      <div class="sec"><h3>手機資料</h3><fieldset disabled=${!stock}>
        <${Row} label="型號"><${Auto} value=${h.model} maxlength="40" list=${MODELS[h.brand] ? 'models-' + h.brand : null} onSave=${(model) => model && edit({ model })} /></${Row}>
        <${Row} label="品牌"><select value=${h.brand} onChange=${(e) => edit({ brand: e.target.value })}>${[...new Set([h.brand, ...BRANDS])].filter(Boolean).map((b) => html`<option key=${b}>${b}</option>`)}</select></${Row}>
        <${Row} label="容量"><select value=${h.storage} onChange=${(e) => edit({ storage: e.target.value })}>${[...new Set(['', h.storage || '', ...STORAGE])].map((s) => html`<option key=${s} value=${s}>${s || '沒填'}</option>`)}</select></${Row}>
        <${Row} label="顏色"><${Auto} value=${h.color} maxlength="20" onSave=${(color) => edit({ color })} /></${Row}>
        <${Row} label="版本"><${Auto} value=${h.ver} maxlength="10" placeholder="例：台版" onSave=${(ver) => edit({ ver })} /></${Row}>
        <${Row} label="新舊"><select value=${h.kind} onChange=${(e) => edit({ kind: e.target.value })}>${[...new Set([h.kind || '二手', ...KINDS])].map((x) => html`<option key=${x}>${x}</option>`)}</select></${Row}>
        <${Row} label="電池"><${Auto} value=${h.battery == null ? '' : String(h.battery)} maxlength="12" placeholder="例：88，換過的寫「副認0」" onSave=${(v) => edit({ battery: batteryOf(v) })} /></${Row}>
        <${Row} label="系統"><${Auto} class="n" value=${h.os} maxlength="12" placeholder="例：26.2" onSave=${(os) => edit({ os })} /></${Row}>
        ${EXTRA.filter(([k]) => h[k] || h[k] === 0).map(([k, name, more]) => html`<${Row} key=${k} label=${name}><${Auto} ...${more} value=${h[k] == null ? '' : String(h[k])} onSave=${(v) => edit({ [k]: k === 'cycles' ? toNum(v) : v })} /></${Row}>`)}
        <${Row} label="機況"><${Auto} value=${h.look} maxlength="20" placeholder="例：漂亮、頂規副廠 OLED" onSave=${(look) => edit({ look })} /></${Row}>
        <${Row} group label="IMEI" bad=${true} hint=${imeiLooksWrong(h.imei) ? '檢查碼對不起來，可能打錯一碼' : ''}><span class="withbtn"><${Auto} class="n" aria-label="IMEI" value=${h.imei} maxlength="24" inputmode="numeric" placeholder="撥 *#06# 可以查" onSave=${(v) => { const imei = digits(v).length >= 14 ? digits(v) : v.trim(), dup = twin(imei, h.id); if (dup) { toast(`這個 IMEI 已經在庫存裡了（${phoneName(dup)}），沒有存`, { bad: true }); return false; } edit({ imei }); }} /><${ScanButton} onCode=${(imei) => { const dup = twin(imei, h.id); if (dup) toast(`這個 IMEI 已經在庫存裡了（${phoneName(dup)}），沒有存`, { bad: true }); else edit({ imei }, `IMEI 已填入 ${imei}`); }} /></span></${Row}>
        ${cost && html`<${Row} group label="進價"><${Auto} number aria-label="進價" value=${h.cost} onSave=${(v) => edit({ cost: v })} />${h.cost > 0 && html`<${PayBy} out value=${h.costBy} onPick=${(costBy) => edit({ costBy })} />`}</${Row}>`}
        <${Row} group label="標價"><span class="withbtn"><${Auto} number aria-label="標價" value=${h.price} onSave=${(price) => edit({ price })} />${stock && h.status !== 'sold' && html`<${MarketButton} h=${h} onUse=${(price) => edit({ price })} />`}</span></${Row}>
        <${Row} label="進貨日" hint=${h.cost ? '報表的支出算在這一天' : ''}><${DateIn} save value=${h.inAt || ''} onPick=${(inAt) => edit({ inAt, ...redate(inAt, h.madeAt || h.createdAt) })} /></${Row}>
        <${Row} label="來源"><${Auto} value=${h.source} maxlength="40" onSave=${(source) => edit({ source })} /></${Row}>
        <${Row} label="備註"><${Auto} area value=${h.note} maxlength="500" onSave=${(note) => edit({ note })} /></${Row}></fieldset></div>
      <${MallSec} k="h" x=${h} />
      <${SellerSec} h=${h} />
    </div>
    ${can('void') && html`<div class="foot">${h.status === 'sold' ? html`<button class="plain" onClick=${undoSale}>取消售出</button>` : html`<span></span>`}<button class="plain red" onClick=${remove}>刪除</button></div>`}
    ${sell && html`<${SellPhone} h=${h} onClose=${() => setSell(false)} />`}${send && html`<${SendPhone} h=${h} onClose=${() => setSend(false)} />`}`;
}

// buyer：先填好的買家（商城預訂的客人）。also：賣出時一起送的修改
export function SellPhone({ h, onClose, onSold, buyer = h.hold, also }) {
  const [price, setPrice] = useState(String(h.price ?? ''));
  const [days, setDays] = useState(h.kind === '全新' ? 365 : h.kind === '零件機' ? 0 : 90);
  const [f, setF] = useState(() => { const phone = buyer?.phone || '', old = phone && findByPhone(phone); return { phone, name: old?.name || buyer?.name || '', line: '', customerId: old?.id || '' }; }), [payBy, setPayBy] = useState('cash');
  const n = toNum(price), badPhone = f.phone && !okPhone(f.phone);
  const done = () => {
    onClose();
    const who = f.phone || f.name.trim() ? customerOps({ ...f, name: f.name.trim() }) : { id: '', ops: [] };
    save([...who.ops, up('phones', h.id, { status: 'sold', soldAt: nowT(), soldPrice: n, payBy, customerId: who.id, warrantyDays: days, ...(h.hold && { hold: null }) }), ...(also ? also() : orderOf(h))], `已賣出 ${money(n)}`);
    onSold?.();
  };
  return html`<${Modal} title=${`賣出 ${phoneName(h)}`} onClose=${onClose} end=${html`<button class="btn full" disabled=${n == null || badPhone} onClick=${done}>確認賣出</button>`}>
    <label><p style="margin-bottom:8px">實際賣多少</p><input class="big-in" inputmode="numeric" value=${price} onInput=${(e) => setPrice(amt(e.target.value))} /></label>
    <div class="rows" style="padding:10px 0"><${Row} group label="怎麼收"><${PayBy} value=${payBy} onPick=${setPayBy} /></${Row}><${Row} label="保固"><select value=${String(days)} onChange=${(e) => setDays(+e.target.value)}>${WARRANTY.map((d) => html`<option key=${d} value=${String(d)}>${d ? `${d} 天` : '不保固'}</option>`)}</select></${Row}>
    <${Who} f=${f} change=${(patch) => setF((o) => ({ ...o, ...patch }))} line=${false} /></div>
    <p class="fine">買家可以不填。有填的話，客戶紀錄裡會看到這支手機。</p></${Modal}>`;
}

