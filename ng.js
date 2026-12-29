// ng.js：NG（待退、已送廠商、處理完的）、進出紀錄（進銷存）
import { Auto, BackBar, Chips, Head, MOVE, Missing, Modal, NumberDialog, Pane, PayBy, Row, S, Slip, ago, anyPart, ask, backend, buyOf, can, canStock, copy, countOf, cx, daysAgo, digits, finder, go, gone, html, inc, isAcc, lessPart, money, myName, ngStage, norm, now, nowT, partMove, partPath, put, replace, save, shopAt, showDate, showTime, single, tagOf, toNum, up, useEffect, useMemo, useState, vendorName, vendorOps, ymd } from './core.js?v=38';
import { PrintButton, PrintSetup, ngSlip } from './paper.js?v=38';
import { LabelButton, ngTag } from './label.js?v=38';

export const BAD = ['觸控失靈', '顯示異常', '裝不上', '充不進電', '電量異常', '外觀損傷'];
// 標 NG：從庫存移出來，進「待退」；從維修單標的，料已經領走了，所以庫存不再扣
// worn：出保固時從客人手機換下來的。原單那時候真的有用這個料，單子上不用拿掉。buy：這個料是哪一次進的
export function ngOps(p, { id = backend.newId(), qty, vendor, reason, ticket, worn, buy }) {
  const v = vendorOps(vendor), ops = [...v.ops];
  ops.push(put('returns', id, { partId: p.id, name: p.name, qty, cost: p.cost ?? S.byPart.get(p.id)?.cost ?? null, vendorId: v.id, vendor: v.name, reason: reason || '', status: 'wait', ticketId: ticket?.id || '', ticketNo: ticket?.no || '', ...(worn && { worn: true }), ...(buy && { bought: { at: buy.at, no: buy.no || '' } }), by: myName(), createdAt: now() }));
  if (ticket) {
    ops.push(...(worn ? [] : [lessPart(ticket, p, qty)]), partMove(p.id, { name: p.name, kind: 'ng', delta: 0, qty, vendor: v.name, reason, returnId: id, ticketId: ticket.id, ticketNo: ticket.no }));
  } else ops.push(up('parts', p.id, { qty: inc(-qty) }), partMove(p.id, { name: p.name, kind: 'ng', delta: -qty, vendor: v.name, reason, returnId: id }));
  return ops;
}

export function NgDialog({ p, max, ticket, onClose }) {
  const last = S.purchases.filter((x) => !x.voided && x.items.some((i) => i.partId === p.id)).sort((a, b) => b.at - a.at)[0];
  const [f, setF] = useState({ qty: '1', vendor: (last && vendorName(last)) || vendorName(S.byPart.get(p.id) || p), reason: '' });
  const change = (patch) => setF((o) => ({ ...o, ...patch }));
  const n = toNum(f.qty), bad = !n || n > max;
  const done = () => { if (bad) return; const id = backend.newId(); onClose(); save(ngOps(p, { ...f, id, qty: n, ticket }), `${n} 個 ${p.name} 已移到 NG 待退`, null, tagNow(id)); };
  return html`<${Modal} title=${`標 NG：${p.name}`} onClose=${onClose} end=${html`<button class="btn full red" disabled=${bad} onClick=${done}>移到 NG 待退</button>`}>
    <label><p style="margin-bottom:8px">幾個有問題（最多 ${max}）</p><input class="big-in" inputmode="numeric" autofocus value=${f.qty} onInput=${(e) => change({ qty: digits(e.target.value).slice(0, 5) })} onKeyDown=${(e) => e.key === 'Enter' && done()} /></label>
    <div class="rows" style="padding:10px 0"><${Row} label="退給廠商"><input list="vendors" maxlength="40" placeholder="廠商名稱" value=${f.vendor} onInput=${(e) => change({ vendor: e.target.value })} /></${Row}>
      <${Row} group label="問題"><${Chips} options=${[...BAD, '寄錯貨']} value=${f.reason} onPick=${(reason) => change({ reason })} /><input maxlength="80" placeholder="或自己寫" value=${f.reason} onInput=${(e) => change({ reason: e.target.value })} /></${Row}></div>
    ${last?.no && html`<p class="fine">最近一次進貨是 ${showDate(last.date)}，單號 ${last.no}</p>`}</${Modal}>`;
}

