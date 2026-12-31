// purchases.js：拍照進貨、進貨單、廠商
import { Auto, BackBar, Chips, DateIn, Head, Missing, Modal, Pane, PayBy, Row, S, Slip, amt, anyPart, ask, backend, can, canStock, countOf, cx, dayAt, digits, findVendor, finder, go, gone, guessCat, html, inc, likeness, logged, matchPart, money, myName, ngStage, norm, now, nowT, onWay, partMove, partPath, payName, push, put, replace, sameStore, save, showDate, showPhone, tagOf, toNum, up, useEffect, useMemo, useRef, useState, vendorName, vendorOps, ymd } from './core.js?v=41';
import { counted } from './money.js?v=41';
import { Lens, shrink } from './camera.js?v=41';

// 進貨單 → 一次完成：廠商建檔、料件建檔或加庫存、更新進價、寫進出紀錄、存照片
export function purchaseOps(f) {
  const id = backend.newId(), v = vendorOps(f.vendor), ops = [...v.ops], items = [], made = new Map(), owed = new Map();
  for (const it of f.items) {
    const key = norm(it.name), word = norm(it.slip || it.name);
    for (const p of S.parts) if (p.id !== it.partId && p.alias?.includes(word)) ops.push(up('parts', p.id, { alias: p.alias.filter((x) => x !== word) })); // 上次認成別的，這次改過來了
    let partId = it.partId || made.get(key);
    if (partId) {
      const patch = { qty: inc(it.qty), ...(v.id ? { vendorId: v.id, vendor: v.name } : {}) };
      if (it.cost) patch.cost = it.cost; // 贈品 0 元的不要把進價蓋掉
      // 單子上的寫法跟庫存名稱不同時記下來，下次同一個寫法就會自動對到
      const known = S.byPart.get(partId);
      if (known && it.slip && norm(it.slip) !== norm(known.name)) patch.alias = push(norm(it.slip));
      if (known?.ordered) { const left = (owed.get(partId) ?? known.ordered.qty) - it.qty; owed.set(partId, left); patch.ordered = left > 0 ? { ...known.ordered, qty: left } : null; } // 叫的到了，從「叫了，還沒到」扣掉
      ops.push(up('parts', partId, patch));
    } else {
      partId = backend.newId();
      made.set(key, partId);
      ops.push(put('parts', partId, { name: it.name, cat: it.cat || guessCat(it.name), fit: it.fit || '', qty: it.qty, min: it.min ?? 0, ...(it.keep != null && { keep: it.keep }), cost: it.cost ?? null, price: it.price ?? null, place: it.place || '', vendorId: v.id, vendor: v.name, note: '', createdAt: now() }));
    }
    ops.push(partMove(partId, { name: S.byPart.get(partId)?.name || it.name, kind: 'in', delta: it.qty, vendor: v.name, purchaseId: id }));
    items.push({ partId, name: S.byPart.get(partId)?.name || it.name, qty: it.qty, cost: it.cost ?? null, was: S.byPart.get(partId)?.cost ?? null });
  }
  const at = dayAt(f.date, 12) || nowT();
  ops.push(put('purchases', id, { vendorId: v.id, vendor: v.name, no: f.no || '', date: f.date, at, items, total: sumOf(items) + extraSum(f.extras), ...(f.extras?.length && { extras: f.extras }), paidAt: f.paid ? payDay(f.paidOn) : null, payBy: f.payBy || 'cash', photo: !!f.photo, note: '', by: myName(), createdAt: now() }));
  if (f.photo) ops.push({ op: 'set', path: ['photos', id], data: { img: f.photo, at: now() } });
  return { id, ops, partIds: items.map((x) => x.partId) };
}
// 支出算在付款那天。單子常常是前幾天開的，所以預設是今天，不是單子上的日期
// 付過的改付款日：改回原本那天，就用原本的時間，不然已經交過班的那筆，錢櫃會再扣一次
const paidOn = (x, day) => [x.paidFirst, x.paidAt, x.createdAt].find((t) => t && ymd(t) === day) || payDay(day);
export const payDay = (day) => (!day || day >= ymd() ? nowT() : dayAt(day, 12));
// 付款三選一：現金、轉帳、還沒付
export const PayChips = ({ f, change }) => html`<${Chips} options=${['cash', 'bank', 'owe']} value=${!f.paid ? 'owe' : f.payBy === 'bank' ? 'bank' : 'cash'} names=${(k) => ({ cash: '付現金', bank: '轉帳', owe: '還沒付' })[k]} onPick=${(v) => v && change(v === 'owe' ? { paid: false } : { paid: true, payBy: v })} />`;
const sumOf = (items) => items.reduce((a, x) => a + (x.qty || 0) * (x.cost || 0), 0);

// ── 運費、補貼、折扣、稅 ──
// 這些不是料件，不進庫存，只算進總金額。amount 帶正負號，扣掉的是負的
export const extraSum = (list) => (list || []).reduce((a, x) => a + (x.amount || 0), 0);
const FEE = /運(?!動)|郵資|寄|宅配|快遞|物流|車資|補貼|補助|折(?!疊)|抵扣|扣抵|減免|抹零|去尾|尾數|零頭|回饋|優惠|點數|稅|手續費|服務費|代收|代墊|訂金|差額/;
const LESS = /補貼|補助|折|抵|減免|抹零|去尾|尾數|零頭|回饋|優惠|點數|退|訂金/;
// 名稱裡有英文或型號的是商品，例如「iPhone 13 電池（優惠組）」
export const feeLike = (name) => { const t = String(name || '').replace(/[\d.]+\s*%/g, ''); return FEE.test(t) && !/[a-z]{2,}|\d{2,}/i.test(t); };
const some = () => Math.random().toString(36).slice(2);
const feeRow = (name, off, amount = '') => ({ key: some(), name, off, amount: String(amount) });
const feesOf = (list) => list.filter((x) => toNum(x.amount)).map((x) => ({ name: x.name.trim() || (x.off ? '折扣' : '運費'), amount: (x.off ? -1 : 1) * toNum(x.amount) }));

