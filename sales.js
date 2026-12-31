// sales.js：賣配件
import { BackBar, Head, Loading, Missing, Pane, PayBy, Row, S, Slip, Who, amt, ask, backend, can, customerOf, customerOps, daysAgo, findByPhone, finder, gone, html, inc, isCash, anyPart, logged, money, myName, now, nowT, okPhone, orderDone, partMove, partPath, payName, put, replace, save, showDate, showPhone, showTime, tagOf, toNum, up, useRef, useState, norm, toast } from './core.js?v=41';
import { cashOp, counted } from './money.js?v=41';
import { PrintButton, PrintSetup, saleSlip } from './paper.js?v=41';
import { ScanButton, tagsIn } from './camera.js?v=41';

export function saleOps(f) {
  const id = backend.newId();
  const who = f.phone || f.name.trim() ? customerOps({ ...f, name: f.name.trim() }) : { id: '', ops: [] };
  const items = f.items.map((x) => ({ ...(x.partId && { partId: x.partId }), name: x.name, qty: x.qty, price: x.price, cost: S.byPart.get(x.partId)?.cost ?? null }));
  const ops = [...who.ops, put('sales', id, { customerId: who.id, items, total: f.total ?? totalOf(items), payBy: f.payBy || 'cash', by: myName(), at: nowT(), createdAt: now() })];
  for (const x of items) if (x.partId) ops.push(up('parts', x.partId, { qty: inc(-x.qty) }), partMove(x.partId, { kind: 'sale', delta: -x.qty, saleId: id }));
  return { id, ops };
}
const totalOf = (items) => items.reduce((a, x) => a + x.qty * x.price, 0);
export const saleName = (x) => x.items.map((i) => (i.qty > 1 ? `${i.name}×${i.qty}` : i.name)).join('、');

export function Sales({ id, q }) {
  const [kw, setKw] = useState(''), [max, setMax] = useState(60), k = finder(kw);
  const rows = S.sales.filter((x) => !k || k(saleName(x), customerOf(x).name, customerOf(x).phone)).sort((a, b) => b.createdAt - a.createdAt);
  const today = S.sales.filter((x) => !x.voided && daysAgo(x.createdAt) === 0), current = S.sales.find((x) => x.id === id);
  return html`<section class="list"><${Head} title="庫存" sub="k" kw=${kw} setKw=${setKw} hint="品名、客人、電話" action=${html`<a class="btn" href="#/k/new">賣配件</a>`} />
    ${!k && today.length > 0 && html`<p class="sum">今天賣了 <b>${money(today.reduce((a, x) => a + x.total, 0))}</b></p>`}
    <div class="slips" style="margin-top:12px">${rows.slice(0, max).map((x) => { const c = customerOf(x); return html`<${Slip} key=${x.id} href=${'#/k/' + x.id} on=${x.id === id} tint=${x.voided ? 'grey' : 'green'} zh stub=${showDate(x.createdAt)} sub=${x.voided ? '已作廢' : showTime(x.createdAt).split(' ')[1]} title=${saleName(x)} right=${money(x.total)}><span class="l2">${tagOf(x) && `${tagOf(x)}，`}${x.customerId ? `${c.name || '沒留姓名'}${c.phone ? ` ${showPhone(c.phone)}` : ''}` : '沒留客人資料'}</span></${Slip}>`; })}</div>
    ${rows.length > max && html`<button class="btn line more" onClick=${() => setMax(max + 100)}>再看 ${Math.min(100, rows.length - max)} 筆</button>`}
    ${rows.length === 0 && html`<div class="empty"><p>${k ? '找不到這筆銷售。' : '還沒有銷售紀錄。保護貼、充電線這些有建庫存的，都可以在這裡結帳。'}</p></div>`}
  </section>
  <${Pane} id=${id} empty="點左邊的銷售看內容">${id === 'new' && q.get('o') && !S.all.orders ? html`<${Loading} />` : id === 'new' ? html`<${NewSale} key=${q.toString()} partId=${q.get('p')} customerId=${q.get('c')} orderId=${q.get('o')} />` : current ? html`<${Sale} key=${id} x=${current} />` : html`<${Missing} what="這筆銷售" to="銷售" />`}</${Pane}>`;
}

