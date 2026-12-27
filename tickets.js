// tickets.js：維修單清單、開單、內頁
import { ALL, Auto, BRANDS, BackBar, Chips, FLOW, GUESS, Head, ISSUES, Loading, MODELS, Missing, Modal, ModelInput, NumberDialog, OPEN, PAY_NAMES, Pane, PayBy, Row, S, STATUS, Slip, WARRANTY, Who, amt, ask, backend, can, canStock, cleanPhone, copy, customerOf, customerOps, cx, daysAgo, daysLeft, device, digits, dueOf, elsewhere, extraOf, findByPhone, finder, go, gone, gotOf, html, imeiLooksWrong, inStore, inc, isCash, keyOf, lessPart, logged, money, moveOp, multi, myName, nextNo, norm, now, nowT, okPhone, partMove, partsCost, partsOf, payName, paysOf, push, put, replace, returnPartOps, sameStore, save, single, searchTickets, shopAt, showDate, showPhone, showTime, storeAt, storeName, tagOf, tail, takePartOps, toNum, toast, up, useEffect, useMemo, useRef, useState, waited, warrantyEnd, warrantyText, ymd, isCare, isFree, reach, splitContact } from './core.js?v=28';
import { cashOp, counted, everyMoney } from './money.js?v=28';
import { ScanButton, tagsIn } from './camera.js?v=28';
import { TicketPrints } from './paper.js?v=28';
import { CheckFirst, CheckSec, checkFirst } from './check.js?v=28';
import { NgDialog } from './ng.js?v=28';
import { checkSet, codeOf, isSet, linkOf } from './cards.js?v=28';
import { CareHint, ClaimDialog, OldParts, PaidDialog, backToCare, careEnd, claimsOf, rootOf, untilOps } from './care.js?v=28';
import { SendTicket, mayMove } from './stores.js?v=28';

// ═════════ 維修單 ═════════

export function TicketSlip({ t, on }) {
  const c = customerOf(t), st = STATUS[t.status] || STATUS.check;
  const when = t.status === 'ready' ? t.readyAt : OPEN.includes(t.status) ? t.createdAt : t.closedAt;
  const long = t.status === 'ready' && daysAgo(when) >= 7, left = OPEN.includes(t.status) ? -1 : daysLeft(warrantyEnd(t));
  const about = [tagOf(t) || (!inStore(t) && storeName(t.store)), t.redo && (isCare(t) ? '出保固' : '不算保固，要收費'), t.owe > 0 && html`<span class="alert">還欠 ${money(t.owe)}</span>`, long && html`<span class="alert">修好 ${daysAgo(when)} 天還沒來拿</span>`, t.status === 'ready' && t.told && `${showTime(t.told.t)} 通知過`, t.status === 'wait' && t.note, left >= 0 && warrantyEnd(t) && `保固中，剩 ${left} 天`].filter(Boolean);
  return html`<${Slip} href=${'#/t/' + t.id} on=${on} tint=${st.tint} stub=${tail(c.phone) || '沒留'} zh=${!c.phone} sub=${OPEN.includes(t.status) ? waited(when) : showDate(when)}
    title=${device(t)} right=${!t.price ? '' : t.status === 'ready' ? html`<small>尾款</small>${money(dueOf(t))}` : money(t.price)}>
    <span class="l2 wrap2">${(t.issues || []).join('、') || t.desc || '還沒寫故障狀況'}</span>
    <span class="l2">${c.name || '沒留姓名'}${about.map((x) => html`，${x}`)}</span></${Slip}>`;
}

export function Tickets({ id, q }) {
  const [tab, setTab] = useState('open');
  const [kw, setKw] = useState('');
  const [max, setMax] = useState(60);
  const all = S.tickets || [];
  const count = useMemo(() => { const c = {}; for (const t of all) c[t.status] = (c[t.status] || 0) + 1; return c; }, [all]);
  const found = kw.trim() ? searchTickets(kw) : null;
  const rows = found || all.filter((t) => (tab === 'open' ? OPEN.includes(t.status) : tab === 'done' ? !OPEN.includes(t.status) : t.status === tab))
    .sort((a, b) => (tab === 'done' ? (b.closedAt || 0) - (a.closedAt || 0) : (a.status === 'ready' ? (a.readyAt || 0) - (b.readyAt || 0) : a.createdAt - b.createdAt)));
  const slip = (t) => html`<${TicketSlip} key=${t.id} t=${t} on=${t.id === id} />`;
  const far = multi() && found && S.store !== ALL ? searchTickets(kw, S.all.tickets.filter((t) => !inStore(t))).slice(0, 20) : []; // 客人拿到別家店的單來問
  const openCount = OPEN.reduce((n, k) => n + (count[k] || 0), 0);
  const current = all.find((t) => t.id === id), board = S.ui === 'board' && tab === 'open' && !found; // 看板這一款：客人剛填的單也是一欄
  const match = found && finder(kw), end = digits(kw), only = /^[\d\s-]+$/.test(kw.trim());
  const fresh = S.intakes.filter((i) => !found || (only ? String(i.phone).includes(end) || splitContact(i.desc).contact.endsWith(end) || (end.length > 3 && String(i.imei || '').includes(end)) : match?.(i.name, i.phone, i.brand, i.model, i.issues, i.desc, i.imei))).map((i) => html`<${Slip} key=${i.id} href=${'#/t/new?i=' + encodeURIComponent(i.id)} on=${id === 'new' && q.get('i') === i.id} tint="amber" stub=${tail(i.phone)} sub=${clock(i.createdAt)} title=${device(i)}>
      <span class="l2 wrap2">${i.issues || splitContact(i.desc).desc}</span><span class="l2">${i.name}</span></${Slip}>`);

  return html`<section class="list">
    <${Head} title="維修單" kw=${kw} setKw=${setKw} hint="末三碼、姓名、型號、IMEI" scan=${html`<${FindScan} onText=${setKw} />`} tab=${tab} setTab=${(k) => { setTab(k); setMax(60); }}
      action=${html`<a class="btn" href="#/t/new">開新單</a>`}
      tabs=${[['open', '進行中', openCount], ...OPEN.map((k) => [k, STATUS[k].name, count[k] || 0]), ['done', '已結案']]} />
    ${fresh.length > 0 && (found || !board) && html`<div class="fresh"><h2>客人剛填的單，點開確認後收件</h2><div class="slips">${fresh}</div></div>`}
    ${found && html`<p class="sum">找到 ${found.length} 張，包含已結案的</p>`}
    ${!found && tab === 'open' ? (rows.length > 0 || board) && html`<div class="board">${board && fresh.length > 0 && html`<div class="col" data-tint="amber"><h2 class="group">客人剛填<span class="n">${fresh.length}</span></h2><div class="slips">${fresh}</div></div>`}${OPEN.map((k) => { const g = rows.filter((t) => t.status === k); return (g.length > 0 || board) && html`<div class="col" key=${k} data-tint=${STATUS[k].tint}><h2 class="group">${STATUS[k].name}<span class="n">${g.length}</span></h2><div class="slips">${g.map(slip)}</div></div>`; })}</div>`
      : html`<div class="slips" style="margin-top:12px">${rows.slice(0, max).map(slip)}</div>`}
    ${(found || tab !== 'open') && rows.length > max && html`<button class="btn line more" onClick=${() => setMax(max + 100)}>再看 ${Math.min(100, rows.length - max)} 張</button>`}
    ${far.length > 0 && html`<h2 class="group">別家店的<span class="n">${far.length}</span></h2><div class="slips">${far.map(slip)}</div>`}
    ${rows.length === 0 && !far.length && !board && !(tab === 'open' && !found && S.intakes.length) && html`<div class="empty"><p>${found ? (fresh.length ? '已經收件的單裡沒有。' : '找不到符合的維修單。試試客人的末三碼或型號。') : tab === 'done' ? '還沒有結案的維修單。' : '目前沒有要處理的維修單。'}</p>${!found && tab === 'open' && html`<a class="btn" href="#/t/new">${S.tickets.length ? '開新單' : '開第一張維修單'}</a>`}</div>`}
  </section>
  <${Pane} id=${id} empty="點左邊的維修單看內容">
    ${id === 'new' && q.get('i') && !S.all.intakes ? html`<${Loading} />` : id === 'new' ? html`<${NewTicket} key=${'new' + q.toString()} intakeId=${q.get('i')} customerId=${q.get('c')} likeId=${q.get('like')} why=${q.get('why')} />` : current ? html`<${Ticket} key=${id} t=${current} />` : html`<${Missing} what="這張維修單" to="維修單" />`}
  </${Pane}>`;
}
export const clock = (t) => { const m = Math.floor((nowT() - t) / 6e4); return m < 1 ? '剛剛' : m < 60 ? `${m} 分鐘前` : m < 1440 ? `${Math.floor(m / 60)} 小時前` : showDate(t); };