// 讀出來的單子分成料件和運費折扣。單價或數量是負的一定不是進貨；加起來跟總金額對不上，就看是不是把扣的讀成加的
const many = (x) => (x.qty == null ? 1 : Math.max(0, Math.round(x.qty))); // 數量 0（缺貨）不要變成 1，入庫時會請人填
export function sortSlip({ items, extras, total }) {
  const goods = [], fees = [], fee = (name, amount) => { const n = Math.abs(Math.round(amount || 0)); if (n) fees.push({ name: String(name).trim().slice(0, 30), n, sign: amount < 0 || LESS.test(name) ? -1 : 1 }); };
  for (const x of items || []) {
    if (!x?.name) continue;
    const qty = x.qty == null ? 1 : x.qty, less = x.price < 0 || qty < 0;
    if (less || (feeLike(x.name) && qty <= 1)) fee(x.name, (less ? -1 : 1) * Math.abs((x.price || 0) * (qty || 1))); else goods.push(x);
  }
  const seen = fees.map((x) => norm(x.name) + x.n); // 同一列兩邊都寫了，只算一次
  for (const x of extras || []) if (x?.name && !seen.includes(norm(x.name) + Math.abs(Math.round(x.amount || 0)))) fee(x.name, x.amount);
  const left = total == null ? null : Math.round(total) - goods.reduce((a, x) => a + many(x) * Math.round(x.price || 0), 0);
  if (left != null && fees.length <= 8) {
    let best = null;
    for (let m = 0; m < 1 << fees.length; m++) {
      const flips = fees.filter((_, i) => (m >> i) & 1).length;
      if ((!best || flips < best.flips) && fees.reduce((a, x, i) => a + ((m >> i) & 1 ? -1 : 1) * x.sign * x.n, 0) === left) best = { m, flips };
    }
    if (best) fees.forEach((x, i) => { if ((best.m >> i) & 1) x.sign = -x.sign; });
  }
  return { goods, fees: fees.map((x) => feeRow(x.name, x.sign < 0, x.n)) };
}
function Fees({ list, onChange, children }) {
  const edit = (key, patch) => onChange(list.map((x) => (x.key === key ? { ...x, ...patch } : x)));
  return html`${list.map((x) => html`<div class="item" key=${x.key}><input class="free" aria-label="名稱" maxlength="30" placeholder="例：運費、折扣" value=${x.name} onInput=${(e) => edit(x.key, { name: e.target.value })} />
      <div class="item-num"><${Chips} options=${['less', 'more']} names=${(k) => (k === 'less' ? '扣掉' : '加上')} value=${x.off ? 'less' : 'more'} onPick=${(k) => k && edit(x.key, { off: k === 'less' })} /><label>金額<input class="n" inputmode="numeric" value=${x.amount} onInput=${(e) => edit(x.key, { amount: amt(e.target.value, 7) })} /></label><b class="n">${money((x.off ? -1 : 1) * (toNum(x.amount) || 0))}</b><button class="x" aria-label=${`刪掉 ${x.name || '這一筆'}`} onClick=${() => onChange(list.filter((y) => y.key !== x.key))}>✕</button></div></div>`)}
    <p class="adds">${children}<button class="plain" onClick=${() => onChange([...list, feeRow('運費', false)])}>加運費</button><button class="plain" onClick=${() => onChange([...list, feeRow('折扣', true)])}>扣折扣</button></p>`;
}
const brief = (items) => (items || []).map((x) => x.name).join('、');

// ── 照片 ──
let snapped = null;
export function SnapButton({ label = '拍照進貨' }) {
  const [on, setOn] = useState(false);
  const take = (file) => { setOn(false); snapped = file; const to = 'i/new?s=' + nowT(); if (S.route.tab === 'i' && S.route.id === 'new') replace(to); else go(to); };
  return html`<button type="button" class="btn snapbtn" onClick=${() => setOn(true)}><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M3 7.5h4l1.5-2.5h7L17 7.5h4V19H3z"/><circle cx="12" cy="13" r="3.5"/></svg>${label}</button>${on && html`<${Lens} title="拍進貨單" hint="整張單放進畫面，字看得清楚就按下去" onFile=${take} onClose=${() => setOn(false)} />`}`;
}