// 剛標完就可以印標籤貼上去，不會跟好的混在一起
export const tagNow = (id) => ({ go: `n/${id}?print=1`, word: '印標籤' });
const drawNg = (r) => (w, h, k) => ngTag(r, w, h, k);

const RESULT = { wait: '待退', sent: '已送廠商', swap: '廠商換新', refund: '廠商退錢', scrap: '不收，報廢' };
const TINT = { wait: 'pink', sent: 'yellow', swap: 'green', refund: 'green', scrap: 'grey' };
// 送給廠商了。按錯可以馬上復原，之後也能改回待退
const sendOut = (list) => { const t = nowT(), ids = list.map((r) => r.id); save(ids.map((id) => up('returns', id, { sentAt: t, sentBy: myName() })), `${countOf(list)} 件移到「已送廠商」了`, () => unsent(ids)); };
const unsent = (ids) => ids.map((id) => up('returns', id, { sentAt: null, sentBy: '' }));

export function Returns({ id, q }) {
  const [tab, setTab] = useState(q.get('at') === 'sent' ? 'sent' : 'wait'), [kw, setKw] = useState(''), only = q.get('v');
  const tabOf = (r) => { const s = ngStage(r); return s === 'wait' || s === 'sent' ? s : 'done'; }, of = (t) => S.returns.filter((r) => tabOf(r) === t), k = finder(kw), open = tab !== 'done';
  const rows = S.returns.filter((r) => (k ? k(r.name, vendorName(r), r.reason, r.ticketNo) : tabOf(r) === tab) && (!only || r.vendorId === only))
    .sort((a, b) => (tab === 'wait' ? a.createdAt - b.createdAt : tab === 'sent' ? a.sentAt - b.sentAt : (b.doneAt || 0) - (a.doneAt || 0)));
  const groups = [...rows.reduce((m, r) => { const v = vendorName(r) || '沒填廠商'; m.set(v, [...(m.get(v) || []), r]); return m; }, new Map())];
  const current = S.returns.find((r) => r.id === id), cost = can('cost'), stock = canStock();
  const sum = (list) => list.reduce((a, r) => a + r.qty * r.cost, 0), count = countOf;
  // 還沒送的：請廠商退換。送出去的：問他處理得怎麼樣
  const listText = (v, list) => (tab === 'sent' ? `${v}您好，這幾件之前送去退換，想問處理得怎麼樣了：\n${list.map((r, i) => `${i + 1}. ${r.name} ×${r.qty}${r.reason ? `，${r.reason}` : ''}（${showDate(r.sentAt)} 送的）`).join('\n')}` : `${v}您好，這幾件要退換：\n${list.map((r, i) => { const buy = buyOf(r); return `${i + 1}. ${r.name} ×${r.qty}${r.reason ? `，${r.reason}` : ''}${buy ? `（${showDate(buy.date)}${buy.no ? ` 單號 ${buy.no}` : ' 進貨'}）` : ''}`; }).join('\n')}`) + `\n共 ${count(list)} 件。${shopAt().name}`;
  return html`<section class="list"><${Head} title="庫存" sub="n" kw=${kw} setKw=${setKw} hint="品名、廠商、問題" tab=${tab} setTab=${setTab} tabs=${[['wait', '待退', count(of('wait'))], ['sent', '已送廠商', count(of('sent'))], ['done', '處理完的']]} />
    ${only && html`<p class="sum"><a href="#/n">看全部廠商</a></p>`}
    ${open && !k && rows.length > 0 && html`<p class="sum"><span>共 <b>${count(rows)}</b> 件</span>${cost && html`<span>壓著 <b>${money(sum(rows))}</b></span>`}${tab === 'wait' && html`<span class="setup"><${PrintSetup} /></span>`}</p>`}
    ${groups.map(([v, list]) => html`<div key=${v}><div class="group"><span>${v}</span><span class="n">${count(list)}</span>${cost && html`<span class="muted n">${money(sum(list))}</span>`}${open && !k && html`<button class="plain" style="margin-left:auto;padding:0" onClick=${() => copy(listText(v, list), tab === 'sent' ? '已複製，貼給廠商問進度' : '清單已複製，貼給廠商就可以')}>${tab === 'sent' ? '複製訊息問進度' : '複製清單'}</button>`}</div>
      <div class="slips">${list.map((r) => html`<${Slip} key=${r.id} href=${'#/n/' + r.id} on=${r.id === id} tint=${TINT[ngStage(r)]} stub=${r.qty} sub=${ngStage(r) === 'wait' ? ago(r.createdAt) : ngStage(r) === 'sent' && !k ? (daysAgo(r.sentAt) ? `等 ${ago(r.sentAt)}` : '今天送') : RESULT[ngStage(r)].slice(0, 4)} title=${r.name} right=${cost && money(r.qty * r.cost)}><span class="l2">${[tagOf(r), r.reason, r.ticketNo && `${r.worn ? '出保固' : '維修單'} ${r.ticketNo}`].filter(Boolean).join('，') || '沒寫問題'}</span></${Slip}>`)}</div>${tab === 'wait' && !k && html`<div class="acts sendall">${stock && html`<button class="btn small line" onClick=${single(() => sendOut(list))}>這 ${count(list)} 件送給廠商了</button>`}<${LabelButton} name=${`NG ${v}`} label=${list.length > 1 ? `印標籤 ${list.length} 張` : '印標籤'} draw=${list.map(drawNg)} /><${PrintButton} label="印退貨單" name=${`退貨單 ${v}`} job=${(s) => ngSlip(s, vendorName(list[0]), list)} /></div>`}</div>`)}
    ${rows.length === 0 && html`<div class="empty"><p>${k ? '找不到。' : tab === 'wait' ? '沒有要退的東西。在料件、配件的頁面或維修單按「標 NG」，就會跑到這裡。' : tab === 'sent' ? '沒有送出去還在等的。在「待退」按「送給廠商了」，就會移到這裡。' : '還沒有處理完的紀錄。'}</p></div>`}
  </section>
  <${Pane} id=${id} empty="點左邊的項目處理">${current ? html`<${Return} key=${id} r=${current} print=${q.get('print')} />` : html`<${Missing} what="這筆 NG" to="NG 待退" />`}</${Pane}>`;
}

