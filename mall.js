// mall.js：客人看的商城。商品是後台照庫存整理好的一份（shelf），這裡只讀那一份，讀不到庫存
import { html, render, useState, useEffect, useMemo, useRef } from './lib-ui.js?v=39';
import { BASE, FIREBASE, OWNED, TENANT, keyOf, pageUrl } from './config.js?v=39';
import { firstOf, gone, lastBrand, okLogo, shopInfo, tabIcon } from './shop.js?v=39';
import { okPic } from './idphoto.js?v=39';
import { randomId, sendIn } from './inbox.js?v=39';
import { badPassword } from './pass.js?v=39';
import { DOWN, WAIT, cleanPhone, connect, okPhone, showPhone } from './member.js?v=39';
import { ONE, SORTS, factsOf, fits, groupsOf, labelOf, search, sorted } from './sift.js?v=39';

const DEMO = new URLSearchParams(location.search).has('demo') || !!window.SHIJI_DEMO, demo = () => import('./demo.js?v=39');
const money = (n) => '$' + Math.round(n || 0).toLocaleString('en-US');
const back = pageUrl('', DEMO ? 'demo' : '') + '#guest';

const doc = async (...p) => { const r = await fetch(`https://firestore.googleapis.com/v1/${['projects', FIREBASE.projectId, 'databases/(default)/documents', ...BASE, ...p].join('/')}?key=${FIREBASE.apiKey}`); if (r.status === 404) return null; if (!r.ok) throw new Error('HTTP ' + r.status); return (await r.json()).fields || {}; };
// 商品清單看過的留在這台。每次先問「現在是哪一份」（很小），沒換過就不用整份重抓
const KEEP = keyOf('shiji-shelf');
async function getShelf() {
  if (DEMO) return (await demo()).demoShelf();
  const top = await doc('shelf', '99'), sig = top?.sig?.stringValue;
  if (!sig) return [];
  try { const k = JSON.parse(localStorage.getItem(KEEP)); if (k?.sig === sig) return k.rows; } catch {}
  const all = await Promise.all(Array.from({ length: Math.min(98, Number(top.pages?.integerValue) || 1) }, (_, i) => doc('shelf', String(i)))), rows = all.filter(Boolean).flatMap((d) => JSON.parse(d.json.stringValue));
  try { localStorage.setItem(KEEP, JSON.stringify({ sig, rows })); } catch {}
  clean(new Set(rows.flatMap((g) => g.pics || [])));
  return rows;
}
// 商品照片：編號不會重複用，看過的就存在這台，下架的再清掉
const BOXES = 'shiji-mall', nameOf = (id) => `${location.origin}/pic/${encodeURIComponent(id)}`, box = () => (globalThis.caches ? globalThis.caches.open(BOXES).catch(() => null) : null);
async function clean(ids) { try { const c = await box(); for (const r of (await c?.keys()) || []) if (!ids.has(decodeURIComponent(r.url.split('/pic/')[1] || ''))) await c.delete(r); } catch {} }
const album = new Map();
async function getPic(id) {
  if (album.has(id)) return album.get(id);
  if (DEMO) return okPic(await (await demo()).demoWarePic(id));
  const c = await box(), had = await c?.match(nameOf(id)).catch(() => null), img = okPic(had ? await had.text() : (await doc('mallpics', id))?.img?.stringValue);
  if (img && !had) c?.put(nameOf(id), new Response(img)).catch(() => {});
  album.set(id, img);
  return img;
}

let own = TENANT && !DEMO ? lastBrand() : {}; // 租用的店用他們自己的店名和 LOGO
const Brand = () => html`<a href=${back} aria-label="回客人專區">${!TENANT ? html`<img src="logo.svg" alt="拾機" width="92" height="52" />` : own.name && (okLogo(own.logo) ? html`<img class="plate" src=${own.logo} alt="" />` : html`<span class="plate one">${firstOf(own.name)}</span>`)}</a><p>${TENANT ? own.name : html`拾機手機<br />現場快速維修`}</p><a class="mine" href=${pageUrl('my.html', DEMO ? 'demo' : '')}>我的預訂</a>`;

