// check.js：收件檢查、收件照片、客人簽名。
import { Chips, Modal, OPEN, S, ask, backend, can, customerOf, cx, daysAgo, device, html, logged, money, myName, now, nowT, push, put, save, showDate, showTime, toast, up, useEffect, useMemo, useRef, useState } from './core.js?v=18';
import { Lens, shrink } from './camera.js?v=18';

// 維修單上只放重點。簽名（signs）和照片（shots）另外放，點開才讀，不然每台裝置都要把全部照片下載一次。

// ═════════ 檢查什麼 ═════════

export const TESTS = ['螢幕顯示', '觸控', '臉部或指紋', '前鏡頭', '後鏡頭', '聽筒', '喇叭', '麥克風', '充電', '按鍵', '震動', '訊號和 Wi-Fi'];
const FINE = '外觀完好';
const LOOK = [FINE, '螢幕裂', '螢幕刮傷', '背蓋破', '邊框碰傷', '機身彎', '鏡頭破', '泡過水', '缺螺絲', '以前修過'];
const LEFT = ['SIM 卡', '記憶卡', '手機殼', '充電器', '充電線', '盒子'];
// 客人說壞掉的地方先幫他勾好
const GUESS = { 觸控失靈: ['觸控'], 螢幕沒畫面: ['螢幕顯示'], 充不進電: ['充電'], '聽筒／喇叭': ['聽筒', '喇叭'], 麥克風: ['麥克風'], 按鍵故障: ['按鍵'] };
const SEEN = { 螢幕破裂: '螢幕裂', 背蓋破裂: '背蓋破', 進水: '泡過水' };

export const AGREE = ['上面的狀況是收件時一起看過的，我確認沒錯。', '我同意拆機檢測。要修多少錢，檢測後店家先報價，我同意才修。', '維修可能會動到手機裡的資料，重要的資料我自己先備份。', '店家會拍照記錄手機的狀況，取件後一陣子就刪掉。', '進水或摔過的手機，拆開後可能會變得更嚴重，甚至開不了機。'].join('\n');
export const agreeText = () => S.shop.agree || AGREE;

// 檢查結果寫成幾行字：畫面、簽名、列印都用這一份
export const checkRows = (k) => [
  k.on === false && ['開機', '開不了機，功能都沒測'],
  k.bad?.length && ['有問題', k.bad.join('、')],
  k.ok?.length && ['正常', k.ok.join('、')],
  k.on !== false && k.skip?.length && ['沒測', k.skip.join('、')],
  ['外觀', k.look?.length ? k.look.join('、') : '沒有特別記'],
  ['留在店裡', k.left?.length ? k.left.join('、') : '只有手機'],
  k.note && ['補充', k.note],
].filter(Boolean);

// ═════════ 照片 ═════════

const album = new Map(); // 看過的照片先留著，不用一直重抓
const load = async (id) => { if (!album.has(id)) { const img = await backend.shot(id); if (img) album.set(id, img); } return album.get(id) || ''; };

function Shot({ id, onOpen }) {
  const [img, setImg] = useState(album.get(id) || null);
  useEffect(() => { let on = true; if (!img) load(id).then((v) => on && setImg(v), () => on && setImg('')); return () => { on = false; }; }, [id]);
  return html`<button type="button" class="thumb" aria-label="放大照片" onClick=${() => img && onOpen()}>${img ? html`<img src=${img} alt="收件照片" />` : html`<small>${img === null ? '讀取中' : '讀不到'}</small>`}</button>`;
}