function NewSale({ partId, customerId, orderId }) {
  const order = useRef((S.all.orders || []).find((o) => o.id === orderId)).current; // 商城預訂的客人來拿了
  const lineOf = (p) => ({ key: p.id, partId: p.id, name: p.name, qty: 1, price: String(p.price ?? '') });
  const [f, setF] = useState(() => {
    if (order) { const old = findByPhone(order.phone), p = S.byPart.get(String(order.item).slice(2)); return { customerId: old?.id || '', phone: order.phone, name: old?.name || order.name, line: '', payBy: 'cash', all: '', items: [{ ...(p ? lineOf(p) : { key: 'o', name: order.title, price: String(order.price) }), qty: order.qty }] }; } // 價錢照現在的庫存，客人送來的只當參考
    const c = S.byCustomer.get(customerId), p = S.byPart.get(partId);
    return { customerId: c?.id || '', phone: c?.phone || '', name: c?.name || '', line: c?.line || '', payBy: 'cash', all: '', items: p ? [lineOf(p)] : [] };
  });
  const [kw, setKw] = useState(''), [err, setErr] = useState('');
  const change = (patch) => { setErr(''); setF((o) => ({ ...o, ...patch })); };
  const k = finder(kw), stock = (x) => (x.partId ? S.byPart.get(x.partId)?.qty || 0 : 999);
  const hits = S.parts.filter((p) => (k ? k(p.name, p.fit, p.cat, p.place) : p.cat === '配件') && !f.items.some((x) => x.partId === p.id))
    .sort((a, b) => (b.cat === '配件') - (a.cat === '配件') || (b.qty > 0) - (a.qty > 0) || a.name.localeCompare(b.name, 'zh-Hant', { numeric: true })).slice(0, k ? 12 : 8);
  const line = (key, patch) => change({ items: f.items.map((x) => (x.key === key ? { ...x, ...patch } : x)), all: '' });
  const items = f.items.map(({ key: _, ...x }) => ({ ...x, name: x.name.trim(), price: toNum(x.price) })), sum = items.reduce((a, x) => a + x.qty * (x.price || 0), 0), total = toNum(f.all) ?? sum;
  // 掃架上的標籤：沒有就加一項，已經有就多一個。別家店的標籤，找這家店同名的
  const scanned = (x) => {
    const tag = S.byPart.get(x.slice(2)), p = x[0] === 'p' && tag && (S.parts.find((y) => y.id === tag.id) || S.parts.find((y) => norm(y.name) === norm(tag.name)));
    if (!p) return toast(x[0] === 'n' ? '這是標了 NG 的，要退給廠商，不能賣' : x[0] === 'p' ? '找不到這個料件，可能刪掉了' : '這不是配件的標籤。手機要到「手機」那邊賣', { bad: true });
    const had = f.items.find((i) => i.partId === p.id);
    if (had) line(had.key, { qty: had.qty + 1 }); else change({ items: [...f.items, lineOf(p)], all: '' });
    toast(`${p.name}${had ? `，${had.qty + 1} 個` : ''}`);
  };
  const submit = () => {
    if (!items.length) return setErr('先選要賣的東西');
    if (items.some((x) => !x.name)) return setErr('有品項沒寫名稱');
    if (items.some((x) => x.price == null)) return setErr('有品項沒填價錢');
    if (f.phone && !okPhone(f.phone)) return setErr('電話好像不對，看一下有沒有少打');
    const made = saleOps({ ...f, items, total });
    save([...made.ops, ...(order ? orderDone(order.id) : [])], `已結帳 ${money(total)}`);
    replace('k/' + made.id);
  };
  return html`<${BackBar} to="銷售" />
    <div class="sheet"><div class="top" data-tint="green"><div class="top-row"><h2>賣配件</h2>${total > 0 && html`<span class="big mid">${money(total)}</span>`}</div></div>
      <div class="sec"><h3>品項</h3>
        ${f.items.map((x) => html`<div class="item" key=${x.key}>${x.partId ? html`<p>${x.name}</p>` : html`<input class="free" aria-label="品名" maxlength="60" placeholder="品名，例：資料轉移、貼膜工錢" value=${x.name} onInput=${(e) => line(x.key, { name: e.target.value })} />`}<div class="item-num"><span class="step"><button aria-label="少一個" disabled=${x.qty <= 1} onClick=${() => line(x.key, { qty: x.qty - 1 })}>−</button><b class="n">${x.qty}</b><button aria-label="多一個" onClick=${() => line(x.key, { qty: x.qty + 1 })}>＋</button></span><label>單價<input class="n" inputmode="numeric" value=${x.price} onInput=${(e) => line(x.key, { price: amt(e.target.value) })} /></label><b class="n">${money(x.qty * (toNum(x.price) || 0))}</b><button class="x" aria-label=${`拿掉 ${x.name}`} onClick=${() => change({ items: f.items.filter((y) => y.key !== x.key), all: '' })}>✕</button></div>${x.qty > stock(x) && html`<p class="fine2 alert">庫存顯示${stock(x) > 0 ? `只剩 ${stock(x)} 個` : '沒貨'}，結帳後會變成負的，有空再盤點</p>`}</div>`)}
        <div class="find withscan" style="margin:8px 0 6px"><input type="search" placeholder="找品項：保護貼、充電線…" aria-label="找品項" value=${kw} onInput=${(e) => setKw(e.target.value)} /><${ScanButton} title="掃配件的標籤" hint="把標籤上的 QR 碼放進框裡" read=${tagsIn} onCode=${scanned} /></div>
        ${hits.map((p) => html`<button class="pick" key=${p.id} onClick=${() => { change({ items: [...f.items, lineOf(p)], all: '' }); setKw(''); }}><span><strong>${p.name}</strong><small>${p.qty > 0 ? `剩 ${p.qty} 個` : '沒庫存'}</small></span><span class="n">${p.price != null ? money(p.price) : ''}</span></button>`)}
        ${hits.length === 0 && html`<p class="fine">${k ? '找不到，換個關鍵字試試。' : '還沒有配件，可以直接搜尋料件的名稱。'}</p>`}
        <p style="padding:6px 0 12px"><button class="plain" onClick=${() => { change({ items: [...f.items, { key: 'x' + Math.random(), name: kw.trim(), qty: 1, price: '' }], all: '' }); setKw(''); }}>沒建庫存的，自己打品名</button></p></div>
      ${sum > 0 && html`<div class="sec"><${Row} label="總共收" hint=${total !== sum ? `原價 ${money(sum)}，${total < sum ? '少收' : '多收'} ${money(Math.abs(total - sum))}` : '算便宜的話，直接改這裡'}><input class="n" inputmode="numeric" placeholder=${String(sum)} value=${f.all} onInput=${(e) => change({ all: amt(e.target.value) })} /></${Row}><${Row} group label="怎麼收"><${PayBy} value=${f.payBy} onPick=${(payBy) => change({ payBy })} /></${Row}></div>`}
      <div class="sec"><h3>客人</h3><div class="rows"><${Who} f=${f} change=${change} line=${false} /></div><p class="fine">可以不填。有填的話，客人登入就看得到這筆。</p></div>
    </div>
    <div class="submit">${err && html`<p class="alert" role="alert" style="padding:6px 4px">${err}</p>`}<button class="btn full" onClick=${submit}>${total ? `結帳 ${money(total)}` : '結帳'}</button></div>`;
}

