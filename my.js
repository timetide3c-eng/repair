// my.js：客人用電話和密碼登入，看自己的維修和購買紀錄。
// 只讀得到 cards/{自己的電話} 這一份，內容由後台整理，安全規則擋掉其他所有資料。
// 第一次要有店家給的查詢碼（印在維修單上，或在店家傳的連結裡），才能設密碼。不然知道電話的人都能搶先設。
import { html, render, useState, useEffect } from './lib-ui.js?v=17';
import { BASE, FIREBASE, OWNED, TENANT, keyOf, pageUrl } from './config.js?v=17';
import { firstOf, gone, lastBrand, okLogo, shopInfo, tabIcon } from './shop.js?v=17';
import { badPassword, hashOf } from './pass.js?v=17';

const DEMO = new URLSearchParams(location.search).has('demo') || !!window.SHIJI_DEMO;
const money = (n) => '$' + Math.round(n || 0).toLocaleString('en-US');
const day = (t) => { const d = new Date(t); return (d.getFullYear() === new Date().getFullYear() ? '' : d.getFullYear() + '/') + `${d.getMonth() + 1}/${d.getDate()}`; };
const cleanPhone = (s) => { const d = String(s).normalize('NFKC').replace(/\D/g, ''); return (d.length >= 11 ? d.replace(/^(00)?8860?/, '0') : d).slice(0, 10); };
const showPhone = (p) => (/^09\d{8}$/.test(p || '') ? `${p.slice(0, 4)}-${p.slice(4, 7)}-${p.slice(7)}` : p || '');
const okPhone = (p) => /^(09\d{8}|0[1-8]\d{7,8})$/.test(p);

// 從店家傳的連結進來：電話和查詢碼都有了。讀完就從網址拿掉，截圖、分享網址時才不會帶出去
const [, linkPhone = '', linkCode = ''] = /^#(0\d{8,9})(?:-(\d{6}))?$/.exec(location.hash) || [], link = { code: linkCode }; // link.code：用掉、或試了不對，就清空
if (linkPhone) history.replaceState(null, '', location.pathname + location.search);

async function connect() {
  if (DEMO) return (await import('./demo.js?v=17')).demoMember();
  const fb = await import('./lib-firebase.js?v=17');
  const app = fb.initializeApp(FIREBASE, keyOf('[DEFAULT]'));
  const auth = fb.initializeAuth(app, { persistence: [fb.indexedDBLocalPersistence, fb.browserLocalPersistence] });
  const db = fb.initializeFirestore(app, {}), at = (...p) => fb.doc(db, ...BASE, ...p), now = fb.serverTimestamp;
  await auth.authStateReady();
  const wrong = (code) => Object.assign(new Error(code), { code });
  let stop = () => {};
  return {
    // 上次登入過、還有效的話，回傳電話
    async who() { const u = auth.currentUser; if (!u) return ''; const s = await fb.getDocFromServer(at('guests', u.uid)); return s.data()?.phone || ''; },
    // code：第一次設密碼。每試一次都會先記一筆，連錯十次以後一分鐘只能試一次
    async enter(phone, password, code = '') {
      const u = auth.currentUser || (await fb.signInAnonymously(auth)).user, proof = await hashOf(phone, password), step = (f, why) => { const b = fb.writeBatch(db); f(b); return b.commit().catch((e) => { throw e.code === 'permission-denied' ? wrong(why) : e; }); };
      await step((b) => { b.set(at('asks', u.uid), { phone, proof, code, at: now() }); b.set(at('knocks', phone), { n: fb.increment(1), at: now() }, { merge: true }); }, 'wait');
      await step((b) => { if (code) b.set(at('keys', phone), { hash: proof, code: '', at: now() }); b.set(at('guests', u.uid), { phone, at: now() }); b.delete(at('knocks', phone)); b.delete(at('asks', u.uid)); }, 'wrong');
      return phone;
    },
    async leave() { stop(); const u = auth.currentUser; // 先停止盯著，不然會以為是被店家重設
      if (u) { await fb.deleteDoc(at('guests', u.uid)).catch(() => {}); await fb.signOut(auth); } },
    watch: (phone, cb, bad) => (stop = fb.onSnapshot(at('cards', phone), (s) => cb(s.exists() ? s.data() : null), bad)),
  };
}

