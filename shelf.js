// shelf.js：商城。從庫存挑商品上架、客人的預訂、整理給客人看的那一份清單（客人看的頁面是 mall.html）
import { okPic } from './idphoto.js?v=41';
import { Auto, BackBar, Chips, DEMO, Head, Missing, Pane, Row, S, Slip, ask, backend, canStock, copy, cx, daysAgo, findByPhone, finder, go, html, inStore, locked, money, multi, myName, now, nowT, orderDone, put, save, shopAt, showPhone, showTime, siteUrl, storeName, stores, tagOf, tail, toast, up, useEffect, useState } from './core.js?v=41';
import { Lens, shrink } from './camera.js?v=41';
import { clock } from './tickets.js?v=41';
import { PHONE_STATUS, SellPhone, batteryText, phoneName } from './phones.js?v=41';

// 上架的資料放在那支手機、那個料件自己身上（mall）：{ on, text, pics, thumb, t, by }。價錢、有沒有貨都照庫存，不用管兩份。
// 客人不能直接讀庫存（裡面有成本、IMEI）。後台把要給人看的整理成 shelf，賣掉一支，那台裝置就會把它拿下來。

export const keyFor = (k, x) => `${k}-${x.id}`;
export function thingOf(key) {
  const k = String(key)[0], x = ((k === 'h' ? S.all.phones : S.all.parts) || []).find((y) => y.id === String(key).slice(2));
  return x ? { k, key, x, col: k === 'h' ? 'phones' : 'parts', name: k === 'h' ? phoneName(x) : x.name } : null;
}
// 客人現在看不看得到，看不到的話是為什麼
export function stateOf({ k, x }) {
  if (!x.mall?.on) return ['off', '沒有上架'];
  if (stores().some((s) => s.off && s.id === (x.store || ''))) return ['wait', '這家店關了，客人看不到'];
  if (k === 'h' && x.status !== 'stock') return x.status === 'sold' ? ['off', '賣掉了'] : ['wait', x.status === 'fix' ? '還在待整理，整理好客人就看得到' : '保留中，客人暫時看不到'];
  if (k === 'p' && !(x.qty > 0)) return ['wait', '沒貨，補貨後客人就看得到'];
  return x.price > 0 ? ['on', '上架中'] : ['wait', '還沒填售價，客人看不到'];
}
const about = ({ k, x }) => (k === 'h' ? [x.color, x.kind, x.kind !== '全新' && batteryText(x) && `電池 ${batteryText(x)}`, x.ver, x.look] : [x.fit]).filter(Boolean).join('，');
const listed = () => [...(S.all.phones || []).filter((x) => x.mall?.on && x.status !== 'sold').map((x) => thingOf(keyFor('h', x))), ...(S.all.parts || []).filter((x) => x.mall?.on).map((x) => thingOf(keyFor('p', x)))].sort((a, b) => (b.x.mall.t || 0) - (a.x.mall.t || 0) || (a.key < b.key ? -1 : 1));

// ═════════ 給客人看的清單 ═════════

