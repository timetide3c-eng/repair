// stores.js：分店。選哪一家店、調貨、轉到別家店修、設定裡的分店名單。只有一家店的時候都不會出現
import { ALL, Auto, Chips, Modal, Row, S, STATUS, ask, backend, can, customerOf, device, html, inStore, inc, logged, movedTo, multi, myStores, norm, now, opened, partMove, put, replace, save, setStore, storeName, storeOf, stores, tail, toNum, toast, up, useEffect, useState } from './core.js?v=39';
import { phoneName } from './phones.js?v=39';

// ═════════ 選店 ═════════

// 「全部一起看」的時候要開單、進貨、交班：先問在哪一家
const Pick = () => html`<section class="list wide-page"><div class="sheet pickstore"><div class="sec"><h2>在哪一家店？</h2><div class="stack">${myStores().filter((x) => !x.off).map((x) => html`<button key=${x.id} class="btn line full" onClick=${() => setStore(x.id)}>${x.name}</button>`)}</div></div></div></section>`;
// 打開別家店的單：能用那家店的人，直接換過去看
function Hop({ to }) {
  useEffect(() => { setStore(to); toast(`換到${storeName(to)}了`); }, [to]);
  return html`<section class="list"></section>`;
}
// 不能用那家店的人：只告訴他東西在哪裡、什麼狀況
function Away({ x, tab }) {
  const s = storeOf(x.store), back = { t: '維修單', h: '手機庫存' }[tab] || '庫存';
  return html`<section class="list wide-page"><div class="sheet pickstore"><div class="sec"><h2>這筆在${s?.name || '別家店'}</h2>
    <p>${tab === 't' ? `${x.no}，${device(x)}，${STATUS[x.status]?.name || ''}${customerOf(x).phone ? `，客人末三碼 ${tail(customerOf(x).phone)}` : ''}` : tab === 'h' ? phoneName(x) : x.name || ''}</p>${(s?.tel || (!s?.id && S.shop.tel)) && html`<p>電話 <a class="n" href=${'tel:' + (s?.tel || S.shop.tel)}>${s?.tel || S.shop.tel}</a></p>`}
    <div class="acts" style="padding:12px 0 16px"><button class="btn line" onClick=${() => replace(tab)}>回${back}</button></div></div></div></section>`;
}
// 從客人送來的那一份開新的（維修單、收手機、賣商城的東西）：他選了哪一家，就在哪一家開
const FROM = { t: ['i', 'intakes'], h: ['s', 'sells'], k: ['o', 'orders'] };
let was = ''; // 這台本來就在這家店看著的那一筆。別台把它轉走了，這台也不要跟著換店
let left = ''; // 剛轉走的那一筆：回到清單以前，畫面不要跟著換到那家店，不然接下來收的錢會記錯店
export function gateOf(r) {
  if (!multi()) return null;
  if (r.tab !== 's' && !myStores().length) return html`<section class="list wide-page"><div class="sheet pickstore"><div class="sec"><h2>你上班的店已經關了</h2><p>請老闆到「設定」的「員工」，改一下你在哪家店上班。</p><p class="fine">要換別人登入、登出，按「設定」。</p></div></div></section>`;
  if (r.id !== left) left = '';
  if (r.id !== was) was = '';
  const fresh = r.id === 'new', [q, box] = FROM[r.tab] || [], from = fresh && q && r.q.get(q) && (S.all[box] || []).find((x) => x.id === r.q.get(q)) || (fresh && r.tab === 'k' && S.byPart.get(r.q.get('p'))), x = opened(r) || from;
  if (x && x.id === left) return null;
  if (opened(r) && inStore(x)) was = x.id; else if (x && x.id === was) return html`<${Away} x=${x} tab=${r.tab} />`;
  if (x && (!inStore(x) || (from && S.store === ALL))) return myStores().some((s) => s.id === (x.store || '')) ? html`<${Hop} to=${x.store || ''} />` : html`<${Away} x=${x} tab=${r.tab} />`;
  return S.store === ALL && (fresh || r.tab === 'd') ? html`<${Pick} />` : null;
}

// ═════════ 調貨、轉店 ═════════