function Sale({ x }) {
  const c = customerOf(x), cost = x.items.reduce((a, i) => a + i.qty * (i.cost || 0), 0), full = totalOf(x.items);
  const cancel = async () => {
    // 已經交班過的現金，退給客人的錢是從現在的錢櫃拿的
    const old = isCash(x.payBy) && counted(x.at || x.createdAt);
    const r = await ask({ still: () => !S.sales.find((y) => y.id === x.id)?.voided, title: '作廢這筆銷售？', body: '東西會加回庫存，報表和客人的紀錄也會拿掉。', ok: '作廢', red: true, check: old ? `從錢櫃退 ${money(x.total)} 現金給客人` : '' });
    if (!r) return;
    const ops = [up('sales', x.id, { voided: true, gone: gone() }), ...(old && r.tick ? [cashOp('take', x.total, `退客人：${saleName(x)}`.slice(0, 60), [{ t: x.at || x.createdAt, v: x.total }])] : [])];
    for (const i of x.items) if (anyPart(i.partId)) ops.push(up('parts', i.partId, { qty: inc(i.qty) }), partMove(i.partId, { kind: 'void', delta: i.qty, saleId: x.id }));
    save(ops, '已作廢，庫存已加回');
  };
  return html`<${BackBar} to="銷售" />
    <div class="sheet"><div class="top" data-tint=${x.voided ? 'grey' : 'green'}><div class="top-row"><span class="big mid">${money(x.total)}</span><div class="who"><h2>${x.voided ? '已作廢' : '賣配件'}</h2><p>${showTime(x.createdAt)}</p></div></div></div>
      <div class="sec"><h3>品項</h3>${x.items.map((i, n) => html`<div class="used" key=${n}><div><p>${S.byPart.has(i.partId) ? html`<a href=${'#/' + partPath(S.byPart.get(i.partId))}>${i.name}</a>` : i.name}</p><p class="n">${money(i.price)} × ${i.qty}</p></div><span></span><b class="n">${money(i.price * i.qty)}</b></div>`)}${full !== x.total && html`<div class="due"><span>原價 ${money(full)}</span><span class="n">${money(x.total)}</span></div>`}${can('cost') && html`<p class="fine" style="padding-top:8px">成本 <span class="n">${money(cost)}</span>，毛利 <span class="n">${money(x.total - cost)}</span></p>`}</div>
      <div class="sec"><${Row} group label="客人"><p class="static">${x.customerId && S.byCustomer.has(x.customerId) ? html`<a href=${'#/c/' + x.customerId}>${c.name || showPhone(c.phone)}</a>` : '沒留資料'}</p></${Row}>${!x.voided && html`<${Row} group label="怎麼收的"><${PayBy} value=${x.payBy} onPick=${(payBy) => save([up('sales', x.id, { payBy, log: logged('edit', `收法從${payName(x.payBy)}改成${payName(payBy)}`) })], '已儲存')} /></${Row}>`}<${Row} group label="經手"><p class="static">${x.by}</p></${Row}></div></div>
    ${!x.voided && html`<div class="foot"><span class="acts"><${PrintButton} label="印收據" job=${(s) => saleSlip(s, x)} /><${PrintSetup} /></span>${can('void') && html`<button class="plain red" onClick=${cancel}>作廢這筆</button>`}</div>`}`;
}