export function Purchases({ id }) {
  const [tab, setTab] = useState('all'), [kw, setKw] = useState(''), [max, setMax] = useState(60);
  const all = S.purchases.filter((x) => !x.voided), owe = all.filter((x) => !x.paidAt), k = finder(kw);
  const rows = (k ? S.purchases.filter((x) => k(vendorName(x), x.no, brief(x.items), x.date)) : tab === 'owe' ? owe : tab === 'void' ? S.purchases.filter((x) => x.voided) : all).sort((a, b) => b.at - a.at || b.createdAt - a.createdAt);
  const current = S.purchases.find((x) => x.id === id);
  return html`<section class="list">
    <${Head} title="庫存" sub="i" kw=${kw} setKw=${setKw} hint="廠商、單號、品名" tab=${tab} setTab=${setTab} action=${html`<div class="acts"><${SnapButton} /><a class="btn line" href="#/i/new">手動</a></div>`}
      tabs=${[['all', '全部', all.length], ['owe', '還沒付', owe.length], ['void', '已作廢']]} />
    ${tab === 'owe' && owe.length > 0 && html`<p class="sum">還欠廠商 <b>${money(owe.reduce((a, x) => a + x.total, 0))}</b></p>`}
    <div class="slips" style="margin-top:12px">${rows.slice(0, max).map((x) => html`<${Slip} key=${x.id} href=${'#/i/' + x.id} on=${x.id === id} tint=${x.voided ? 'grey' : x.paidAt ? 'blue' : 'yellow'} zh stub=${showDate(x.date)} sub=${x.voided ? '已作廢' : x.paidAt ? '已付' : '還沒付'} title=${vendorName(x) || '沒填廠商'} right=${money(x.total)}>
      <span class="l2 wrap2">${tagOf(x) && `${tagOf(x)}，`}${x.items.length} 項：${brief(x.items)}</span>${x.no && html`<span class="l2">單號 ${x.no}</span>`}</${Slip}>`)}</div>
    ${rows.length > max && html`<button class="btn line more" onClick=${() => setMax(max + 100)}>再看 ${Math.min(100, rows.length - max)} 張</button>`}
    ${rows.length === 0 && html`<div class="empty"><p>${k ? '找不到這張進貨單。' : tab === 'owe' ? '沒有欠款。' : tab === 'void' ? '沒有作廢的單。' : '還沒有進貨單。拍一張廠商給的單子就會自動建好。'}</p></div>`}
  </section>
  <${Pane} id=${id} empty="點左邊的進貨單看內容">${id === 'new' ? html`<${NewPurchase} key=${S.route.q.get('s') || S.route.q.get('o') || 'hand'} fromPhoto=${!!S.route.q.get('s')} />` : current ? html`<${Purchase} key=${id} x=${current} />` : html`<${Missing} what="這張進貨單" to="進貨單" />`}</${Pane}>`;
}

const blank = () => ({ key: some(), name: '', slip: '', qty: '1', cost: '', partId: '', maybe: '' });