function Photos({ g }) {
  const ids = g.pics || [], [pics, setPics] = useState({}), [at, setAt] = useState(0), box = useRef();
  useEffect(() => { let on = true; const id = ids[at]; if (id && !pics[id]) getPic(id).then((v) => on && v && setPics((o) => ({ ...o, [id]: v })), () => {}); return () => { on = false; }; }, [g.id, at]); // 滑到哪張才抓哪張
  if (!ids.length) return html`<div class="gallery none"><span>沒有照片</span></div>`;
  return html`<div class="gallery"><div class="film" ref=${box} onScroll=${() => setAt(Math.round(box.current.scrollLeft / box.current.clientWidth))}>${ids.map((id, i) => html`<img key=${id} src=${pics[id] || (i === 0 && okPic(g.thumb)) || 'data:image/gif;base64,R0lGODlhAQABAAAAACw='} alt=${`${g.name}，第 ${i + 1} 張`} />`)}</div>${ids.length > 1 && html`<div class="dots">${ids.map((id, i) => html`<button type="button" key=${id} aria-label=${`看第 ${i + 1} 張`} aria-current=${i === at ? 'true' : null} onClick=${() => box.current.scrollTo({ left: i * box.current.clientWidth, behavior: 'smooth' })}></button>`)}</div>`}</div>`;
}

// ── 預訂 ──
// 要先登入：在店裡設過密碼的用原來那一組；沒來過的，填了電話和密碼就當場開一個（member.js）
let link; // 按了預訂才去連，只連一次
const member = () => (link = link || connect(DEMO).catch((e) => { link = null; throw e; }));
const ME = keyOf('shiji-me'), saved = () => { try { return JSON.parse(sessionStorage.getItem(ME)) || {}; } catch { return {}; } }, keep = (x) => { try { sessionStorage.setItem(ME, JSON.stringify({ ...saved(), ...x })); } catch {} };

function Door({ note, onIn }) {
  const [phone, setPhone] = useState(saved().phone || ''), [pw, setPw] = useState(''), [show, setShow] = useState(false), [err, setErr] = useState(note), [busy, setBusy] = useState(false);
  const go = async (e) => {
    e.preventDefault();
    const bad = !okPhone(phone) ? '號碼好像不對，手機是 09 開頭共 10 碼' : badPassword(pw, phone).replace('帳號', '電話');
    if (bad) return setErr(bad);
    setBusy(true); setErr('');
    try { const who = await (await member()).enter(phone, pw, { open: true }); keep({ phone }); onIn(who); } catch (x) { if (!['wrong', 'wait'].includes(x.code)) console.error(x); setErr(x.code === 'wrong' ? '登入不了。這支電話設過密碼的話，忘了請店家幫你重設；沒設過就直接打給店家，請他幫你留。' : x.code === 'wait' ? WAIT : DOWN); setBusy(false); }
  };
  return html`<form class="book" novalidate onSubmit=${go}><h3>先登入再預訂</h3><p class="hint">第一次來，自己設一組密碼就可以。來過的用原來的密碼。</p>
    <label>電話<input class="n" name="phone" type="tel" inputmode="numeric" autocomplete="username" placeholder="0912-345-678" value=${showPhone(phone)} onInput=${(e) => { setErr(''); setPhone(cleanPhone(e.target.value)); }} /></label>
    <label>密碼<input name="password" type=${show ? 'text' : 'password'} maxlength="60" autocomplete="current-password" placeholder="至少 6 個字" value=${pw} onInput=${(e) => { setErr(''); setPw(e.target.value); }} /></label><button type="button" class="link" onClick=${() => setShow(!show)}>${show ? '把密碼遮起來' : '看一下密碼'}</button>
    ${err && html`<p class="fail" role="alert">${err}</p>`}
    <button class="btn" disabled=${busy}>${busy ? '登入中…' : '登入，繼續預訂'}</button></form>`;
}

function Book({ g }) {
  const [who, setWho] = useState(undefined), [note, setNote] = useState('');
  useEffect(() => { let on = true; member().then((m) => m.who()).then((w) => on && setWho(w), (e) => { console.error(e); if (on) setWho(null); }); return () => { on = false; }; }, []);
  const out = (why = '') => { const mine = why && saved(); setNote(why); setWho(null); member().then((m) => m.leave()).catch(() => {}).then(() => mine && keep(mine)); }; // 登入過期的（不是他自己按換人），姓名電話留著，不用再打一次
  return who === undefined ? html`<p class="hint" role="status">開啟中…</p>` : who ? html`<${Order} g=${g} who=${who} onOut=${out} />` : html`<${Door} note=${note} onIn=${setWho} />`;
}