export function PhotoButton({ t, label = '拍照', line = true }) {
  const [on, setOn] = useState(false), [roll, setRoll] = useState([]), [wait, setWait] = useState(false);
  const add = async (file) => { setWait(true); try { const img = await shrink(file, 1100, 0.55); setRoll((r) => [...r, img].slice(0, 12)); } catch (e) { console.error(e); toast('這張照片打不開，換一張試試', { bad: true }); } setWait(false); };
  const close = () => { setOn(false); setRoll([]); };
  // 一張一次送出，沒網路時也是先存在這台，連上再傳
  const done = () => {
    for (const img of roll) { const id = backend.newId(); album.set(id, img); save([put('shots', id, { img, ticketId: t.id, by: myName(), at: now() }), up('tickets', t.id, { shots: push({ id, t: nowT(), by: myName() }) })]); }
    toast(`存好 ${roll.length} 張照片`);
    close();
  };
  const leave = async () => { if (!roll.length || (await ask({ title: `${roll.length} 張照片還沒存`, body: '離開的話就不見了。', ok: '不要了', no: '回去存', red: true }))) close(); };
  return html`<button type="button" class=${cx('btn small', line && 'line')} onClick=${() => setOn(true)}>${label}</button>${on && html`<${Lens} title="拍收件照片" hint=${wait ? '處理中…' : '正面、背面、有傷的地方各拍一張'} roll=${roll} onFile=${add} onDrop=${(i) => setRoll((r) => r.filter((_, n) => n !== i))} onDone=${done} onClose=${leave} />`}`;
}

function Shots({ t }) {
  const [big, setBig] = useState(''), list = t.shots || [], at = list.findIndex((x) => x.id === big), cur = list[at];
  const drop = async () => {
    if (!(await ask({ title: '刪掉這張照片？', body: '刪了就找不回來。', ok: '刪掉', red: true }))) return;
    setBig('');
    save([up('tickets', t.id, { shots: list.filter((x) => x.id !== cur.id), log: logged('edit', '拿掉一張收件照片') }), { op: 'delete', path: ['shots', cur.id] }], '已刪掉');
  };
  if (!list.length) return null;
  return html`<div class="thumbs">${list.map((x) => html`<${Shot} key=${x.id} id=${x.id} onOpen=${() => setBig(x.id)} />`)}</div>
    ${cur && html`<${Modal} wide title=${`${showTime(cur.t)} ${cur.by}`} onClose=${() => setBig('')} end=${html`<button class="btn line" disabled=${at === 0} onClick=${() => setBig(list[at - 1].id)}>上一張</button><button class="btn line" disabled=${at === list.length - 1} onClick=${() => setBig(list[at + 1].id)}>下一張</button>${can('void') && html`<button class="btn line" onClick=${drop}>刪掉</button>`}`}><img class="whole" src=${album.get(cur.id)} alt="收件照片" /></${Modal}>`}`;
}

// 取件之後放一陣子就刪，免費空間才夠用。只有老闆的裝置會做，一次清幾張單
export const keepDays = () => S.shop.keep || 60;
const doneAt = (t) => (t.deleted ? t.gone?.t || t.updatedAt : t.closedAt); // 刪掉的單也算，不然照片會一直留著
export const oldShotOps = () => (S.whole.tickets || []).filter((t) => t.shots?.length && doneAt(t) && doneAt(t) < nowT() - keepDays() * 864e5).slice(0, 20).map((t) => [...t.shots.map((x) => ({ op: 'delete', path: ['shots', x.id] })), up('tickets', t.id, { shots: [] })]);

// ═════════ 簽名 ═════════

// 存成線條，不是圖片。一個簽名大約 2KB，印出來放多大都清楚
const W = 600;
const strokes = (lines) => lines.map(([[x, y], ...rest]) => { let px = x, py = y; return `M${x} ${y}${rest.length ? '' : 'h1'}${rest.map(([a, b]) => { const s = `l${a - px} ${b - py}`; px = a; py = b; return s; }).join('')}`; }).join('');
function pack(lines) {
  const all = lines.flat(), xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
  const long = lines.reduce((n, l) => n + l.slice(1).reduce((m, p, i) => m + Math.hypot(p[0] - l[i][0], p[1] - l[i][1]), 0), 0);
  if (long < 90) return null; // 只是碰到一下，不算簽名
  const x = Math.min(...xs) - 6, y = Math.min(...ys) - 6;
  return { path: strokes(lines), box: `${x} ${y} ${Math.max(...xs) - x + 6} ${Math.max(...ys) - y + 6}` };
}
export const Ink = ({ sign }) => html`<svg class="ink" viewBox=${sign.box} role="img" aria-label="簽名" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d=${sign.path} /></svg>`;