function NewPurchase({ fromPhoto }) {
  const [f, setF] = useState(() => {
    const from = S.route.q.get('o'), came = from == null ? [] : S.parts.filter((p) => onWay(p) && vendorName(p) === from); // 「建議叫貨」的「到貨了」：叫的那幾樣先填好
    return { vendor: from || '', no: '', date: ymd(), paid: true, payBy: 'cash', paidOn: '', total: null, extras: [], items: fromPhoto ? [] : came.length ? came.map((p) => ({ ...blank(), name: p.name, partId: p.id, qty: String(onWay(p)), cost: p.cost == null ? '' : String(p.cost) })) : [blank()] };
  });
  const sent = useRef(false); // 連點兩下只算一次
  const [photo, setPhoto] = useState(''), [busy, setBusy] = useState(fromPhoto), [note, setNote] = useState(''), [err, setErr] = useState(''), [big, setBig] = useState(false);
  const change = (patch) => { setErr(''); setF((o) => ({ ...o, ...patch })); };
  const line = (key, patch) => change({ items: f.items.map((x) => (x.key === key ? { ...x, ...patch } : x)) });

  useEffect(() => {
    if (!fromPhoto) return;
    const file = snapped; snapped = null;
    if (!file) { setBusy(false); setF((o) => ({ ...o, items: [blank()] })); return; }
    let on = true;
    (async () => {
      try {
        const large = await shrink(file, 2000, 0.85);
        if (on) setPhoto(large);
        const r = await backend.readSlip(large);
        if (!on) return;
        r.total = Math.round(r.total) || null; // 0 就是沒讀到
        const { goods, fees } = sortSlip(r), items = goods.slice(0, 80).map((x) => {
          const spec = String(x.spec || '').replace(/[【】\[\]]/g, '').trim();
          const name = String(x.name).replace(/\s+/g, ' ').trim().slice(0, 60) + (spec ? `（${spec.slice(0, 30)}）` : '');
          const hit = matchPart(name);
          return { ...blank(), name: hit?.sure ? hit.part.name : name, slip: name, qty: String(many(x)), cost: x.price == null ? '' : String(Math.round(x.price)), partId: hit?.sure ? hit.part.id : '', maybe: hit && !hit.sure ? hit.part.id : '' };
        });
        const known = findVendor(r.vendor);
        setF((o) => ({ ...o, vendor: known?.name || r.vendor || '', no: r.no || '', date: /^\d{4}-\d\d-\d\d$/.test(r.date || '') && r.date <= ymd() && r.date > ymd(nowT() - 400 * 864e5) ? r.date : o.date, total: r.total, extras: fees, items: items.length ? items : [blank()] }));
        setNote(items.length ? '' : '照片裡沒讀到品項，請手動輸入，或拍近一點、拍正再試一次。');
      } catch (e) {
        console.error(e);
        if (!on) return;
        setF((o) => ({ ...o, items: o.items.length ? o.items : [blank()] }));
        const t = String(e.message || '');
        setNote(e.code === 'ai/off' ? '自動辨識還沒開通，照片會留著，內容先手動輸入。' : /429|quota|exhausted/i.test(t) ? '今天的免費辨識次數用完了，明天會恢復。照片會留著，內容先手動輸入。' : '這次沒讀出來，照片會留著。可以重拍，或手動輸入。');
      }
      if (on) setBusy(false);
    })();
    return () => { on = false; };
  }, []);

  const items = f.items.filter((x) => x.name.trim()).map((x) => ({ ...x, name: x.name.trim(), qty: toNum(x.qty) || 0, cost: toNum(x.cost) }));
  const extras = feesOf(f.extras), sum = sumOf(items) + extraSum(extras), off = f.total != null && sum !== f.total;
  const twin = f.no && S.purchases.find((x) => !x.voided && norm(x.no) === norm(f.no) && norm(vendorName(x)) === norm(f.vendor));
  const fresh = f.vendor.trim() && !findVendor(f.vendor);

  const submit = async () => {
    if (sent.current) return;
    if (!items.length) return setErr('至少要有一項');
    if (items.some((x) => !x.qty)) return setErr('有品項沒填數量');
    if (twin && !(await ask({ title: `單號 ${f.no} 進過了`, body: `${showDate(twin.date)} 已經有一張 ${vendorName(twin)} 的同號單子（${money(twin.total)}）。再進一次，庫存會多加一遍。`, ok: '還是要進貨', red: true }))) return;
    if (sum < 0) return setErr('扣掉的比貨款還多，檢查一下');
    let more = extras;
    if (off) { // 跟單子上的總金額對不上，問清楚再存
      const a = await ask({ title: `跟單子差 ${money(Math.abs(f.total - sum))}`, body: `單子上寫 ${money(f.total)}，這裡加起來是 ${money(sum)}。`, ok: `照單子 ${money(f.total)}`, alt: `照這裡 ${money(sum)}` });
      if (!a) return;
      if (!a.alt) more = [...extras, { name: '差額', amount: f.total - sum }];
    }
    const total = sumOf(items) + extraSum(more);
    if (sent.current) return;
    sent.current = true;
    let keep = photo;
    try { // 存檔用小一點的圖，一張大約 200KB
      const blob = keep && (await (await fetch(photo)).blob());
      if (blob) keep = await shrink(blob, 1400, 0.6);
      if (blob && keep.length > 900000) keep = await shrink(blob, 1000, 0.5);
    } catch (e) { // 手機記憶體不夠時會縮不了，讓他再按一次
      console.error(e);
      sent.current = false;
      return setErr('照片處理不了，再按一次入庫。還是不行的話，關掉其他分頁再試');
    }
    const made = purchaseOps({ ...f, vendor: f.vendor, items, extras: more, photo: keep });
    save(made.ops, `${items.length} 項已入庫，${f.paid ? `支出 ${money(total)} 記在${!f.paidOn || f.paidOn === ymd() ? '今天' : ' ' + showDate(f.paidOn)}` : '還沒付款，先不算支出'}`);
    replace('i/' + made.id);
  };

  return html`<${BackBar} to="進貨單" />
    <div class="sheet"><div class="top" data-tint="blue"><div class="top-row"><h2>${busy ? '正在看這張單…' : fromPhoto ? '確認內容，沒問題就入庫' : '手動進貨'}</h2>${!busy && sum > 0 && html`<span class="big mid">${money(sum)}</span>`}</div></div>
      ${photo && html`<button class=${cx('shot', busy && 'busy', big && 'open')} aria-label=${big ? '縮小照片' : '放大照片'} onClick=${() => setBig(!big)}><img src=${photo} alt="進貨單照片" /></button>`}
      ${busy ? html`<p class="wait" role="status">大概要幾秒鐘</p>` : html`
      ${note && html`<div class="note warn" style="margin-top:12px"><p style="margin:0">${note}</p></div>`}
      <div class="sec">
        <${Row} label="廠商" hint=${fresh ? '新廠商，會自動加進名單' : ''}><input list="vendors" maxlength="40" placeholder="廠商名稱" value=${f.vendor} onInput=${(e) => change({ vendor: e.target.value })} /></${Row}>
        <${Row} label="單號" bad hint=${twin ? `這個單號 ${showDate(twin.date)} 進過了` : ''}><input class="n" maxlength="40" placeholder="選填" value=${f.no} onInput=${(e) => change({ no: e.target.value })} /></${Row}>
        <${Row} label="單子日期"><${DateIn} value=${f.date} onPick=${(date) => change({ date })} /></${Row}>
        <${Row} group label="付款"><${PayChips} f=${f} change=${change} /></${Row}>
        ${f.paid && html`<${Row} label="付款日" hint=${!f.paidOn || f.paidOn === ymd() ? '支出會記在今天' : `支出會記在 ${showDate(f.paidOn)}`}><${DateIn} value=${f.paidOn || ymd()} onPick=${(day) => change({ paidOn: day === ymd() ? '' : day })} /></${Row}>`}</div>
      <div class="sec"><h3>品項</h3>${f.items.map((x) => { const maybe = x.maybe && S.byPart.get(x.maybe), linked = x.partId && S.byPart.get(x.partId); return html`<div class="item" key=${x.key}>
          <textarea rows="1" aria-label="品名" placeholder="品名" maxlength="90" value=${x.name} onInput=${(e) => { const name = e.target.value.replace(/\n/g, ''); const hit = matchPart(name); line(x.key, { name, partId: hit?.sure ? hit.part.id : '', maybe: hit && !hit.sure ? hit.part.id : '' }); }}></textarea>
          <div class="item-num"><label>數量<input class="n" inputmode="numeric" value=${x.qty} onInput=${(e) => line(x.key, { qty: digits(e.target.value).slice(0, 5) })} /></label><label>單價<input class="n" inputmode="numeric" value=${x.cost} onInput=${(e) => line(x.key, { cost: amt(e.target.value, 7) })} /></label><b class="n">${money((toNum(x.qty) || 0) * (toNum(x.cost) || 0))}</b><button class="x" aria-label=${`刪掉 ${x.name || '這一項'}`} onClick=${() => change({ items: f.items.filter((y) => y.key !== x.key) })}>✕</button></div>${/\.\d*[1-9]/.test(x.cost) && html`<p class="fine2 alert">單價只算整數，這一項是 ${money((toNum(x.qty) || 0) * toNum(x.cost))}。差的錢用下面的「加運費」「扣折扣」補。</p>`}
          ${linked ? html`<p class="fine2">${x.slip && norm(x.slip) !== norm(linked.name) ? `單子上寫「${x.slip}」，` : ''}加到現有庫存（目前 ${linked.qty} 個）<button class="plain" onClick=${() => line(x.key, { partId: '', maybe: '', name: x.slip || x.name })}>改成新料件</button></p>`
            : maybe ? html`<p class="fine2">跟「${maybe.name}」是同一個嗎？<button class="plain" onClick=${() => line(x.key, { partId: maybe.id, name: maybe.name, maybe: '' })}>是，加進去</button></p>`
              : x.name.trim() && html`<p class="fine2">${guessCat(x.name) === '配件' ? '新配件，會放到「配件」那一頁' : `新料件，分類「${guessCat(x.name)}」`}</p>`}</div>`; })}
        <${Fees} list=${f.extras} onChange=${(extras) => change({ extras })}><button class="plain" onClick=${() => change({ items: [...f.items, blank()] })}>再加一項</button></${Fees}>
        <div class="due"><span>合計</span><span class="n">${money(sum)}</span></div>
        ${f.total != null && html`<p class=${cx('fine', off && 'alert')}>${off ? `單子上寫的總金額是 ${money(f.total)}，差 ${money(Math.abs(f.total - sum))}，檢查一下數量、單價、運費和折扣。` : `跟單子上的總金額 ${money(f.total)} 一致。`}</p>`}</div>`}
    </div>
    ${!busy && html`<div class="submit">${err && html`<p class="alert" role="alert" style="padding:6px 4px">${err}</p>`}<button class="btn full" onClick=${submit}>${items.length ? `入庫 ${items.length} 項，${money(sum)}` : '入庫'}</button></div>`}`;
}