function Order({ g, who, onOut }) {
  const [f, setF] = useState(() => ({ name: saved().name || '', note: '', qty: 1 })), [err, setErr] = useState({}), [state, setState] = useState(''), key = useRef(randomId()), last = useRef(''), sent = useRef([]); // sent：按過送出的編號，可能其實送到了
  const change = (k) => (e) => { setErr({}); setF((o) => ({ ...o, [k]: e.target.value })); }, most = g.left >= 4 ? 10 : g.left, qty = Math.max(1, Math.min(f.qty, most)), mine = pageUrl('my.html', DEMO ? 'demo' : '');
  const send = async (e) => {
    e.preventDefault();
    if (!f.name.trim()) { setErr({ name: '寫一下怎麼稱呼你' }); return e.target.querySelector('[name=name]').focus(); }
    setState('sending');
    const live = await getShelf().catch(() => null); // 頁面開很久了，可能已經被別人訂走
    if (live && !live.some((x) => x.id === g.id)) { setErr({ all: '不好意思，這樣商品剛剛賣掉或下架了。' }); return setState(''); }
    const now = live && live.find((x) => x.id === g.id), top = now ? (now.left >= 4 ? 10 : now.left) : most;
    if (qty > top) { setF((o) => ({ ...o, qty: top })); setErr({ all: `現在只剩 ${top} 個，數量幫你改好了，沒問題再按一次。` }); return setState(''); }
    const sig = JSON.stringify([f.name.trim(), f.note.trim(), qty]);
    if (last.current && last.current !== sig) key.current = randomId(); // 改過內容再送，是新的一筆
    last.current = sig;
    const data = { name: f.name.trim(), phone: who.phone, item: g.id, title: g.name.slice(0, 80), price: g.price, qty, note: f.note.trim(), ...(g.store && { store: g.store }), ...(who.self && { self: true, key: key.current }) };
    try {
      const m = await member(), keyOfOrder = (o) => o.key || o.id, arrived = (list) => list.some((o) => keyOfOrder(o) === key.current);
      let had = await m.list(who);
      // 上一次按其實送到了，只是沒收到回覆：不要再訂一筆
      if (!arrived(had)) {
        // 送到以後又改了數量或留言：舊的先取消
        const old = had.filter((o) => sent.current.includes(keyOfOrder(o)) && !o.status);
        for (const o of old) await m.cancel(o.id).catch(() => {});
        if (old.length) had = await m.list(who);
        // 以前訂過同一樣（也可能是上次按了沒收到回覆，關掉重來的）：不要默默多一筆
        const same = had.find((o) => o.item === g.id && !o.status);
        if (same) { setErr({ all: html`這樣你已經訂了${same.qty > 1 ? ` ${same.qty} 個` : ''}，在等店家確認。要改的話，先到<a href=${mine}>「我的預訂」</a>取消原本那筆。` }); return setState(''); }
        // 自己設密碼的，一支電話最多同時訂五樣，編號是電話加 1 到 5（資料庫規則會擋）
        const free = who.self ? [1, 2, 3, 4, 5].map((n) => `${who.phone}-${n}`).filter((id) => !had.some((o) => o.id === id)) : [key.current];
        if (!free.length) { setErr({ all: '你已經訂了五樣。先到「我的預訂」取消不要的，或直接打給店家。' }); return setState(''); }
        sent.current = [...sent.current, key.current];
        for (const [i, id] of free.entries()) {
          try { if (DEMO) (await demo()).demoOrder({ id, ...data }); else await sendIn('orders', id, data, [], await m.token()); break; } catch (x) {
            // 被擋下來：可能其實送到了；也可能這個編號還佔著（店家重設過密碼，以前訂的這裡看不到），換下一個
            if (!x.no && !x.taken) throw x;
            if (arrived(await m.list(who))) break;
            if (i === free.length - 1) throw x;
          }
        }
      }
      keep({ name: data.name });
      setState('done');
    } catch (x) {
      if (x.code === 'permission-denied') { keep({ name: data.name }); return onOut('登入過期了，再登入一次。'); }
      console.error(x);
      setErr({ all: !navigator.onLine ? '手機沒有網路，連上之後再按一次。' : x.no ? '現在沒辦法在線上預訂，請直接跟店家說。' : '沒有送出去，再按一次試試。' }); setState('');
    }
  };
  if (state === 'done') return html`<div class="ok" role="status"><h3>預訂送出了</h3><p>店家會打電話或傳 LINE 跟你確認，確認後才算幫你留好。到店報末三碼 <b class="n">${who.phone.slice(-3)}</b>，看過東西再付錢。</p><p><a href=${mine}>到「我的預訂」看確認了沒，也可以取消</a></p>${DEMO && html`<p><a href=${pageUrl('admin.html', 'demo') + '#/m'}>到後台看這筆預訂</a></p>`}</div>`;
  return html`<form class="book" novalidate onSubmit=${send}>
    <p class="who">用 <b class="n">${showPhone(who.phone)}</b> 預訂<button type="button" class="link" onClick=${() => onOut()}>換一支</button></p>
    <label>姓名<input name="name" maxlength="30" autocomplete="name" placeholder="怎麼稱呼你" value=${f.name} onInput=${change('name')} />${err.name && html`<small class="bad">${err.name}</small>`}</label>
    ${most > 1 && html`<div class="qty"><span>數量</span><span class="step"><button type="button" aria-label="少一個" disabled=${qty <= 1} onClick=${() => setF({ ...f, qty: qty - 1 })}>−</button><b class="n">${qty}</b><button type="button" aria-label="多一個" disabled=${qty >= most} onClick=${() => setF({ ...f, qty: qty + 1 })}>＋</button></span><b class="n">${money(g.price * qty)}</b></div>`}
    <label>想說的話<input name="note" maxlength="200" placeholder="選填，例：星期六下午過去拿" value=${f.note} onInput=${change('note')} /></label>
    <p class="hint">現在不用付錢。姓名、電話只有店家看得到，用來確認預訂和之後的保固。</p>
    ${err.all && html`<p class="fail" role="alert">${err.all}</p>`}
    <button class="btn" disabled=${state === 'sending'}>${state === 'sending' ? '送出中…' : '送出預訂'}</button></form>`;
}