// 開單開到一半去接電話、不小心按到返回，回來可以接著填（登出或關掉分頁就清掉，螢幕密碼不留）
const DRAFT = keyOf('shiji-draft');
const draft = {
  get: () => { try { return JSON.parse(sessionStorage.getItem(DRAFT)); } catch { return null; } },
  set: (f) => { try { sessionStorage.setItem(DRAFT, JSON.stringify({ ...f, passcode: '' })); } catch {} },
  clear: () => { try { sessionStorage.removeItem(DRAFT); } catch {} },
};

// 同一張客人填的單，兩台同時收也只會有一張。倒回備份時拿掉過的，要換一個編號才存得進去
export function idFor(intake) {
  const again = (S.whole.tickets || []).filter((t) => t.deleted && t.gone?.back && (t.id === 'i' + intake.id || t.id.startsWith(`i${intake.id}-`))).length;
  return `i${intake.id}${again ? `-${again + 1}` : ''}`;
}
// likeId：同一支手機再修一次，手機資料照舊單帶進來。why：原單還有保固，但是這次不算（摔到、泡水…）
export function NewTicket({ intakeId, customerId, likeId, why }) {
  const intake = useRef(S.intakes.find((i) => i.id === intakeId)).current, plainNew = !intakeId && !customerId && !likeId;
  const old = useRef((S.all.tickets || S.tickets).find((t) => t.id === likeId)).current, box = useRef();
  const start = (kept) => {
    const base = { customerId: '', phone: '', name: '', line: '', contact: '', brand: 'iPhone', model: '', color: '', imei: '', issues: [], desc: '', passcode: '', price: '', deposit: '', depositBy: 'cash', note: '' };
    if (intake) {
      const phone = cleanPhone(intake.phone), old = findByPhone(phone);
      const known = String(intake.issues || '').split('、').filter(Boolean).slice(0, 14), { contact, desc } = splitContact(intake.desc);
      Object.assign(base, { phone, name: old?.name || intake.name, line: intake.line || old?.line || '', customerId: old?.id || '', chosen: !!intake.brand, brand: intake.brand || '其他', model: intake.model || '', issues: known, contact, desc, imei: intake.imei || '', passcode: intake.passcode || '' });
    } else if (customerId && S.byCustomer.has(customerId)) {
      const c = S.byCustomer.get(customerId);
      Object.assign(base, { customerId, phone: c.phone, name: c.name, line: c.line || '' });
    } else if (old) {
      const c = customerOf(old);
      Object.assign(base, { customerId: S.byCustomer.has(old.customerId) ? old.customerId : '', phone: c.phone || '', name: c.name || '', line: c.line || '', chosen: true, brand: old.brand, model: old.model, color: old.color || '', imei: old.imei || '', ...(why && { note: `${why}，不算原單 ${old.no} 的保固` }) });
    } else if (kept) Object.assign(base, kept, { kept: true });
    return base;
  };
  const [f, setF] = useState(() => start(plainNew && draft.get()));
  const [err, setErr] = useState('');
  useEffect(() => { if (plainNew && matchMedia('(min-width: 900px) and (hover: hover)').matches) box.current?.querySelector('input')?.focus(); }, []); // 電腦上開新單，直接就能打電話號碼
  const change = (patch) => { setErr(''); setF((o) => { const next = { ...o, ...patch }; if (plainNew) draft.set(next); return next; }); };
  if (intakeId && !intake) return html`<${Missing} what="這張客人填的單" to="維修單" />`;

  const submit = () => {
    if (!f.name.trim() && !f.phone) return setErr('至少要有姓名或電話，之後才找得到人');
    if (f.phone && !okPhone(f.phone)) return setErr('電話好像不對，看一下有沒有少打');
    if (f.contact && !okPhone(f.contact)) return setErr('聯絡電話好像不對，看一下有沒有少打');
    if (!f.model.trim() && !f.issues.length && !f.desc.trim()) return setErr('至少寫一下型號或故障狀況');
    if (intake && !S.intakes.some((i) => i.id === intake.id)) return setErr('這張已經在別台收件了，回清單就看得到');
    const id = intake ? idFor(intake) : backend.newId();
    const who = customerOps({ ...f, name: f.name.trim(), line: f.line.trim() });
    const price = toNum(f.price), deposit = toNum(f.deposit);
    const ops = [...who.ops, put('tickets', id, {
      no: nextNo(), status: 'check', customerId: who.id, name: f.name.trim(), phone: f.phone, ...(f.contact && f.contact !== f.phone && { contact: f.contact }),
      brand: f.brand || '其他', model: f.model.trim(), color: f.color.trim(), imei: f.imei.trim(), issues: f.issues, desc: f.desc.trim(),
      passcode: f.passcode.trim(), note: f.note.trim(), parts: [], price, deposit, depositAt: deposit ? nowT() : null, depositBy: f.depositBy || 'cash', extraCost: null,
      warrantyDays: S.shop.warranty ?? 180, from: intake ? 'web' : 'shop', log: [{ s: 'check', t: nowT(), by: myName() }], createdAt: now(),
    })];
    if (intake) ops.push({ op: 'delete', path: ['intakes', intake.id] });
    if (plainNew) draft.clear();
    save(ops, intake ? '收件了，維修單已建立' : '維修單已建立');
    codeOf(S.byCustomer.get(who.id)); // 先備好查詢碼，等一下印單子、傳訊息就有
    replace('t/' + id);
  };
  const drop = async () => {
    if (!(await ask({ title: '刪掉這張客人填的單？', body: '刪掉就找不回來了，通常是重複送出或亂填的才刪。', ok: '刪掉', red: true }))) return;
    save([{ op: 'delete', path: ['intakes', intake.id] }], '已刪掉');
    go('t');
  };

  return html`<${BackBar} to="維修單" />
    ${f.kept && html`<p class="fine kept">接著上次沒開完的單。<button class="plain" onClick=${() => { draft.clear(); setF(start()); }}>清空重填</button></p>`}
    <div class="sheet"><div class="top" data-tint=${intake ? 'amber' : 'blue'}><div class="top-row"><h2>${intake ? `${intake.name} 填的維修單` : '開新維修單'}</h2>${f.phone.length >= 9 && html`<span class="big">${tail(f.phone)}</span>`}</div>${intake && html`<p>${clock(intake.createdAt)}送出，確認內容後按收件</p>`}${why && old && html`<p>${why}，不算原單 ${old.no} 的保固，報價另外填</p>`}</div>
      <div class="sec"><h3>客人</h3><div class="rows" ref=${box}><${Who} f=${f} change=${change} /><${Row} label="聯絡電話" hint=${f.contact && !okPhone(f.contact) ? '還沒打完' : ''}><input class="n" type="tel" inputmode="numeric" autocomplete="off" placeholder="送修時打得通的，選填" value=${showPhone(f.contact || '')} onInput=${(e) => change({ contact: cleanPhone(e.target.value) })} /></${Row}></div>${!why && html`<${CareHint} f=${f} intake=${intake} />`}${intake && f.customerId && intake.name !== f.name && html`<p class="fine">客人這次填的名字是「${intake.name}」</p>`}</div>
      <div class="sec"><h3>手機</h3>
        <${Row} group label="品牌"><${Chips} options=${BRANDS} value=${f.brand} onPick=${(brand) => change({ brand, chosen: true })} /></${Row}>
        <${Row} label="型號"><${ModelInput} brand=${f.brand} maxlength="40" placeholder=${f.brand === 'iPhone' ? '例：iPhone 13 Pro' : '例：Galaxy S24'} value=${f.model} onInput=${(e) => { const model = e.target.value, hit = !f.chosen && GUESS.find(([, re]) => re.test(model))?.[0]; change({ model, ...(hit && { brand: hit }) }); }} /></${Row}>
        <${Row} label="顏色"><input placeholder="選填" maxlength="20" value=${f.color} onInput=${(e) => change({ color: e.target.value })} /></${Row}>
        <${Row} group label="IMEI" bad=${true} hint=${imeiLooksWrong(f.imei) ? '檢查碼對不起來，可能打錯一碼' : ''}><span class="withbtn"><input class="n" aria-label="IMEI" inputmode="numeric" maxlength="24" autocomplete="off" placeholder="撥 *#06# 可以查" value=${f.imei} onInput=${(e) => change({ imei: e.target.value })} /><${ScanButton} onCode=${(imei) => change({ imei })} /></span></${Row}>
        <${Row} label="螢幕密碼" hint=${f.passcode ? '取件結案時會自動清掉' : ''}><input class="n" autocomplete="off" placeholder="要測試才需要" maxlength="30" value=${f.passcode} onInput=${(e) => change({ passcode: e.target.value })} /></${Row}>
      </div>
      <div class="sec"><h3>故障狀況</h3><${Chips} multi options=${ISSUES} value=${f.issues} onPick=${(issues) => change({ issues })} />
        <${Row} label="說明"><textarea placeholder="例：摔到右上角，觸控會自己跳" maxlength="500" value=${f.desc} onInput=${(e) => change({ desc: e.target.value })}></textarea></${Row}></div>
      <div class="sec"><h3>金額</h3>
        <${Row} label="報價"><input class="n" inputmode="numeric" placeholder="還沒報可以空著" value=${f.price} onInput=${(e) => change({ price: amt(e.target.value) })} /></${Row}>
        <${Row} group label="訂金"><input class="n" aria-label="訂金" inputmode="numeric" placeholder="沒收就空著" value=${f.deposit} onInput=${(e) => change({ deposit: amt(e.target.value) })} />${toNum(f.deposit) > 0 && html`<${PayBy} value=${f.depositBy} onPick=${(depositBy) => change({ depositBy })} />`}</${Row}>
      </div>
    </div>
    ${intake && html`<div class="foot"><button class="plain red" onClick=${drop}>不收，刪掉這張</button></div>`}
    <div class="submit">${err && html`<p class="alert" role="alert" style="padding:6px 4px">${err}</p>`}<button class="btn full" onClick=${submit}>${intake ? '收件，建立維修單' : '建立維修單'}</button></div>`;
}

