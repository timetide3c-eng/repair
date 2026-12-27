// customers.js：客戶與紀錄
import { Auto, BackBar, Head, Missing, Modal, NO_LOGIN, OPEN, Pane, Row, S, STATUS, Slip, ask, backend, brand, can, cleanPhone, copy, cx, device, dropPhone, findByPhone, finder, freshBuyer, go, html, money, norm, okPhone, replace, save, showDate, showPhone, tail, toast, up, useEffect, useMemo, useState, warrantyText } from './core.js?v=27';
import { signsOf } from './check.js?v=27';
import { saleName } from './sales.js?v=27';
import { phoneName } from './phones.js?v=27';
import { codeOf, joined, linkOf, markSet, resetOps } from './cards.js?v=27';
import { dropSell } from './seller.js?v=27';

// ═════════ 客戶與維修紀錄 ═════════

export function historyOf(id) {
  const list = S.all.tickets.filter((t) => t.customerId === id).map((t) => ({ at: t.createdAt, t }));
  for (const h of S.all.phones) if (h.customerId === id && h.status === 'sold') list.push({ at: h.soldAt, h });
  for (const s of S.all.sales) if (s.customerId === id && !s.voided) list.push({ at: s.createdAt, s });
  return list.sort((a, b) => b.at - a.at);
}

// 沒來過的客人在商城自己設的密碼，客戶裡沒有他。他忘記了，或電話被別人先拿去設，清掉就能再設
const clearMall = async (phone) => { if (await ask({ title: '重設商城的密碼？', body: `${showPhone(phone)} 在商城設的密碼會清掉，請他到商城再設一次。先確認電話真的是他的。`, ok: '重設' })) save(freshBuyer(phone), '清掉了，請他到商城再設一次'); };

export function Customers({ id }) {
  const [kw, setKw] = useState('');
  const [max, setMax] = useState(80);
  const all = S.customers || [];
  const past = useMemo(() => {
    const m = new Map();
    const add = (cid, at, what, kind) => { if (!cid) return; const o = m.get(cid) || { n: 0, buy: 0, last: 0, what: '' }; o[kind]++; if (at > o.last) { o.last = at; o.what = what; } m.set(cid, o); };
    for (const t of S.all.tickets || []) add(t.customerId, t.createdAt, device(t), 'n');
    for (const h of S.all.phones) if (h.status === 'sold') add(h.customerId, h.soldAt, `買 ${phoneName(h)}`, 'buy');
    for (const x of S.all.sales) if (!x.voided) add(x.customerId, x.createdAt, `買 ${saleName(x)}`, 'buy');
    return m;
  }, [S.all.tickets, S.all.phones, S.all.sales]);
  const k = norm(kw), num = /^\d+$/.test(k), hit = finder(kw);
  const rows = all.filter((c) => !k || (num ? c.phone.includes(k) : hit?.(c.name, c.line, c.note, c.phone)))
    .sort((a, b) => (num ? b.phone.endsWith(k) - a.phone.endsWith(k) : 0) || (past.get(b.id)?.last || b.createdAt) - (past.get(a.id)?.last || a.createdAt));
  const current = all.find((c) => c.id === id);
  return html`<section class="list">
    <${Head} title="客戶" kw=${kw} setKw=${setKw} hint="末三碼、電話、姓名、LINE" action=${html`<span class="muted">共 <b class="n">${all.length}</b> 位</span>`} />
    <div class="slips" style="margin-top:12px">${rows.slice(0, max).map((c) => { const o = past.get(c.id); return html`<${Slip} key=${c.id} href=${'#/c/' + c.id} on=${c.id === id} tint="blue" stub=${tail(c.phone) || '沒留'} zh=${!c.phone} title=${c.name || '沒留姓名'}>
      <span class="l2">${o ? [o.n && `修過 ${o.n} 次`, o.buy && `買過 ${o.buy} 次`].filter(Boolean).join('，') : '還沒有紀錄'}</span>${o && html`<span class="l2">最近 ${showDate(o.last)}，${o.what}</span>`}</${Slip}>`; })}</div>
    ${rows.length > max && html`<button class="btn line more" onClick=${() => setMax(max + 100)}>再看 ${Math.min(100, rows.length - max)} 位</button>`}
    ${rows.length === 0 && html`<div class="empty"><p>${k ? '找不到這位客人。' : '開維修單或賣手機時，客人會自動存到這裡，不用另外建檔。'}</p>${okPhone(cleanPhone(kw)) && S.shop.mall != null && html`<button class="btn line" onClick=${() => clearMall(cleanPhone(kw))}>重設他在商城的密碼</button>`}</div>`}
  </section>
  <${Pane} id=${id} empty="點左邊的客人看維修紀錄">${current ? html`<${Customer} key=${id} c=${current} />` : html`<${Missing} what="這位客人" to="客戶" />`}</${Pane}>`;
}