function Item({ g, closed, sold, onClose }) {
  const box = useRef(), [book, setBook] = useState(false), form = useRef();
  useEffect(() => { const d = box.current; d.showModal(); return () => d.open && d.close(); }, []);
  useEffect(() => { // 裡面的登入表單晚一點才長出來，長高了再捲一次
    if (!book) return;
    const show = () => form.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), eye = window.ResizeObserver && new window.ResizeObserver(show);
    show(); eye?.observe(form.current);
    return () => eye?.disconnect();
  }, [book]);
  return html`<dialog ref=${box} class="item" aria-label=${g.name} onCancel=${(e) => { e.preventDefault(); onClose(); }} onClick=${(e) => e.target === box.current && onClose()}>
    <div class="in"><button type="button" class="x" aria-label="關閉" onClick=${onClose}>✕</button><${Photos} g=${g} />
    <div class="info"><h2>${g.name}</h2><p class="price n">${money(g.price)}</p>${g.sub && html`<p>${g.sub}</p>`}${g.text && html`<p class="text">${g.text}</p>`}<p class="hint">${[g.shop && `在${g.shop}`, g.k === '手機' ? '只有這一支' : g.left < 4 && `剩 ${g.left} 個`].filter(Boolean).join('，')}</p>
      <div ref=${form}>${closed ? html`<p class="hint">現在不能在線上預訂，請直接跟店家說。</p>` : book ? html`<${Book} g=${g} />` : sold ? html`<p class="hint">這樣剛剛賣掉或下架了。</p>` : html`<button type="button" class="btn" onClick=${() => setBook(true)}>預訂，到店再付錢</button>`}</div></div></div></dialog>`;
}

// ── 找、篩選、排序 ──
// 篩選的那一塊。點了會變成沒東西的先不給點，才不會白點
function Sift({ groups, want, pool, many, unit, onPick, onClear, onDone }) {
  return html`<div class="sift" id="sift">
    ${groups.map(({ key, name, ids }) => html`<div class="g" key=${key} role="group" aria-label=${name}><span aria-hidden="true">${name}</span><div class="opts">${ids.map((id) => { const on = !!want[key]?.includes(id); return html`<button type="button" key=${id} aria-pressed=${on ? 'true' : 'false'} disabled=${!on && !pool.some((x) => fits(x.f, want, key) && fits(x.f, { [key]: [id] }))} onClick=${() => onPick(key, id)}>${labelOf(key, id)}</button>`; })}</div></div>`)}
    <div class="end"><button type="button" class="btn" disabled=${!many} onClick=${onDone}>${many ? `看這 ${many} ${unit}` : '沒有符合的'}</button>${Object.values(want).some((ids) => ids.length) && html`<button type="button" class="link" onClick=${onClear}>清掉條件</button>`}</div></div>`;
}

