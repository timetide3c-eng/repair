// rent.js：拾機老闆管租用的店：開一家店、收月費、停用。只有拾機老闆的 Google 進得去，每次打開都要登入一次。
import { byGoogle, cameBack, leaveFor, viaPage } from './google.js?v=40';
import { AskBox, Auto, BackBar, Chips, DEMO, HOME_URL, KEEP, LATE, Logo, Modal, OWNED, RENT, Row, S, Slip, ToastBox, amt, ask, copy, dayAt, html, midnight, money, nowT, payName, render, set, setBackend, shopPage, showDate, toNum, toast, useEffect, useState, useStore, wall, ymd } from './core.js?v=40';

// 看得到的只有「哪一家店、租到哪一天、收過多少」，店家自己的客戶和帳這裡看不到（firestore-rent.rules）。


const DAY = 864e5, INFO = '_info';
const endOf = (date) => dayAt(date, 24) - 1000; // 那一天的最後一秒
const plus = (t, n) => ymd(midnight(t) + n * DAY + 36e5);
// 加幾個月：1/31 加一個月是 2/28
export const months = (t, n) => { const d = wall(t), y = d.getUTCFullYear(), m = d.getUTCMonth() + n, last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(); return new Date(Date.UTC(y, m, Math.min(d.getUTCDate(), last))).toISOString().slice(0, 10); };

// ═════════ 資料 ═════════

async function real() {
  const fb = await import('./lib-firebase.js?v=40'), { apiKey, authDomain, projectId, appId } = RENT;
  const app = fb.initializeApp({ apiKey, authDomain, projectId, appId }, 'rent'), db = fb.initializeFirestore(app, { ignoreUndefinedProperties: true });
  const auth = fb.initializeAuth(app, { persistence: fb.inMemoryPersistence, popupRedirectResolver: fb.browserPopupRedirectResolver });
  const plain = (d) => ({ id: d.id, ...Object.fromEntries(Object.entries(d.data({ serverTimestamps: 'estimate' })).map(([k, v]) => [k, v instanceof fb.Timestamp ? v.toMillis() : v])) });
  const watch = (name, cb) => fb.onSnapshot(fb.collection(db, name), (s) => cb(s.docs.map(plain)), (e) => { console.error(e); set({ error: '連不上資料庫' }); });
  return {
    async enter(back) {
      const user = await byGoogle(fb, auth, { id: RENT.google, what: 'rent', back });
      try { await fb.getDocs(fb.query(fb.collection(db, 'shops'), fb.limit(1))); } catch (e) { await fb.signOut(auth); throw e.code === 'permission-denied' ? Object.assign(new Error('not-owner'), { mail: user.email }) : e; }
    },
    watch(cb) { watch('shops', (shops) => cb({ shops })); watch('rents', (rents) => cb({ rents })); },
    async deal(sid) { const s = await fb.getDoc(fb.doc(db, 'shops', sid, 'config', 'deal')).catch(() => null); return s?.exists() ? plain(s) : null; },
    // 有哪幾家店，只有代號，大家都讀得到。GitHub 上的自動工作照這份去看每一家的店名和 LOGO，做他的網址和 LINE 的預覽卡片（shoppages.mjs）
    async list(ids) {
      const ref = fb.doc(db, 'shops', '_cards', 'config', 'shop'), s = await fb.getDoc(ref);
      if (JSON.stringify(s.data()?.rent?.ids || []) !== JSON.stringify(ids)) await fb.setDoc(ref, { rent: { ids } }, { merge: true });
    },
    // [路徑, 內容, 'set' 整份或 'merge' 改幾個欄位]。時間用 { $t: 毫秒 }、{ $now: true }
    async commit(list) {
      const b = fb.writeBatch(db), time = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? ('$t' in v ? fb.Timestamp.fromMillis(v.$t) : '$now' in v ? fb.serverTimestamp() : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, time(x)]))) : v);
      for (const [path, data, how] of list) b.set(fb.doc(db, ...path.split('/')), time(data), ...(how === 'merge' ? [{ merge: true }] : []));
      await b.commit();
    },
  };
}
// 示範：都是假的，重新整理就沒了
function fake() {
  const at = (n) => midnight(nowT()) + (n + 1) * DAY - 1000, pay = (n, amount, from) => ({ t: nowT() - n * DAY, n: 1, amount, by: 'bank', from: at(from - 31), until: at(from) });
  let shops = [
    { id: 'yhtx', name: '永和通訊', owner: 'yonghe@example.com', until: at(4), fee: 500, createdAt: nowT() - 60 * DAY }, { id: 'dtsj', name: '大同手機館', owner: 'datong@example.com', until: at(-3), fee: 500, createdAt: nowT() - 90 * DAY },
    { id: 'szfix', name: '樹林快修', owner: 'shulin@example.com', until: at(9), trial: true, fee: 500, createdAt: nowT() - 5 * DAY }, { id: 'lzphone', name: '蘆洲手機', owner: 'luzhou@example.com', until: at(47), fee: 800, createdAt: nowT() - 200 * DAY }, { id: 'xdtx', name: '新店通訊', owner: 'xindian@example.com', until: at(-33), fee: 500, createdAt: nowT() - 150 * DAY }];
  let rents = [{ id: INFO, pay: '轉帳後把末五碼傳 LINE 給拾機：timetide_3c' }, { id: 'yhtx', contact: '李老闆 0900-000-111', note: '', pays: [pay(26, 500, 4)] }, { id: 'dtsj', contact: 'LINE datong', note: '', pays: [pay(34, 500, -3)] }, { id: 'lzphone', contact: '', note: '一次付三個月', pays: [pay(20, 2400, 47)] }];
  let tell = () => {};
  const time = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? ('$t' in v ? v.$t : '$now' in v ? nowT() : v) : v);
  return {
    enter: async () => {}, list: async () => {}, deal: async () => ({ who: '李老闆', at: nowT() - 60 * DAY, v: 1 }), watch(cb) { tell = cb; cb({ shops, rents }); },
    async commit(list) {
      const put = (rows, id, data, how) => { const old = rows.find((x) => x.id === id), row = { ...(how === 'merge' && old), id, ...Object.fromEntries(Object.entries(data).map(([k, v]) => [k, time(v)])) }; return old ? rows.map((x) => (x.id === id ? row : x)) : [...rows, row]; };
      for (const [path, data, how] of list) { const [col, id, sub] = path.split('/'); if (sub) continue; if (col === 'shops') shops = put(shops, id, data, how); else rents = put(rents, id, data, how); }
      tell({ shops, rents });
    },
  };
}