function Pad({ lines, onChange }) {
  const box = useRef(), live = useRef(null), path = useRef(), [size, setSize] = useState(240);
  useEffect(() => { const f = () => { const r = box.current?.getBoundingClientRect(); if (r?.width) setSize(Math.round((W * r.height) / r.width)); }; f(); addEventListener('resize', f); return () => removeEventListener('resize', f); }, []);
  const spot = (e) => { const r = box.current.getBoundingClientRect(), k = W / r.width; return [Math.round((e.clientX - r.left) * k), Math.round((e.clientY - r.top) * k)]; };
  const down = (e) => { if (live.current || (e.pointerType === 'mouse' && e.button)) return; e.preventDefault(); try { box.current.setPointerCapture(e.pointerId); } catch {} live.current = { id: e.pointerId, line: [spot(e)] }; };
  const move = (e) => {
    const l = live.current;
    if (!l || l.id !== e.pointerId) return;
    for (const p of (e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]).map(spot)) { const q = l.line[l.line.length - 1]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) >= 3) l.line.push(p); }
    path.current?.setAttribute('d', strokes([...lines, l.line]));
  };
  const lift = (e) => { const l = live.current; if (!l || l.id !== e.pointerId) return; live.current = null; onChange([...lines, l.line]); };
  return html`<div class="pad" ref=${box} role="application" aria-label="簽名的地方" onPointerDown=${down} onPointerMove=${move} onPointerUp=${lift} onPointerCancel=${lift}>
    <svg viewBox=${`0 0 ${W} ${size}`} preserveAspectRatio="none" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path ref=${path} d=${strokes(lines)} /></svg>${!lines.length && html`<span>請在這裡簽名</span>`}</div>`;
}

// 整個畫面都給客人看：上面是要確認的內容，下面簽名
export function SignView({ title, rows, words, who, onDone, onClose }) {
  const box = useRef(), [lines, setLines] = useState([]), sign = useMemo(() => pack(lines), [lines]);
  useEffect(() => { const d = box.current; d.showModal(); return () => d.open && d.close(); }, []);
  return html`<dialog ref=${box} class="signer" aria-label=${title} onCancel=${(e) => { e.preventDefault(); onClose(); }}>
    <header><h2>${title}</h2><button type="button" class="x" aria-label="關閉" onClick=${onClose}>✕</button></header>
    <div class="read"><dl>${rows.map(([k, v]) => html`<dt>${k}</dt><dd>${v}</dd>`)}</dl><div class="words">${words.split('\n').filter((x) => x.trim()).map((x, i) => html`<p key=${i}>${x}</p>`)}</div></div>
    <div class="ends"><p>${who ? `${who} 簽名` : '簽名'}</p><${Pad} lines=${lines} onChange=${setLines} /><div class="acts"><button type="button" class="btn line" disabled=${!lines.length} onClick=${() => setLines([])}>清掉重簽</button><button type="button" class="btn" disabled=${!sign} onClick=${() => onDone(sign)}>簽好了</button></div></div></dialog>`;
}

// ═════════ 維修單上的那一塊 ═════════

const MARK = { ok: '正常', bad: '有問題', '': '沒測' }, NEXT = { ok: 'bad', bad: '', '': 'ok' };