// 存好的單補改運費、折扣
function FeeDialog({ x, onClose }) {
  const [list, setList] = useState(() => (x.extras || []).map((e) => feeRow(e.name, e.amount < 0, Math.abs(e.amount)))), extras = feesOf(list), total = sumOf(x.items) + extraSum(extras);
  return html`<${Modal} title="運費、折扣" onClose=${onClose} end=${html`<button class="btn full" disabled=${total < 0} onClick=${() => { if (JSON.stringify(extras) !== JSON.stringify(x.extras || [])) save([up('purchases', x.id, { extras, total, ...(total !== x.total && { log: totalLog(x, total) }) })], '已儲存'); onClose(); }}>存起來，合計 ${money(total)}</button>`}>
    <p class="fine">不是料件的錢放這裡，只算進總金額，不進庫存。</p><${Fees} list=${list} onChange=${setList} /></${Modal}>`;
}
// 單子上的料件認錯了。通常是同一樣東西，廠商這次的寫法不一樣，被當成新的：改成庫存裡對的那一個。
// 數量搬過去，錢不動。以前沒有這個，只能刪掉重複的、再手動進貨一次，支出就會算兩遍
function WrongPart({ x, first, onClose }) {
  const [at, setAt] = useState(first ?? (x.items.length > 1 ? null : 0)), [kw, setKw] = useState(''), it = x.items[at], was = it && anyPart(it.partId), k = finder(kw);
  const used = was ? Math.max(0, it.qty - Math.max(0, was.qty)) : 0, guess = it && matchPart(it.name, it.partId)?.part;
  const rows = !it ? [] : S.all.parts.filter((p) => p.id !== it.partId && sameStore(p, x) && (!k || k(p.name, p.fit, p.cat, p.place, vendorName(p)))).map((p) => [p === guess ? 2 : likeness(p.name, it.name), p]).sort((a, b) => b[0] - a[0]).slice(0, 30).map(([, p]) => p);
  const born = was && S.byPart.has(was.id) && can('void') && Math.abs(was.createdAt - x.createdAt) < 5000 && was.qty === it.qty; // 這張單才建的、還沒動過：搬走就不用留著
  const pick = async (to) => {
    if (!(await ask({ still: () => { const y = S.purchases.find((z) => z.id === x.id); return !!y && !y.voided && y.items[at]?.partId === it.partId; }, title: '改成這一個？', body: `「${it.name}」的 ${it.qty} 個，會算到「${to.name}」的庫存（現在 ${to.qty} 個）。${born ? '重複的那一項會拿掉。' : ''}這張單的金額不變，報表不會多算。`, ok: '對，改過去' }))) return;
    const items = x.items.map((y, i) => (i === at ? { ...y, partId: to.id, name: to.name, was: to.cost ?? null } : y)), way = onWay(to) - it.qty, word = norm(it.name), vendor = vendorName(x);
    save([up('purchases', x.id, { items, log: logged('edit', `「${it.name}」改成「${to.name}」`) }),
      ...(was ? [up('parts', was.id, { qty: inc(-it.qty), ...(born ? { deleted: true, gone: gone() } : S.byPart.has(was.id) && it.was != null && was.cost === it.cost ? { cost: it.was } : {}) }), partMove(was.id, { kind: 'void', delta: -it.qty, vendor, purchaseId: x.id })] : []),
      up('parts', to.id, { qty: inc(it.qty), ...(it.cost && { cost: it.cost }), ...(x.vendorId && { vendorId: x.vendorId, vendor }), ...(word !== norm(to.name) && !to.alias?.includes(word) && { alias: push(word) }), ...(to.ordered && { ordered: way > 0 ? { ...to.ordered, qty: way } : null }) }), partMove(to.id, { kind: 'in', delta: it.qty, vendor, purchaseId: x.id })], `改好了，${it.qty} 個算到「${to.name}」。下次單子寫一樣的，會自己對到`);
    onClose();
  };
  return html`<${Modal} title=${it ? '其實是哪一個？' : '哪一項認錯了？'} onClose=${onClose}>
    ${!it ? x.items.map((y, i) => html`<button class="pick" key=${i} onClick=${() => setAt(i)}><span><strong>${y.name}</strong><small>${y.qty} 個</small></span></button>`) : html`
    <p>單子上這一項：<b>${it.name}</b>，${it.qty} 個</p>
    ${used > 0 ? html`<p class="alert" style="padding-top:8px">這裡面有 ${used} 個已經用掉或賣掉了。先到那張單把它退回來，再回來改，數量才會對。</p>` : html`<div class="stick find" style="margin:8px 0 0"><input type="search" placeholder="品名、機型、廠商" aria-label="找對的那一個" value=${kw} onInput=${(e) => setKw(e.target.value)} /></div>
    ${rows.map((p) => html`<button class="pick" key=${p.id} onClick=${() => pick(p)}><span><strong>${p.name}</strong><small>${[p === guess && '很像這一個', p.cat, vendorName(p)].filter(Boolean).join('，')}</small></span><span class="n">${p.qty}</span></button>`)}
    ${rows.length === 0 && html`<div class="empty"><p>${k ? '找不到，換個關鍵字試試。' : '庫存裡沒有別的了。'}</p></div>`}`}`}</${Modal}>`;
}
const totalLog = (x, total) => logged('total', `總金額 ${money(x.total)} 改成 ${money(total)}`);