// 掃手機上貼的標籤，直接開那一筆。二手機標籤上是 IMEI 條碼：在庫的手機、還沒結案的單找得到就直接開，找不到才拿來搜尋
export function FindScan({ kind, onText }) {
  const found = (x) => {
    if (/^[thp]\//.test(x)) return go(x);
    if (x.startsWith('q/')) { const phone = x.slice(2), c = kind && findByPhone(phone); return !kind ? onText(phone) : c ? go('c/' + c.id) : toast('找不到這支電話的客人', { bad: true }); } // 客人拿維修單、收據來
    const same = (v) => digits(v.imei || '') === x, t = (S.tickets || []).find((v) => same(v) && OPEN.includes(v.status)), h = (S.phones || []).find((v) => same(v) && v.status !== 'sold');
    const at = [t && `t/${t.id}`, h && `h/${h.id}`], hit = (kind === 'h' ? at.reverse() : at).find(Boolean);
    if (hit) go(hit); else onText(x);
  };
  return html`<${ScanButton} title="掃標籤或 IMEI" hint="把標籤上的 QR 碼，或 IMEI 條碼，放進框裡" read=${tagsIn} onCode=${found} />`;
}

// 訊息最後面附上店家資訊，客人才知道幾點、去哪裡拿
const sign = (t) => { const s = shopAt(t); return [s.name, s.hours, s.addr, s.tel].filter(Boolean).join('\n'); };
const phonesIn = (text, not) => [...new Set((String(text || '').match(/09\d{2}[-\s]?\d{3}[-\s]?\d{3}/g) || []).map(digits))].filter((p) => p !== not);

// 通知客人：打電話、簡訊、LINE、複製。按過就記下來，別人才知道有沒有通知過
function Tell({ t, words, lead, track, call = true }) {
  const c = customerOf(t), away = reach(t), to = away || c.phone, others = phonesIn(t.desc, c.phone).filter((p) => p !== away);
  // 傳到聯絡電話的不放「我的紀錄」：收的可能是家人、朋友，那個連結是客人自己的
  const text = encodeURIComponent(words), body = away ? encodeURIComponent(words.replace(/\n看進度和保固：\S+/, '')) : text;
  const mark = (how) => () => track && save([up('tickets', t.id, { told: { t: nowT(), by: myName(), how } })]);
  return html`<div class="note"><p>${lead}</p>${(away || c.line || (call && c.note)) && html`<p class="fine2">${[away && `聯絡電話 ${showPhone(away)}`, c.line && `LINE：${c.line}`, call && c.note].filter(Boolean).join('，')}</p>`}<div class="acts">
    ${call && to && html`<a class="btn small" href=${'tel:' + to} onClick=${mark('打電話')}>${away ? '打聯絡電話' : '打電話'}</a>`}${call && away && c.phone && html`<a class="btn small line" href=${'tel:' + c.phone} onClick=${mark('打電話')}>打本人的號碼</a>`}${call && others.map((p) => html`<a class="btn small line" key=${p} href=${'tel:' + p} onClick=${mark('打電話')}>打 ${showPhone(p)}</a>`)}
    <a class=${cx('btn small', call && 'line')} href=${'https://line.me/R/share?text=' + text} target="_blank" rel="noopener" onClick=${mark('LINE')}>用 LINE 傳</a>
    ${to && html`<a class="btn small line" href=${`sms:${to}${/iPhone|iPad|Mac/.test(navigator.userAgent) ? '&' : '?'}body=${body}`} onClick=${mark('簡訊')}>傳簡訊</a>`}
    <button class="btn small line" onClick=${() => { copy(words, '文字已複製，貼上就可以'); mark('複製文字')(); }}>複製文字</button></div>
    ${track && t.told && html`<p class="fine2">${showTime(t.told.t)} ${t.told.by}通知過（${t.told.how}）</p>`}</div>`;
}

export function Ticket({ t }) {
  const [dlg, setDlg] = useState('');
  const [allIssues, setAllIssues] = useState(false), [quote, setQuote] = useState(false), [look, setLook] = useState(0);
  const held = (t.deposit || 0) + paysOf(t).reduce((a, p) => a + (p.kind === 'deposit' ? p.amount : 0), 0); // 訂金現在還有多少
  const c = customerOf(t), st = STATUS[t.status] || STATUS.check, open = OPEN.includes(t.status), due = dueOf(t), fixed = !can('void');
  useEffect(() => { checkSet(c); }, [c.phone, c.code]);
  // 按確定的那一刻，單子還是剛剛那個樣子嗎（別台可能剛結案、剛收錢、剛刪掉）
  const cur = () => S.tickets.find((x) => x.id === t.id), still = () => { const x = cur(); return !!x && x.status === t.status && x.closedAt === t.closedAt && gotOf(x) === gotOf(t); };
  const edit = (patch, note) => save([up('tickets', t.id, { ...patch, ...(note && { log: logged('edit', note) }), ...('deposit' in patch && !t.deposit ? { depositAt: nowT() } : {}), ...('extraCost' in patch && !t.extraCost ? { extraAt: nowT() } : {}) })], '已儲存');
  const cost = partsCost(t) + extraOf(t), mayCost = can('cost'), used = partsOf(t);
  const until = warrantyEnd(t), inside = !open && until && daysLeft(until) >= 0, redone = claimsOf(t), got = open ? 0 : (t.paid ?? due) + gotOf(t);
  const cared = isCare(t), free = isFree(t), live = claimsOf(rootOf(t)).find((x) => x.id !== t.id && OPEN.includes(x.status)); // 出保固：這張是保固單、不收錢；live：這張正在出保固

  const move = async (to) => {
    if (to === t.status) return;
    if (t.closedAt) {
      const again = to === 'closed'; // 未修退回的單直接按「已取件」：先回到可取件，收過的留著，再結案收差額
      if (again) to = 'ready';
      if (!(await ask({ still, title: '重開這張單？', body: `${showDate(t.closedAt)} 已經結案${got ? `，收了 ${money(got)}。錢會留在帳上，再結案時只收差額` : ''}。${inside ? '客人是回來修保固的話，不要重開，按「出保固」。' : ''}${again ? '會先回到「可取件」，再按「收款結案」。' : ''}`, ok: '重開' }))) return;
      return save([moveOp(t, to, { note: got ? `重開，收過的 ${money(got)} 留在帳上` : '重開' })], `改成「${STATUS[to].name}」`);
    }
    if (to === 'closed' && t.price != null && due < 0) {
      const r = await ask({ still, title: '收的比報價多', body: `要退客人 ${money(-due)}，報價維持 ${money(t.price)}。`, ok: '退款並結案', check: '從錢櫃拿現金退' });
      if (r) save([moveOp(t, 'closed', { paid: due, payBy: r.tick ? 'cash' : 'bank', note: `退客人 ${money(-due)}` })], '已結案');
      return;
    }
    if (to === 'closed' && free) {
      if (await ask({ still, title: '交給客人，結案？', body: `出保固，不收錢。${until ? `${warrantyText(t)}，照原單的，不重算。` : ''}`, ok: '結案' })) save([moveOp(t, 'closed', { paid: 0, payBy: 'cash' })], '已結案');
      return;
    }
    if (to === 'closed') return setDlg('close');
    save([moveOp(t, to)], `改成「${STATUS[to].name}」`);
  };
  const remove = async () => {
    // 已經交班數過的現金、在別家店收的，退給客人的話是從現在的錢櫃拿
    // had：那幾班交過了，當時真的有收到，刪了也要留一行。net：現在手上還有客人多少現金，都退過了就不用問
    const lines = everyMoney().filter((e) => e.href === '#/t/' + t.id && e.in && !e.bank), had = lines.filter((e) => e.store !== (t.store || '') || counted(e.at)), sum = (list) => list.reduce((a, e) => a + e.in, 0), cash = sum(had), net = sum(lines);
    const r = await ask({ still, title: `刪除 ${device(t)} 這張維修單？`, body: `客戶紀錄和報表裡也會一起消失${got || gotOf(t) ? `，收過的 ${money(got || gotOf(t))} 會從帳上拿掉` : ''}。${mayCost && extraOf(t) ? `外購料和其他付的 ${money(extraOf(t))} 也會拿掉，真的有付的話，到報表記一筆雜支，日期選付錢那天（${showDate(t.extraAt || t.closedAt || t.createdAt)}）。` : !mayCost && S.all.cash.some((x) => x.id === `tickets_${t.id}` || x.id.startsWith(`tickets_${t.id}_`)) ? '這張付過外購料或其他的錢，也會從帳上拿掉，先問過老闆再刪。' : ''}`, ok: '刪除', red: true, check: used.length ? '用掉的料件加回庫存' : '', also: had.length && net > 0 ? `現金有退給客人，從現在的錢櫃扣 ${money(net)}` : '' });
    if (!r) return;
    const back = Math.max(0, net > 0 ? cash : cash - net), paid = (net > 0 ? had.length && r.also : had.length || back) ? [cashOp('take', back, `退客人：${t.no} ${device(t)}`.slice(0, 60), had.map((e) => ({ t: e.at, v: e.in, s: e.store })))] : [], ops = [...(used.length && r.tick ? returnPartOps(t, used) : []), ...paid];
    save([...ops, up('tickets', t.id, { deleted: true, passcode: '', gone: { ...gone(), ...(paid.length && { cash: paid[0].path[1] }), ...(used.length && r.tick && { parts: used.map((p) => ({ id: p.id, name: p.name, qty: p.qty })) }) } })], '已刪除'); // cash、parts：救回來的時候一起還原
    go('t');
  };
  // 之前就收的訂金，改數字是改錯字；今天又收的要另外記一筆，不然錢會算在以前那天
  const setDeposit = (n) => {
    const old = held, more = (n || 0) - old, day = t.depositAt || t.createdAt, fix = (t.deposit || 0) + more; // fix：之前打錯的話，原本那筆要改成多少
    if (!t.deposit && !old) return edit({ deposit: n }, n ? `收訂金 ${money(n)}` : '');
    if (!more) return;
    if (fix >= 0 && ymd(day) === ymd() && !counted(day) && storeAt(t, day) === (t.store || '') && !paysOf(t).some((p) => p.kind === 'deposit')) return edit({ deposit: fix || null }, `訂金 ${money(old)} 改成 ${money(n)}`);
    ask({ still, title: `訂金 ${money(old)} 改成 ${money(n)}？`, body: `${showDate(day)} 收過 ${money(t.deposit)}。` + (more > 0 ? `多的 ${money(more)} 如果是今天又收的，要另外記一筆，才會算在今天的錢櫃。` : `少的 ${money(-more)} 如果是今天退給客人的，要另外記一筆，才會從今天的錢櫃扣。`), ok: more > 0 ? '今天又收的' : '今天退的', ...(fix >= 0 && { alt: '之前打錯了' }), pay: more > 0 ? 'in' : 'out' })
      .then((r) => { if (r?.alt) edit({ deposit: fix || null }, `訂金 ${money(old)} 改成 ${money(n)}`); else if (r) save([addPay('deposit', more, r.by, `${more > 0 ? '加收訂金' : '退訂金'} ${money(Math.abs(more))}（${payName(r.by)}）`)], more > 0 ? `已加收 ${money(more)}，算在今天` : `已記下退 ${money(-more)}`); });
    return false;
  };
  const setExtra = (n) => {
    const old = t.extraCost || 0, more = (n || 0) - old, day = t.extraAt || t.closedAt || t.createdAt;
    if (!old || more <= 0 || (ymd(day) === ymd() && !counted(day) && storeAt(t, day) === (t.store || ''))) return edit({ extraCost: n });
    ask({ title: `${money(old)} 是 ${showDate(day)} 付的`, body: `多的 ${money(more)} 如果是今天又付的，要另外記一筆，才會從今天的錢櫃扣。`, ok: '今天又付的', alt: '之前打錯了', pay: 'out' }).then((r) => { if (r?.alt) edit({ extraCost: n }); else if (r) save([up('tickets', t.id, { extraMore: push({ amount: more, by: r.by, t: nowT() }) })], `已記下 ${money(more)}，算在今天`); });
    return false;
  };
  const setPrice = (n) => edit({ price: n }, t.price == null ? `報價 ${money(n)}` : `報價 ${money(t.price)} 改成 ${n == null ? '空白' : money(n)}`);
  const addPay = (kind, amount, by, note) => up('tickets', t.id, { pays: push({ kind, amount, by, t: nowT(), who: myName() }), log: logged('edit', note) });
  const dropPay = async (p) => { if (await ask({ still, title: '拿掉這一筆？', body: `${showTime(p.t)} 的 ${money(p.amount)} 會從帳上拿掉，打錯的才用。`, ok: '拿掉', red: true })) edit({ pays: push({ kind: p.kind, amount: -p.amount, by: p.by, t: p.t, who: myName(), off: true }), ...(p.kind === 'refund' && { price: (t.price || 0) - p.amount }), ...(!open && p.amount > 0 && { owe: (t.owe || 0) + p.amount }) }, `拿掉 ${showDate(p.t)} 收的 ${money(p.amount)}`); };
  const dropExtra = async (x) => { if (await ask({ title: '拿掉這一筆？', body: `${showDate(x.t)} 付的 ${money(x.amount)} 會從帳上拿掉，打錯的才用。`, ok: '拿掉', red: true })) edit({ extraMore: t.extraMore.filter((y) => y !== x) }); };
  const name = c.name ? `${c.name}您好，` : '您好，', mend = (t.issues || []).filter((x) => x !== '其他').join('、');
  const see = linkOf(c), record = see ? `\n看進度和保固：${see}` : '';
  const say = c.phone ? `手機末三碼 ${tail(c.phone)}` : `單號 ${t.no}`; // 沒留電話的，報單號
  const words = `${name}您的 ${device(t)} 修好了，可以來取件。\n到店報${say} 就可以${due > 0 ? `，尾款 ${money(due)}` : ''}。${free ? '這次是保固維修，不收費。' : ''}${record}\n${sign(t)}`;
  const off = t.redo?.off, reason = !off ? '' : off === '別的地方壞了' ? '這次壞的地方跟上次修的不一樣，不在保固範圍。' : `檢查後是${off}造成的，不在保固範圍。`;
  const quoted = `${name}您的 ${device(t)} 檢測好了，${reason}要處理${mend || '的地方已經找到'}，總共 ${money(t.price)}。要修的話回我們一聲就可以。${record}\n${sign(t)}`;
  const place = shopAt(t), proof = [`【維修證明】${place.name}`, `單號 ${t.no}`, `${device(t)}${mend ? `，${mend}` : ''}`, free ? '保固維修，不收費' : `收費 ${money(got)}`, until ? `保固到 ${ymd(until)}，回來報${say}` : '', S.shop.terms, place.hours, place.addr, place.tel, see && `您的紀錄：${see}`, S.shop.review && `滿意的話，幫我們留個評論：${S.shop.review}`].filter(Boolean).join('\n');

  return html`<${BackBar} to="維修單">${t.no}</${BackBar}>
    <div class="sheet">
      <div class="top" data-tint=${st.tint}><div class="top-row"><span class=${cx('big', !c.phone && 'zh')}>${tail(c.phone) || '沒留電話'}</span>
        <div class="who"><h2>${device(t)}</h2><p>${c.name || '沒留姓名'}</p>${c.phone && html`<p><a class="n" href=${'tel:' + c.phone}>${showPhone(c.phone)}</a></p>`}${reach(t) && html`<p>聯絡 <a class="n" href=${'tel:' + reach(t)}>${showPhone(reach(t))}</a></p>`}${codeOf(c) ? html`<p>查詢碼 <b class="n">${codeOf(c)}</b></p>` : isSet(c) && html`<p>查紀錄的密碼設好了</p>`}</div></div>
        ${!open && t.status === 'closed' && html`<p class="life">${warrantyText(t) || '這張沒有保固'}</p>`}${t.redo && html`<p class="life">${cared ? '出保固' : `不算保固（${off}），要收費`}，原單 <a href=${'#/t/' + t.redo.id}>${t.redo.no}</a>${open && cared && until ? `，${warrantyText(t)}` : ''}</p>`}</div>
      <div class="flow" role="group" aria-label="維修進度">${FLOW.map((k) => html`<button key=${k} aria-pressed=${t.status === k ? 'true' : 'false'} onClick=${() => move(k)}>${STATUS[k].name}</button>`)}</div>
      ${open && html`<div class="paybar"><button class=${cx('btn full', ['check', 'wait'].includes(t.status) && 'line')} onClick=${() => move('closed')}>${free ? '交給客人，結案' : `收款結案${t.price != null && due > 0 ? ` ${money(due)}` : ''}`}</button></div>`}
      ${t.status === 'closed' && (live || inside) && html`<div class="paybar">${live ? html`<a class="btn full line" href=${'#/t/' + live.id}>正在出保固，看 ${live.no}</a>` : html`<button class="btn full line" onClick=${() => setDlg('claim')}>出保固</button>`}</div>`}
      ${t.status === 'returned' && html`<div class="note warn"><p style="margin:0">這張記成「未修退回」。要重新處理的話，點上面任一個進度就會重開。</p></div><div class="acts after"><${TicketPrints} t=${t} /></div>`}
      ${checkFirst(t) && html`<${CheckFirst} t=${t} onStart=${() => setLook(look + 1)} />`}
      ${t.status === 'ready' && html`<${Tell} t=${t} words=${words} lead="修好了，通知客人來拿：" track />`}
      ${t.owe > 0 && html`<div class="note warn"><p>客人還欠 <b class="n">${money(t.owe)}</b></p><div class="acts"><button class="btn small" onClick=${() => setDlg('owe')}>收這筆</button></div></div>`}
      ${t.status === 'closed' && html`<${Tell} t=${t} words=${proof} lead="傳維修證明給客人，之後保固就看這個：" call=${false} />
        <div class="acts after">${!live && !inside && html`<a class="btn small line" href=${`#/t/new?like=${t.id}`}>同一支再修一次</a><button class="btn small line" onClick=${() => setDlg('claim')}>出保固</button>`}${can('void') && got > 0 && html`<button class="btn small line" onClick=${() => setDlg('refund')}>退錢給客人</button>`}<${TicketPrints} t=${t} /></div>`}
      ${redone.length > 0 && html`<p class="fine" style="padding:10px 16px 0">出過保固：${redone.map((x, i) => html`${i ? '、' : ''}<a href=${'#/t/' + x.id}>${x.no}</a>（${STATUS[x.status]?.name}）`)}</p>`}

      <div class="sec"><h3>故障狀況<button class="btn small line" onClick=${() => setAllIssues(!allIssues)}>${allIssues ? '收起' : '修改'}</button></h3>
        ${allIssues ? html`<${Chips} multi options=${[...new Set([...ISSUES, ...(t.issues || [])])]} value=${t.issues} onPick=${(issues) => edit({ issues })} />` : html`<p class="what">${mend || (t.issues || []).join('、') || '還沒選'}</p>`}
        ${(open || t.contact) && html`<${Row} label="聯絡電話"><${Auto} class="n" type="tel" inputmode="numeric" clean=${cleanPhone} value=${t.contact} maxlength="16" placeholder="送修時打得通的，選填" onSave=${(contact) => { if (contact && !okPhone(contact)) { toast('電話好像不對，沒有存', { bad: true }); return false; } edit({ contact }); }} /></${Row}>`}
        <${Row} label="說明"><${Auto} area value=${t.desc} maxlength="500" placeholder="客人怎麼說" onSave=${(desc) => edit({ desc })} /></${Row}>
        <${Row} label="店內備註"><${Auto} area value=${t.note} maxlength="1000" placeholder="例：螢幕已訂，週四到" onSave=${(note) => edit({ note })} /></${Row}>
        ${open && html`<${Row} label="螢幕密碼" hint=${t.passcode ? '取件結案時會自動清掉' : ''}><${Auto} class="n" value=${t.passcode} maxlength="30" placeholder="要測試才需要" onSave=${(passcode) => edit({ passcode })} /></${Row}>`}</div>

      <${CheckSec} t=${t} start=${look} prints=${html`<${TicketPrints} t=${t} />`} />

      <div class="sec"><h3>用掉的料件<button class="btn small line" onClick=${() => setDlg('part')}>用料</button></h3>
        ${open && cared && html`<${OldParts} t=${t} />`}
        ${used.length === 0 ? !(open && cared) && html`<p class="fine">點「用料」選料件，庫存會自動扣。</p>` : html`<div style="padding-bottom:10px">${used.map((p) => html`<div class="used" key=${p.id}><div><p>${p.name}</p>${mayCost && html`<p class="n">${money(p.cost)}</p>`}</div><span class="n">×${p.qty}</span><span class="acts tight"><button class="btn small line" aria-label=${`把 ${p.name} 退回庫存`} onClick=${single(() => { const own = S.byPart.get(p.id); save(returnPartOps(t, [p]), `已退回${own && !sameStore(own, t) ? `${storeName(own.store)}的` : ''}庫存：${p.name}`); })}>退回</button>${canStock() && html`<button class="btn small line" aria-label=${`${p.name} 標成 NG`} onClick=${() => setDlg(p)}>NG</button>`}</span></div>`)}</div>`}</div>

      <div class="sec"><h3>金額${open && t.price > 0 && ['check', 'wait'].includes(t.status) && html`<button class="btn small line" onClick=${() => setQuote(!quote)}>${quote ? '收起' : '傳報價'}</button>`}</h3>
        ${open && quote && t.price > 0 && html`<${Tell} t=${t} words=${quoted} lead="把報價傳給客人：" call=${false} />`}
        ${open && free ? html`<${Row} group label="報價"><p class="static">保固內，不收錢 <button class="plain" onClick=${() => setDlg('paid')}>不算保固</button></p></${Row}>` : open ? html`${t.redo?.off && html`<${Row} group label="保固"><p class="static">${off}，不算 <button class="plain" onClick=${() => backToCare(t)}>改回出保固</button></p></${Row}>`}<${Row} label="報價"><${Auto} number value=${t.price} placeholder="還沒報價" onSave=${setPrice} /></${Row}>
        <${Row} group label="訂金" hint=${held !== (t.deposit || 0) ? '後來加收、退掉的都算進去了' : ''}><${Auto} number aria-label="訂金" value=${t.deposit || held ? held : t.deposit} placeholder="沒收" onSave=${setDeposit} />${t.deposit > 0 && html`<${PayBy} value=${t.depositBy} onPick=${(by) => edit({ depositBy: by }, `訂金的收法改成${payName(by)}`)} /><button class="plain" onClick=${() => setDlg('pay')}>再收一筆</button>`}</${Row}>`
          : html`<${Row} group label="總共"><p class="static"><span class="n">${money(t.price)}</span>${can('void') && html` <button class="plain" onClick=${() => setDlg('amount')}>改金額</button>`}</p></${Row}>${t.deposit > 0 && html`<${Row} group label="訂金"><p class="static">${showDate(t.depositAt || t.createdAt)} ${payName(t.depositBy)} <span class="n">${money(t.deposit)}</span></p></${Row}>`}`}
        ${paysOf(t).map((p) => html`<${Row} group key=${p.t + p.by + p.amount} label=${{ deposit: p.amount < 0 ? '退訂金' : '加收', refund: '退款' }[p.kind] || (p.t === t.closedAt ? '另外收' : '補收')}><p class="static">${showDate(p.t)} ${payName(p.by)} <span class="n">${money(p.amount)}</span>${can('void') && html` <button class="plain" onClick=${() => dropPay(p)}>拿掉</button>`}</p></${Row}>`)}
        ${mayCost && html`<${Row} group label="其他成本"><${Auto} number aria-label="其他成本" value=${t.extraCost} placeholder="外購料、外送工錢" onSave=${setExtra} />${t.extraCost > 0 && html`<${PayBy} out value=${t.extraBy} onPick=${(extraBy) => edit({ extraBy })} />`}${(t.extraMore || []).map((x) => html`<p class="static" key=${x.t}>${showDate(x.t)} ${payName(x.by)} <span class="n">${money(x.amount)}</span> <button class="plain" onClick=${() => dropExtra(x)}>拿掉</button></p>`)}</${Row}>`}
        ${cared ? html`<${Row} label="保固"><select value=${t.warrantyDays ? String(t.warrantyDays) : 'old'} onChange=${(e) => { const warrantyDays = +e.target.value || 0, until = warrantyDays ? null : careEnd(t) || null; save([up('tickets', t.id, { until, warrantyDays }), ...untilOps(t, warrantyEnd({ ...t, until, warrantyDays }))], '已儲存'); }}><option value="old">照原單${careEnd(t) ? `，到 ${showDate(careEnd(t))}` : '，沒有保固'}</option>${WARRANTY.filter(Boolean).map((d) => html`<option key=${d} value=${String(d)}>重新算 ${d} 天</option>`)}</select></${Row}>` : !t.until && html`<${Row} label="保固"><select value=${String(t.warrantyDays ?? 0)} onChange=${(e) => { const warrantyDays = +e.target.value, end = warrantyEnd({ ...t, warrantyDays }); save([up('tickets', t.id, { warrantyDays }), ...untilOps(t, end)], '已儲存'); }}>${[...new Set([...WARRANTY, t.warrantyDays ?? 0])].sort((x, y) => x - y).map((d) => html`<option key=${d} value=${String(d)}>${d ? `${d} 天` : '不保固'}</option>`)}</select></${Row}>`}
        ${!open && !!(t.paid ?? due) && html`<${Row} group label=${gotOf(t) ? '結案收' : '怎麼收的'}>${gotOf(t) !== 0 && html`<p class="static n">${money(t.paid ?? due)}</p>`}${fixed && counted(t.closedAt) ? html`<p class="static">${payName(t.payBy)}</p>` : html`<${PayBy} value=${t.payBy} onPick=${(by) => edit({ payBy: by }, `收法從${payName(t.payBy)}改成${payName(by)}`)} />`}</${Row}>`}
        <div class="due"><span>${open ? '尾款' : '已收'}</span><span class="n">${money(open ? due : got)}</span></div>
        ${mayCost && html`<p class="fine">成本 <span class="n">${money(cost)}</span>，毛利 <span class="n">${money((t.price || 0) - cost)}</span></p>`}</div>

      <div class="sec"><h3>手機資料</h3>
        <${Row} label="型號"><${Auto} value=${t.model} maxlength="40" list=${MODELS[t.brand] ? 'models-' + t.brand : null} placeholder="型號" onSave=${(model) => edit({ model })} /></${Row}>
        <${Row} label="品牌"><select value=${t.brand} onChange=${(e) => edit({ brand: e.target.value })}>${[...new Set([t.brand, ...BRANDS])].filter(Boolean).map((b) => html`<option key=${b}>${b}</option>`)}</select></${Row}>
        <${Row} label="顏色"><${Auto} value=${t.color} maxlength="20" placeholder="選填" onSave=${(color) => edit({ color })} /></${Row}>
        <${Row} group label="IMEI" bad=${true} hint=${imeiLooksWrong(t.imei) ? '檢查碼對不起來，可能打錯一碼' : ''}><span class="withbtn"><${Auto} class="n" aria-label="IMEI" value=${t.imei} maxlength="24" inputmode="numeric" placeholder="撥 *#06# 可以查" onSave=${(imei) => edit({ imei })} /><${ScanButton} onCode=${(imei) => edit({ imei })} /></span></${Row}></div>

      <div class="sec"><h3>進度紀錄</h3><ul class="log">${[...(t.log || [])].sort((x, y) => y.t - x.t).map((l, i) => html`<li key=${i}><span class="n">${showTime(l.t)}</span><span>${[STATUS[l.s]?.name || (l.s === 'edit' ? '' : l.s), l.note].filter(Boolean).join('，')}<span class="muted">　${l.by}</span></span></li>`)}</ul></div>
    </div>
    <div class="foot">${open ? html`<button class="plain" onClick=${() => setDlg('return')}>沒修，退回給客人</button>` : html`<span></span>`}${t.customerId && S.byCustomer.has(t.customerId) && html`<a class="plain" href=${'#/c/' + t.customerId}>看這位客人的紀錄</a>`}<button class="plain" onClick=${() => setDlg('who')}>換客人</button>${mayMove() && open && html`<button class="plain" onClick=${() => setDlg('send')}>轉到別家店</button>`}${can('void') && html`<button class="plain red" onClick=${remove}>刪除</button>`}</div>
    ${dlg === 'claim' && html`<${ClaimDialog} old=${t} onClose=${() => setDlg('')} />`}${dlg === 'paid' && html`<${PaidDialog} t=${t} onClose=${() => setDlg('')} />`}
    ${dlg === 'part' && html`<${PartPicker} t=${t} onClose=${() => setDlg('')} />`}
    ${dlg?.id && html`<${NgDialog} p=${dlg} max=${dlg.qty} ticket=${t} onClose=${() => setDlg('')} />`}
    ${dlg === 'return' && html`<${GiveBack} t=${t} onClose=${() => setDlg('')} />`}
    ${dlg === 'close' && html`<${TakeMoney} t=${t} onClose=${() => setDlg('')} />`}
    ${dlg === 'pay' && html`<${PayDialog} title="再收一筆訂金" label="這次收多少" ok="記下來" onClose=${() => setDlg('')} onDone=${(n, by) => save([addPay('deposit', n, by, `加收訂金 ${money(n)}（${payName(by)}）`)], `已加收 ${money(n)}，算在今天`)} />`}
    ${dlg === 'send' && html`<${SendTicket} t=${t} onClose=${() => setDlg('')} />`}
    ${dlg === 'who' && html`<${ChangeWho} t=${t} onClose=${() => setDlg('')} />`}
    ${dlg === 'owe' && html`<${PayDialog} title="收欠的尾款" label=${`還欠 ${money(t.owe)}，這次收多少`} start=${t.owe} max=${t.owe} ok="收款" onClose=${() => setDlg('')} onDone=${(n, by) => { const left = (cur()?.owe || 0) - n; if (left < 0) return toast('別台剛剛收過了，看一下還欠多少', { bad: true }); save([up('tickets', t.id, { ...addPay('tail', n, by, `補收尾款 ${money(n)}（${payName(by)}）`).data, owe: left || null })], left ? `收了 ${money(n)}，還欠 ${money(left)}` : '尾款收齊了'); }} />`}
    ${dlg === 'refund' && html`<${PayDialog} title="退錢給客人" label="今天退多少" start="" max=${got} ok="記下退款" out hint="會算在今天，原本那天的帳不動" onClose=${() => setDlg('')} onDone=${(n, by) => save([up('tickets', t.id, { ...addPay('refund', -n, by, `退款 ${money(n)}（${payName(by)}），原本總共 ${money(t.price)}`).data, price: (t.price || 0) - n })], `已記下退款 ${money(n)}`)} />`}
    ${dlg === 'amount' && html`<${NumberDialog} title="改金額" label="這張總共收多少才對（含訂金）" start=${t.price ?? ''} ok="改成這個金額" onClose=${() => setDlg('')} extra=${() => html`<p style="padding-top:10px">打錯的才用這裡改，會改到 ${showDate(t.closedAt)} 的帳。今天退給客人的錢，請用「退錢給客人」。</p>`} onDone=${(n) => { setDlg(''); const had = gotOf(t) + (t.paid || 0); if (n !== t.price) edit({ price: n, mended: gone(), ...(t.owe > 0 && n >= had ? { owe: n - had || null } : { paid: n - gotOf(t), owe: null }) }, `總共 ${money(t.price)} 改成 ${money(n)}`); }} />`}`;
}

// 單子開到別人名下：換成對的客人（電話打錯也在這裡改）。紀錄不寫全名，客人要求刪除資料時才不會留在別張單上
const masked = (x) => [x.name && x.name.slice(0, 1) + '○○', x.phone && '末三碼 ' + x.phone.slice(-3)].filter(Boolean).join('，') || '沒留資料';
function ChangeWho({ t, onClose }) {
  const [f, setF] = useState({ customerId: '', phone: '', name: '', line: '' }), bad = (!f.phone && !f.name.trim()) || (f.phone && !okPhone(f.phone));
  const done = () => { const who = customerOps({ ...f, name: f.name.trim() }), old = customerOf(t); onClose(); save([...who.ops, up('tickets', t.id, { customerId: who.id, name: f.name.trim(), phone: f.phone, log: logged('edit', `客人從 ${masked(old)} 改成 ${masked(f)}`) })], '已換客人'); };
  return html`<${Modal} title="這張單是誰的？" onClose=${onClose} end=${html`<button class="btn full" disabled=${bad} onClick=${done}>換成這位</button>`}><div class="rows"><${Who} f=${f} change=${(p) => setF((o) => ({ ...o, ...p }))} line=${false} /></div><p class="fine">只有這張單會換過去，原本那位客人的資料不會動。</p></${Modal}>`;
}

// 收款結案。收的跟應收不一樣，一定要選差的那些怎麼算，不會自己改報價
function TakeMoney({ t, onClose }) {
  const due = dueOf(t), known = t.price != null;
  const [v, setV] = useState(known ? String(Math.max(0, due)) : ''), [by, setBy] = useState('cash'), [way, setWay] = useState(''), [other, setOther] = useState('bank');
  const n = toNum(v), off = known && n != null ? n - due : 0, less = off < 0, ways = !off ? [] : less ? ['rest', 'cut', 'owe'] : ['up'], ok = n != null && (!off || ways.includes(way));
  const label = { rest: `其餘 ${money(-off)} 另外收`, cut: `算便宜 ${money(-off)}`, owe: `先欠 ${money(-off)}`, up: `加價，總共 ${money((t.price || 0) + off)}` };
  const second = isCash(by) ? (other === 'cash' ? 'bank' : other) : other === by ? 'cash' : other;
  const done = () => {
    onClose();
    if (!OPEN.includes(S.tickets.find((x) => x.id === t.id)?.status)) return toast('這張已經在別台結案了', { bad: true });
    const at = nowT(), base = { at, paid: n, payBy: by };
    const more = !off ? (known ? {} : { price: n + gotOf(t) })
      : way === 'rest' ? { pays: push({ kind: 'tail', amount: -off, by: second, t: at, who: myName() }), note: `${payName(by)} ${money(n)}，${payName(second)} ${money(-off)}` }
        : way === 'owe' ? { owe: -off, note: `先收 ${money(n)}，還欠 ${money(-off)}` } : { price: n + gotOf(t), note: `報價 ${money(t.price)}，${less ? '算便宜成' : '加價成'} ${money(n + gotOf(t))}` };
    save([moveOp(t, 'closed', { ...base, ...more })], way === 'owe' ? `已結案，還欠 ${money(-off)}` : '已結案');
  };
  return html`<${Modal} title="收款結案" onClose=${onClose} end=${html`<button class="btn full" disabled=${!ok} onClick=${done}>${!ok && off ? '先選差的錢怎麼算' : '收款並結案'}</button>`}>
    <label><p style="margin-bottom:8px">${known ? `應收 ${money(due)}，這次收多少` : '這次收多少'}</p><input class="big-in" inputmode="numeric" autofocus value=${v} onInput=${(e) => { setV(amt(e.target.value)); setWay(''); }} onKeyDown=${(e) => e.key === 'Enter' && ok && done()} aria-label="這次收多少" /></label>
    ${n > 0 && html`<${PayBy} value=${by} onPick=${setBy} />`}
    ${off !== 0 && n != null && html`<div class=${cx('gapbox', !way && 'ask')}><p>${less ? `少 ${money(-off)}，怎麼算？` : `比應收多 ${money(off)}，確定嗎？`}</p><${Chips} options=${ways} value=${way} onPick=${setWay} names=${(k) => label[k]} />
      ${way === 'rest' && html`<${Chips} options=${Object.keys(PAY_NAMES).filter((k) => k !== by)} value=${second} onPick=${(k) => k && setOther(k)} names=${payName} />`}</div>`}
    <p style="padding-top:10px">${!known ? '這張還沒填報價，會用收到的金額當作維修費。' : `報價 ${money(t.price)}${gotOf(t) ? `，之前收過 ${money(gotOf(t))}` : ''}。`}${!t.until && t.warrantyDays ? `保固從今天起 ${t.warrantyDays} 天。` : ''}</p></${Modal}>`;
}

// 填金額、選怎麼收，記一筆
function PayDialog({ title, label, start, max, ok, out, hint, onDone, onClose }) {
  const [v, setV] = useState(String(start || '')), [by, setBy] = useState('cash'), n = toNum(v), bad = !n || (max && n > max);
  const done = () => { if (bad) return; onClose(); onDone(n, by); };
  return html`<${Modal} title=${title} onClose=${onClose} end=${html`<button class="btn full" disabled=${bad} onClick=${done}>${ok}</button>`}>
    <label><p style="margin-bottom:8px">${label}</p><input class="big-in" inputmode="numeric" autofocus value=${v} onInput=${(e) => setV(amt(e.target.value))} onKeyDown=${(e) => e.key === 'Enter' && done()} aria-label=${label} /></label>
    <${PayBy} out=${out} value=${by} onPick=${setBy} />${max && n > max ? html`<p class="alert" style="padding-top:10px">最多 ${money(max)}</p>` : hint && html`<p style="padding-top:10px">${hint}</p>`}</${Modal}>`;
}

// 沒修退回：可以收檢測費；訂金比檢測費多的部分就是要退給客人的
function GiveBack({ t, onClose }) {
  const [fee, setFee] = useState(''), [stock, setStock] = useState(true), [payBy, setPayBy] = useState('cash');
  const used = partsOf(t).length > 0, n = toNum(fee) || 0, due = n - gotOf(t);
  const done = () => { onClose(); if (!OPEN.includes(S.tickets.find((x) => x.id === t.id)?.status)) return toast('這張已經在別台結案了', { bad: true }); save([...(used && stock ? returnPartOps(t, partsOf(t)) : []), moveOp(t, 'returned', { was: { price: t.price ?? null, warrantyDays: t.warrantyDays ?? 0 }, warrantyDays: 0, price: n, paid: due, payBy })], '已結案，未修退回'); };
  return html`<${Modal} title="沒修，把手機退回給客人" onClose=${onClose} end=${html`<button class="btn full" onClick=${done}>${due > 0 ? `收 ${money(due)} 並結案` : due < 0 ? `退客人 ${money(-due)} 並結案` : '退回並結案'}</button>`}>
    <label><p style="margin-bottom:8px">要收檢測費嗎？不收就空著</p><input class="big-in" inputmode="numeric" autofocus placeholder="0" value=${fee} onInput=${(e) => setFee(amt(e.target.value))} /></label>${due !== 0 && html`<${PayBy} out=${due < 0} value=${payBy} onPick=${setPayBy} />`}
    ${gotOf(t) ? html`<p style="padding-top:10px">客人付過訂金 ${money(gotOf(t))}。</p>` : ''}
    ${used && html`<label class="tick"><input type="checkbox" checked=${stock} onChange=${(e) => setStock(e.target.checked)} /><span>用掉的料件加回庫存</span></label>`}</${Modal}>`;
}

export function PartPicker({ t, onClose }) {
  const [kw, setKw] = useState('');
  const m = norm(t.model);
  const score = (p) => {
    if (!m) return 0;
    const text = norm(p.name + '|' + p.fit), i = text.indexOf(m);
    if (i < 0) return 0;
    return /[a-z0-9]/.test(text[i + m.length] || '') ? 1 : 2; // iPhone 13 不要先跳出 iPhone 13 Pro 的料
  };
  // 觸控失靈要換的是螢幕，充不進電先看充電孔
  const need = { 觸控: '螢幕', 螢幕: '螢幕', 充不進電: '充電孔', 聽筒: '聲音', 喇叭: '聲音', 麥克風: '聲音', 不開機: '電池' };
  const fits = (p) => (t.issues || []).some((i) => i.includes(p.cat) || Object.keys(need).some((w) => i.includes(w) && need[w] === p.cat));
  const k = finder(kw), labor = (p) => (['配件', '耗材'].includes(p.cat) ? 0 : p.price || 0); // 配件的價錢是單賣的，不是維修報價
  const all = S.all.parts.filter((p) => sameStore(p, t)), rows = all.filter((p) => !k || k(p.name, p.fit, p.cat, p.place))
    .map((p) => [score(p), p]).sort((a, b) => b[0] - a[0] || fits(b[1]) - fits(a[1]) || (a[1].cat === '配件') - (b[1].cat === '配件') || (b[1].qty > 0) - (a[1].qty > 0) || a[1].name.localeCompare(b[1].name, 'zh-Hant')).map((x) => x[1]).slice(0, 60);
  const take = (p) => {
    onClose();
    const fill = t.price == null && labor(p), ops = takePartOps(t, p, 1);
    if (fill) Object.assign(ops[0].data, { price: fill, log: logged('edit', `報價帶入 ${money(fill)}`) });
    save(ops, `用了 1 個 ${p.name}，剩 ${p.qty - 1}${fill ? `，報價帶入 ${money(fill)}` : ''}`, () => { const cur = S.tickets.find((x) => x.id === t.id); const line = cur && partsOf(cur).find((x) => x.id === p.id); if (!line) return []; const less = lessPart(cur, line, 1); if (fill && cur.price === fill) less.data.price = null; return [less, up('parts', p.id, { qty: inc(1) }), partMove(p.id, { kind: 'back', delta: 1, ticketId: t.id, ticketNo: t.no })]; });
  };
  return html`<${Modal} title="用哪個料件" onClose=${onClose}>
    <div class="stick find" style="margin:0"><input type="search" placeholder="料件名稱、機型、位置" aria-label="搜尋料件" value=${kw} onInput=${(e) => setKw(e.target.value)} /></div>
    ${rows.map((p) => html`<button class="pick" key=${p.id} disabled=${p.qty <= 0} onClick=${() => take(p)}><span><strong>${p.name}</strong><small>${[p.cat, p.place && `放在 ${p.place}`, labor(p) && `報價 ${money(p.price)}`, p.qty <= 0 && elsewhere(p).map((x) => `${storeName(x.store)}有 ${x.qty} 個`).join('、')].filter(Boolean).join('，')}</small></span><span class="n">${p.qty > 0 ? p.qty : html`<small>沒庫存</small>`}</span></button>`)}
    ${rows.length === 0 && html`<div class="empty"><p>${all.length ? '找不到這個料件。' : '還沒有建料件庫存，先到「料件」新增。'}</p></div>`}
    <p class="fine" style="padding-top:12px">${can('cost') ? '臨時跟別人調的料，不用建庫存，直接把金額填在「其他成本」。' : '臨時跟別人調的料不用選，跟老闆說一聲，他會記成本。'}</p></${Modal}>`;
}

