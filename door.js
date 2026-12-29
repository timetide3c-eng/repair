// door.js：進後台的畫面。先用 Google 驗證這台裝置（只要一次），再輸入自己的帳號密碼
import { accountOf, badAccount, badPassword } from './pass.js?v=38';
import { Logo, OWNED, Row, S, TENANT, backend, cx, html, keyOf, set, short, useEffect, useMemo, useRef, useState } from './core.js?v=38';
import { DEAL_V, Deal } from './lease.js?v=38';
import { GOOGLE_ID } from './config.js?v=38';
import { leaveFor, viaPage } from './google.js?v=38';

// 密碼欄不用瀏覽器的「密碼」格式：店裡的電腦大家共用，瀏覽器記住老闆的密碼就白做了
const MASK = window.CSS?.supports?.('-webkit-text-security', 'disc');
export function Secret({ value, onInput, label, ...rest }) {
  const [show, setShow] = useState(false);
  return html`<span class="withbtn"><input type=${MASK || show ? 'text' : 'password'} class=${cx('secret', show && 'show')} autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="60" aria-label=${label} value=${value} onInput=${(e) => onInput(e.target.value)} ...${rest} /><button type="button" class="plain" onClick=${() => setShow(!show)}>${show ? '藏起來' : '看一下'}</button></span>`;
}

const webview = /Line\/|FBAN|FBAV|Instagram|Threads|Barcelona/i.test(navigator.userAgent);
const WORDS = {
  'auth/popup-blocked': '瀏覽器擋住了 Google 的視窗，允許彈出視窗後再按一次。', 'auth/popup-closed-by-user': '', 'auth/cancelled-popup-request': '',
  'auth/unauthorized-domain': '這個網址還沒加進 Firebase 的授權網域。', 'auth/network-request-failed': '連不上網路，檢查一下再試。', unavailable: '連不上網路，檢查一下再試。',
  'auth/admin-restricted-operation': '資料庫還沒開啟「匿名」登入方式，要先到 Firebase 控制台打開。', 'auth/operation-not-allowed': '資料庫還沒開啟「匿名」登入方式，要先到 Firebase 控制台打開。',
  'resource-exhausted': '今天的免費額度用完了，下午 4 點左右會恢復。', 'shiji/device': '這台裝置要重新用 Google 驗證，重新整理這一頁再試。', 'shiji/wrong': '帳號或密碼不對。',
};
const sayOf = (e) => (!e ? '' : e.code === 'shiji/stranger' ? `${e.mail} 還沒有准許。${TENANT ? '你是老闆的話，跟拾機說你用的是這個帳號；店員' : ''}請老闆到「設定」的「准許的 Google 帳號」加入。` : e.code === 'shiji/not-owner' ? `${e.mail} 不是老闆的 Google 帳號。員工忘記密碼，請老闆在「設定」裡重設。`
  : e.code === 'shiji/wait' ? `試錯太多次了，等 ${e.seconds} 秒再試。` : e.code === 'shiji/wrong' && e.n >= 10 ? '帳號或密碼不對。已經錯了十次，一分鐘後才能再試。' : WORDS[e.code] ?? `沒有成功：${e.code || e.message}`);

const Frame = ({ title, children, err }) => html`<main class="door"><${Logo} full alt="1" /><h1>${title}</h1>${children}${err && html`<p class="alert" role="alert">${err}</p>`}<p class="own">${OWNED}</p></main>`;
// 按鈕按下去要等的動作：等的時候不能再按，失敗就把原因寫出來
function useTry(first) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState(first || '');
  const run = async (fn) => { setBusy(true); setErr(''); try { await fn(); } catch (e) { console.warn(e); setErr(sayOf(e)); } setBusy(false); };
  return { busy, err, setErr, run };
}

// 小視窗卡住的時候（回到這一頁，按鈕還在等），改用整頁的方式
const Stuck = ({ what }) => html`<p>登入的視窗卡住了？<button class="plain" onClick=${() => leaveFor(GOOGLE_ID, what, TENANT)}>換個方式登入</button></p>`;