// 這位客人的每一筆紀錄，連刪掉的也算（刪掉的 60 天內還救得回來，救回來不能又看到他的名字）
const ownOps = (id, patch) => ['tickets', 'sales', 'phones'].flatMap((col) => (S.whole[col] || S[col]).filter((x) => x.customerId === id).map((x) => up(col, x.id, patch(col, x))));
const inTurn = (ops, text) => { for (let i = 0; i < ops.length; i += 300) save(ops.slice(i, i + 300), i ? '' : text); };

// 客人要求刪除個資：他的單留著，名字、電話、收件照片和簽名拿掉
export const GONE = '已刪除的客人';
export const forgotten = (col, x) => (col === 'tickets' ? { customerId: '', name: GONE, phone: '', contact: '', passcode: '', ...(x.shots?.length && { shots: [] }), ...(signsOf(x).length && { check: { ...x.check, sign: '', was: [] } }) } : { customerId: '' });

// 同一個人有兩份資料：把這一位的紀錄全部搬到另一位名下
function Merge({ c, onClose }) {
  const [kw, setKw] = useState(''), past = historyOf(c.id), k = norm(kw), hit = finder(kw);
  const rows = S.customers.filter((x) => x.id !== c.id && (k ? (/^\d+$/.test(k) ? x.phone.includes(k) : hit(x.name, x.line, x.note)) : c.phone ? x.phone === c.phone : c.name && x.name === c.name)).slice(0, 30);
  const into = async (to) => {
    const who = (x) => `${x.name || '沒留姓名'} ${showPhone(x.phone)}`.trim();
    if (!(await ask({ title: `合併到 ${who(to)}？`, body: `${who(c)} 的 ${past.length} 筆紀錄會搬過去，這一份資料會拿掉。合併後分不回來。`, ok: '合併', red: true }))) return;
    const ops = ownOps(c.id, () => ({ customerId: to.id }));
    const more = [c.note, c.phone && to.phone && c.phone !== to.phone && `另一支電話 ${showPhone(c.phone)}`, c.name && to.name && c.name !== to.name && `另一個名字 ${c.name}`, c.line && to.line && c.line !== to.line && `另一個 LINE ${c.line}`].filter(Boolean);
    const both = [...ops, up('customers', to.id, { name: to.name || c.name, phone: to.phone || c.phone, line: to.line || c.line || '', note: [to.note, ...more].filter(Boolean).join('\n').slice(0, 500), cardSig: '', ...((!to.phone || to.phone === c.phone) && { code: to.code || c.code || '', codeAt: to.codeAt || c.codeAt || null, set: !!(to.set || c.set) }) }), up('customers', c.id, { deleted: true, into: to.id, name: '', phone: '', line: '', note: '', ...NO_LOGIN }), ...(to.phone && to.phone !== c.phone ? dropPhone(c.phone, c.id) : [])];
    onClose();
    inTurn(both, '已合併');
    replace('c/' + to.id);
  };
  return html`<${Modal} title="跟哪一位是同一個人？" onClose=${onClose}><div class="stick find" style="margin:0"><input type="search" placeholder="末三碼、電話、姓名" aria-label="找客人" value=${kw} onInput=${(e) => setKw(e.target.value)} /></div>
    ${rows.map((x) => html`<button class="pick" key=${x.id} onClick=${() => into(x)}><span><strong>${x.name || '沒留姓名'}</strong><small>${showPhone(x.phone) || '沒留電話'}</small></span><span class="n"><small>${historyOf(x.id).length} 筆</small></span></button>`)}
    ${!rows.length && html`<div class="empty"><p>${k ? '找不到這位客人。' : '輸入電話或姓名，找另一位。'}</p></div>`}</${Modal}>`;
}