const PER = 30; // 一份放幾樣。一份最多 1MB，每樣有一張小圖
const rowOf = (g) => ({ id: g.key, k: g.k === 'h' ? '手機' : g.x.cat || '其他', name: g.name, sub: about(g), price: g.x.price, text: g.x.mall.text || '', pics: g.x.mall.pics || [], thumb: g.x.mall.thumb || '', left: g.k === 'h' ? 1 : Math.min(g.x.qty, 4), ...(multi() && { shop: storeName(g.x.store), store: g.x.store || '' }) }); // left：4 就是「還很多」，賣一個不用每次都重寫
const signature = (t) => { let h = 5381; for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0; return `${t.length}.${h}`; };
let timer, known = null; // known：資料庫裡現在是哪一份
const wrote = new Map(); // 每一份內容這台寫過幾次、上次什麼時候。兩台算出來不一樣（版本不同）的時候會一直互相蓋掉，所以寫過三次就十分鐘才能再寫一次
export function refreshShelf(wait = 4000 + Math.random() * 3000) {
  clearTimeout(timer);
  timer = setTimeout(async () => {
    if (S.shop.mall == null || !S.all.phones || !S.all.parts || locked()) return; // 沒開過商城就什麼都不用做
    const rows = S.shop.mall ? listed().filter((g) => stateOf(g)[0] === 'on').map(rowOf) : [], docs = [];
    for (let i = 0; i < Math.max(1, rows.length); i += PER) docs.push(JSON.stringify(rows.slice(i, i + PER)));
    const sig = signature(docs.join('\n'));
    if (sig === known?.sig) return;
    try {
      known = await backend.shelfNow(); // 別台可能已經寫好了
      if (sig === known?.sig) return;
      const [times, last] = wrote.get(sig) || [0, 0], rest = last + 6e5 - Date.now();
      if (times > 2 && rest > 0) return refreshShelf(rest);
      wrote.set(sig, [times + 1, Date.now()]);
      const more = []; for (let i = docs.length; i < (known?.pages || 0); i++) more.push({ op: 'delete', path: ['shelf', String(i)] });
      await backend.commit([...docs.map((json, i) => put('shelf', String(i), { json, pages: docs.length, at: now() })), ...more, put('shelf', '99', { sig, pages: docs.length, at: now() })], true);
      known = { sig, pages: docs.length };
    } catch (e) { console.warn('商城', e); refreshShelf(6e4); } // 沒網路，等一下再試
  }, wait);
}
// 賣掉一個月的手機、刪掉的料件，商品照片就不用留了；預訂放超過 30 天的也清掉。只有老闆的裝置會做
const longGone = (x) => x.deleted && (x.gone?.t || x.updatedAt || 0) < nowT() - 60 * 864e5; // 60 天內還救得回來，照片要留著
export const oldMallOps = () => [...(S.whole.phones || []).filter((x) => x.mall && (longGone(x) || (!x.deleted && x.status === 'sold' && x.soldAt < nowT() - 30 * 864e5))).map((x) => ['phones', x]), ...(S.whole.parts || []).filter((x) => x.mall && longGone(x)).map((x) => ['parts', x])].slice(0, 20).map(([col, x]) => [...(x.mall.pics || []).map((id) => ({ op: 'delete', path: ['mallpics', id] })), up(col, x.id, { mall: null })]);
export const oldOrderOps = () => (S.all.orders || []).filter((o) => o.createdAt < nowT() - 30 * 864e5).slice(0, 50).flatMap(dropOrder);

// ═════════ 預訂 ═════════

const holdOf = (o) => { const g = thingOf(o.item); return g?.k === 'h' && g.x.hold?.order === o.id ? g.x : null; };
// 這筆預訂處理完了。手機如果是幫他留的，順便放回去
export const dropOrder = (o) => { const h = holdOf(o); return [...orderDone(o.id), ...(h ? [up('phones', h.id, { hold: null, ...(h.status === 'hold' && { status: 'stock' }) })] : [])]; };
// 現在賣多少。客人送來的價錢只當參考：可能是改價以前的，也可能是亂填的
const priceOf = (o) => { const g = thingOf(o.item); return g?.x.price > 0 ? g.x.price : o.price; };
const wareOf = (o) => thingOf(o.item)?.name || o.title; // 品名也照庫存的，客人送來的可能是亂填的
const orderNote = (o) => { const g = thingOf(o.item), s = shopAt(g?.k === 'h' ? { store: g.x.store || '' } : o); return `${o.name}您好，您在${s.name}預訂的「${wareOf(o)}」${o.qty > 1 ? ` ${o.qty} 個` : ''}幫您留好了，${money(priceOf(o) * o.qty)}，到店付款就可以拿。${[s.addr && `\n地址：${s.addr}`, s.hours && `\n時間：${s.hours}`, s.tel && `\n電話：${s.tel}`].filter(Boolean).join('')}`; };

