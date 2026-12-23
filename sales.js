// sales.js：賣配件
import { BackBar, Head, Missing, Pane, PayBy, Row, S, Slip, Who, ask, backend, can, customerOf, customerOps, daysAgo, digits, html, inc, money, myName, norm, now, okPhone, partMove, put, replace, save, showDate, showPhone, showTime, toNum, up, useState } from './core.js?v=10';
import { cashOp, counted } from './money.js?v=10';

export function saleOps(f) {
  const id = backend.newId();
  const who = f.phone || f.name.trim() ? customerOps({ ...f, name: f.name.trim() }) : { id: '', ops: [] };
  const items = f.items.map((x) => ({ partId: x.partId, name: x.name, qty: x.qty, price: x.price, cost: S.byPart.get(x.partId)?.cost ?? null }));
  const ops = [...who.ops, put('sales', id, { customerId: who.id, items, total: totalOf(items), payBy: f.payBy || 'cash', by: myName(), at: Date.now(), createdAt: now() })];
  for (const x of items) if (x.partId) ops.push(up('parts', x.partId, { qty: inc(-x.qty) }), partMove(x.partId, { kind: 'sale', delta: -x.qty, saleId: id }));
  return { id, ops };
}
const totalOf = (items) => items.reduce((a, x) => a + x.qty * x.price, 0);
export const saleName = (x) => x.items.map((i) => (i.qty > 1 ? `${i.name}×${i.qty}` : i.name)).join('、');

export function Sales({ id, q }) {
  const [kw, setKw] = useState(''), [max, setMax] = useState(60), k = norm(kw);
  const rows = S.sales.filter((x) => !k || norm([saleName(x), customerOf(x).name, customerOf(x).phone].join('|')).includes(k)).sort((a, b) => b.createdAt - a.createdAt);
  const today = S.sales.filter((x) => !x.voided && daysAgo(x.createdAt) === 0), current = S.sales.find((x) => x.id === id);
  return html`<section class="list"><${Head} title="料件" sub="k" kw=${kw} setKw=${setKw} hint="品名、客人、電話" action=${html`<a class="btn" href="#/k/new">賣配件</a>`} />
    ${!k && today.length > 0 && html`<p class="sum">今天賣了 <b>${money(today.reduce((a, x) => a + x.total, 0))}</b></p>`}
    <div class="slips" style="margin-top:12px">${rows.slice(0, max).map((x) => { const c = customerOf(x); return html`<${Slip} key=${x.id} href=${'#/k/' + x.id} on=${x.id === id} tint=${x.voided ? 'grey' : 'green'} zh stub=${showDate(x.createdAt)} sub=${x.voided ? '已作廢' : showTime(x.createdAt).split(' ')[1]} title=${saleName(x)} right=${money(x.total)}><span class="l2">${x.customerId ? `${c.name || '沒留姓名'}${c.phone ? ` ${showPhone(c.phone)}` : ''}` : '沒留客人資料'}</span></${Slip}>`; })}</div>
    ${rows.length > max && html`<button class="btn line more" onClick=${() => setMax(max + 100)}>再看 ${Math.min(100, rows.length - max)} 筆</button>`}
    ${rows.length === 0 && html`<div class="empty"><p>${k ? '找不到這筆銷售。' : '還沒有銷售紀錄。保護貼、充電線這些有建庫存的，都可以在這裡結帳。'}</p></div>`}
  </section>
  <${Pane} id=${id} empty="點左邊的銷售看內容">${id === 'new' ? html`<${NewSale} key=${q.toString()} partId=${q.get('p')} customerId=${q.get('c')} />` : current ? html`<${Sale} key=${id} x=${current} />` : html`<${Missing} what="這筆銷售" to="銷售" />`}</${Pane}>`;
}