// ═════════ 算 ═════════

const rentOf = (id) => S.rents.find((x) => x.id === id) || { id, pays: [] };
const info = () => rentOf(INFO);
// 還剩幾天，現在是哪一種
function stateOf(x) {
  const left = Math.floor((x.until - midnight(nowT())) / DAY), word = x.trial ? '試用' : '租';
  if (x.shut || left < -KEEP) return { left, k: 'shut', tint: 'grey', stub: '鎖住', text: x.shut ? '整個鎖住了' : `${word}到 ${showDate(x.until)}，過期超過 ${KEEP} 天，已經鎖住` };
  if (x.off || left < -LATE) return { left, k: 'read', tint: 'pink', stub: '只能看', text: x.off ? '你停用了，他只能看' : `${word}到 ${showDate(x.until)}，過期 ${-left} 天，只能看` };
  if (left < 0) return { left, k: 'late', tint: 'pink', stub: `${-left} 天`, sub: '過期', text: `${word}到 ${showDate(x.until)}，${showDate(x.until + LATE * DAY)} 以後就只能看` };
  return { left, k: left <= 7 ? 'soon' : 'ok', tint: left <= 7 ? 'yellow' : x.trial ? 'blue' : 'green', stub: left ? `${left} 天` : '今天', sub: left ? (x.trial ? '試用還有' : '還有') : '到期', text: `${word}到 ${showDate(x.until)}` };
}
// 做好的店（shops.json 裡有的）有自己的資料夾：網址就是他的代號，貼到 LINE 的卡片是他的店名和 LOGO
let named = {}, sent = '';
const look = () => fetch('shops.json', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : named)).then((x) => { if (JSON.stringify(x) !== JSON.stringify(named)) { named = x; set({}); } }).catch(() => {});
look();
// 開了新店、刪掉店，清單跟著換。沒寫成功的話下次打開再寫
const listing = () => { const ids = (S.shops || []).map((x) => x.id).sort(), now = ids.join(); if (!ids.length || now === sent) return; sent = now; db.list(ids).catch((e) => { sent = ''; console.warn('清單', e); }); };
const links = (id) => { const at = (file) => (named[id] ? `${HOME_URL}${id}/${file}` : `${HOME_URL}${shopPage(file)}?s=${id}`); return { home: at(''), admin: at('admin.html'), form: at('form.html'), my: at('my.html') }; };
const feeText = (x) => [x.fee ? `月費 ${money(x.fee)}` : '', info().pay || ''].filter(Boolean).join('，');
const hello = (x) => { const u = links(x.id); return `${x.name}您好，維修系統開好了，${x.trial ? '試用' : '租用'}到 ${showDate(x.until)}。\n\n後台：${u.admin}\n第一次打開按「用 Google 驗證這台裝置」，用 ${x.owner} 登入，設好自己的帳號密碼就能用。電腦用 Chrome，手機用 Safari 或 Chrome。\n\n客人用的首頁（可以放在 LINE、IG）：${u.home}\n客人填維修單：${u.form}\n客人查自己的紀錄：${u.my}\n\n店名、LOGO、電話在「設定」裡改，員工的帳號也在那裡加。`; };
const remind = (x) => { const s = stateOf(x), end = showDate(x.until); return `${x.name}您好，維修系統${x.trial ? '試用' : '租用'}到 ${end}${s.left < 0 ? '，已經過期了' : s.left === 0 ? '，就是今天' : `，還有 ${s.left} 天`}。\n要繼續用的話，${feeText(x) || '跟我說一聲'}。\n${s.k === 'read' || s.k === 'shut' ? '續租以後馬上就能照常用，以前的資料都在。' : `過期 ${LATE} 天內照常用，之後只能看不能改，資料都會留著。`}`; };