// 作廢以後進價變回多少。後面還有別張算數的進貨單就不動；前面那張也作廢了，就再往前找
const costBefore = (x, id) => {
  const line = (y) => y.items.filter((i) => i.partId === id && i.cost).pop(), mine = line(x), had = S.purchases.filter((y) => y.id !== x.id && line(y)).sort((a, b) => b.createdAt - a.createdAt);
  if (!mine || mine.was === undefined || S.byPart.get(id).cost !== mine.cost || had.some((y) => !y.voided && y.createdAt > x.createdAt)) return {};
  let was = mine.was;
  for (const y of had) if (y.createdAt < x.createdAt) { if (!y.voided || line(y).cost !== was) break; was = line(y).was ?? null; }
  return { cost: was };
};
function Purchase({ x }) {
  const [img, setImg] = useState(null), [big, setBig] = useState(false), [fees, setFees] = useState(false), [wrong, setWrong] = useState(() => { const i = x.items.findIndex((it) => it.partId === S.route.q.get('fix')); return i < 0 ? null : { i }; }); // fix：從重複的那個料件點過來的
  const edit = (patch, msg = '已儲存') => save([up('purchases', x.id, patch)], msg);
  // 付過又改成還沒付的，再付一次時問是不是就那一次，不然錢櫃會扣兩遍
  const due = () => { const y = S.purchases.find((z) => z.id === x.id); return y && !y.voided && !y.paidAt; };
  const pay = async () => { if (x.before) { const b = await ask({ still: due, title: '是之前那一次付的嗎？', body: `${showDate(x.before.at)} 記過付${payName(x.before.by)}。同一筆錢的話算回那天，現在的錢櫃不會再扣。`, ok: '就是那次', alt: '現在才付' }); if (!b) return; if (!b.alt) return edit({ paidAt: x.before.at, payBy: x.before.by, before: null }, '已改回付款'); }
    const r = await ask({ still: due, title: '這張單付款了？', body: `${money(x.total)} 會記在今天的支出。`, ok: '付款了', check: '從錢櫃拿現金付' }); if (r) edit({ paidAt: nowT(), payBy: r.tick ? 'cash' : 'bank', before: null, paidFirst: null }, '已記成付款'); };
  const show = async () => { setImg(''); try { setImg((await backend.photo(x.id)) || 'none'); } catch { setImg('none'); } };
  const cancel = async () => {
    const short = [...new Set(x.items.map((it) => it.partId))].filter((id) => S.byPart.has(id) && S.byPart.get(id).qty < x.items.reduce((a, it) => a + (it.partId === id ? it.qty : 0), 0)).length;
    const old = x.paidAt && x.payBy !== 'bank' && counted(x.paidAt);
    const r = await ask({ still: () => !S.purchases.find((y) => y.id === x.id)?.voided, title: '作廢這張進貨單？', body: `這 ${x.items.length} 項會從庫存扣回去，報表也不會再算。建錯單、重複進貨時才用。${short ? `其中 ${short} 項已經用掉或賣掉了，作廢後庫存會變成負的，要再盤點。` : ''}`, ok: '作廢', red: true, check: old ? `廠商退了 ${money(x.total)} 現金，放回錢櫃` : '', tick: false });
    if (!r) return;
    const ops = [up('purchases', x.id, { voided: true, gone: { ...gone(), ...(old && r.tick && { paid: x.paidAt }) }, paidAt: null, ...(old && r.tick ? { backAt: nowT() } : {}) })];
    for (const it of x.items) if (anyPart(it.partId)) ops.push(up('parts', it.partId, { qty: inc(-it.qty), ...(S.byPart.has(it.partId) && costBefore(x, it.partId)) }), partMove(it.partId, { kind: 'void', delta: -it.qty, vendor: vendorName(x), purchaseId: x.id }));
    save(ops, '已作廢，庫存已扣回');
  };
  // 運費、折扣存成料件了：從庫存拿掉，改算進總金額。這張單才建的料件一起刪掉
  const notPart = async (i) => {
    const it = x.items[i], n = Math.abs((it.cost || 0) * it.qty), rest = x.total - (it.cost || 0) * it.qty, less = LESS.test(it.name), say = (off) => `${off ? '扣' : '加'} ${money(n)}`;
    const a = await ask({ still: () => S.purchases.find((y) => y.id === x.id)?.items.length === x.items.length, title: `「${it.name}」不是料件？`, body: `會從庫存拿掉，改算進總金額：扣掉的話是 ${money(rest - n)}，加上的話是 ${money(rest + n)}。報表跟著改。`, ok: say(less), alt: say(!less) });
    if (!a) return;
    const extras = [...(x.extras || []), { name: it.name, amount: (a.alt ? !less : less) ? -n : n }], items = x.items.filter((_, j) => j !== i), total = sumOf(items) + extraSum(extras), part = S.byPart.get(it.partId);
    const ops = [up('purchases', x.id, { items, extras, total, log: totalLog(x, total) })];
    if (part) {
      const born = Math.abs(part.createdAt - x.createdAt) < 5000 && part.qty === it.qty && can('void');
      ops.push(up('parts', part.id, { qty: inc(-it.qty), ...(born ? { deleted: true, gone: gone() } : it.was != null && part.cost === it.cost ? { cost: it.was } : {}) }), partMove(part.id, { kind: 'void', delta: -it.qty, vendor: vendorName(x), purchaseId: x.id }));
    }
    save(ops, `改好了，總金額 ${money(total)}`);
  };
  return html`<${BackBar} to="進貨單">${x.no}</${BackBar}>
    <div class="sheet"><div class="top" data-tint=${x.voided ? 'grey' : x.paidAt ? 'blue' : 'yellow'}><div class="top-row"><span class="big mid">${money(x.total)}</span><div class="who"><h2>${vendorName(x) || '沒填廠商'}</h2><p>${showDate(x.date)}，${x.voided ? '已作廢' : x.paidAt ? '已付' : '還沒付'}</p></div></div></div>
      ${!x.voided && html`<div class="sec"><div class="acts" style="padding-bottom:12px">${x.paidAt ? html`<button class="btn line" onClick=${() => edit({ paidAt: null, before: { at: x.paidAt, by: x.payBy || 'cash' } }, '改成還沒付')}>改成還沒付</button>` : html`<button class="btn" onClick=${pay}>付款了</button>`}${x.vendorId && html`<a class="btn line" href=${'#/v/' + x.vendorId}>看這家廠商</a>`}</div></div>`}
      <div class="sec"><h3>品項</h3>${x.items.map((it, i) => html`<div class="used" key=${i}><div><p>${S.byPart.has(it.partId) ? html`<a href=${'#/' + partPath(S.byPart.get(it.partId))}>${it.name}</a>` : it.name}</p><p class="n">${money(it.cost)} × ${it.qty}</p>${!x.voided && feeLike(it.name) && html`<button class="plain" onClick=${() => notPart(i)}>這不是料件</button>`}</div><span></span><b class="n">${money((it.cost || 0) * it.qty)}</b></div>`)}
        ${(x.extras || []).map((e, i) => html`<div class="used" key=${'e' + i}><div><p>${e.name}</p></div><span></span><b class="n">${money(e.amount)}</b></div>`)}
        ${!x.voided && html`<p class="adds"><button class="plain" onClick=${() => setFees(true)}>${x.extras?.length ? '改運費、折扣' : '加運費、扣折扣'}</button>${canStock() && html`<button class="plain" onClick=${() => setWrong({})}>有料件認錯了</button>`}</p>`}${wrong && html`<${WrongPart} x=${x} first=${wrong.i} onClose=${() => setWrong(null)} />`}${fees && html`<${FeeDialog} x=${x} onClose=${() => setFees(false)} />`}</div>
      <div class="sec">
        <${Row} label="單號"><${Auto} class="n" value=${x.no} maxlength="40" onSave=${(no) => edit({ no })} /></${Row}>
        <${Row} label="單子日期"><${DateIn} save value=${x.date} onPick=${(date) => edit({ date, at: dayAt(date, 12) })} /></${Row}>
        ${x.paidAt && html`<${Row} group label="怎麼付的"><${PayBy} out value=${x.payBy} onPick=${(payBy) => edit({ payBy })} /></${Row}>`}
        ${x.paidAt && html`<${Row} label="付款日" hint="報表的支出算在這一天"><${DateIn} save value=${ymd(x.paidAt)} onPick=${(day) => edit({ paidAt: paidOn(x, day), paidFirst: x.paidFirst || x.paidAt })} /></${Row}>`}
        <${Row} label="備註"><${Auto} area value=${x.note} maxlength="500" onSave=${(note) => edit({ note })} /></${Row}></div>
      ${x.photo && html`<div class="sec"><h3>進貨單照片${img == null && html`<button class="btn small line" onClick=${show}>打開</button>`}</h3>${img === '' ? html`<p class="fine">讀取中…</p>` : img === 'none' ? html`<p class="fine">照片讀不到，檢查一下網路。</p>` : img && html`<button class=${cx('shot', big && 'open')} aria-label="放大照片" onClick=${() => setBig(!big)}><img src=${img} alt="進貨單照片" /></button>`}</div>`}
    </div>
    <div class="foot"><span class="muted">${x.by} 建立</span>${!x.voided && can('void') && html`<button class="plain red" onClick=${cancel}>作廢這張單</button>`}</div>`;
}