function NewSale({ partId, customerId }) {
  const lineOf = (p) => ({ partId: p.id, name: p.name, qty: 1, price: String(p.price ?? '') });
  const [f, setF] = useState(() => {
    const c = S.byCustomer.get(customerId), p = S.byPart.get(partId);
    return { customerId: c?.id || '', phone: c?.phone || '', name: c?.name || '', line: c?.line || '', payBy: 'cash', items: p ? [lineOf(p)] : [] };
  });
  const [kw, setKw] = useState(''), [err, setErr] = useState('');
  const change = (patch) => { setErr(''); setF((o) => ({ ...o, ...patch })); };
  const k = norm(kw), stock = (id) => S.byPart.get(id)?.qty || 0;
  const hits = S.parts.filter((p) => (k ? norm([p.name, p.fit, p.cat, p.place].join('|')).includes(k) : p.cat === '配件') && !f.items.some((x) => x.partId === p.id))
    .sort((a, b) => (b.cat === '配件') - (a.cat === '配件') || (b.qty > 0) - (a.qty > 0) || a.name.localeCompare(b.name, 'zh-Hant', { numeric: true })).slice(0, k ? 12 : 8);
  const line = (id, patch) => change({ items: f.items.map((x) => (x.partId === id ? { ...x, ...patch } : x)) });
  const items = f.items.map((x) => ({ ...x, price: toNum(x.price) })), total = items.reduce((a, x) => a + x.qty * (x.price || 0), 0);
  const submit = () => {
    if (!items.length) return setErr('先選要賣的東西');
    if (items.some((x) => x.price == null)) return setErr('有品項沒填價錢');
    if (f.phone && !okPhone(f.phone)) return setErr('電話好像不對，看一下有沒有少打');
    const made = saleOps({ ...f, items });
    save(made.ops, `已結帳 ${money(total)}`);
    replace('k/' + made.id);
  };
  return html`<${BackBar} to="銷售" />
    <div class="sheet"><div class="top" data-tint="green"><div class="top-row"><h2>賣配件</h2>${total > 0 && html`<span class="big mid">${money(total)}</span>`}</div></div>
      <div class="sec"><h3>品項</h3>
        ${f.items.map((x) => html`<div class="item" key=${x.partId}><p>${x.name}</p><div class="item-num"><span class="step"><button aria-label="少一個" disabled=${x.qty <= 1} onClick=${() => line(x.partId, { qty: x.qty - 1 })}>−</button><b class="n">${x.qty}</b><button aria-label="多一個" disabled=${x.qty >= stock(x.partId)} onClick=${() => line(x.partId, { qty: x.qty + 1 })}>＋</button></span><label>單價<input class="n" inputmode="numeric" value=${x.price} onInput=${(e) => line(x.partId, { price: digits(e.target.value) })} /></label><b class="n">${money(x.qty * (toNum(x.price) || 0))}</b><button class="x" aria-label=${`拿掉 ${x.name}`} onClick=${() => change({ items: f.items.filter((y) => y.partId !== x.partId) })}>✕</button></div>${stock(x.partId) < 1 && html`<p class="fine2 alert">庫存顯示沒貨，結帳後會變成負的</p>`}</div>`)}
        <div class="find" style="margin:8px 0 6px"><input type="search" placeholder="找品項：保護貼、充電線…" aria-label="找品項" value=${kw} onInput=${(e) => setKw(e.target.value)} /></div>
        ${hits.map((p) => html`<button class="pick" key=${p.id} disabled=${p.qty <= 0} onClick=${() => { change({ items: [...f.items, lineOf(p)] }); setKw(''); }}><span><strong>${p.name}</strong><small>${p.qty > 0 ? `剩 ${p.qty} 個` : '沒庫存'}</small></span><span class="n">${p.price != null ? money(p.price) : ''}</span></button>`)}
        ${hits.length === 0 && html`<p class="fine">${k ? '找不到，換個關鍵字試試。' : '還沒有「配件」分類的料件，可以直接搜尋名稱。'}</p>`}</div>
      ${total > 0 && html`<div class="sec"><${Row} group label="怎麼收"><${PayBy} value=${f.payBy} onPick=${(payBy) => change({ payBy })} /></${Row}></div>`}
      <div class="sec"><h3>客人</h3><div class="rows"><${Who} f=${f} change=${change} line=${false} /></div><p class="fine">可以不填。有填的話，客人登入就看得到這筆。</p></div>
    </div>
    <div class="submit">${err && html`<p class="alert" role="alert" style="padding:6px 4px">${err}</p>`}<button class="btn full" onClick=${submit}>${total ? `結帳 ${money(total)}` : '結帳'}</button></div>`;
}

function Sale({ x }) {
  const c = customerOf(x), cost = x.items.reduce((a, i) => a + i.qty * i.cost, 0);
  const cancel = async () => {
    // 已經交班過的現金，退給客人的錢是從現在的錢櫃拿的
    const old = x.payBy !== 'bank' && counted(x.at || x.createdAt);
    const r = await ask({ title: '作廢這筆銷售？', body: '東西會加回庫存，報表和客人的紀錄也會拿掉。', ok: '作廢', red: true, check: old ? `從錢櫃退 ${money(x.total)} 現金給客人` : '' });
    if (!r) return;
    const ops = [up('sales', x.id, { voided: true }), ...(old && r.tick ? [cashOp('take', x.total, `退客人：${saleName(x)}`.slice(0, 60))] : [])];
    for (const i of x.items) if (S.byPart.has(i.partId)) ops.push(up('parts', i.partId, { qty: inc(i.qty) }), partMove(i.partId, { kind: 'void', delta: i.qty, saleId: x.id }));
    save(ops, '已作廢，庫存已加回');
  };
  return html`<${BackBar} to="銷售" />
    <div class="sheet"><div class="top" data-tint=${x.voided ? 'grey' : 'green'}><div class="top-row"><span class="big mid">${money(x.total)}</span><div class="who"><h2>${x.voided ? '已作廢' : '賣配件'}</h2><p>${showTime(x.createdAt)}</p></div></div></div>
      <div class="sec"><h3>品項</h3>${x.items.map((i, n) => html`<div class="used" key=${n}><div><p>${S.byPart.has(i.partId) ? html`<a href=${'#/p/' + i.partId}>${i.name}</a>` : i.name}</p><p class="n">${money(i.price)} × ${i.qty}</p></div><span></span><b class="n">${money(i.price * i.qty)}</b></div>`)}${can('cost') && html`<p class="fine" style="padding-top:8px">成本 <span class="n">${money(cost)}</span>，毛利 <span class="n">${money(x.total - cost)}</span></p>`}</div>
      <div class="sec"><${Row} group label="客人"><p class="static">${x.customerId && S.byCustomer.has(x.customerId) ? html`<a href=${'#/c/' + x.customerId}>${c.name || showPhone(c.phone)}</a>` : '沒留資料'}</p></${Row}>${!x.voided && html`<${Row} group label="怎麼收的"><${PayBy} value=${x.payBy} onPick=${(payBy) => save([up('sales', x.id, { payBy })], '已儲存')} /></${Row}>`}<${Row} group label="經手"><p class="static">${x.by}</p></${Row}></div></div>
    ${!x.voided && can('void') && html`<div class="foot"><span></span><button class="plain red" onClick=${cancel}>作廢這筆</button></div>`}`;
}