function SendTo({ title, from, note, ok, bad, onSend, onClose, children }) {
  const list = stores().filter((s) => !s.off && s.id !== (from || '')), [to, setTo] = useState(list.length === 1 ? list[0].id : null);
  return html`<${Modal} title=${title} onClose=${onClose} end=${html`<button class="btn full" disabled=${to == null || bad} onClick=${() => { onClose(); onSend(to); }}>${ok}</button>`}>
    <p style="margin-bottom:8px">到哪一家店</p><div class="chips">${list.map((s) => html`<button type="button" key=${s.id} aria-pressed=${to === s.id ? 'true' : 'false'} onClick=${() => setTo(s.id)}>${s.name}</button>`)}</div>
    ${children}${note && html`<p class="fine" style="padding-top:12px">${note}</p>`}</${Modal}>`;
}
// 料件調到別家店：這裡扣、那裡加。那家店還沒有這個料件就照著建一個。like：看不到進價的人調的，老闆那邊照原本那個算成本
export function sendOps(p, to, n) {
  const there = S.all.parts.find((x) => (x.store || '') === to && norm(x.name) === norm(p.name)), id = there?.id || backend.newId();
  return [
    up('parts', p.id, { qty: inc(-n) }), partMove(p.id, { kind: 'out', delta: -n, vendor: storeName(to), store: p.store || '' }),
    there ? up('parts', id, { qty: inc(n) }) : put('parts', id, { name: p.name, cat: p.cat, fit: p.fit || '', qty: n, min: 0, cost: p.cost ?? null, price: p.price ?? null, place: '', vendorId: p.vendorId || '', vendor: p.vendor || '', alias: p.alias || [], note: '', like: p.id, store: to, createdAt: now() }),
    partMove(id, { name: p.name, kind: 'come', delta: n, vendor: storeName(p.store), store: to }),
  ];
}
export function SendPart({ p, onClose }) {
  const [v, setV] = useState('1'), n = toNum(v);
  return html`<${SendTo} title=${`調貨：${p.name}`} from=${p.store} ok="調過去" bad=${!n || n > p.qty} onClose=${onClose} onSend=${(to) => save(sendOps(p, to, n), `${n} 個調到${storeName(to)}了`)} note="兩家店的庫存會一起改，不算收入也不算支出。">
    <label><p style="margin:14px 0 8px">幾個（這裡有 ${p.qty}）</p><input class="big-in" inputmode="numeric" value=${v} onInput=${(e) => setV(e.target.value.replace(/\D/g, '').slice(0, 5))} /></label></${SendTo}>`;
}
export const SendPhone = ({ h, onClose }) => html`<${SendTo} title=${`調到別家店：${phoneName(h)}`} from=${h.store} ok="調過去" onClose=${onClose} onSend=${(to) => { left = h.id; save([up('phones', h.id, { ...movedTo(h, to), log: logged('move', `從${storeName(h.store)}調到${storeName(to)}`) })], `調到${storeName(to)}了`); replace('h'); }} note="買進來花的錢，還是算在原本那家店。" />`;
export const SendTicket = ({ t, onClose }) => html`<${SendTo} title="轉到別家店修" from=${t.store} ok="轉過去" onClose=${onClose} onSend=${(to) => { left = t.id; save([up('tickets', t.id, { ...movedTo(t, to), log: logged('edit', `從${storeName(t.store)}轉到${storeName(to)}`) })], `轉到${storeName(to)}了`); replace('t'); }} note="單號不變。已經收的訂金、用掉的料件，還是算在原本那家店；之後收的錢算新的店。" />`;

// ═════════ 設定 ═════════

const FIELDS = [['tel', '電話', '門市電話', 20], ['addr', '地址', '會寫在給客人的訊息和單子上', 80], ['hours', '營業時間', '空著就跟總店一樣', 60]];
// 單號前面的字母，每家店不一樣
const nextCode = (list) => [...'BCDEFGHJKLMNPQRSTUVWXYZ'].find((c) => !list.some((x) => x.code === c)) || '';