// ═════════ 廠商 ═════════

export function Vendors({ id }) {
  const [kw, setKw] = useState('');
  const stat = useMemo(() => {
    const m = new Map(), of = (v) => { if (!m.has(v)) m.set(v, { sum: 0, last: 0, owe: 0, ng: 0, sent: 0 }); return m.get(v); };
    for (const x of S.purchases) if (!x.voided && x.vendorId) { const o = of(x.vendorId); o.sum += x.total; o.last = Math.max(o.last, x.at); if (!x.paidAt) o.owe += x.total; }
    for (const r of S.returns) if (r.status === 'wait' && r.vendorId) of(r.vendorId)[r.sentAt ? 'sent' : 'ng'] += r.qty;
    return m;
  }, [S.purchases, S.returns]);
  const k = finder(kw), none = { sum: 0, last: 0, owe: 0, ng: 0, sent: 0 };
  const rows = S.vendors.filter((v) => !k || k(v.name, v.phone, v.line, v.note)).sort((a, b) => (stat.get(b.id)?.last || 0) - (stat.get(a.id)?.last || 0));
  const current = S.vendors.find((v) => v.id === id), cost = can('cost');
  return html`<section class="list"><${Head} title="庫存" sub="v" kw=${kw} setKw=${setKw} hint="廠商名稱、電話" action=${cost && html`<${SnapButton} />`} />
    <div class="slips" style="margin-top:12px">${rows.map((v) => { const o = stat.get(v.id) || none; return html`<${Slip} key=${v.id} href=${'#/v/' + v.id} on=${v.id === id} tint=${o.ng ? 'pink' : o.sent ? 'yellow' : 'grey'} zh=${!o.ng && !o.sent} stub=${o.ng || o.sent || '－'} sub=${o.ng ? 'NG 待退' : o.sent ? '已送廠商' : '沒有 NG'} title=${v.name}>
      <span class="l2">${cost ? `累計進貨 ${money(o.sum)}${o.last ? `，最近 ${showDate(o.last)}` : ''}` : showPhone(v.phone) || v.line || '沒留電話'}</span>${o.ng > 0 && o.sent > 0 && html`<span class="l2">另外 ${o.sent} 件送過去了，還在等</span>`}${o.owe > 0 && html`<span class="l2 alert">還沒付 ${money(o.owe)}</span>`}</${Slip}>`; })}</div>
    ${rows.length === 0 && html`<div class="empty"><p>${k ? '找不到這家廠商。' : '進貨時填的廠商會自動存到這裡。'}</p></div>`}
  </section>
  <${Pane} id=${id} empty="點左邊的廠商看進貨和 NG">${current ? html`<${Vendor} key=${id} v=${current} />` : html`<${Missing} what="這家廠商" to="廠商" />`}</${Pane}>`;
}

