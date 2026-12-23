// tickets.js：維修單清單、開單、內頁
import { Auto, BRANDS, BackBar, Chips, FLOW, Head, ISSUES, MODELS, Missing, Modal, ModelInput, NumberDialog, OPEN, Pane, PayBy, Row, S, SHOP_NAME, STATUS, Slip, WARRANTY, Who, ago, ask, backend, can, canStock, cleanPhone, customerOf, customerOps, cx, daysAgo, device, digits, dueOf, findByPhone, go, html, imeiLooksWrong, inc, money, moveOp, myName, nextNo, norm, now, okPhone, partMove, partsCost, put, replace, returnPartOps, save, searchTickets, showDate, showPhone, showTime, tail, takePartOps, toNum, toast, up, useMemo, useRef, useState, warrantyText } from './core.js?v=10';
import { ScanButton } from './camera.js?v=10';
import { NgDialog } from './ng.js?v=10';
import { linkOps, refuseOps, toConfirm } from './cards.js?v=10';

// ═════════ 維修單 ═════════

export function TicketSlip({ t, on }) {
  const c = customerOf(t), st = STATUS[t.status] || STATUS.check;
  const when = t.status === 'ready' ? t.readyAt : OPEN.includes(t.status) ? t.createdAt : t.closedAt;
  const waited = t.status === 'ready' && daysAgo(when) >= 7;
  return html`<${Slip} href=${'#/t/' + t.id} on=${on} tint=${st.tint} stub=${tail(c.phone) || '沒留'} zh=${!c.phone} sub=${OPEN.includes(t.status) ? ago(when) : showDate(when)}
    title=${device(t)} right=${!t.price ? '' : t.status === 'ready' ? html`<small>尾款</small>${money(dueOf(t))}` : money(t.price)}>
    <span class="l2 wrap2">${(t.issues || []).join('、') || t.desc || '還沒寫故障狀況'}</span>
    <span class="l2">${c.name || '沒留姓名'}${waited ? html`，<span class="alert">修好 ${daysAgo(when)} 天還沒來拿</span>` : t.note && t.status === 'wait' ? `，${t.note}` : ''}</span></${Slip}>`;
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
  const openCount = OPEN.reduce((n, k) => n + (count[k] || 0), 0);
  const current = all.find((t) => t.id === id), asks = toConfirm(), board = S.ui === 'board' && tab === 'open' && !found; // 看板這一款：客人剛填的單也是一欄
  const fresh = S.intakes.map((i) => html`<${Slip} key=${i.id} href=${'#/t/new?i=' + encodeURIComponent(i.id)} on=${id === 'new' && q.get('i') === i.id} tint="amber" stub=${tail(i.phone)} sub=${clock(i.createdAt)} title=${device(i)}>
      <span class="l2 wrap2">${i.issues || i.desc}</span><span class="l2">${i.name}</span></${Slip}>`);

  return html`<section class="list">
    <${Head} title="維修單" kw=${kw} setKw=${setKw} hint="末三碼、姓名、型號、IMEI" tab=${tab} setTab=${(k) => { setTab(k); setMax(60); }}
      action=${html`<a class="btn" href="#/t/new">開新單</a>`}
      tabs=${[['open', '進行中', openCount], ...OPEN.map((k) => [k, STATUS[k].name, count[k] || 0]), ['done', '已結案']]} />
    ${!found && asks.length > 0 && html`<div class="fresh"><h2>客人用 Google 登入，要看自己的紀錄</h2>${asks.map((x) => html`<div class="asklink" key=${x.key}><p>帳號 <b>${x.req.email}</b>（自己填的名字：「${x.req.name || '沒填'}」）要看 <b class="n">${showPhone(x.phone)}</b> ${x.c.name || ''}，${(x.c.accounts || []).filter((a) => a.ok).map((a) => `這支電話已經連了 ${a.email}，`)}連上後看得到這位客人的 ${S.tickets.filter((t) => t.customerId === x.c.id).length + S.sales.filter((y) => y.customerId === x.c.id && !y.voided).length + S.phones.filter((h) => h.customerId === x.c.id).length} 筆紀錄和金額。</p><div class="acts"><button class="btn small" onClick=${async () => { if (await ask({ title: `讓 ${x.req.email} 看到 ${showPhone(x.phone)} ${x.c.name} 的紀錄？`, body: '請客人打開「我的紀錄」，頁面最下面的信箱跟這裡一樣才能連結。人不在店裡就先不要。', ok: '核對過了，連結' })) save(linkOps(x.req, x.c.id), '已連結，客人現在看得到了'); }}>是本人，連結</button><button class="btn small line" onClick=${() => save(refuseOps(x), '已拒絕')}>不是</button></div></div>`)}</div>`}
    ${!found && !board && S.intakes.length > 0 && html`<div class="fresh"><h2>客人剛填的單，點開確認後收件</h2><div class="slips">${fresh}</div></div>`}
    ${found && html`<p class="sum">找到 ${found.length} 張，包含已結案的</p>`}
    ${!found && tab === 'open' ? (rows.length > 0 || board) && html`<div class="board">${board && fresh.length > 0 && html`<div class="col" data-tint="amber"><h2 class="group">客人剛填<span class="n">${fresh.length}</span></h2><div class="slips">${fresh}</div></div>`}${OPEN.map((k) => { const g = rows.filter((t) => t.status === k); return (g.length > 0 || board) && html`<div class="col" key=${k} data-tint=${STATUS[k].tint}><h2 class="group">${STATUS[k].name}<span class="n">${g.length}</span></h2><div class="slips">${g.map(slip)}</div></div>`; })}</div>`
      : html`<div class="slips" style="margin-top:12px">${rows.slice(0, max).map(slip)}</div>`}
    ${(found || tab !== 'open') && rows.length > max && html`<button class="btn line more" onClick=${() => setMax(max + 100)}>再看 ${Math.min(100, rows.length - max)} 張</button>`}
    ${rows.length === 0 && !board && !(tab === 'open' && !found && S.intakes.length) && html`<div class="empty"><p>${found ? '找不到符合的維修單。試試客人的末三碼或型號。' : tab === 'done' ? '還沒有結案的維修單。' : '目前沒有要處理的維修單。'}</p>${!found && tab === 'open' && html`<a class="btn" href="#/t/new">${S.tickets.length ? '開新單' : '開第一張維修單'}</a>`}</div>`}
  </section>
  <${Pane} id=${id} empty="點左邊的維修單看內容">
    ${id === 'new' ? html`<${NewTicket} key=${'new' + q.toString()} intakeId=${q.get('i')} customerId=${q.get('c')} />` : current ? html`<${Ticket} key=${id} t=${current} />` : html`<${Missing} what="這張維修單" to="維修單" />`}
  </${Pane}>`;
}
export const clock = (t) => { const m = Math.floor((Date.now() - t) / 6e4); return m < 1 ? '剛剛' : m < 60 ? `${m} 分鐘前` : m < 1440 ? `${Math.floor(m / 60)} 小時前` : showDate(t); };