function CheckDialog({ t, onClose, onSign }) {
  const k = t.check, issues = t.issues || [];
  const [f, setF] = useState(() => ({
    on: k ? k.on : issues.includes('不開機') ? false : null,
    marks: Object.fromEntries(TESTS.map((x) => [x, k ? (k.ok?.includes(x) ? 'ok' : k.bad?.includes(x) ? 'bad' : '') : issues.some((i) => GUESS[i]?.includes(x)) ? 'bad' : ''])),
    look: k?.look || issues.map((i) => SEEN[i]).filter(Boolean), left: k?.left || [], note: k?.note || '',
  })), [err, setErr] = useState('');
  const change = (patch) => { setErr(''); setF((o) => ({ ...o, ...patch })); };
  const pick = (m) => TESTS.filter((x) => f.marks[x] === m), dead = f.on === false;
  const looks = (list) => change({ look: list.length > 1 && list.includes(FINE) ? (list[list.length - 1] === FINE ? [FINE] : list.filter((x) => x !== FINE)) : list });
  const done = (sign) => {
    if (f.on === null) return setErr('先選開不開得了機');
    if (!S.tickets.some((x) => x.id === t.id && !x.check?.sign)) { onClose(); return toast('別台剛剛簽好了，不能再改', { bad: true }); }
    const check = { t: nowT(), by: myName(), on: f.on, ok: dead ? [] : pick('ok'), bad: dead ? [] : pick('bad'), skip: dead ? [...TESTS] : pick(''), look: f.look, left: f.left, note: f.note.trim(), sign: '', ...(k?.was && { was: k.was }) };
    save([up('tickets', t.id, { check })], sign ? '' : '檢查存好了');
    onClose();
    if (sign) onSign({ ...t, check });
  };
  return html`<${Modal} wide title="收件檢查" onClose=${onClose} end=${html`<div class="endcol">${err && html`<p class="alert" role="alert">${err}</p>`}<div class="acts"><button class="btn line" onClick=${() => done(false)}>存起來</button><button class="btn" onClick=${() => done(true)}>存好，給客人簽名</button></div></div>`}>
    <h3 class="askh">開得了機嗎？</h3><${Chips} options=${[true, false]} names=${(v) => (v ? '開得了' : '開不了')} value=${f.on} onPick=${(on) => on !== '' && change({ on })} />
    ${dead ? html`<p class="fine">功能就先不用測，單子上會寫「開不了機，功能都沒測」。</p>` : html`<h3 class="askh">功能<button type="button" class="btn small line" onClick=${() => change({ marks: Object.fromEntries(TESTS.map((x) => [x, f.marks[x] === 'bad' ? 'bad' : 'ok'])) })}>其他都正常</button></h3>
      <div class="tiles">${TESTS.map((x) => html`<button type="button" key=${x} data-mark=${f.marks[x] || 'none'} onClick=${() => change({ marks: { ...f.marks, [x]: NEXT[f.marks[x]] } })}><span>${x}</span><b>${MARK[f.marks[x]]}</b></button>`)}</div><p class="fine">點一下換一種：正常、有問題、沒測。</p>`}
    <h3 class="askh">外觀</h3><${Chips} multi options=${LOOK} value=${f.look} onPick=${looks} />
    <h3 class="askh">客人留在店裡的東西</h3><${Chips} multi options=${LEFT} value=${f.left} onPick=${(left) => change({ left })} />
    <label><h3 class="askh">補充</h3><textarea class="paste" style="min-height:76px" maxlength="300" placeholder="例：左上角有舊裂痕，卡托不見了" value=${f.note} onInput=${(e) => change({ note: e.target.value })}></textarea></label></${Modal}>`;
}

export const signRows = (t) => [
  ['手機', [device(t), t.color].filter(Boolean).join('，')], ['故障', [(t.issues || []).join('、'), t.desc].filter(Boolean).join('。') || '沒寫'],
  ...checkRows(t.check), t.price != null && ['報價', money(t.price)], t.deposit > 0 && ['已收訂金', money(t.deposit)],
].filter(Boolean);