function Return({ r, print }) {
  useEffect(() => { if (print) replace('n/' + r.id); }, []); // 印過了，重新整理不要再印一次
  const [dlg, setDlg] = useState(''), [payBy, setPayBy] = useState('cash'), cost = can('cost'), stock = canStock(), at = ngStage(r), home = r.sentAt ? '已送廠商' : '待退';
  const edit = (patch) => save([up('returns', r.id, patch)], '已儲存');
  const has = S.byPart.has(r.partId), kept = !!anyPart(r.partId); // 刪掉的料件數量照樣要對，之後才救得回來
  const still = () => S.returns.find((x) => x.id === r.id)?.status === r.status; // 別台可能剛處理完
  const swap = () => still() && save([up('returns', r.id, { status: 'swap', doneAt: nowT() }), ...(kept ? [up('parts', r.partId, { qty: inc(r.qty) }), partMove(r.partId, { kind: 'swap', delta: r.qty, vendor: vendorName(r), returnId: r.id })] : [])], `換新的 ${r.qty} 個已加回庫存`);
  // 記錯了：改回待退（送出去過的回到已送廠商），換新加的庫存、記下的退款一起拿掉
  const again = async () => {
    if (!(await ask({ still, title: `改回${home}？`, body: r.status === 'swap' ? `剛剛加回庫存的 ${r.qty} 個會扣掉。` : r.status === 'refund' ? `記下的退款 ${money(r.refund)} 會從帳上拿掉。` : `會回到「${home}」。`, ok: `改回${home}` }))) return;
    save([up('returns', r.id, { status: 'wait', doneAt: null, back: gone(), ...(r.status === 'refund' && { refund: null }) }), ...(r.status === 'swap' && kept ? [up('parts', r.partId, { qty: inc(-r.qty) }), partMove(r.partId, { kind: 'void', delta: -r.qty, returnId: r.id })] : [])], `已改回${home}`);
  };
  const scrap = async () => { if (await ask({ still, title: '廠商不收，直接報廢？', body: `${cost ? `這 ${money(r.qty * r.cost)}` : `這 ${r.qty} 個`} 拿不回來，會移到「處理完的」。`, ok: '報廢', red: true })) save([up('returns', r.id, { status: 'scrap', doneAt: nowT() })], '已報廢'); };
  const mistake = async () => {
    if (!(await ask({ still, title: '標錯了，其實沒壞？', body: r.worn ? '這筆會拿掉。這是從客人手機換下來的，不會加回庫存。' : r.ticketId ? '這筆會拿掉，料件加回庫存。' : '這筆會拿掉，料件放回庫存。', ok: r.worn ? '拿掉' : '放回庫存' }))) return;
    save([up('returns', r.id, { deleted: true, gone: gone() }), ...(kept && !r.worn ? [up('parts', r.partId, { qty: inc(r.qty) }), partMove(r.partId, { kind: 'back', delta: r.qty, returnId: r.id })] : [])], r.worn ? '已拿掉' : '已放回庫存');
    go('n');
  };
  return html`<${BackBar} to="NG 待退" />
    <div class="sheet"><div class="top" data-tint=${TINT[at]}><div class="top-row"><span class="big">${r.qty}<small>個</small></span><div class="who"><h2>${r.name}</h2><p>${RESULT[at]}${r.doneAt ? `，${showDate(r.doneAt)}` : at === 'sent' ? (daysAgo(r.sentAt) ? `，${ago(r.sentAt)}了` : '，今天送的') : `，放了 ${daysAgo(r.createdAt)} 天`}</p></div></div></div>
      ${r.status === 'wait' && html`<div class="sec"><div class="acts" style="align-items:center;padding:2px 0 12px"><${LabelButton} small=${false} name=${`NG ${r.name}`} many=${r.qty > 1 ? r.qty : undefined} each="每個貼一張" draw=${drawNg(r)} auto=${!!print} /><${PrintSetup} /></div></div>`}
      ${at === 'wait' && stock && html`<div class="sec"><h3>東西送出去了嗎</h3><div class="acts" style="padding:4px 0 14px"><button class="btn" onClick=${single(() => sendOut([r]))}>送給廠商了</button></div></div>`}
      ${r.status === 'wait' && stock && html`<div class="sec"><h3>廠商怎麼處理</h3>${at === 'wait' && html`<p class="fine">廠商當場就處理好的，直接按這裡。</p>`}<div class="acts" style="padding:4px 0 14px"><button class=${cx('btn', at === 'wait' && 'line')} onClick=${swap}>換新的給我</button>${cost && html`<button class="btn line" onClick=${() => setDlg('refund')}>退錢</button>`}<button class="btn line" onClick=${scrap}>不收，報廢</button></div>${!cost && html`<p class="fine">廠商要退錢的話，請老闆記。</p>`}</div>`}
      <div class="sec"><fieldset disabled=${!stock}>
        <${Row} label="廠商"><${Auto} value=${vendorName(r)} list="vendors" maxlength="40" onSave=${(name) => { const v = vendorOps(name); save([...v.ops, up('returns', r.id, { vendorId: v.id, vendor: v.name })], '已儲存'); }} /></${Row}>
        <${Row} label="問題"><${Auto} value=${r.reason} maxlength="80" onSave=${(reason) => edit({ reason })} /></${Row}>
        ${cost && html`<${Row} group label="金額"><p class="static n">${money(r.cost)} × ${r.qty} = ${money(r.cost * r.qty)}</p></${Row}>`}
        ${cost && r.status === 'refund' && html`<${Row} group label="退了"><p class="static n">${money(r.refund)}</p><${PayBy} out value=${r.payBy} onPick=${(by) => edit({ payBy: by })} /></${Row}>`}
        ${r.sentAt && html`<${Row} group label="送出"><p class="static">${showDate(r.sentAt)} ${r.sentBy || ''}</p></${Row}>`}
        <${Row} group label="來源"><p class="static">${showDate(r.createdAt)} ${r.by}${r.ticketId ? html`，${r.worn ? '出保固換下來的' : '維修單'} <a href=${'#/t/' + r.ticketId}>${r.ticketNo}</a>` : ''}${r.bought ? `，${showDate(r.bought.at)} 進的貨${r.bought.no ? `（單號 ${r.bought.no}）` : ''}` : ''}${has ? html`，<a href=${'#/' + partPath(S.byPart.get(r.partId))}>看${isAcc(S.byPart.get(r.partId)) ? '配件' : '料件'}</a>` : ''}</p></${Row}></fieldset></div></div>
    ${r.status === 'wait' && stock && html`<div class="foot">${at === 'sent' ? html`<button class="plain" onClick=${() => save(unsent([r.id]), '已改回待退')}>還沒送，改回待退</button>` : html`<span></span>`}<button class="plain" onClick=${mistake}>${r.worn ? '標錯了，拿掉' : '標錯了，放回庫存'}</button></div>`}
    ${r.status !== 'wait' && stock && (cost || r.status !== 'refund') && html`<div class="foot"><span></span><button class="plain" onClick=${again}>記錯了，改回${home}</button></div>`}
    ${dlg === 'refund' && html`<${NumberDialog} title="廠商退錢" label="退了多少" start=${r.qty * r.cost} ok="記下退款" onClose=${() => setDlg('')} extra=${() => html`<${PayBy} out value=${payBy} onPick=${setPayBy} />`} onDone=${(n) => { setDlg(''); if (still()) save([up('returns', r.id, { status: 'refund', refund: n, payBy, doneAt: nowT() })], `已記下退款 ${money(n)}`); }} />`}`;
}