// 手機和配件分兩邊。網址 #h 是手機、#p 是配件，後面再接編號的是那一樣商品（h-編號、p-編號）
const SIDES = { h: ['手機', '支'], p: ['配件', '樣'] }, sideOf = (id) => (/^[hp](-|$)/.test(id) ? id[0] : '');
const hash = () => { try { return decodeURIComponent(location.hash.slice(1)); } catch { return ''; } }, pick = () => (hash() in SIDES ? '' : hash());
function App() {
  const [rows, setRows] = useState(null), [err, setErr] = useState(''), [shop, setShop] = useState(null), [side, setSide] = useState(() => sideOf(hash())), [open, setOpen] = useState(pick), foot = useRef(), seen = useRef(null);
  const [kw, setKw] = useState(''), [wants, setWants] = useState({ h: {}, p: {} }), [sort, setSort] = useState('new'), [panel, setPanel] = useState(false), bar = useRef();
  useEffect(() => {
    const about = () => shopInfo(foot.current, DEMO).then((s) => { if (s.gone || s.shut) return gone(s.name); if (s.bad) return setShop((old) => old || s); if (TENANT) { own = s; document.title = `商城｜${s.name}`; tabIcon(s); } setShop(s); }), goods = () => getShelf().then((r) => { setRows(r); setErr(''); });
    about().catch(() => setShop({ bad: true })); goods().catch((e) => { console.error(e); setErr('商品讀不到，檢查一下網路再重新整理。'); });
    // 切回這一頁、點開商品的時候，順便看清單有沒有換過、商城開了沒
    let at = Date.now(); const again = () => { if (document.hidden || Date.now() - at < 15e3) return; at = Date.now(); goods().catch(() => {}); about().catch(() => {}); }, f = () => { setOpen(pick()); setSide((o) => sideOf(hash()) || o); again(); };
    addEventListener('hashchange', f); document.addEventListener('visibilitychange', again); return () => { removeEventListener('hashchange', f); document.removeEventListener('visibilitychange', again); };
  }, []);
  const live = open && rows?.find((x) => x.id === open), off = shop && !DEMO && !shop.mall && !shop.bad;
  const all = useMemo(() => (rows || []).map((g) => ({ g, f: factsOf(g) })), [rows]), found = useMemo(() => search(all, kw), [all, kw]);
  // 在哪一邊：那一邊沒有商品就到另一邊；打字找的時候，這一邊沒有、另一邊有，也過去
  const of = (l, k) => l.filter((x) => x.g.id[0] === k), two = of(all, 'h').length > 0 && of(all, 'p').length > 0, home = side && of(all, side).length ? side : of(all, 'h').length ? 'h' : 'p', away = home === 'h' ? 'p' : 'h', at = !of(found, home).length && of(found, away).length ? away : home;
  const here = of(all, at), pool = of(found, at), want = wants[at], unit = SIDES[at][1], groups = groupsOf(here, want), sorts = Object.keys(SORTS).filter((k) => k !== 'bat' || here.filter((x) => x.f.bat != null).length > 1), how = sorts.includes(sort) ? sort : 'new';
  const list = sorted(pool.filter((x) => fits(x.f, want)), how), chosen = Object.entries(want).flatMap(([key, ids]) => ids.map((id) => [key, id])), less = found !== all || chosen.length > 0;
  const setWant = (v) => setWants((o) => ({ ...o, [at]: v })), choose = (key, id) => { const ids = want[key] || []; setWant({ ...want, [key]: ids.includes(id) ? ids.filter((x) => x !== id) : ONE.includes(key) ? [id] : [...ids, id] }); };
  const stay = (k) => history.replaceState(null, '', location.pathname + location.search + (k === 'p' ? '#p' : '')), turn = (k) => { setSide(k); setPanel(false); stay(k); };
  const done = () => { setPanel(false); requestAnimationFrame(() => { if (bar.current?.getBoundingClientRect().top < 0) bar.current.scrollIntoView({ block: 'start' }); }); };
  if (live) seen.current = live;
  const g = live || (open && seen.current?.id === open ? seen.current : null); // 正在看、正在訂、剛訂好的時候從清單上拿掉了：視窗先留著，送出的時候會再查一次
  const close = () => { seen.current = null; stay(side); setOpen(''); };
  return html`${DEMO && html`<p class="strip">示範版，都是假資料</p>`}<header><${Brand} /></header>
    <main><h1>商城</h1><p class="lead">喜歡的先預訂，到店看過再付錢</p>
      ${open && rows && !g && !off && html`<p class="wait">你要找的那樣商品已經賣掉或下架了。</p>`}
      ${!off && !err && rows?.length > 1 && html`<div class="tools">
        ${two && html`<div class="sides" role="group" aria-label="分類">${Object.entries(SIDES).map(([k, [name]]) => html`<button type="button" key=${k} aria-pressed=${at === k ? 'true' : 'false'} onClick=${() => turn(k)}>${name}${found !== all && html`<span class="n">${of(found, k).length}</span>`}</button>`)}</div>`}
        <form class="find" role="search" onSubmit=${(e) => { e.preventDefault(); e.target.querySelector('input').blur(); }}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5 21 21" /></svg><input type="search" enterkeyhint="search" autocomplete="off" maxlength="40" aria-label="找商品" placeholder=${at === 'h' ? '找型號、顏色、容量' : '找品名、適用的手機'} value=${kw} onInput=${(e) => setKw(e.target.value)} />${kw && html`<button type="button" aria-label="清掉" onClick=${(e) => { setKw(''); e.currentTarget.parentNode.querySelector('input').focus(); }}>✕</button>`}</form>
        <div class="bar" ref=${bar}><p role="status">${less ? `找到 ${list.length} ${unit}` : `${list.length} ${unit}`}</p>${groups.length > 0 && html`<button type="button" class="tool" data-on=${chosen.length ? '' : null} aria-expanded=${panel ? 'true' : 'false'} aria-controls="sift" onClick=${() => setPanel(!panel)}>篩選${chosen.length > 0 && html` <b class="n">${chosen.length}</b>`}</button>`}${here.length > 1 && html`<select class="tool" aria-label="排序" value=${how} onChange=${(e) => setSort(e.target.value)}>${sorts.map((k) => html`<option key=${k} value=${k}>${SORTS[k]}</option>`)}</select>`}</div>
        ${panel && groups.length > 0 && html`<${Sift} groups=${groups} want=${want} pool=${pool} many=${list.length} unit=${unit} onPick=${choose} onClear=${() => setWant({})} onDone=${done} />`}
        ${!panel && chosen.length > 0 && html`<div class="chosen">${chosen.map(([key, id]) => html`<button type="button" key=${key + id} aria-label=${`拿掉「${labelOf(key, id)}」`} onClick=${() => choose(key, id)}>${labelOf(key, id)}<i aria-hidden="true">✕</i></button>`)}${chosen.length > 1 && html`<button type="button" class="link" onClick=${() => setWant({})}>全部清掉</button>`}</div>`}</div>`}
      ${off ? html`<p class="wait">商城還沒開，過一陣子再來看。</p>` : err ? html`<p class="wait">${err}</p>` : !rows ? html`<p class="wait">讀取中…</p>` : !rows.length ? html`<p class="wait">現在沒有商品，過一陣子再來看。</p>`
        : !list.length ? html`<div class="nothing">${pool.length ? html`<p>這幾個條件湊在一起，沒有商品。</p><button type="button" class="btn white" onClick=${() => setWant({})}>清掉條件，看 ${pool.length} ${unit}</button>` : html`<p>找不到「${kw.trim()}」。換個說法試試，或直接問店家有沒有。</p><button type="button" class="btn white" onClick=${() => { setKw(''); setWants({ h: {}, p: {} }); }}>看全部商品</button>`}</div>`
        : html`<div class="wares">${list.map(({ g: x }) => html`<a class="ware" key=${x.id} href=${'#' + x.id}><span class="pic">${okPic(x.thumb) ? html`<img src=${x.thumb} alt="" loading="lazy" width="320" height="320" />` : html`<small>沒有照片</small>`}</span><span class="t"><strong>${x.name}</strong>${x.sub && html`<small>${x.sub}</small>`}<b class="n">${money(x.price)}</b></span></a>`)}</div>`}
      ${g && !off && html`<${Item} key=${g.id} g=${g} sold=${!live} closed=${shop?.closed} onClose=${close} />`}</main>
    <footer ref=${foot} hidden></footer><footer class="own">${OWNED}</footer>`;
}
const root = document.getElementById('app');
root.textContent = ''; // 「開啟中…」先拿掉，不然會留在最下面
render(html`<${App} />`, root);
window.appReady = true; document.getElementById('late')?.remove();