// 帶著姓名電話去填維修單，不用再打一次
const carry = (card) => { try { sessionStorage.setItem(keyOf('shiji-me'), JSON.stringify({ name: card.name || '', phone: card.phone || '' })); } catch {} };
// 租用的店用他們自己的店名和 LOGO
let own = TENANT && !DEMO ? lastBrand() : {};
const Brand = () => (!TENANT ? html`<a href=${pageUrl('', DEMO ? 'demo' : '')} aria-label="回首頁"><img src="logo.svg" alt="拾機" width="106" height="60" /></a><p>拾機手機<br />現場快速維修</p>` : html`<a href=${pageUrl('', DEMO ? 'demo' : '')} aria-label="回首頁">${own.name && (okLogo(own.logo) ? html`<img class="plate" src=${own.logo} alt="" />` : html`<span class="plate one">${firstOf(own.name)}</span>`)}</a><p>${own.name}</p>`);
const Frame = ({ children }) => html`${DEMO && html`<p class="strip">示範版，都是假資料</p>`}<header><${Brand} /></header><main>${children}</main><p class="foot own">${OWNED}</p>`;

function App({ me }) {
  const [, redraw] = useState(0);
  useEffect(() => { shopInfo(null, DEMO).then((s) => { if (s.gone || s.shut) return gone(s.name); if (!TENANT) return; own = s; document.title = `我的紀錄｜${s.name}`; tabIcon(s); redraw(1); }).catch(() => {}); }, []);
  const [phone, setPhone] = useState(undefined), [card, setCard] = useState(undefined), [err, setErr] = useState(''), [form, setForm] = useState(link.code ? 'new' : 'in');
  useEffect(() => { me.who().then((p) => setPhone(p && (!linkPhone || linkPhone === p) ? p : ''), () => { setPhone(''); setErr('連不上網路，檢查一下再重新整理。'); }); }, []);
  useEffect(() => {
    if (!phone) return;
    setCard(undefined);
    return me.watch(phone, setCard, (e) => { if (e.code === 'permission-denied') { me.leave().catch(() => {}); setErr(link.code ? '密碼重設過了，再設一次就好。' : '密碼重設過了，請用新的查詢碼再設一次。'); setPhone(''); setForm('new'); } else setErr('讀不到資料，檢查一下網路再重新整理。'); });
  }, [phone]);
  const leave = async () => { await me.leave().catch(() => {}); setPhone(''); setForm('in'); setErr(''); };

  if (phone === undefined || (phone && card === undefined)) return html`<${Frame}><p class="wait">${err || '讀取中…'}</p></${Frame}>`;
  if (!phone) return html`<${Frame}>${form === 'new' ? html`<${First} me=${me} note=${err} onDone=${(p) => { setErr(''); setPhone(p); }} onBack=${() => { setErr(''); setForm('in'); }} />` : html`<${Enter} me=${me} note=${err} onDone=${(p) => { setErr(''); setPhone(p); }} onNew=${() => { setErr(''); setForm('new'); }} />`}</${Frame}>`;
  const out = html`<p class="foot">${showPhone(phone)}　<button class="link" onClick=${leave}>登出</button></p>`;
  if (!card) return html`<${Frame}><div class="top"><h1>整理中</h1></div><div class="paper"><p>帳號設好了。店家打開後台，您的紀錄就會出現在這裡，不用重新整理。</p></div>${out}</${Frame}>`;
  return html`<${Frame}><${Card} card=${card} />${out}</${Frame}>`;
}