// 收件檢查、照片、簽名。prints：列印的按鈕（從 tickets.js 帶進來）
// start：上面的提示按了幾次，按了就打開檢查
export function CheckSec({ t, prints, start }) {
  const [dlg, setDlg] = useState(''), [signing, setSigning] = useState(null);
  useEffect(() => { if (start) setDlg('check'); }, [start]);
  const k = t.check, open = OPEN.includes(t.status), who = customerOf(t).name, locked = !!k?.sign;
  const signed = (sign) => {
    const x = signing, id = backend.newId(), words = agreeText(), cur = S.tickets.find((y) => y.id === t.id);
    setSigning(null);
    if (!cur || cur.check?.sign) return toast('別台剛剛簽好了', { bad: true });
    // 簽的當下看到什麼，就整份存起來，之後誰都不能改
    save([put('signs', id, { kind: 'in', ticketId: t.id, no: t.no, title: device(t), rows: signRows(x).map(([a, b]) => ({ k: a, v: b })), words, name: who, ...sign, t: nowT(), by: myName(), at: now() }), up('tickets', t.id, { check: { ...x.check, sign: id, signT: nowT() } })], '簽好了');
  };
  const redo = async () => { if (await ask({ still: () => S.tickets.find((x) => x.id === t.id)?.check?.sign === k.sign, title: '重做收件檢查？', body: '客人簽過名了。重做的話，原本簽的那份會留著，但要請客人再簽一次。', ok: '重做' })) { save([up('tickets', t.id, { check: { ...k, sign: '', was: signsOf(t) }, log: logged('edit', '重做收件檢查，原本簽的拿掉') })]); setDlg('check'); } };
  if (!open && !k && !t.shots?.length) return null;
  return html`<div class="sec"><h3>收件檢查${open && k && !locked && html`<button class="btn small line" onClick=${() => setDlg('check')}>修改</button>`}</h3>
    ${k ? html`<dl class="facts">${checkRows(k).map(([a, b]) => html`<dt class=${a === '有問題' || a === '開機' ? 'alert' : ''}>${a}</dt><dd>${b}</dd>`)}</dl><p class="fine">${showTime(k.t)} ${k.by}檢查，${locked ? `客人${showDate(k.signT) === showDate(k.t) ? '' : ` ${showDate(k.signT)}`} ${showTime(k.signT).split(' ')[1]} 簽過名` : '客人還沒簽名'}${locked && open && can('void') ? html`　<button class="plain" style="padding:0" onClick=${redo}>重做</button>` : ''}</p>`
      : open && html`<p class="fine">收件時先看一遍外觀和功能，拍照、請客人簽名，之後才不會說是店裡弄壞的。</p>`}
    <${Shots} t=${t} />
    ${open && html`<div class="acts" style="padding-bottom:12px">${checkFirst(t) ? '' : html`${!k ? html`<button class="btn small" onClick=${() => setDlg('check')}>做檢查</button>` : !locked && html`<button class="btn small" onClick=${() => setSigning(t)}>請客人簽名</button>`}<${PhotoButton} t=${t} />`}${prints}</div>`}
    ${t.shots?.length > 0 && html`<p class="fine">照片在取件 ${keepDays()} 天後會自動刪掉。</p>`}
    ${dlg === 'check' && html`<${CheckDialog} t=${t} onClose=${() => setDlg('')} onSign=${setSigning} />`}
    ${signing && html`<${SignView} title="請確認後簽名" rows=${signRows(signing)} words=${agreeText()} who=${who} onDone=${signed} onClose=${() => setSigning(null)} />`}</div>`;
}

// 這張單簽過的每一份，重做以前的也算（刪個資、還原的時候要用）
export const signsOf = (t) => [t.check?.sign, ...(t.check?.was || [])].filter(Boolean);

// 剛開好的單，趁客人還在先檢查。檢查本身在下面那一塊（CheckSec），那邊就不用再放一次按鈕
export const checkFirst = (t) => t.status === 'check' && !t.check && daysAgo(t.createdAt) === 0;
export const CheckFirst = ({ t, onStart }) => html`<div class="note"><p>趁客人還在，先一起看過手機，拍照、簽名：</p><div class="acts"><button class="btn small" onClick=${onStart}>做收件檢查</button><${PhotoButton} t=${t} /></div></div>`;