let db;
const run = async (list, msg) => { try { await db.commit(list); if (msg) toast(msg); return true; } catch (e) { console.error(e); toast(e.code === 'permission-denied' ? '沒存進去：這個代號用過了，或你的登入過期了，重新整理再試' : '沒存進去，檢查一下網路再試一次', { bad: true }); return false; } };
// 租到哪一天、停用了沒，店家的填單頁也要知道
const lease = (id, x) => ['shops/' + id + '/config/shop', { rent: { until: { $t: x.until }, off: !!x.off, shut: !!x.shut } }, 'merge'];
const edit = (x, data, msg = '已儲存') => run([['shops/' + x.id, data, 'merge']], msg);
const note = (x, data, msg = '已儲存') => run([['rents/' + x.id, data, 'merge']], msg);

// ═════════ 畫面 ═════════

let back = cameBack('rent'); // iPhone 是整頁過去 Google 再回來的，回來就接著登入
function Gate() {
  const [busy, setBusy] = useState(!!back), [err, setErr] = useState('');
  useEffect(() => { if (back) go(back); back = null; }, []);
  const go = async (from) => { setBusy(true); setErr(''); try { await db.enter(from); set({ step: 'in' }); db.watch((x) => { set(x); if (x.shops) listing(); }); } catch (e) { console.warn(e); setErr(e.message === 'not-owner' ? `${e.mail} 不是拾機老闆的 Google 帳號。` : e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request' ? '' : e.code === 'auth/popup-blocked' ? '瀏覽器擋住了 Google 的視窗，允許彈出視窗後再按一次。' : `沒有成功：${e.code || e.message}`); } setBusy(false); };
  return html`<main class="door"><${Logo} full alt="1" /><h1>租給同行</h1><p>用拾機老闆的 Google 帳號登入。關掉或重新整理就會登出。</p><button class="btn" disabled=${busy} onClick=${() => go()}>${busy ? '等待登入…' : '用 Google 登入'}</button>${busy && !viaPage() && html`<p class="fine">登入的視窗卡住了？<button class="plain" onClick=${() => leaveFor(RENT.google, 'rent')}>換個方式登入</button></p>`}${err && html`<p class="alert" role="alert">${err}</p>`}<p class="own">${OWNED}</p></main>`;
}

function List() {
  const [add, setAdd] = useState(false), all = S.shops.map((x) => ({ x, s: stateOf(x) })).sort((a, b) => a.s.left - b.s.left);
  const act = all.filter(({ s }) => ['soon', 'late'].includes(s.k)), fine = all.filter(({ s }) => s.k === 'ok'), out = all.filter(({ s }) => ['read', 'shut'].includes(s.k)).reverse();
  const month = ymd().slice(0, 7), got = S.rents.flatMap((r) => r.pays || []).filter((p) => ymd(p.t).startsWith(month)).reduce((a, p) => a + p.amount, 0), paying = [...act, ...fine].filter(({ x }) => !x.trial);
  const group = (name, rows) => rows.length > 0 && html`<h2 class="group">${name}<span class="n">${rows.length}</span></h2><div class="slips">${rows.map(({ x, s }) => html`<${Slip} key=${x.id} href=${'#/t/' + x.id} tint=${s.tint} zh stub=${s.stub} sub=${s.sub} title=${x.name} right=${x.trial ? '試用' : x.fee ? money(x.fee) : ''}><span class="l2">${s.text}</span></${Slip}>`)}</div>`;
  return html`<div class="head"><div class="head-top"><h1>租給同行</h1><button class="btn" onClick=${() => setAdd(true)}>開一家店</button></div></div>
    <p class="fine">${paying.length ? `${paying.length} 家在租，每個月該收 ${money(paying.reduce((a, { x }) => a + (x.fee || 0), 0))}。` : ''}這個月收到 ${money(got)}。</p>
    ${!all.length && html`<div class="empty"><p>還沒有租出去的店。按「開一家店」，填店名和他的 Gmail 就好，他馬上可以用。</p></div>`}
    ${group('快到期、過期', act)}${group('正常', fine)}${group('只能看、鎖住的', out)}
    <div class="sheet" style="margin-top:24px"><div class="sec"><h3>付款方式</h3><p class="fine">會放在提醒訊息裡，他們的「設定」也看得到。</p><${Auto} area aria-label="付款方式" class="paste" value=${info().pay} maxlength="300" placeholder="例：轉帳到 xx 銀行 xxx，轉完把末五碼傳 LINE 給我" onSave=${(pay) => run([['rents/' + INFO, { pay }, 'merge'], ...S.shops.map((x) => ['shops/' + x.id, { pay }, 'merge'])], '已儲存')} /></div>
      <div class="sec"><h3>到期會怎樣</h3><p class="fine">到期後 ${LATE} 天內照常用，他的後台上面會一直提醒。超過 ${LATE} 天自動變成只能看、能匯出，客人也不能填單。超過 ${KEEP} 天整個鎖住。續租以後馬上恢復，不用重新設定。這些是資料庫自己擋的，你不用做什麼。</p></div></div>
    ${add && html`<${NewShop} onClose=${() => setAdd(false)} />`}`;
}

const easy = () => { const a = 'abcdefghjkmnpqrstuvwxyz23456789'; return [...crypto.getRandomValues(new Uint8Array(5))].map((n) => a[n % a.length]).join(''); };
function NewShop({ onClose }) {
  const [f, setF] = useState({ name: '', id: easy(), owner: '', contact: '', days: 14, fee: '' }), [busy, setBusy] = useState(false), change = (k) => (e) => setF({ ...f, [k]: e.target ? e.target.value : e });
  const id = f.id.toLowerCase(), owner = f.owner.trim().toLowerCase(), taken = S.shops.some((x) => x.id === id), badId = !/^[a-z0-9]{2,16}$/.test(id), badMail = !/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(owner);
  const until = endOf(plus(nowT(), f.days || 0));
  const done = async () => {
    setBusy(true);
    const x = { name: f.name.trim(), owner, until, trial: true, off: false, shut: false, fee: toNum(f.fee) || 0, pay: info().pay || '' };
    const fine = await run([['shops/' + id, { ...x, until: { $t: until }, createdAt: { $now: true } }], [`shops/${id}/config/shop`, { name: x.name, rent: { until: { $t: until }, off: false, shut: false } }], ['rents/' + id, { contact: f.contact.trim(), note: '', pays: [] }]], `${x.name} 開好了`);
    setBusy(false);
    if (fine) { onClose(); location.hash = `#/t/${id}?hello`; }
  };
  return html`<${Modal} title="開一家店" onClose=${onClose} end=${html`<button class="btn full" disabled=${busy || !f.name.trim() || badId || taken || badMail} onClick=${done}>${busy ? '開店中…' : '開好這家店'}</button>`}><div class="rows">
      <${Row} label="店名"><input maxlength="20" autofocus placeholder="例：永和通訊" value=${f.name} onInput=${change('name')} /></${Row}>
      <${Row} label="老闆的 Gmail" bad=${owner && badMail} hint=${owner && badMail ? '好像沒打完' : '他第一次進後台要用這個 Google 帳號'}><input type="email" inputmode="email" autocapitalize="none" autocorrect="off" maxlength="80" placeholder="name@gmail.com" value=${f.owner} onInput=${change('owner')} /></${Row}>
      <${Row} label="怎麼聯絡"><input maxlength="60" placeholder="電話或 LINE，只有你看得到" value=${f.contact} onInput=${change('contact')} /></${Row}>
      <${Row} group label="試用"><${Chips} options=${[7, 14, 30]} names=${(n) => `${n} 天`} value=${f.days} onPick=${(days) => setF({ ...f, days: days || f.days })} /></${Row}>
      <${Row} label="月費"><input inputmode="numeric" placeholder="之後再填也可以" value=${f.fee} onInput=${(e) => setF({ ...f, fee: amt(e.target.value, 6) })} /></${Row}>
      <${Row} label="代號" bad=${badId || taken} hint=${taken ? '這個代號有人用了' : badId ? '2 到 16 個英文或數字' : '會出現在他的網址裡，開好以後不能改'}><input autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="16" value=${f.id} onInput=${change('id')} /></${Row}></div>
    <p class="fine">試用到 ${showDate(until)}。店名、LOGO、電話他自己在後台改。</p></${Modal}>`;
}

function Paid({ x, onClose }) {
  const [n, setN] = useState(1), [amount, setAmount] = useState(String(x.fee || '')), [by, setBy] = useState('bank'), [own, setOwn] = useState(false);
  // 還沒過期太久，就從原本到期那天接下去；過期很久的從今天開始算
  const left = stateOf(x).left, base = x.until < nowT() && (left < -LATE || x.off || x.shut) ? midnight(nowT()) - 1000 : x.until, until = endOf(months(base, n)), got = toNum(amount);
  const done = async () => {
    onClose();
    const next = { until, off: false, shut: false }, rec = { t: nowT(), n, amount: got || 0, by, from: x.until, until, ...(x.trial && { trial: true }) };
    await run([['shops/' + x.id, { until: { $t: until }, trial: false, off: false, shut: false }, 'merge'], lease(x.id, next), ['rents/' + x.id, { pays: [...(rentOf(x.id).pays || []), rec] }, 'merge']], `續到 ${showDate(until)} 了`);
  };
  return html`<${Modal} title=${`${x.name}續租`} onClose=${onClose} end=${html`<button class="btn full" disabled=${got == null} onClick=${done}>收到了，續到 ${showDate(until)}</button>`}>
    <p style="margin-bottom:8px">續幾個月</p><${Chips} options=${[1, 3, 6, 12]} names=${(v) => `${v} 個月`} value=${n} onPick=${(v) => { if (!v) return; setN(v); if (!own && x.fee) setAmount(String(x.fee * v)); }} />
    <label><p style="margin:16px 0 8px">收了多少</p><input class="big-in" inputmode="numeric" value=${amount} onInput=${(e) => { setOwn(true); setAmount(amt(e.target.value, 7)); }} /></label>
    <p style="margin:16px 0 8px">怎麼收的</p><${Chips} options=${['bank', 'cash']} names=${payName} value=${by} onPick=${(v) => v && setBy(v)} />
    <p class="fine" style="padding-top:14px">${base === x.until ? `從 ${showDate(x.until)} 接下去算。` : '他停了一陣子，從今天開始算。'}</p></${Modal}>`;
}

function Words({ title, text, onClose }) {
  const [v, setV] = useState(text);
  return html`<${Modal} title=${title} onClose=${onClose} end=${html`<a class="btn line" href=${'https://line.me/R/share?text=' + encodeURIComponent(v)} target="_blank" rel="noopener">用 LINE 傳</a><button class="btn" onClick=${() => copy(v, '複製好了，貼給他就可以')}>複製</button>`}><textarea class="paste" rows="12" aria-label=${title} value=${v} onInput=${(e) => setV(e.target.value)}></textarea></${Modal}>`;
}

function Shop({ x }) {
  const [dlg, setDlg] = useState(S.route.q.has('hello') ? 'hello' : ''), [deal, setDeal] = useState(undefined), s = stateOf(x), r = rentOf(x.id), u = links(x.id), pays = [...(r.pays || [])].reverse();
  useEffect(() => { let on = true; db.deal(x.id).then((d) => on && setDeal(d)); return () => { on = false; }; }, [x.id]);
  const turn = async (data, title, body, ok, red) => { if (await ask({ title, body, ok, red })) run([['shops/' + x.id, data, 'merge'], lease(x.id, { ...x, ...data })], '改好了，他那邊馬上生效'); };
  const undo = async () => { const p = pays[0]; if (await ask({ title: '拿掉這一筆？', body: `會退回原本的${p.trial ? '試用' : '租'}到 ${showDate(p.from)}。`, ok: '拿掉', red: true })) run([['shops/' + x.id, { until: { $t: p.from }, trial: !!p.trial }, 'merge'], lease(x.id, { ...x, until: p.from }), ['rents/' + x.id, { pays: r.pays.slice(0, -1) }, 'merge']], '拿掉了'); };
  return html`<${BackBar} to="租給同行">代號 ${x.id}</${BackBar}>
    <div class="sheet"><div class="top" data-tint=${s.tint}><div class="top-row"><span class="big zh">${s.sub && html`<small>${s.sub}</small>`}${s.stub}</span><div class="who"><h2>${x.name}</h2><p>${s.text}</p></div></div></div>
      <div class="sec"><div class="acts" style="padding-bottom:12px"><button class="btn" onClick=${() => setDlg('paid')}>收到了，續租</button><button class="btn line" onClick=${() => setDlg('remind')}>傳提醒給他</button></div>
        <${Row} label="月費"><${Auto} number value=${x.fee || ''} placeholder="還沒填" onSave=${(fee) => edit(x, { fee: fee || 0 })} /></${Row}>
        <${Row} label="怎麼聯絡"><${Auto} value=${r.contact} maxlength="60" placeholder="電話或 LINE" onSave=${(contact) => note(x, { contact })} /></${Row}>
        <${Row} label="備註"><${Auto} area value=${r.note} maxlength="300" placeholder="只有你看得到" onSave=${(v) => note(x, { note: v })} /></${Row}>
        <${Row} label="店名" hint="這裡是你看的。客人看到的店名他自己在設定裡改"><${Auto} value=${x.name} maxlength="20" onSave=${(name) => (name ? edit(x, { name }) : false)} /></${Row}>
        <${Row} label="老闆的 Google" hint="他換信箱或換人接手才改。換人接手的話，新老闆第一次登入以後，要到「設定」的「員工」把原本老闆的帳號刪掉，他才進不來"><${Auto} value=${x.owner} maxlength="80" onSave=${(v) => { const owner = v.trim().toLowerCase(); return /^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(owner) ? edit(x, { owner }) : false; }} /></${Row}></div></div>
    <div class="sheet links"><div class="sec"><h3>他的網址<button class="btn small" onClick=${() => setDlg('hello')}>傳給他</button></h3>${[['後台', u.admin], ['客人填維修單', u.form], ['客人查紀錄', u.my], ['首頁，上面三個都從這裡進去', u.home]].map(([name, url]) => html`<p key=${name}><small>${name}</small><a class="n" href=${url} target="_blank" rel="noopener">${url.replace(/^https?:\/\//, '')}</a></p>`)}
      <p class="fine" style="border:0;padding-bottom:0">${named[x.id] ? `貼到 LINE，卡片寫的是「${named[x.id].name}」。他換了店名或 LOGO，會自動跟著換，最慢可能要半天。` : '貼到 LINE，卡片現在先寫「手機維修」。他的店名和 LOGO 會自動做好，最慢可能要半天，好了這裡會換成他自己的網址，等那個好了再傳給他比較好。'}</p><p class="fine" style="border:0;padding-bottom:14px">${deal === undefined ? '' : deal ? `${showDate(deal.at)} ${deal.who} 同意了租用約定。` : '他還沒設定帳號，也還沒同意租用約定。'}</p></div></div>
    <div class="sheet pays"><div class="sec"><h3>收過的月費</h3>${pays.length ? pays.map((p, i) => html`<div class="pay" key=${p.t}><span>${showDate(p.t)}　${p.n} 個月，${payName(p.by)}<br /><small>續到 ${showDate(p.until)}</small></span><span><b class="n">${money(p.amount)}</b>${i === 0 && html` <button class="plain" onClick=${undo}>拿掉</button>`}</span></div>`) : html`<p class="fine" style="padding-bottom:14px">還沒收過。</p>`}</div></div>
    <div class="sheet"><div class="sec"><h3>停用</h3>
      ${x.shut ? html`<p>整個鎖住了，他什麼都看不到。資料還在。</p><div class="acts" style="padding:8px 0 16px"><button class="btn line" onClick=${() => turn({ shut: false, off: true }, `${x.name}改成只能看？`, '他可以看以前的資料、匯出，但不能改。', '改成只能看')}>改成只能看</button><button class="btn line" onClick=${() => turn({ shut: false, off: false }, `${x.name}恢復正常？`, `照原本的，租到 ${showDate(x.until)}。`, '恢復')}>恢復正常</button></div>`
        : x.off ? html`<p>停用了：他只能看和匯出，客人不能填單。</p><div class="acts" style="padding:8px 0 16px"><button class="btn line" onClick=${() => turn({ off: false }, `${x.name}恢復正常？`, `照原本的，租到 ${showDate(x.until)}。`, '恢復')}>恢復正常</button><button class="btn line" onClick=${() => turn({ shut: true }, `${x.name}整個鎖住？`, '他什麼都看不到，也拿不到資料。通常等他匯出完再鎖。', '整個鎖住', true)}>整個鎖住</button></div>`
        : html`<p class="fine">沒收到錢的不用按，到期會自己擋。要馬上停才按。</p><div class="acts" style="padding:8px 0 16px"><button class="btn line" onClick=${() => turn({ off: true }, `${x.name}停用？`, '他馬上變成只能看、能匯出，不能改，客人也不能填單。隨時可以恢復。', '停用', true)}>停用</button></div>`}
      ${s.left < -90 && html`<p class="fine" style="padding-bottom:14px">過期超過 90 天了，照約定可以把資料刪掉：Firebase 控制台 → Firestore → shops → ${x.id} → 刪除文件。刪了救不回來。</p>`}</div></div>
    ${dlg === 'paid' && html`<${Paid} x=${x} onClose=${() => setDlg('')} />`}${dlg === 'remind' && html`<${Words} title="提醒他續租" text=${remind(x)} onClose=${() => setDlg('')} />`}${dlg === 'hello' && html`<${Words} title="把這段傳給他" text=${hello(x)} onClose=${() => setDlg('')} />`}`;
}

function App() {
  useStore();
  if (!DEMO && !RENT.projectId) return html`<main class="door"><${Logo} full /><h1>還沒開通</h1><p>租給同行要用的資料庫還沒開好。想先看畫面，可以進示範版。</p><a class="btn" href="?demo">看示範</a></main>`;
  if (S.step !== 'in') return html`<${Gate} /><${ToastBox} />`;
  if (!S.shops || !S.rents) return html`<p class="boot">${S.error || '讀取中…'}</p>`;
  const x = S.route.id && S.shops.find((y) => y.id === S.route.id);
  return html`${DEMO && html`<p class="strip">示範版，都是假資料，隨便點沒關係</p>`}<div class="rent" key=${S.route.id}>${x ? html`<${Shop} x=${x} />` : html`<${List} />`}<p class="own">${OWNED}</p></div><${AskBox} /><${ToastBox} />`;
}

set({ shops: null, rents: null, step: '' });
setBackend({ demo: DEMO });
if (DEMO || RENT.projectId) db = await (DEMO ? fake() : real());
if (DEMO) { await db.enter(); set({ step: 'in' }); db.watch((x) => { set(x); if (x.shops) listing(); }); }
const root = document.getElementById('app');
root.textContent = '';
render(html`<${App} />`, root);
setInterval(() => { if (document.hidden) return; look(); set({}); }, 6e4);