function Order({ o }) {
  const [sell, setSell] = useState(false), g = thingOf(o.item), kept = o.status === 'kept', phone = g?.k === 'h' && g.x, free = phone && phone.status === 'stock', mine = phone && phone.hold?.order === o.id, old = findByPhone(o.phone);
  const keep = () => save([up('orders', o.id, { status: 'kept', keptAt: nowT(), by: myName() }), ...(free ? [up('phones', phone.id, { status: 'hold', hold: { name: o.name, phone: o.phone, order: o.id, t: nowT() } })] : [])], free ? '幫他留好了，商城上會先拿下來' : '記好了');
  const cancel = async () => { if (await ask({ title: '取消這筆預訂？', body: `${o.name}的姓名電話會刪掉。${mine ? '手機會放回在庫，商城上會再出現。' : ''}`, ok: '取消預訂', red: true })) { save(dropOrder(o), '已取消'); go('m'); } };
  const why = !g ? '這樣商品已經從庫存刪掉了。' : phone && !free && !mine ? (phone.status === 'sold' ? '這支已經賣掉了，跟客人說一聲。' : phone.status === 'hold' ? `這支已經留給${phone.hold?.name || '別的客人'}了。` : '這支還在待整理。') : g.k === 'p' && g.x.qty < o.qty ? `庫存只剩 ${Math.max(0, g.x.qty)} 個，不夠。` : '';
  return html`<${BackBar} to="商城" />
    <div class="sheet"><div class="top" data-tint=${kept ? 'yellow' : 'amber'}><div class="top-row"><span class="big">${tail(o.phone)}</span><div class="who"><h2>${o.name}</h2><p><a class="n" href=${'tel:' + o.phone}>${showPhone(o.phone)}</a></p></div></div></div>
      <div class="sec"><h3>${kept ? '已經幫他留著' : '客人預訂'}</h3><dl class="facts"><dt>商品</dt><dd>${g ? html`<a href=${`#/${g.k}/${g.x.id}`}>${g.name}</a>${g.name.slice(0, 80) !== o.title ? `（他送出時寫的是「${o.title}」）` : ''}` : o.title}</dd>${o.qty > 1 && html`<dt>數量</dt><dd>${o.qty} 個</dd>`}<dt>價錢</dt><dd>${money(priceOf(o) * o.qty)}${priceOf(o) !== o.price ? `（他送出時寫的是 ${money(o.price * o.qty)}）` : ''}</dd>${o.note && html`<dt>他說</dt><dd>${o.note}</dd>`}<dt>客人</dt><dd>${old ? html`<a href=${'#/c/' + old.id}>${old.name || '來過的客人'}</a>` : '第一次來'}${o.self ? '，電話還沒確認過，先打一通' : ''}</dd>${multi() && html`<dt>哪一家</dt><dd>${storeName((g ? g.x : o).store)}</dd>`}<dt>送出</dt><dd>${showTime(o.createdAt)}</dd></dl>
        ${why && html`<p class="alert" style="padding-bottom:10px">${why}</p>`}
        <div class="acts" style="padding-bottom:12px">${!kept && html`<button class="btn" disabled=${!!why && g?.k === 'h'} onClick=${keep}>幫他留著</button>`}<button class="btn line" onClick=${() => copy(orderNote(o), '訊息已複製，貼到 LINE 或簡訊傳給他')}>複製通知他的訊息</button>
          ${g && (phone ? (free || mine) && html`<button class=${cx('btn', !kept && 'line')} onClick=${() => setSell(true)}>他來拿了，賣出</button>` : html`<a class=${cx('btn', !kept && 'line')} href=${'#/k/new?o=' + encodeURIComponent(o.id)}>他來拿了，結帳</a>`)}</div>
        <p class="fine">姓名電話只用在這筆預訂，賣出或取消以後就刪掉。賣出時會記到客戶紀錄。</p></div></div>
    <div class="foot"><span></span><button class="plain red" onClick=${cancel}>取消這筆預訂</button></div>
    ${sell && html`<${SellPhone} h=${phone} buyer=${{ name: o.name, phone: o.phone }} also=${() => orderDone(o.id)} onClose=${() => setSell(false)} onSold=${() => go('h/' + phone.id)} />`}`;
}

// ═════════ 上架 ═════════

const album = new Map();
const load = async (id) => { if (!album.has(id)) { const img = okPic(await backend.mallPic(id)); if (img) album.set(id, img); } return album.get(id) || ''; };
function Pic({ id, first, onMain, onDrop }) {
  const [img, setImg] = useState(album.get(id) || null);
  useEffect(() => { let on = true; if (!img) load(id).then((v) => on && setImg(v), () => on && setImg('')); return () => { on = false; }; }, [id]);
  return html`<div><button type="button" class="thumb" aria-label=${first ? '封面' : '設成封面'} onClick=${onMain}>${img ? html`<img src=${img} alt="" />` : html`<small>${img === null ? '讀取中' : '讀不到'}</small>`}</button>${first && html`<b>封面</b>`}<button type="button" class="x" aria-label="拿掉這張" onClick=${onDrop}></button></div>`;
}
// 商品照片：長邊 1100，資料庫規則超過 25 萬字不收
async function small(file) { for (const [side, q] of [[1100, 0.58], [1100, 0.45], [960, 0.4], [800, 0.36]]) { const img = await shrink(file, side, q); if (img.length < 24e4) return img; } throw new Error('too big'); }
// 商城清單上的小圖：中間切成方的
async function tiny(src) {
  const img = new Image(), cv = document.createElement('canvas'), N = 300;
  img.src = src; await img.decode();
  const s = Math.min(img.naturalWidth, img.naturalHeight), c = cv.getContext('2d');
  cv.width = cv.height = N; c.fillStyle = '#fff'; c.fillRect(0, 0, N, N);
  c.drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, N, N);
  return cv.toDataURL('image/jpeg', 0.5);
}