// 開單開到一半去接電話、不小心按到返回，回來可以接著填（登出或關掉分頁就清掉，螢幕密碼不留）
const DRAFT = 'shiji-draft';
const draft = {
  get: () => { try { return JSON.parse(sessionStorage.getItem(DRAFT)); } catch { return null; } },
  set: (f) => { try { sessionStorage.setItem(DRAFT, JSON.stringify({ ...f, passcode: '' })); } catch {} },
  clear: () => { try { sessionStorage.removeItem(DRAFT); } catch {} },
};

export function NewTicket({ intakeId, customerId }) {
  const intake = useRef(S.intakes.find((i) => i.id === intakeId)).current, plainNew = !intakeId && !customerId;
  const linked = intake?.uid && S.customers.find((c) => c.accounts?.some((a) => a.uid === intake.uid && a.ok));
  const start = (kept) => {
    const base = { link: false, customerId: '', phone: '', name: '', line: '', brand: 'iPhone', model: '', color: '', imei: '', issues: [], desc: '', passcode: '', price: '', deposit: '', depositBy: 'cash', note: '' };
    if (intake) {
      const phone = cleanPhone(intake.phone), old = findByPhone(phone);
      const known = String(intake.issues || '').split('、').filter(Boolean).slice(0, 14);
      Object.assign(base, { phone, name: old?.name || intake.name, line: intake.line || old?.line || '', customerId: old?.id || '', brand: intake.brand || '其他', model: intake.model || '', issues: known, desc: intake.desc || '', imei: intake.imei || '', passcode: intake.passcode || '' });
    } else if (customerId && S.byCustomer.has(customerId)) {
      const c = S.byCustomer.get(customerId);
      Object.assign(base, { customerId, phone: c.phone, name: c.name, line: c.line || '' });
    } else if (kept) Object.assign(base, kept, { kept: true });
    return base;
  };
  const [f, setF] = useState(() => start(plainNew && draft.get()));
  const [err, setErr] = useState('');
  const change = (patch) => { setErr(''); setF((o) => { const next = { ...o, ...patch }; if (plainNew) draft.set(next); return next; }); };
  if (intakeId && !intake) return html`<${Missing} what="這張客人填的單" to="維修單" />`;

  const submit = () => {
    if (!f.name.trim() && !f.phone) return setErr('至少要有姓名或電話，之後才找得到人');
    if (f.phone && !okPhone(f.phone)) return setErr('電話好像不對，看一下有沒有少打');
    if (!f.model.trim() && !f.issues.length && !f.desc.trim()) return setErr('至少寫一下型號或故障狀況');
    const id = backend.newId();
    const who = customerOps({ ...f, name: f.name.trim(), line: f.line.trim() });
    const ops = [...who.ops, put('tickets', id, {
      no: nextNo(), status: 'check', customerId: who.id, name: f.name.trim(), phone: f.phone,
      brand: f.brand || '其他', model: f.model.trim(), color: f.color.trim(), imei: f.imei.trim(), issues: f.issues, desc: f.desc.trim(),
      passcode: f.passcode.trim(), note: f.note.trim(), parts: [], price: toNum(f.price), deposit: toNum(f.deposit), depositAt: toNum(f.deposit) ? Date.now() : null, depositBy: f.depositBy || 'cash', extraCost: null,
      warrantyDays: 180, from: intake ? 'web' : 'shop', log: [{ s: 'check', t: Date.now(), by: myName() }], createdAt: now(),
    })];
    if (intake) ops.push({ op: 'delete', path: ['intakes', intake.id] });
    // 沒勾「本人在場」就先不給看，維修單列表會再問一次是不是本人
    if (intake?.uid && !linked) ops.push(...linkOps({ uid: intake.uid, email: intake.email, name: intake.name, phone: f.phone }, who.id, f.link));
    if (plainNew) draft.clear();
    save(ops, intake ? '收件了，維修單已建立' : '維修單已建立');
    replace('t/' + id);
  };
  const drop = async () => {
    if (!(await ask({ title: '刪掉這張客人填的單？', body: '刪掉就找不回來了，通常是重複送出或亂填的才刪。', ok: '刪掉', red: true }))) return;
    save([{ op: 'delete', path: ['intakes', intake.id] }], '已刪掉');
    go('t');
  };

  return html`<${BackBar} to="維修單" />
    ${f.kept && html`<p class="fine kept">接著上次沒開完的單。<button class="plain" onClick=${() => { draft.clear(); setF(start()); }}>清空重填</button></p>`}
    <div class="sheet"><div class="top" data-tint=${intake ? 'amber' : 'blue'}><div class="top-row"><h2>${intake ? `${intake.name} 填的維修單` : '開新維修單'}</h2>${f.phone.length >= 9 && html`<span class="big">${tail(f.phone)}</span>`}</div>${intake && html`<p>${clock(intake.createdAt)}送出，確認內容後按收件</p>`}</div>
      <div class="sec"><h3>客人</h3><div class="rows"><${Who} f=${f} change=${change} /></div>${intake && f.customerId && intake.name !== f.name && html`<p class="fine">客人這次填的名字是「${intake.name}」</p>`}
        ${linked ? html`<p class="fine">他的 Google 帳號（${intake.email}）已經連到 ${linked.name || showPhone(linked.phone)}。</p>` : intake?.uid && html`<label class="tick"><input type="checkbox" checked=${f.link} onChange=${(e) => change({ link: e.target.checked })} /><span>把紀錄連到他的 Google 帳號（${intake.email}）<small>客人本人在場才勾，連上後他登入就看得到這支電話的紀錄和金額</small></span></label>`}</div>
      <div class="sec"><h3>手機</h3>
        <${Row} group label="品牌"><${Chips} options=${BRANDS} value=${f.brand} onPick=${(brand) => change({ brand })} /></${Row}>
        <${Row} label="型號"><${ModelInput} brand=${f.brand} maxlength="40" placeholder=${f.brand === 'iPhone' ? '例：iPhone 13 Pro' : '例：Galaxy S24'} value=${f.model} onInput=${(e) => change({ model: e.target.value })} /></${Row}>
        <${Row} label="顏色"><input placeholder="選填" maxlength="20" value=${f.color} onInput=${(e) => change({ color: e.target.value })} /></${Row}>
        <${Row} group label="IMEI" bad=${true} hint=${imeiLooksWrong(f.imei) ? '檢查碼對不起來，可能打錯一碼' : ''}><span class="withbtn"><input class="n" aria-label="IMEI" inputmode="numeric" maxlength="24" autocomplete="off" placeholder="撥 *#06# 可以查" value=${f.imei} onInput=${(e) => change({ imei: e.target.value })} /><${ScanButton} onCode=${(imei) => change({ imei })} /></span></${Row}>
        <${Row} label="螢幕密碼" hint=${f.passcode ? '取件結案時會自動清掉' : ''}><input class="n" autocomplete="off" placeholder="要測試才需要" maxlength="30" value=${f.passcode} onInput=${(e) => change({ passcode: e.target.value })} /></${Row}>
      </div>
      <div class="sec"><h3>故障狀況</h3><${Chips} multi options=${ISSUES} value=${f.issues} onPick=${(issues) => change({ issues })} />
        <${Row} label="說明"><textarea placeholder="例：摔到右上角，觸控會自己跳" maxlength="500" value=${f.desc} onInput=${(e) => change({ desc: e.target.value })}></textarea></${Row}></div>
      <div class="sec"><h3>金額</h3>
        <${Row} label="報價"><input class="n" inputmode="numeric" placeholder="還沒報可以空著" value=${f.price} onInput=${(e) => change({ price: digits(e.target.value) })} /></${Row}>
        <${Row} group label="訂金"><input class="n" aria-label="訂金" inputmode="numeric" placeholder="沒收就空著" value=${f.deposit} onInput=${(e) => change({ deposit: digits(e.target.value) })} />${toNum(f.deposit) > 0 && html`<${PayBy} value=${f.depositBy} onPick=${(depositBy) => change({ depositBy })} />`}</${Row}>
      </div>
    </div>
    ${intake && html`<div class="foot"><button class="plain red" onClick=${drop}>不收，刪掉這張</button></div>`}
    <div class="submit">${err && html`<p class="alert" role="alert" style="padding:6px 4px">${err}</p>`}<button class="btn full" onClick=${submit}>${intake ? '收件，建立維修單' : '建立維修單'}</button></div>`;
}