function Google({ root }) {
  const { busy, err, run } = useTry(sayOf(S.door.error));
  useEffect(() => backend.prepare?.(), []);
  if (webview) return html`<${Frame} title=${`${short()}後台`}><p>這裡是 App 內建的瀏覽器，Google 不讓人在這裡登入。請點右上角選單，改用 Safari 或 Chrome 開啟。</p></${Frame}>`;
  return html`<${Frame} title=${root ? '老闆備用入口' : `${short()}後台`} err=${err}>
    <p>${root ? '用老闆的 Google 帳號直接進後台。重新整理或關掉這一頁就會登出。' : '這台裝置第一次用，先用 Google 驗證一次。之後只要輸入自己的帳號密碼，Google 不會留在這台裝置上。'}</p>
    <button class="btn" disabled=${busy} onClick=${() => run(() => backend.google())}>${busy ? '等待驗證…' : root ? '用老闆的 Google 登入' : '用 Google 驗證這台裝置'}</button>${busy && !viaPage() && html`<${Stuck} what=${root ? 'root' : 'door'} />`}</${Frame}>`;
}

// 用過這台裝置的帳號，換班時點名字就好
const RECENT = keyOf('shiji-names');
const recent = () => { try { return JSON.parse(localStorage.getItem(RECENT)) || []; } catch { return []; } };
const remember = (id) => { try { localStorage.setItem(RECENT, JSON.stringify([id, ...recent().filter((x) => x !== id)].slice(0, 6))); } catch {} };

function Login() {
  const names = useMemo(recent, []), [f, setF] = useState({ account: '', password: '' }), [help, setHelp] = useState(false), box = useRef();
  const why = useMemo(() => { try { const k = keyOf('shiji-why'), w = sessionStorage.getItem(k); sessionStorage.removeItem(k); return w; } catch { return ''; } }, []);
  const { busy, err, setErr, run } = useTry(S.door.error ? sayOf(S.door.error) : why === 'kick' ? '這台被登出了，或這個帳號停用了。有問題請找老闆。' : why === 'idle' ? '一段時間沒人用，自動登出了。' : '');
  const change = (patch) => { setErr(''); setF((o) => ({ ...o, ...patch })); };
  const enter = (e) => { e.preventDefault(); run(async () => { woke(); await backend.login(f.account, f.password); remember(accountOf(f.account)); }); };
  return html`<${Frame} title=${`${short()}後台`} err=${err}>
    <form class="sheet key" onSubmit=${enter}>
      <${Row} group label="帳號"><input autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="20" aria-label="帳號" autofocus=${!names.length} value=${f.account} onInput=${(e) => change({ account: e.target.value })} />
        ${names.length > 0 && html`<div class="chips">${names.map((n) => html`<button type="button" key=${n} aria-pressed=${accountOf(f.account) === n ? 'true' : 'false'} onClick=${() => { change({ account: n }); box.current?.querySelector('.secret')?.focus(); }}>${n}</button>`)}</div>`}</${Row}>
      <div ref=${box}><${Row} group label="密碼"><${Secret} label="密碼" value=${f.password} onInput=${(password) => change({ password })} /></${Row}></div>
      <button class="btn full" disabled=${busy || !f.account.trim() || !f.password}>${busy ? '登入中…' : '登入'}</button></form>
    ${backend.hint && html`<p>${backend.hint}</p>`}
    ${!help ? html`<button class="plain" onClick=${() => { setHelp(true); backend.prepare?.(); }}>忘記密碼</button>` : html`<p>員工請找老闆，在「設定」裡重設。</p><button class="btn line" disabled=${busy || webview} onClick=${() => run(() => backend.google(true))}>我是老闆，用 Google 重設</button>${busy && !viaPage() && html`<${Stuck} what="reset" />`}`}</${Frame}>`;
}