const Phone = ({ value, onInput, auto = 'username' }) => html`<label for="p">電話</label><input id="p" class="n" type="tel" inputmode="numeric" autocomplete=${auto} placeholder="0912-345-678" value=${showPhone(value)} onInput=${(e) => onInput(cleanPhone(e.target.value))} />`;
function Secret({ label, value, onInput, auto }) {
  const [show, setShow] = useState(false);
  return html`<label for="s">${label}</label><div class="peek"><input id="s" type=${show ? 'text' : 'password'} autocomplete=${auto} maxlength="60" value=${value} onInput=${(e) => onInput(e.target.value)} /><button type="button" class="link" onClick=${() => setShow(!show)}>${show ? '遮起來' : '看一下'}</button></div>`;
}
const why = (e, first) => { if (!['wrong', 'wait'].includes(e.code)) console.error(e); return e.code === 'wrong' ? (first ? '電話或查詢碼不對。設過密碼的話，查詢碼就不能用了，直接用密碼登入。' : '電話或密碼不對。第一次用的話，要先設密碼。') : e.code === 'wait' ? '試太多次了，等一分鐘再試。' : '沒有成功，檢查網路再試一次。'; };

function Enter({ me, note, onDone, onNew }) {
  const [phone, setPhone] = useState(linkPhone), [pw, setPw] = useState(''), [err, setErr] = useState(note), [busy, setBusy] = useState(false);
  const go = async (e) => {
    e.preventDefault();
    if (!okPhone(phone)) return setErr('號碼好像不對，手機是 09 開頭共 10 碼');
    if (!pw) return setErr('請輸入密碼');
    setBusy(true); setErr('');
    try { onDone(await me.enter(phone, pw)); } catch (x) { setErr(why(x)); setBusy(false); }
  };
  return html`<div class="top"><h1>我的紀錄</h1></div><form class="paper" onSubmit=${go}><p>看修到哪裡、修過什麼、花了多少錢，還有保固到哪天。</p>
    <${Phone} value=${phone} onInput=${(v) => { setErr(''); setPhone(v); }} /><${Secret} label="密碼" auto="current-password" value=${pw} onInput=${(v) => { setErr(''); setPw(v); }} />
    ${err && html`<p class="bad" role="alert">${err}</p>`}<button class="btn" disabled=${busy}>${busy ? '登入中…' : '登入'}</button>
    <button type="button" class="btn grey" onClick=${onNew}>第一次用，設密碼</button><p class="hint" style="margin-top:14px">忘記密碼的話，請店家幫您重設。</p></form>`;
}

function First({ me, note, onDone, onBack }) {
  const [linked, setLinked] = useState(!!link.code); // 從連結進來的，只要設密碼
  const [phone, setPhone] = useState(linkPhone), [code, setCode] = useState(link.code), [pw, setPw] = useState(''), [err, setErr] = useState(note), [busy, setBusy] = useState(false);
  const go = async (e) => {
    e.preventDefault();
    if (!okPhone(phone)) return setErr('號碼好像不對，手機是 09 開頭共 10 碼');
    if (code.length !== 6) return setErr('查詢碼是 6 個數字');
    const bad = badPassword(pw, phone).replace('帳號', '電話');
    if (bad) return setErr(bad);
    setBusy(true); setErr('');
    try { const p = await me.enter(phone, pw, code); link.code = ''; onDone(p); } catch (x) { if (x.code === 'wrong' && linked) { link.code = ''; setLinked(false); setCode(''); } setErr(why(x, true)); setBusy(false); }
  };
  return html`<div class="top"><h1>設一個密碼</h1></div><form class="paper" onSubmit=${go}>
    ${linked ? html`<p>您的電話 <b class="n">${showPhone(phone)}</b>。之後用這支電話和密碼，就能看自己的維修紀錄。</p><input type="text" autocomplete="username" value=${phone} readonly style="display:none" />` : html`<p>填您在店裡留的電話，和店家給您的查詢碼。</p><${Phone} value=${phone} onInput=${(v) => { setErr(''); setPhone(v); }} />
    <label for="c">查詢碼</label><input id="c" class="n" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="6 個數字" value=${code} onInput=${(e) => { setErr(''); setCode(e.target.value.normalize('NFKC').replace(/\D/g, '').slice(0, 6)); }} /><p class="hint">印在維修單上，或在店家傳給您的訊息裡。找不到就問店員。</p>`}
    <${Secret} label="設密碼" auto="new-password" value=${pw} onInput=${(v) => { setErr(''); setPw(v); }} /><p class="hint">至少 6 個字</p>
    ${err && html`<p class="bad" role="alert">${err}</p>`}<button class="btn" disabled=${busy}>${busy ? '設定中…' : '設好，看我的紀錄'}</button><p><button type="button" class="link" onClick=${onBack}>我設過密碼了，直接登入</button></p></form>`;
}