const MOST = 4; // 一樣商品最多幾張照片。客人看照片會用到免費的流量，所以張數和大小都抓緊一點
function Listing({ g }) {
  const m = g.x.mall || {}, may = canStock(), [state, why] = stateOf(g);
  const [f, setF] = useState({ text: m.text || '', pics: m.pics || [] }), [lens, setLens] = useState(false), [roll, setRoll] = useState([]), [busy, setBusy] = useState(false);
  const change = (patch) => setF((o) => ({ ...o, ...patch })), edited = f.text.trim() !== (m.text || '') || f.pics.join() !== (m.pics || []).join();
  const add = async (file) => { try { const img = await small(file); setRoll((r) => [...r, img].slice(0, MOST - f.pics.length)); } catch (e) { console.error(e); toast('這張照片打不開，換一張試試', { bad: true }); } };
  const take = () => { const ids = roll.map((img) => { const id = 'new-' + Math.random().toString(36).slice(2); album.set(id, img); return id; }); change({ pics: [...f.pics, ...ids].slice(0, MOST) }); setLens(false); setRoll([]); };
  const done = async (on) => {
    if (on && !f.pics.length && !(await ask({ title: '還沒有照片', body: '有照片的商品比較好賣。要先這樣上架嗎？', ok: '先上架' }))) return;
    if (busy) return;
    setBusy(true);
    try {
      const ops = [], pics = f.pics.map((id) => { if (!id.startsWith('new-')) return id; const to = backend.newId(); album.set(to, album.get(id)); ops.push(put('mallpics', to, { img: album.get(id), at: now() })); return to; });
      for (const id of m.pics || []) if (!pics.includes(id)) ops.push({ op: 'delete', path: ['mallpics', id] });
      const thumb = !pics.length ? '' : pics[0] === m.pics?.[0] && m.thumb ? m.thumb : await tiny(await load(pics[0]));
      for (const op of ops) save([op]); // 照片一張一次送，網路慢的時候才不會整包重來
      save([up(g.col, g.x.id, { mall: { on, text: f.text.trim(), pics, thumb, t: m.on && m.t ? m.t : nowT(), by: myName() } })], on ? (m.on ? '改好了' : '上架了') : '下架了');
      change({ pics });
      refreshShelf(900);
    } catch (e) { console.error(e); toast('沒存成，再按一次看看', { bad: true }); }
    setBusy(false);
  };
  return html`<${BackBar} to="商城" />
    <div class="sheet"><div class="top" data-tint=${{ on: 'green', wait: 'yellow' }[state] || 'grey'}><div class="top-row"><span class="big mid">${g.x.price > 0 ? money(g.x.price) : '沒標價'}</span><div class="who"><h2>${g.name}</h2><p>${why}</p></div></div></div>
      <div class="sec"><h3>照片</h3><div class="album">${f.pics.map((id, i) => html`<${Pic} key=${id} id=${id} first=${i === 0} onMain=${() => may && change({ pics: [id, ...f.pics.filter((x) => x !== id)] })} onDrop=${() => may && change({ pics: f.pics.filter((x) => x !== id) })} />`)}${may && f.pics.length < MOST && html`<button type="button" class="thumb plus" onClick=${() => setLens(true)}><small>加照片</small></button>`}</div>
        ${f.pics.length > 1 && html`<p class="fine">點一張照片，把它設成封面。</p>`}</div>
      <div class="sec"><fieldset disabled=${!may}>
        <${Row} label="說明"><textarea maxlength="300" placeholder=${g.k === 'h' ? '例：電池剛換新，附盒裝和充電線，保固 90 天' : '例：滿版、防窺，店裡幫你貼'} value=${f.text} onInput=${(e) => change({ text: e.target.value })}></textarea></${Row}>
        <${Row} label="售價" hint=${g.k === 'h' ? '跟手機庫存的標價是同一個' : '跟料件的售價是同一個'}><${Auto} number value=${g.x.price} placeholder="填了客人才看得到" onSave=${(price) => { save([up(g.col, g.x.id, { price })], '已儲存'); refreshShelf(900); }} /></${Row}></fieldset>
        ${about(g) && html`<p class="fine">客人還會看到：${about(g)}</p>`}
        ${g.k === 'h' && g.x.swapped && html`<p class="fine">手機資料裡寫著換過的零件：${g.x.swapped}。這一項客人看不到，寫進說明，到店才不會有誤會。</p>`}
        ${may ? html`<div class="acts" style="padding:10px 0 14px">${m.on ? html`<button class="btn" disabled=${!edited || busy} onClick=${() => done(true)}>${busy ? '存檔中…' : '存起來'}</button><button class="btn line" disabled=${busy} onClick=${() => done(false)}>下架</button>` : html`<button class="btn" disabled=${busy} onClick=${() => done(true)}>${busy ? '存檔中…' : '上架'}</button>`}<a class="btn line" href=${`#/${g.k}/${g.x.id}`}>${g.k === 'h' ? '看這支手機' : '看這個料件'}</a>${state === 'on' && html`<button class="btn line" onClick=${() => copy(siteUrl('mall.html') + '#' + g.key, '商品網址已複製')}>複製商品網址</button>`}</div>` : html`<p class="fine">上架要有「改庫存」的權限。</p>`}</div></div>
    ${lens && html`<${Lens} title="拍商品照片" hint="正面、背面、有瑕疵的地方各拍一張。標籤上有 IMEI，先遮住再拍" roll=${roll} onFile=${add} onDrop=${(i) => setRoll((r) => r.filter((_, n) => n !== i))} onDone=${take} onClose=${() => { setLens(false); setRoll([]); }} />`}`;
}