function First() {
  const { owner, name, taken = [] } = S.door;
  const [f, setF] = useState({ account: owner?.id || '', name: name || '', password: '', twice: '' }), { busy, err, setErr, run } = useTry();
  const deal = TENANT && !owner, [agree, setAgree] = useState(false), [read, setRead] = useState(false); // 租用的店第一次用，要同意約定
  const change = (patch) => { setErr(''); setF((o) => ({ ...o, ...patch })); };
  const id = accountOf(f.account);
  const submit = (e) => {
    e.preventDefault();
    const bad = badAccount(id) || (taken.includes(id) && '這個帳號已經是員工的了，換一個') || (!f.name.trim() && '填一下名字，交班和紀錄會用到') || badPassword(f.password, id) || (f.password !== f.twice && '兩次打的密碼不一樣') || (deal && !agree && '看一下租用約定，同意的話打個勾');
    if (bad) return setErr(bad);
    run(async () => { woke(); await backend.setOwner({ account: id, name: f.name.trim(), password: f.password, ...(deal && { deal: DEAL_V }) }); remember(id); });
  };
  return html`<${Frame} title=${owner ? '重設老闆的密碼' : '先設定老闆的帳號'} err=${err}>
    <p>${owner ? 'Google 驗證過了，輸入新的密碼。' : '以後進後台，每個人用自己的帳號密碼。先設定你自己的，進去之後再到「設定」加員工。'}</p>
    <form class="sheet key" onSubmit=${submit}>
      <${Row} label="帳號">${owner ? html`<p class="static">${owner.id}</p>` : html`<input autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="20" placeholder="中文、英文都可以" value=${f.account} onInput=${(e) => change({ account: e.target.value })} />`}</${Row}>
      <${Row} label="名字"><input autocomplete="off" maxlength="20" placeholder="交班和紀錄上會顯示" value=${f.name} onInput=${(e) => change({ name: e.target.value })} /></${Row}>
      <${Row} group label="密碼"><${Secret} label="密碼" placeholder="至少 6 個字" value=${f.password} onInput=${(password) => change({ password })} /></${Row}>
      <${Row} group label="再打一次"><${Secret} label="再打一次密碼" value=${f.twice} onInput=${(twice) => change({ twice })} /></${Row}>
      ${deal && html`<p class="dealrow"><label class="tick"><input type="checkbox" checked=${agree} onChange=${(e) => { setErr(''); setAgree(e.target.checked); }} /><span>我看過租用約定，同意</span></label><button type="button" class="plain" onClick=${() => setRead(true)}>看約定</button></p>`}
      <button class="btn full" disabled=${busy}>${busy ? '設定中…' : owner ? '改好，進後台' : '設定好，進後台'}</button></form>${read && html`<${Deal} onClose=${() => setRead(false)} />`}</${Frame}>`;
}

export function Door() {
  if (S.step === 'google') return html`<${Google} />`;
  if (S.step === 'root') return html`<${Google} root />`;
  if (S.step === 'first') return html`<${First} />`;
  if (S.step === 'login') return html`<${Login} />`;
  return html`<${Frame} title="連不上網路"><p>${sayOf(S.door.error) || '檢查一下網路，再試一次。'}</p><button class="btn" onClick=${() => { set({ step: '' }); backend.again(); }}>再試一次</button></${Frame}>`;
}

// ── 放著沒人用就自動登出 ── 每台裝置自己設定，預設不用
const IDLE = keyOf('shiji-idle'), SEEN = keyOf('shiji-seen');
const num = (k) => { try { return Number(localStorage.getItem(k)) || 0; } catch { return 0; } };
export const idleMinutes = () => num(IDLE);
export const setIdle = (m) => { try { localStorage.setItem(IDLE, String(m)); } catch {} woke(); set({}); };
let last = 0;
export function woke() { const t = Date.now(); if (t - last > 5000) { last = t; try { localStorage.setItem(SEEN, String(t)); } catch {} } }
export const dozed = () => idleMinutes() > 0 && num(SEEN) > 0 && Date.now() - num(SEEN) > idleMinutes() * 6e4;
export function watchIdle() {
  for (const k of ['pointerdown', 'keydown', 'wheel', 'touchmove']) addEventListener(k, () => { if (!dozed()) woke(); }, { passive: true, capture: true });
  const look = async () => {
    if (S.step !== 'in' || !dozed() || S.waiting || (await backend.unsent().catch(() => 0)) || S.step !== 'in' || !dozed()) return;
    set({ step: '' });
    backend.leave(false, 'idle');
  };
  setInterval(look, 15e3);
  document.addEventListener('visibilitychange', () => document.hidden || look());
}