// ═════════ 進出紀錄（進銷存） ═════════

// 進貨單價不寫在進出紀錄裡（那是大家都看得到的），看得到成本的人從進貨單查
export const eachOf = (m) => (m.kind === 'in' && can('cost') ? ((list) => (list.find((i) => i.qty === m.delta) || list[0])?.cost ?? null)((S.purchases.find((x) => x.id === m.purchaseId)?.items || []).filter((i) => i.partId === m.partId)) : null);
export const MoveText = ({ m }) => html`${MOVE[m.kind] || m.kind} <b class="n">${m.delta > 0 ? '+' : ''}${m.kind === 'ng' && !m.delta ? m.qty : m.delta}</b>${m.vendor ? `，${m.vendor}` : ''}${eachOf(m) != null ? `，每個 ${money(eachOf(m))}` : ''}${m.reason ? `，${m.reason}` : ''}${m.ticketId ? html`，<a href=${'#/t/' + m.ticketId}>${m.ticketNo}</a>` : ''}${m.saleId ? html`，<a href=${'#/k/' + m.saleId}>銷售單</a>` : ''}${m.purchaseId && can('cost') ? html`，<a href=${'#/i/' + m.purchaseId}>進貨單</a>` : ''}<span class="muted">　${m.by}</span>`;