// 商城分手機、配件兩邊。配件那邊也可以放別的料件，用找的
const SIDES = { h: ['手機', '支'], p: ['配件', '樣'] };
// 挑要上架的：在庫的手機、有貨的配件排前面
function PickThing({ from }) {
  const [side, setSide] = useState(from), [kw, setKw] = useState(''), k = finder(kw);
  const rows = side === 'h' ? (S.phones || []).filter((x) => !x.mall?.on && x.status !== 'sold' && (!k || k(phoneName(x), x.color, x.imei, x.note))).sort((a, b) => (b.status === 'stock') - (a.status === 'stock') || b.createdAt - a.createdAt)
    : (S.parts || []).filter((x) => !x.mall?.on && (k ? k(x.name, x.fit, x.cat) : x.cat === '配件')).sort((a, b) => (b.cat === '配件') - (a.cat === '配件') || (b.qty > 0) - (a.qty > 0) || a.name.localeCompare(b.name, 'zh-Hant', { numeric: true }));
  const about = (x) => (side === 'h' ? [x.color, x.kind, x.status !== 'stock' && PHONE_STATUS[x.status]] : [x.qty > 0 ? `剩 ${x.qty} 個` : '沒貨', x.cat !== '配件' && x.cat]).filter(Boolean).join('，');
  return html`<${BackBar} to="商城" /><div class="sheet"><div class="top" data-tint="green"><h2>上架${SIDES[side][0]}</h2><p>從庫存挑一${SIDES[side][1]}</p></div>
    <div class="sec"><div style="padding-top:12px"><${Chips} options=${Object.keys(SIDES)} value=${side} onPick=${(v) => v && setSide(v)} names=${(v) => SIDES[v][0]} /></div>
      <div class="find" style="margin:12px 0 6px"><input type="search" placeholder=${side === 'h' ? '型號、顏色、IMEI' : '品名、適用機型'} aria-label="找庫存" value=${kw} onInput=${(e) => setKw(e.target.value)} /></div>
      ${rows.slice(0, 20).map((x) => html`<a class="pick" key=${side + x.id} href=${`#/m/${side}-${x.id}`}><span><strong>${side === 'h' ? phoneName(x) : x.name}</strong><small>${about(x)}</small></span><span class="n">${x.price ? money(x.price) : ''}</span></a>`)}
      ${rows.length > 20 && html`<p class="fine">還有 ${rows.length - 20} ${SIDES[side][1]}，打字找比較快。</p>`}
      ${!rows.length && html`<p class="fine">${k ? '找不到，換個關鍵字試試。' : side === 'h' ? '沒有還沒上架的手機。' : '沒有還沒上架的配件。'}</p>`}
      <p class="fine" style="padding:8px 0 14px">庫存沒有的，先到${side === 'h' ? '「手機」' : '「庫存」的「配件」'}新增，再回來上架。</p></div></div>`;
}