function NewStore({ onSave, onClose }) {
  const first = !multi(), [f, setF] = useState({ here: '', name: '', tel: '', addr: '', hours: '' }), change = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const here = f.here.trim(), name = f.name.trim(), taken = first ? here === name : stores().some((x) => x.name === name), bad = !name || (first && !here) || taken;
  const done = () => {
    const list = first ? [{ id: '', name: here }] : stores(), code = nextCode(list);
    onClose();
    onSave([...list, { id: code.toLowerCase() || backend.newId().slice(0, 6), name, code, ...Object.fromEntries(FIELDS.map(([k]) => [k, f[k].trim()])) }], `${name} 開好了`);
  };
  return html`<${Modal} title="加一家分店" onClose=${onClose} end=${html`<button class="btn full" disabled=${bad} onClick=${done}>加這家店</button>`}><div class="rows">
      ${first && html`<${Row} label="現在這家店" hint="以前的資料都算這家店的"><input maxlength="12" autofocus placeholder="例：板橋店" value=${f.here} onInput=${change('here')} /></${Row}>`}
      <${Row} label="新的店" bad hint=${taken && name ? '名字跟別家店一樣' : ''}><input maxlength="12" autofocus=${!first} placeholder="例：中和店" value=${f.name} onInput=${change('name')} /></${Row}>
      ${FIELDS.map(([k, label, hint, max]) => html`<${Row} key=${k} label=${label}><input maxlength=${max} placeholder=${hint} value=${f[k]} onInput=${change(k)} /></${Row}>`)}</div>
    <p class="fine">維修單、庫存、手機、錢櫃、交班每家店分開。客戶、廠商、員工帳號共用，客人在哪一家修過都查得到。</p></${Modal}>`;
}

export function StoresBox() {
  const [add, setAdd] = useState(false), list = stores();
  const store = (next, msg = '已儲存') => save([{ op: 'merge', path: ['config', 'shop'], data: { stores: next } }], msg);
  const edit = (id, patch) => store(list.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const close = async (x) => { if (await ask({ title: `${x.name}關店了？`, body: '以前的單、庫存、帳都會留著，只有你看得到。客人填單的時候就選不到這家。', ok: '關店' })) edit(x.id, { off: true }); };
  return html`<div class="sheet"><div class="sec"><h3>分店<button class="btn small" onClick=${() => setAdd(true)}>加一家分店</button></h3>
      ${!list.length && html`<p class="fine" style="padding-bottom:14px">現在只有一家店。加了分店，每家店的維修單、庫存、錢櫃和交班會分開，客戶共用。你可以一家一家看，也可以全部一起看。</p>`}</div>
    ${list.map((x) => html`<div class="sec" key=${x.id}><${Row} label=${x.id ? '店名' : '總店'} hint=${x.off ? '已經關店了' : x.code ? `單號前面會有 ${x.code}` : '電話和地址用上面「店家資訊」的'}><${Auto} value=${x.name} maxlength="12" onSave=${(name) => (name && !list.some((y) => y.id !== x.id && y.name === name) ? edit(x.id, { name }) : false)} /></${Row}>
      ${x.id && html`${FIELDS.map(([k, label, hint, max]) => html`<${Row} key=${k} label=${label}><${Auto} value=${x[k]} maxlength=${max} placeholder=${hint} onSave=${(v) => edit(x.id, { [k]: v })} /></${Row}>`)}
        <p style="padding:6px 0 12px">${x.off ? html`<button class="plain" onClick=${() => edit(x.id, { off: false })}>重新開店</button>` : html`<button class="plain red" onClick=${() => close(x)}>關店</button>`}</p>`}</div>`)}
    ${add && html`<${NewStore} onSave=${store} onClose=${() => setAdd(false)} />`}</div>`;
}
// 員工在哪幾家店上班
export const StorePick = ({ value, onPick }) => multi() && html`<h3 class="permhead">在哪家店上班</h3><p class="fine">不選就是每一家都可以。只選一家的話，他只看得到那家店的單和庫存。</p><${Chips} multi options=${stores().map((x) => x.id)} names=${(id) => storeName(id)} value=${value} onPick=${onPick} />`;
export const mayMove = () => multi() && stores().filter((x) => !x.off).length > 1;
export const mayMovePhone = () => mayMove() && (can('stock') || can('cost'));