const KINDS_OF = { all: null, in: ['in', 'first', 'swap', 'come'], out: ['use', 'sale', 'out'], ng: ['ng'], fix: ['back', 'count', 'void'] };
export function Ledger() {
  const [tab, setTab] = useState('all'), [kw, setKw] = useState(''), [max, setMax] = useState(120);
  const k = norm(kw);
  const rows = useMemo(() => { const hit = finder(kw); return S.moves.filter((m) => (!KINDS_OF[tab] || KINDS_OF[tab].includes(m.kind)) && (!hit || hit(m.name, m.vendor, m.ticketNo, m.by))).sort((a, b) => b.at - a.at); }, [S.moves, tab, kw]);
  const days = [...rows.slice(0, max).reduce((m, x) => { const d = ymd(x.at); m.set(d, [...(m.get(d) || []), x]); return m; }, new Map())];
  return html`<section class="list wide-page"><${Head} title="庫存" sub="l" kw=${kw} setKw=${(v) => { setKw(v); setMax(120); }} hint="料件、廠商、維修單號、經手人" tab=${tab} setTab=${(t) => { setTab(t); setMax(120); }} tabs=${[['all', '全部'], ['in', '進來的'], ['out', '用掉和賣出'], ['ng', 'NG'], ['fix', '退回、盤點、作廢']]} />
    <div class="narrow">${days.map(([d, list]) => html`<div key=${d}><h2 class="group">${showDate(d)}<span class="n">${list.length}</span></h2><div class="sheet ledger">${list.map((m) => html`<div class="move" key=${m.id}><b class=${cx('n', m.delta > 0 && 'plus')}>${m.delta > 0 ? '+' : ''}${m.delta || '－'}</b><div><p>${S.byPart.has(m.partId) ? html`<a href=${'#/' + partPath(S.byPart.get(m.partId))}>${m.name}</a>` : m.name}</p><p class="l2"><span class="n">${showTime(m.at).split(' ')[1]}</span> ${tagOf(m)} <${MoveText} m=${m} /></p></div></div>`)}</div></div>`)}
    ${rows.length > max && html`<button class="btn line more" onClick=${() => setMax(max + 200)}>再看更早的</button>`}
    ${rows.length === 0 && html`<div class="empty"><p>${k ? '找不到符合的紀錄。' : '還沒有紀錄。之後每一次進貨、用料、賣出、盤點都會自動記在這裡。'}</p></div>`}</div></section>`;
}