// 客人自己查紀錄：帳號是電話，第一次用查詢碼設密碼
function Login({ c }) {
  const [seen, setSeen] = useState(undefined);
  useEffect(() => { let on = true; joined(c).then((t) => { if (on) { setSeen(t); if (t) markSet(c); } }, () => on && setSeen(null)); return () => { on = false; }; }, [c.phone, c.code, c.codeAt]);
  const set = seen || c.set, none = !set && !c.code;
  const reset = async () => { if (none || await ask({ title: '重設這位客人的密碼？', body: '他原本的密碼就不能用了，已經登入的手機也會登出。會產生一組新的查詢碼，請他用新的再設一次密碼。', ok: '重設' })) { setSeen(null); save(resetOps(c), none ? '查詢碼好了' : '已重設，把新的查詢碼給客人'); } };
  const text = () => `${c.name ? `${c.name}您好，` : '您好，'}您在${brand()}的維修進度、花費和保固，在這裡看。${codeOf(c) ? '第一次打開，設一個密碼就可以' : '用您的電話和密碼登入'}：\n${linkOf(c)}`;
  return html`<${Row} group label="查紀錄" hint=${set ? '帳號是他的電話。忘記密碼就按重設。' : '客人第一次登入，用這組號碼設密碼，設好就作廢。'}><p class="static">${set ? `設好密碼了${seen ? `，${showDate(seen)} 登入過` : ''}` : c.code ? html`查詢碼 <b class="n">${c.code}</b>` : '還沒有查詢碼'}</p>
    <div class="acts" style="padding:0 8px 8px"><button class="btn small line" onClick=${() => copy(text(), '文字已複製，貼到 LINE 就可以')}>複製給客人的訊息</button><button class="btn small line" onClick=${reset}>${none ? '產生查詢碼' : '重設密碼'}</button></div></${Row}>`;
}