const KIND = { fix: '維修', buy: '配件', phone: '手機' };
function Card({ card }) {
  const [tab, setTab] = useState('all');
  const open = card.rows.filter((r) => r.open), past = card.rows.filter((r) => !r.open && (tab === 'all' || r.k === tab));
  const kinds = Object.keys(KIND).filter((k) => card.rows.some((r) => !r.open && r.k === k));
  const until = (t) => { if (!t) return ''; const left = Math.round((t - new Date().setHours(0, 0, 0, 0)) / 864e5); return left >= 0 ? `保固到 ${day(t)}，還有 ${left} 天` : `保固已在 ${day(t)} 到期`; };
  const slip = (r, i) => html`<div class="slip" data-k=${r.open ? 'open' : r.k} key=${i}><div class="stub"><b>${day(r.at)}</b><small>${KIND[r.k]}</small></div><div class="in"><div class="l1"><strong>${r.title}</strong>${r.amount != null && html`<b>${money(r.amount)}</b>`}</div>${r.text && html`<p>${r.text}</p>`}${r.shop && html`<p>${r.shop}</p>`}${r.open ? html`<p class="st">${r.st}${r.due ? `，尾款 ${money(r.due)}` : ''}</p>` : r.st === '未修退回' ? html`<p>沒有維修，已退回</p>` : ''}${until(r.until) && html`<p>${until(r.until)}</p>`}</div></div>`;
  return html`<div class="top solo two"><div><h1>${card.name || '您'}的紀錄</h1><small>${card.rows.length ? `共 ${card.rows.length} 筆` : '目前還沒有紀錄'}</small></div>${card.spent > 0 && html`<div><p class="big">${money(card.spent)}</p><small>累計花費</small></div>`}</div>
    ${!card.rows.length && html`<p class="sum">帳號設好了。之後在店裡維修或購買，就會出現在這裡。</p>`}
    ${open.length > 0 && html`<p class="sum"><b>處理中</b></p>${open.map(slip)}`}
    ${kinds.length > 1 && html`<div class="tabs">${[['all', '全部'], ...kinds.map((k) => [k, KIND[k]])].map(([k, n]) => html`<button key=${k} aria-pressed=${tab === k ? 'true' : 'false'} onClick=${() => setTab(k)}>${n}</button>`)}</div>`}
    ${past.length > 0 && html`<p class="sum">${tab === 'all' ? '全部' : KIND[tab]} <b class="n">${past.length}</b> 筆，花了 <b class="n">${money(past.reduce((a, r) => a + (r.amount || 0), 0))}</b></p>${past.map(slip)}`}
    <a class="btn white" href=${pageUrl('form.html', DEMO ? 'demo' : '')} onClick=${() => carry(card)}>填新的維修單</a>`;
}

const root = document.getElementById('app');
try { const me = await connect(); root.textContent = ''; render(html`<${App} me=${me} />`, root); } catch (e) { console.error(e); root.innerHTML = '<p class="wait">打不開，檢查一下網路再重新整理。</p>'; }
