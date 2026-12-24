// my.js：客人用 Google 登入，看自己的維修和購買紀錄。
// 只讀得到 cards/{自己的帳號} 這一份，內容由後台整理，安全規則擋掉其他所有資料。
import { html, render, useState, useEffect } from './lib-ui.js?v=11';
import { FIREBASE, OWNED } from './config.js?v=11';
import { shopInfo } from './shop.js?v=11';

const DEMO = new URLSearchParams(location.search).has('demo') || !!window.SHIJI_DEMO;
const UA = navigator.userAgent;
// LINE 內建瀏覽器不能用 Google 登入，請 LINE 換到外面的瀏覽器開
if (!DEMO && /Line\//.test(UA) && !location.search.includes('openExternalBrowser')) location.search = '?openExternalBrowser=1';
const inApp = /Line\/|FBAN|FBAV|Instagram|Threads|Barcelona/i.test(UA);

const money = (n) => '$' + Math.round(n || 0).toLocaleString('en-US');
const day = (t) => { const d = new Date(t); return (d.getFullYear() === new Date().getFullYear() ? '' : d.getFullYear() + '/') + `${d.getMonth() + 1}/${d.getDate()}`; };
const cleanPhone = (s) => { const d = String(s).normalize('NFKC').replace(/\D/g, ''); return (d.length >= 11 ? d.replace(/^(00)?8860?/, '0') : d).slice(0, 10); };
const showPhone = (p) => (/^09\d{8}$/.test(p || '') ? `${p.slice(0, 4)}-${p.slice(4, 7)}-${p.slice(7)}` : p || '');

async function connect() {
  if (DEMO) return (await import('./demo.js?v=11')).demoMember();
  const fb = await import('./lib-firebase.js?v=11');
  const app = fb.initializeApp(FIREBASE);
  const auth = fb.initializeAuth(app, { persistence: [fb.indexedDBLocalPersistence, fb.browserLocalPersistence], popupRedirectResolver: fb.browserPopupRedirectResolver });
  const db = fb.initializeFirestore(app, {});
  const spot = (col) => fb.doc(db, col, auth.currentUser.uid);
  return {
    onUser: (cb) => fb.onAuthStateChanged(auth, cb),
    signIn: () => { const g = new fb.GoogleAuthProvider(); g.setCustomParameters({ prompt: 'select_account' }); return fb.signInWithPopup(auth, g); },
    signOut: () => { try { sessionStorage.removeItem('shiji-me'); } catch {} return fb.signOut(auth); },
    watch: (col, cb, bad) => fb.onSnapshot(spot(col), (s) => cb(s.exists() ? s.data() : null), bad),
    ask: (name, phone) => { const b = fb.writeBatch(db); b.set(spot('links'), { name, phone, email: auth.currentUser.email, status: 'wait', createdAt: fb.serverTimestamp() }); return b.commit(); },
    // 帶著登入身分去填維修單，店家收件時就會自動連結
    async carry(phone, name) { const r = await auth.currentUser.getIdTokenResult(); try { sessionStorage.setItem('shiji-me', JSON.stringify({ token: r.token, until: Date.parse(r.expirationTime), uid: auth.currentUser.uid, email: auth.currentUser.email, name: name || auth.currentUser.displayName || '', phone: phone || '' })); } catch {} },
  };
}

const Frame = ({ children }) => html`${DEMO && html`<p class="strip">示範版，都是假資料</p>`}<header><a href=${DEMO ? './?demo' : './'} aria-label="回首頁"><img src="logo.svg" alt="拾機" width="106" height="60" /></a><p>拾機手機<br />現場快速維修</p></header><main>${children}</main><p class="foot own">${OWNED}</p>`;

function App({ me }) {
  const [user, setUser] = useState(undefined), [card, setCard] = useState(undefined), [link, setLink] = useState(undefined), [err, setErr] = useState(''), [change, setChange] = useState(false), [busy, setBusy] = useState(false);
  useEffect(() => me.onUser((u) => { setUser(u); setCard(undefined); setLink(undefined); setChange(false); }), []);
  useEffect(() => {
    if (!user) return;
    const bad = () => setErr('讀不到資料，檢查一下網路再重新整理。');
    const a = me.watch('cards', (v) => { setCard(v); setChange(false); }, bad), b = me.watch('links', setLink, bad);
    return () => { a(); b(); };
  }, [user]);

  const enter = async () => {
    setBusy(true); setErr('');
    try { await me.signIn(); } catch (e) { if (!/popup-closed|cancelled/.test(e.code || '')) setErr(e.code === 'auth/popup-blocked' ? '瀏覽器擋住了登入視窗，允許彈出視窗後再按一次。' : '登入沒有成功，再試一次。'); }
    setBusy(false);
  };
  const out = html`<p class="foot">${user?.email}　<button class="link" onClick=${me.signOut}>登出</button></p>`;

  if (user === undefined || (user && (card === undefined || link === undefined))) return html`<${Frame}><p class="wait">${err || '讀取中…'}</p></${Frame}>`;
  if (!user) return html`<${Frame}><div class="top"><h1>我的紀錄</h1></div><div class="paper">
    ${inApp && !DEMO ? html`<p>這裡是 App 內建的瀏覽器，Google 不讓人在這裡登入。請點右上角的選單，改用 Safari 或 Chrome 開啟。</p>` : html`<p>用 Google 登入，就能看修到哪裡、修過什麼、買過什麼、花了多少錢，還有保固到哪天。</p><button class="btn" disabled=${busy} onClick=${enter}>${busy ? '等待登入…' : '用 Google 登入'}</button>${err && html`<p class="bad" role="alert">${err}</p>`}<p class="hint" style="margin-top:14px">店家會看到您的 Google 名稱和信箱，用來確認是本人。</p>`}</div></${Frame}>`;
  if (change || (!card && link?.status !== 'wait')) return html`<${Frame}><${AskPhone} me=${me} user=${user} refused=${link?.status === 'no'} back=${change && (() => setChange(false))} />${out}</${Frame}>`;
  if (!card || (card.wait && !card.rows.length)) return html`<${Frame}><div class="top"><h1>等店家確認</h1></div><div class="paper"><p>已經收到您的申請：<b class="n">${showPhone(card?.phone || link?.phone)}</b></p><p>這支電話在店裡有紀錄，店家確認是本人後，這一頁就會自動出現，不用重新整理。人在店裡的話，直接跟店員說一聲最快。</p><p><button class="link" onClick=${() => setChange(true)}>電話打錯了，重填</button></p></div>${out}</${Frame}>`;
  return html`<${Frame}><${Card} card=${card} me=${me} /><p class="foot">電話 ${showPhone(card.phone)}　<button class="link" onClick=${() => setChange(true)}>換電話</button></p>${out}</${Frame}>`;
}

function AskPhone({ me, user, refused, back }) {
  const [phone, setPhone] = useState(''), [name, setName] = useState(user.displayName || ''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const send = async (e) => {
    e.preventDefault();
    if (!/^(09\d{8}|0[1-8]\d{7,8})$/.test(phone)) return setErr('號碼好像不對，手機是 09 開頭共 10 碼');
    setBusy(true); setErr('');
    try { await me.ask(name.trim().slice(0, 40), phone); back && back(); } catch { setErr('沒有送出去，檢查網路再試一次。'); }
    setBusy(false);
  };
  return html`<div class="top"><h1>輸入您的電話</h1></div><form class="paper" onSubmit=${send}>
    ${refused ? html`<p class="bad" style="margin:0">店家沒辦法確認上次那支電話是您的。確認號碼後再送一次，或直接問店員。</p>` : html`<p>填您在店裡留的電話，紀錄就會連過來。</p>`}
    <label for="p">電話</label><input id="p" class="n" type="tel" inputmode="numeric" autocomplete="tel-national" placeholder="0912-345-678" value=${showPhone(phone)} onInput=${(e) => { setErr(''); setPhone(cleanPhone(e.target.value)); }} />
    <label for="nm">姓名</label><input id="nm" autocomplete="name" maxlength="40" value=${name} onInput=${(e) => setName(e.target.value)} />
    ${err && html`<p class="bad" role="alert">${err}</p>`}
    <button class="btn" disabled=${busy}>${busy ? '連結中…' : '連結我的紀錄'}</button>${back && html`<p><button type="button" class="link" onClick=${back}>不換了</button></p>`}</form>`;
}

const KIND = { fix: '維修', buy: '配件', phone: '手機' };
function Card({ card, me }) {
  const [tab, setTab] = useState('all');
  const open = card.rows.filter((r) => r.open), past = card.rows.filter((r) => !r.open && (tab === 'all' || r.k === tab));
  const kinds = Object.keys(KIND).filter((k) => card.rows.some((r) => !r.open && r.k === k));
  const until = (t) => { if (!t) return ''; const left = Math.round((t - new Date().setHours(0, 0, 0, 0)) / 864e5); return left >= 0 ? `保固到 ${day(t)}，還有 ${left} 天` : `保固已在 ${day(t)} 到期`; };
  const slip = (r, i) => html`<div class="slip" data-k=${r.open ? 'open' : r.k} key=${i}><div class="stub"><b>${day(r.at)}</b><small>${KIND[r.k]}</small></div><div class="in"><div class="l1"><strong>${r.title}</strong>${r.amount != null && html`<b>${money(r.amount)}</b>`}</div>${r.text && html`<p>${r.text}</p>`}${r.open ? html`<p class="st">${r.st}${r.due ? `，尾款 ${money(r.due)}` : ''}</p>` : r.st === '未修退回' ? html`<p>沒有維修，已退回</p>` : ''}${until(r.until) && html`<p>${until(r.until)}</p>`}</div></div>`;
  const toForm = async (e) => { e.preventDefault(); await me.carry(card.phone, card.name); location.href = DEMO ? 'form.html?demo' : 'form.html'; };
  return html`<div class="top solo two"><div><h1>${card.name || '您'}的紀錄</h1><small>${card.rows.length ? `共 ${card.rows.length} 筆` : '目前還沒有紀錄'}</small></div>${card.spent > 0 && html`<div><p class="big">${money(card.spent)}</p><small>累計花費</small></div>`}</div>
    ${!card.rows.length && html`<p class="sum">帳號連好了。之後在店裡維修或購買，就會出現在這裡。</p>`}
    ${open.length > 0 && html`<p class="sum"><b>處理中</b></p>${open.map(slip)}`}
    ${kinds.length > 1 && html`<div class="tabs">${[['all', '全部'], ...kinds.map((k) => [k, KIND[k]])].map(([k, n]) => html`<button key=${k} aria-pressed=${tab === k ? 'true' : 'false'} onClick=${() => setTab(k)}>${n}</button>`)}</div>`}
    ${past.length > 0 && html`<p class="sum">${tab === 'all' ? '全部' : KIND[tab]} <b class="n">${past.length}</b> 筆，花了 <b class="n">${money(past.reduce((a, r) => a + (r.amount || 0), 0))}</b></p>${past.map(slip)}`}
    <a class="btn white" href="form.html" onClick=${toForm}>填新的維修單</a>`;
}

shopInfo(null, DEMO).catch(() => {});
const root = document.getElementById('app');
try { const me = await connect(); root.textContent = ''; render(html`<${App} me=${me} />`, root); } catch (e) { console.error(e); root.innerHTML = '<p class="wait">打不開，檢查一下網路再重新整理。</p>'; }