export function Ticket({ t }) {
  const [dlg, setDlg] = useState(''), [payBy, setPayBy] = useState('cash');
  const [allIssues, setAllIssues] = useState(false);
  const c = customerOf(t), st = STATUS[t.status] || STATUS.check;
  const edit = (patch) => save([up('tickets', t.id, { ...patch, ...('deposit' in patch && !t.deposit ? { depositAt: Date.now() } : {}), ...('extraCost' in patch && !t.extraCost ? { extraAt: Date.now() } : {}) })], '已儲存');
  const cost = partsCost(t) + (t.extraCost || 0), mayCost = can('cost');

  const move = async (to) => {
    if (to === t.status) return;
    if (t.closedAt && to !== 'closed' && !(await ask({ title: '重開這張單？', body: `${showDate(t.closedAt)} 已經結案。重開後那天的收入會拿掉，再結案會算在新的日期。`, ok: '重開' }))) return;
    if (to === 'closed' && t.price != null && dueOf(t) < 0) {
      const r = await ask({ title: '訂金比報價多', body: `要退客人 ${money(-dueOf(t))}，報價維持 ${money(t.price)}。`, ok: '退款並結案', check: '從錢櫃拿現金退' });
      if (r) save([moveOp(t, 'closed', { paid: dueOf(t), payBy: r.tick ? 'cash' : 'bank' })], '已結案');
      return;
    }
    if (to === 'closed') return setDlg('close');
    save([moveOp(t, to)], `改成「${STATUS[to].name}」`);
  };
  const remove = async () => {
    const used = (t.parts || []).length > 0;
    const r = await ask({ title: `刪除 ${device(t)} 這張維修單？`, body: '客戶紀錄裡也會一起消失，刪了就找不回來。', ok: '刪除', red: true, check: used ? '用掉的料件加回庫存' : '' });
    if (!r) return;
    const ops = used && r.tick ? returnPartOps(t, t.parts) : [];
    save([...ops, up('tickets', t.id, { deleted: true, passcode: '' })], '已刪除');
    go('t');
  };
  const words = `${c.name || ''}您好，您的 ${device(t)} 修好了，可以來取件。\n到店報手機末三碼 ${tail(c.phone)} 就可以${dueOf(t) > 0 ? `，尾款 ${money(dueOf(t))}` : ''}。\n${SHOP_NAME}`;

  return html`<${BackBar} to="維修單">${t.no}</${BackBar}>
    <div class="sheet">
      <div class="top" data-tint=${st.tint}><div class="top-row"><span class=${cx('big', !c.phone && 'zh')}>${tail(c.phone) || '沒留電話'}</span>
        <div class="who"><h2>${device(t)}</h2><p>${c.name || '沒留姓名'}</p>${c.phone && html`<p><a class="n" href=${'tel:' + c.phone}>${showPhone(c.phone)}</a></p>`}</div></div></div>
      <div class="flow" role="group" aria-label="維修進度">${FLOW.map((k) => html`<button key=${k} aria-pressed=${t.status === k ? 'true' : 'false'} onClick=${() => move(k)}>${STATUS[k].name}</button>`)}</div>
      ${t.status === 'returned' && html`<div class="note warn" style="margin-top:8px"><p style="margin:0">這張記成「未修退回」。要重新處理的話，點上面任一個進度就會重開。</p></div>`}
      ${t.status === 'ready' && html`<div class="note" style="margin-top:8px"><p>修好了，通知客人來拿：</p><div class="acts">
        ${c.phone && html`<a class="btn small" href=${'tel:' + c.phone}>打電話</a><a class="btn small line" href=${`sms:${c.phone}${/iPhone|iPad|Mac/.test(navigator.userAgent) ? '&' : '?'}body=${encodeURIComponent(words)}`}>傳簡訊</a>`}
        <button class="btn small line" onClick=${() => copy(words, '通知文字已複製，貼到 LINE 就可以')}>複製文字</button></div></div>`}

      <div class="sec"><h3>故障狀況<button class="btn small line" onClick=${() => setAllIssues(!allIssues)}>${allIssues ? '收起' : '修改'}</button></h3>
        ${allIssues ? html`<${Chips} multi options=${[...new Set([...ISSUES, ...(t.issues || [])])]} value=${t.issues} onPick=${(issues) => edit({ issues })} />` : html`<p class="what">${(t.issues || []).join('、') || '還沒選'}</p>`}
        <${Row} label="說明"><${Auto} area value=${t.desc} maxlength="500" placeholder="客人怎麼說" onSave=${(desc) => edit({ desc })} /></${Row}>
        <${Row} label="店內備註"><${Auto} area value=${t.note} maxlength="1000" placeholder="例：螢幕已訂，週四到" onSave=${(note) => edit({ note })} /></${Row}>
        ${OPEN.includes(t.status) && html`<${Row} label="螢幕密碼" hint=${t.passcode ? '取件結案時會自動清掉' : ''}><${Auto} class="n" value=${t.passcode} maxlength="30" placeholder="要測試才需要" onSave=${(passcode) => edit({ passcode })} /></${Row}>`}</div>

      <div class="sec"><h3>用掉的料件<button class="btn small line" onClick=${() => setDlg('part')}>用料</button></h3>
        ${(t.parts || []).length === 0 ? html`<p class="fine">點「用料」選零件，庫存會自動扣。</p>` : html`<div style="padding-bottom:10px">${t.parts.map((p) => html`<div class="used" key=${p.id}><div><p>${p.name}</p>${mayCost && html`<p class="n">${money(p.cost)}</p>`}</div><span class="n">×${p.qty}</span><span class="acts tight"><button class="btn small line" aria-label=${`把 ${p.name} 退回庫存`} onClick=${() => save(returnPartOps(t, [p]), `已退回庫存：${p.name}`)}>退回</button>${canStock() && html`<button class="btn small line" aria-label=${`${p.name} 標成 NG`} onClick=${() => setDlg(p)}>NG</button>`}</span></div>`)}</div>`}</div>

      <div class="sec"><h3>金額</h3>
        <${Row} label="報價"><${Auto} number value=${t.price} placeholder="還沒報價" onSave=${(price) => edit({ price })} /></${Row}>
        <${Row} group label="訂金"><${Auto} number aria-label="訂金" value=${t.deposit} placeholder="沒收" onSave=${(deposit) => edit({ deposit })} />${t.deposit > 0 && html`<${PayBy} value=${t.depositBy} onPick=${(depositBy) => edit({ depositBy })} />`}</${Row}>
        ${mayCost && html`<${Row} group label="其他成本"><${Auto} number aria-label="其他成本" value=${t.extraCost} placeholder="外購料、外送工錢" onSave=${(extraCost) => edit({ extraCost })} />${t.extraCost > 0 && html`<${PayBy} out value=${t.extraBy} onPick=${(extraBy) => edit({ extraBy })} />`}</${Row}>`}
        <${Row} label="保固"><select value=${String(t.warrantyDays ?? 0)} onChange=${(e) => edit({ warrantyDays: +e.target.value })}>${[...new Set([...WARRANTY, t.warrantyDays ?? 0])].sort((a, b) => a - b).map((d) => html`<option key=${d} value=${String(d)}>${d ? `${d} 天` : '不保固'}</option>`)}</select></${Row}>
        ${!OPEN.includes(t.status) && !!(t.paid ?? dueOf(t)) && html`<${Row} group label="怎麼收的"><${PayBy} value=${t.payBy} onPick=${(by) => edit({ payBy: by })} /></${Row}>`}
        <div class="due"><span>${OPEN.includes(t.status) ? '尾款' : '已收'}</span><span class="n">${money(OPEN.includes(t.status) ? dueOf(t) : (t.paid ?? dueOf(t)) + (t.deposit || 0))}</span></div>
        ${(mayCost || warrantyText(t)) && html`<p class="fine">${mayCost && html`成本 <span class="n">${money(cost)}</span>，毛利 <span class="n">${money((t.price || 0) - cost)}</span>${warrantyText(t) && html`<br />`}`}${warrantyText(t)}</p>`}</div>

      <div class="sec"><h3>手機資料</h3>
        <${Row} label="型號"><${Auto} value=${t.model} maxlength="40" list=${MODELS[t.brand] ? 'models-' + t.brand : null} placeholder="型號" onSave=${(model) => edit({ model })} /></${Row}>
        <${Row} label="品牌"><select value=${t.brand} onChange=${(e) => edit({ brand: e.target.value })}>${[...new Set([t.brand, ...BRANDS])].filter(Boolean).map((b) => html`<option key=${b}>${b}</option>`)}</select></${Row}>
        <${Row} label="顏色"><${Auto} value=${t.color} maxlength="20" placeholder="選填" onSave=${(color) => edit({ color })} /></${Row}>
        <${Row} group label="IMEI" bad=${true} hint=${imeiLooksWrong(t.imei) ? '檢查碼對不起來，可能打錯一碼' : ''}><span class="withbtn"><${Auto} class="n" aria-label="IMEI" value=${t.imei} maxlength="24" inputmode="numeric" placeholder="撥 *#06# 可以查" onSave=${(imei) => edit({ imei })} /><${ScanButton} onCode=${(imei) => edit({ imei })} /></span></${Row}></div>

      <div class="sec"><h3>進度紀錄</h3><ul class="log">${[...(t.log || [])].sort((a, b) => b.t - a.t).map((l, i) => html`<li key=${i}><span class="n">${showTime(l.t)}</span><span>${STATUS[l.s]?.name || l.s}<span class="muted">　${l.by}</span></span></li>`)}</ul></div>
    </div>
    <div class="foot">${OPEN.includes(t.status) ? html`<button class="plain" onClick=${() => setDlg('return')}>沒修，退回給客人</button>` : html`<span></span>`}${t.customerId && S.byCustomer.has(t.customerId) && html`<a class="plain" href=${'#/c/' + t.customerId}>看這位客人的紀錄</a>`}${can('void') && html`<button class="plain red" onClick=${remove}>刪除</button>`}</div>
    ${dlg === 'part' && html`<${PartPicker} t=${t} onClose=${() => setDlg('')} />`}
    ${dlg?.id && html`<${NgDialog} p=${dlg} max=${dlg.qty} ticket=${t} onClose=${() => setDlg('')} />`}
    ${dlg === 'return' && html`<${GiveBack} t=${t} onClose=${() => setDlg('')} />`}
    ${dlg === 'close' && html`<${NumberDialog} title="取件結案" label="這次收的尾款" start=${Math.max(0, dueOf(t))} ok="收款並結案" onClose=${() => setDlg('')}
      extra=${(n) => html`${n > 0 && html`<${PayBy} value=${payBy} onPick=${setPayBy} />`}<p style="padding-top:10px">${t.price == null ? '這張還沒填報價，會用收到的金額當作維修費。' : n != null && n !== dueOf(t) ? `跟應收的 ${money(dueOf(t))} 不一樣，報價會改成 ${money(n + (t.deposit || 0))}。` : `報價 ${money(t.price)}${t.deposit ? `，已收訂金 ${money(t.deposit)}` : ''}。`}${t.warrantyDays ? `保固從今天起 ${t.warrantyDays} 天。` : ''}</p>`}
      onDone=${(n) => { setDlg(''); save([moveOp(t, 'closed', { paid: n, payBy, price: n + (t.deposit || 0) })], '已結案'); }} />`}`;
}