function Vendor({ v }) {
  const [max, setMax] = useState(50);
  const edit = (patch) => save([up('vendors', v.id, patch)], '已儲存');
  const buys = S.purchases.filter((x) => x.vendorId === v.id && !x.voided).sort((a, b) => b.at - a.at), ngAt = (at) => countOf(S.returns.filter((r) => r.vendorId === v.id && ngStage(r) === at)), ng = ngAt('wait'), sent = ngAt('sent');
  const cost = can('cost'), stock = canStock(), owe = buys.filter((x) => !x.paidAt), oweSum = owe.reduce((a, x) => a + x.total, 0);
  const payAll = async () => {
    // 記過付款又改回沒付的，要一張一張確認是不是同一筆錢，不然會付兩次
    const odd = owe.filter((x) => x.before);
    if (odd.length) return void ask({ title: `有 ${odd.length} 張之前記過付款`, body: `${odd.map((x) => `${x.no || showDate(x.date)} ${money(x.total)}`).join('、')} 記過付款又改成還沒付。先點進那張按「付款了」確認，再回來付清其他的。`, ok: '知道了', no: '關閉' });
    const r = await ask({ still: () => owe.every((x) => S.purchases.some((y) => y.id === x.id && !y.voided && !y.paidAt)), title: `${v.name} 的 ${owe.length} 張單都付清了？`, body: `總共 ${money(oweSum)}，會記在今天的支出。`, ok: '都付清了', check: '從錢櫃拿現金付' }); if (r) save(owe.map((x) => up('purchases', x.id, { paidAt: nowT(), payBy: r.tick ? 'cash' : 'bank' })), '已記成付款'); };
  const remove = async () => { if (await ask({ title: `刪除「${v.name}」？`, body: '以前的進貨單會留著，只是不再連到這家廠商。', ok: '刪除', red: true })) { save([up('vendors', v.id, { deleted: true })], '已刪除'); go('v'); } };
  return html`<${BackBar} to="廠商" />
    <div class="sheet"><div class="top" data-tint=${ng ? 'pink' : sent ? 'yellow' : 'grey'}><div class="top-row">${cost && html`<span class="big mid">${money(buys.reduce((a, x) => a + x.total, 0))}</span>`}<div class="who" style=${cost ? '' : 'text-align:left'}><h2>${v.name}</h2><p>${cost ? `累計進貨 ${buys.length} 張` : [ng && `${ng} 件 NG 待退`, sent && `${sent} 件已送廠商`].filter(Boolean).join('，') || '沒有 NG'}</p></div></div></div>
      ${(oweSum > 0 || ng > 0 || sent > 0) && html`<div class="sec"><div class="acts" style="padding-bottom:12px">${oweSum > 0 && html`<button class="btn" onClick=${payAll}>付清 ${money(oweSum)}</button>`}${ng > 0 && html`<a class="btn line" href=${'#/n?v=' + v.id}>看 NG 待退 ${ng} 件</a>`}${sent > 0 && html`<a class="btn line" href=${`#/n?at=sent&v=${v.id}`}>看已送廠商 ${sent} 件</a>`}</div></div>`}
      <div class="sec"><fieldset disabled=${!stock}>
        <${Row} label="名稱"><${Auto} value=${v.name} maxlength="40" onSave=${(name) => name && edit({ name })} /></${Row}>
        <${Row} label="電話"><${Auto} class="n" type="tel" value=${v.phone} maxlength="20" placeholder="選填" onSave=${(phone) => edit({ phone })} /></${Row}>
        <${Row} label="LINE"><${Auto} value=${v.line} maxlength="40" placeholder="選填" onSave=${(line) => edit({ line })} /></${Row}>
        <${Row} label="備註"><${Auto} area value=${v.note} maxlength="500" placeholder="例：週三送貨，NG 七天內換" onSave=${(note) => edit({ note })} /></${Row}></fieldset></div></div>
    ${cost && html`<h2 class="group">進貨單<span class="n">${buys.length}</span></h2>
    <div class="slips">${buys.slice(0, max).map((x) => html`<${Slip} key=${x.id} href=${'#/i/' + x.id} tint=${x.paidAt ? 'blue' : 'yellow'} zh stub=${showDate(x.date)} sub=${x.paidAt ? '已付' : '還沒付'} title=${x.no || '沒有單號'} right=${money(x.total)}><span class="l2 wrap2">${brief(x.items)}</span></${Slip}>`)}</div>${buys.length > max && html`<button class="btn line more" onClick=${() => setMax(max + 100)}>再看 ${Math.min(100, buys.length - max)} 張</button>`}`}
    ${can('void') && stock && html`<div class="foot"><span></span><button class="plain red" onClick=${remove}>刪除廠商</button></div>`}`;
}