// ═════════ 商城這一頁 ═════════

const SORTS = { new: '最新上架', old: '放最久的', low: '價格低到高', high: '價格高到低' };
const ORDER = { old: (a, b) => (a.x.mall.t || 0) - (b.x.mall.t || 0), low: (a, b) => (a.x.price || 0) - (b.x.price || 0), high: (a, b) => (b.x.price || 0) - (a.x.price || 0) };
export function Mall({ id, q }) {
  const [kw, setKw] = useState(''), [tab, setTab] = useState(''), [sort, setSort] = useState('new'), k = finder(kw);
  const all = listed().filter((g) => inStore(g.x)), off = all.filter((g) => stateOf(g)[0] !== 'on'), of = (t) => (t === 'off' ? off : all.filter((g) => g.k === t)), boss = S.role === 'owner', open = !!S.shop.mall;
  const at = tab && (tab !== 'off' || off.length) ? tab : of('h').length || !of('p').length ? 'h' : 'p', side = at === 'p' ? 'p' : 'h', [name, unit] = SIDES[side], dark = of(side).filter((g) => off.includes(g)).length;
  useEffect(() => { if (/^[hp]-/.test(id || '')) setTab((t) => (t === 'off' && off.some((g) => g.key === id) ? t : id[0])); }, [id]); // 點開哪一樣，清單就在那一邊
  const rows = k ? all.filter((g) => k(g.name, about(g), SIDES[g.k][0], g.x.cat, g.x.mall.text)) : of(at), list = ORDER[sort] ? [...rows].sort(ORDER[sort]) : rows, parts = Object.keys(SIDES).map((t) => [t, list.filter((g) => g.k === t)]).filter(([, l]) => l.length);
  const orders = [...S.orders].sort((a, b) => (a.status === 'kept') - (b.status === 'kept') || b.createdAt - a.createdAt), spot = side === 'p' ? '#p' : '', url = siteUrl('mall.html', DEMO ? 'demo' : '') + spot;
  const turn = async (v) => { if (!v && !(await ask({ title: '商城先關起來？', body: '客人專區會看不到商城。商品和照片都留著，隨時可以再打開。', ok: '關起來' }))) return; save([{ op: 'merge', path: ['config', 'shop'], data: { mall: v } }], v ? '商城開了，客人專區看得到了' : '商城關起來了'); refreshShelf(900); };
  const cur = id && id !== 'new' && (id.startsWith('o-') ? S.orders.find((o) => 'o-' + o.id === id) : thingOf(id)), add = `#/m/new?k=${side}`;
  const ware = (g) => { const [st, why] = stateOf(g); return html`<a class="ware" key=${g.key} href=${'#/m/' + g.key} aria-current=${id === g.key ? 'true' : null} data-state=${st}><span class="pic">${okPic(g.x.mall.thumb) ? html`<img src=${g.x.mall.thumb} alt="" loading="lazy" />` : html`<small>沒有照片</small>`}</span><span class="t"><strong>${g.name}</strong><span class="n">${g.x.price > 0 ? money(g.x.price) : '沒標價'}</span><small>${[tagOf(g.x), sort === 'old' && g.x.mall.t && `上架 ${daysAgo(g.x.mall.t)} 天`, st !== 'on' ? why : g.k === 'p' ? `剩 ${g.x.qty} 個` : sort !== 'old' && '上架中'].filter(Boolean).join('，')}</small></span></a>`; };
  return html`<section class="list"><${Head} title="商城" action=${canStock() && html`<a class="btn" href=${add}>上架${name}</a>`} kw=${kw} setKw=${all.length > 0 && setKw} hint="型號、品名、顏色" tab=${at} setTab=${setTab} tabs=${[...Object.entries(SIDES).map(([t, [x]]) => [t, x, of(t).length]), off.length > 0 && ['off', '客人看不到', off.length]]} />
    ${!open ? html`<div class="sheet" style="margin-top:12px"><div class="sec"><h3>商城還沒開</h3><p class="fine">先把商品上架，看過沒問題再打開。打開以後，客人專區就會多一個「商城」。</p>${boss ? html`<div class="acts" style="padding:4px 0 14px"><button class="btn" onClick=${() => turn(true)}>打開商城</button></div>` : html`<p class="fine">只有老闆可以打開。</p>`}</div></div>`
      : html`<div class="acts" style="margin-top:12px"><a class="btn small line" href=${url} target="_blank" rel="noopener">看客人的畫面</a><button class="btn small line" onClick=${() => copy(siteUrl('mall.html') + spot, side === 'p' ? '配件這一邊的網址已複製' : '商城網址已複製')}>複製網址</button>${boss && html`<button class="btn small line" onClick=${() => turn(false)}>先關起來</button>`}</div>`}
    ${orders.length > 0 && html`<div class="fresh"><h2>客人預訂</h2><div class="slips">${orders.map((o) => html`<${Slip} key=${o.id} href=${'#/m/o-' + o.id} on=${id === 'o-' + o.id} tint=${o.status === 'kept' ? 'yellow' : 'amber'} stub=${tail(o.phone)} sub=${o.status === 'kept' ? '留著了' : clock(o.createdAt)} title=${wareOf(o)} right=${money(priceOf(o) * o.qty)}><span class="l2">${o.name}${o.qty > 1 ? `，${o.qty} 個` : ''}</span></${Slip}>`)}</div></div>`}
    ${list.length > 0 && html`<p class="sum"><span>${k ? html`找到 <b>${list.length}</b> 樣` : at === 'off' ? html`<b>${off.length}</b> 樣客人看不到` : open ? html`客人看得到 <b>${list.length - dark}</b> ${unit}${dark > 0 ? `，${dark} ${unit}暫時看不到` : ''}` : html`上架 <b>${list.length}</b> ${unit}`}</span>${list.length > 1 && html`<select class="sortby" aria-label="排序" value=${sort} onChange=${(e) => setSort(e.target.value)}>${Object.entries(SORTS).map(([v, x]) => html`<option key=${v} value=${v}>${x}</option>`)}</select>`}</p>`}
    ${parts.map(([t, l]) => html`${parts.length > 1 && html`<h2 class="kind" key=${t}>${SIDES[t][0]}</h2>`}<div class="wares" key=${'w' + t}>${l.map(ware)}</div>`)}
    ${!list.length && html`<div class="empty"><p>${k ? '找不到符合的商品。' : side === 'p' ? '還沒有上架配件。保護貼、充電線、手機殼都可以放。上架第一樣，客人的商城就會多出「配件」這一邊。' : '還沒有上架手機。從手機庫存挑，價錢和有沒有貨都照庫存。'}</p>${!k && canStock() && html`<a class="btn" href=${add}>上架第一${unit}${name}</a>`}</div>`}
  </section>
  <${Pane} id=${id} empty="點左邊的商品改照片和說明">${id === 'new' && canStock() ? html`<${PickThing} key=${'new' + q} from=${q.get('k') === 'p' ? 'p' : 'h'} />` : cur ? (id.startsWith('o-') ? html`<${Order} key=${id} o=${cur} />` : html`<${Listing} key=${id} g=${cur} />`) : html`<${Missing} what=${id?.startsWith('o-') ? '這筆預訂' : '這樣商品'} to="商城" />`}</${Pane}>`;
}
// 手機、料件內頁的那一塊
export function MallSec({ k, x }) {
  const g = thingOf(keyFor(k, x)), on = g && stateOf(g);
  if (!g || (k === 'h' && x.status === 'sold') || (!x.mall?.on && !canStock())) return null;
  return html`<div class="sec"><h3>商城</h3><p class="fine">${x.mall?.on ? on[1] : '放到商城，客人在網路上就看得到、可以預訂。'}</p><div class="acts" style="padding-bottom:12px"><a class="btn small line" href=${'#/m/' + g.key}>${x.mall?.on ? '改照片和說明' : '放到商城'}</a></div></div>`;
}