// 沒修退回：可以收檢測費；訂金比檢測費多的部分就是要退給客人的
function GiveBack({ t, onClose }) {
  const [fee, setFee] = useState(''), [stock, setStock] = useState(true), [payBy, setPayBy] = useState('cash');
  const used = (t.parts || []).length > 0, n = toNum(fee) || 0, due = n - (t.deposit || 0);
  const done = () => { onClose(); save([...(used && stock ? returnPartOps(t, t.parts) : []), moveOp(t, 'returned', { was: { price: t.price ?? null, warrantyDays: t.warrantyDays ?? 0 }, warrantyDays: 0, price: n, paid: due, payBy })], '已結案，未修退回'); };
  return html`<${Modal} title="沒修，把手機退回給客人" onClose=${onClose} end=${html`<button class="btn full" onClick=${done}>${due > 0 ? `收 ${money(due)} 並結案` : due < 0 ? `退客人 ${money(-due)} 並結案` : '退回並結案'}</button>`}>
    <label><p style="margin-bottom:8px">要收檢測費嗎？不收就空著</p><input class="big-in" inputmode="numeric" autofocus placeholder="0" value=${fee} onInput=${(e) => setFee(digits(e.target.value))} /></label>${due !== 0 && html`<${PayBy} out=${due < 0} value=${payBy} onPick=${setPayBy} />`}
    ${t.deposit ? html`<p style="padding-top:10px">客人付過訂金 ${money(t.deposit)}。</p>` : ''}
    ${used && html`<label class="tick"><input type="checkbox" checked=${stock} onChange=${(e) => setStock(e.target.checked)} /><span>用掉的料件加回庫存</span></label>`}</${Modal}>`;
}