export function Customer({ c }) {
  const past = historyOf(c.id), [dlg, setDlg] = useState(false);
  const edit = (patch) => save([up('customers', c.id, patch)], '已儲存');
  const spent = past.reduce((a, x) => a + (x.t ? (OPEN.includes(x.t.status) ? 0 : x.t.price || 0) : x.s ? x.s.total : x.h.soldPrice || 0), 0);
  // 他送進來、還沒處理的（剛填的維修單、商城預訂、回收同意書），還有幫他留的手機，上面也有他的姓名電話
  const his = (x) => !!c.phone && x?.phone === c.phone, inbox = () => ['intakes', 'orders', 'sells'].flatMap((t) => (S.all[t] || []).filter(his).map((x) => [t, x.id]));
  const remove = async () => {
    const left = inbox().length;
    if (!(await ask({ title: `刪除 ${c.name || '這位客人'} 的資料？`, body: `${past.length ? `這位客人有 ${past.length} 筆紀錄。維修單會留著，但姓名電話會一起從維修單上清掉。` : '姓名和電話會刪掉，找不回來。'}${left ? `他剛送來、還沒處理的 ${left} 件（維修單、預訂、同意書）也會一起刪掉。` : ''}他賣過手機給店裡的話，那份賣家資料照同意書留 5 年，不在這裡刪。${can('cost') ? '' : '他剛填、還沒收的回收同意書你看不到，請老闆刪。'}`, ok: '刪除客戶資料', red: true }))) return;
    // 客人要求刪除個資時，維修單上的姓名電話也要一起清掉
    // 收件的照片和簽名也是他的個資，一起刪
    const ops = ownOps(c.id, forgotten);
    const files = (S.whole.tickets || S.tickets).filter((t) => t.customerId === c.id).flatMap((t) => [...(t.shots || []).map((x) => ({ op: 'delete', path: ['shots', x.id] })), ...signsOf(t).map((x) => ({ op: 'delete', path: ['signs', x] }))]);
    files.push(...inbox().flatMap(([t, id]) => (t === 'sells' ? dropSell(id) : [{ op: 'delete', path: [t, id] }])), ...(S.whole.phones || S.phones).filter((h) => his(h.hold)).map((h) => up('phones', h.id, { hold: null, ...(h.status === 'hold' && { status: 'stock' }) })));
    // 登入過的手機，裡面也有他的電話
    const drop = dropPhone(c.phone, c.id), seen = drop.some((x) => x.op === 'delete') ? await backend.visitors(c.phone).catch(() => []) : [];
    inTurn([up('customers', c.id, { deleted: true, purged: true, name: '', phone: '', line: '', note: '', ...NO_LOGIN }), ...drop, ...seen.flatMap((id) => ['guests', 'asks'].map((t) => ({ op: 'delete', path: [t, id] }))), ...ops, ...files], '客戶資料已刪除');
    go('c');
  };
  const twin = c.phone && S.customers.find((x) => x.id !== c.id && x.phone === c.phone);
  return html`<${BackBar} to="客戶" />
    ${twin && html`<div class="alert">這支電話有兩份資料，另一份是「${twin.name || '沒留姓名'}」。<button class="plain" onClick=${() => setDlg(true)}>合併成一份</button></div>`}
    <div class="sheet">
      <div class="top" data-tint="blue"><div class="top-row"><span class=${cx('big', !c.phone && 'zh')}>${tail(c.phone) || '沒留電話'}</span><div class="who"><h2>${c.name || '沒留姓名'}</h2><p>${c.phone && html`<a class="n" href=${'tel:' + c.phone}>${showPhone(c.phone)}</a>`}</p></div></div></div>
      <div class="sec"><div class="acts" style="padding-bottom:12px"><a class="btn" href=${'#/t/new?c=' + c.id}>幫他開維修單</a><a class="btn line" href=${'#/k/new?c=' + c.id}>賣配件</a>${c.phone && html`<a class="btn line" href=${'tel:' + c.phone}>打電話</a>`}</div>
        <${Row} label="姓名"><${Auto} value=${c.name} maxlength="30" onSave=${(name) => edit({ name })} /></${Row}>
        <${Row} label="電話"><${Auto} class="n" type="tel" inputmode="numeric" clean=${cleanPhone} value=${c.phone} maxlength="16" onSave=${(phone) => { const same = findByPhone(phone), wrong = phone && !okPhone(phone); if (wrong || (same && same.id !== c.id)) { toast(wrong ? '電話好像不對，沒有存' : `這支電話已經是「${same.name || '另一位客人'}」的了`, { bad: true }); return false; } save([...dropPhone(c.phone, c.id), up('customers', c.id, { phone, ...NO_LOGIN })], '已儲存'); }} /></${Row}>
        <${Row} label="LINE"><${Auto} value=${c.line} maxlength="40" placeholder="選填" onSave=${(line) => edit({ line })} /></${Row}>
        <${Row} label="備註"><${Auto} area value=${c.note} maxlength="500" placeholder="例：習慣用 LINE 聯絡" onSave=${(note) => edit({ note })} /></${Row}>
        ${okPhone(c.phone) && html`<${Login} c=${c} />`}</div>
    </div>
    <h2 class="group">維修與購買紀錄<span class="n">${past.length}</span></h2>
    ${spent > 0 && html`<p class="sum" style="margin-top:0">累計消費 <b>${money(spent)}</b></p>`}
    <div class="slips">${past.map(({ t, h, s }) => s ? html`<${Slip} key=${s.id} href=${'#/k/' + s.id} tint="green" stub=${showDate(s.createdAt)} zh sub="買配件" title=${saleName(s)} right=${money(s.total)} />` : t ? html`<${Slip} key=${t.id} href=${'#/t/' + t.id} tint=${STATUS[t.status]?.tint} stub=${showDate(t.createdAt)} zh sub=${STATUS[t.status]?.name} title=${device(t)} right=${t.price ? money(t.price) : ''}>
        <span class="l2 wrap2">${(t.issues || []).join('、') || t.desc}</span>${warrantyText(t) && html`<span class="l2">${warrantyText(t)}</span>`}</${Slip}>`
      : html`<${Slip} key=${h.id} href=${'#/h/' + h.id} tint="grey" stub=${showDate(h.soldAt)} zh sub="買手機" title=${phoneName(h)} right=${money(h.soldPrice)}><span class="l2">${[h.color, h.kind].filter(Boolean).join('，')}</span>${warrantyText(h) && html`<span class="l2">${warrantyText(h)}</span>`}</${Slip}>`)}</div>
    ${past.length === 0 && html`<div class="empty"><p>還沒有維修或購買紀錄。</p></div>`}
    ${can('void') && html`<div class="foot"><button class="plain" onClick=${() => setDlg(true)}>跟另一位合併</button><button class="plain red" onClick=${remove}>刪除客戶資料</button></div>`}
    ${dlg && html`<${Merge} c=${c} onClose=${() => setDlg(false)} />`}`;
}