export async function copy(text, msg) {
  try { await navigator.clipboard.writeText(text); } catch {
    const a = document.createElement('textarea'); a.value = text; document.body.append(a); a.select(); document.execCommand('copy'); a.remove();
  }
  toast(msg);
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
  const k = norm(kw);
  const rows = S.parts.filter((p) => !k || norm([p.name, p.fit, p.cat, p.place].join('|')).includes(k))
    .map((p) => [score(p), p]).sort((a, b) => b[0] - a[0] || fits(b[1]) - fits(a[1]) || (a[1].cat === '配件') - (b[1].cat === '配件') || (b[1].qty > 0) - (a[1].qty > 0) || a[1].name.localeCompare(b[1].name, 'zh-Hant')).map((x) => x[1]).slice(0, 60);
  const take = (p) => {
    onClose();
    save(takePartOps(t, p, 1), `用了 1 個 ${p.name}，剩 ${p.qty - 1}`, () => { const cur = S.tickets.find((x) => x.id === t.id); const line = (cur?.parts || []).find((x) => x.id === p.id); if (!line) return []; const rest = cur.parts.map((x) => (x.id === p.id ? { ...x, qty: x.qty - 1 } : x)).filter((x) => x.qty > 0); return [up('tickets', t.id, { parts: rest }), up('parts', p.id, { qty: inc(1) }), partMove(p.id, { kind: 'back', delta: 1, ticketId: t.id, ticketNo: t.no })]; });
  };
  return html`<${Modal} title="用哪個料件" onClose=${onClose}>
    <div class="stick find" style="margin:0"><input type="search" placeholder="料件名稱、機型、位置" aria-label="搜尋料件" value=${kw} onInput=${(e) => setKw(e.target.value)} /></div>
    ${rows.map((p) => html`<button class="pick" key=${p.id} disabled=${p.qty <= 0} onClick=${() => take(p)}><span><strong>${p.name}</strong><small>${[p.cat, p.place && `放在 ${p.place}`].filter(Boolean).join('，')}</small></span><span class="n">${p.qty > 0 ? p.qty : html`<small>沒庫存</small>`}</span></button>`)}
    ${rows.length === 0 && html`<div class="empty"><p>${S.parts.length ? '找不到這個料件。' : '還沒有建料件庫存，先到「料件」新增。'}</p></div>`}
    <p class="fine" style="padding-top:12px">臨時跟別人調的料，不用建庫存，直接把金額填在「其他成本」。</p></${Modal}>`;
}

