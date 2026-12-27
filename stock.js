// stock.js：料件和配件的庫存。兩頁共用同一套畫面，網址 #/p 是料件、#/a 是配件
import { ALL, Auto, BackBar, Chips, Head, Missing, Modal, NumberDialog, PART_CATS, Pane, Row, S, Slip, amt, ask, backend, can, canStock, copy, countOf, cx, digits, elsewhere, finder, go, gone, guessCat, html, inc, isAcc, keyOf, midnight, money, multi, ngStage, norm, now, nowT, partMove, partPath, put, replace, save, showTime, storeName, tagOf, toNum, toast, up, useEffect, useMemo, useState, vendorName, vendorOps, ymd } from './core.js?v=30';
import { PayChips, SnapButton, purchaseOps } from './purchases.js?v=30';
import { MoveText, NgDialog } from './ng.js?v=30';
import { SendPart, mayMove } from './stores.js?v=30';
import { MallSec } from './shelf.js?v=30';
import { LabelButton, partTag } from './label.js?v=30';
import { FindScan } from './tickets.js?v=30';

// ═════════ 庫存 ═════════

export const isLow = (p) => p.qty <= (p.min ?? 0) && (p.min > 0 || p.qty <= 0);
// 近 7 天、30 天用掉幾個：修手機用的加上賣掉的。退回、作廢、在單子上標 NG 的，從那一張單扣掉。left：照這個速度還能撐幾天
// 每一種料件照它自己有紀錄的天數算（最多 30 天，至少 7 天）：剛開店、剛開始賣的新東西才不會算太慢
export function usageOf(moves, t = nowT()) {
  const today = midnight(t), out = new Map(), jobs = new Map(), first = new Map(), worn = new Set((S.whole.returns || []).filter((r) => r.worn).map((r) => r.id));
  for (const m of moves) {
    const day = midnight(m.at || t), ago = Math.round((today - day) / 864e5), job = m.ticketId || m.saleId;
    if (!(first.get(m.partId) <= day)) first.set(m.partId, day);
    const n = ['use', 'sale', 'back', 'void'].includes(m.kind) ? m.delta : m.kind === 'ng' && !m.delta && !worn.has(m.returnId) ? m.qty || 0 : 0;
    if (ago >= 30 || !job || !n) continue;
    const u = jobs.get(m.partId + job) || { id: m.partId, d7: 0, d30: 0 };
    u.d30 -= n; if (ago < 7) u.d7 -= n;
    jobs.set(m.partId + job, u);
  }
  // 一張單一張單分開算，不到 0 的當 0：今天退回以前用的，才不會扣到別張單
  for (const x of jobs.values()) { const u = out.get(x.id) || { d7: 0, d30: 0 }, d7 = Math.max(0, x.d7); u.d7 += d7; u.d30 += Math.max(d7, x.d30); out.set(x.id, u); }
  for (const [id, u] of out) u.rate = u.d30 / Math.min(30, Math.max(7, Math.round((today - Math.min(first.get(id), midnight(S.byPart.get(id)?.createdAt || t))) / 864e5) + 1));
  return out;
}
const NONE = { d7: 0, d30: 0, rate: 0 };
const daysOf = (p, u) => (u.rate ? Math.floor(Math.max(0, p.qty) / u.rate + 1e-6) : Infinity);
const usedText = (u, acc) => (u.d30 ? (acc ? `7 天賣 ${u.d7}，30 天賣 ${u.d30}` : `7 天用 ${u.d7}，30 天用 ${u.d30}`) : acc ? '30 天沒賣出' : '30 天沒用到');
const lastText = (p, u) => (u.rate && p.qty > 0 ? `，撐 ${daysOf(p, u) || '不到 1'} 天` : '');
// 該叫幾個：30 天的用量，加上提醒量，扣掉現在有的
const lackOf = (p, u) => Math.ceil(u.rate * 30 - 1e-6) + (p.min || 0) - Math.max(0, p.qty), wantOf = (p, u) => Math.max(1, lackOf(p, u));
const SORTS = { cat: '照分類', d30: '30 天用最多', d7: '7 天用最多', soon: '最快用完', less: '剩最少', name: '照名稱' }, ACC_SORTS = { name: '照名稱', d30: '30 天賣最多', d7: '7 天賣最多', soon: '最快賣完', less: '剩最少' };
const sortsOf = (acc) => (acc ? ACC_SORTS : SORTS), sortKey = (acc) => keyOf(acc ? 'shiji-acc-sort' : 'shiji-parts-sort');
const savedSort = (acc) => { const first = Object.keys(sortsOf(acc))[0]; try { const k = localStorage.getItem(sortKey(acc)); return sortsOf(acc)[k] ? k : first; } catch { return first; } };

// 該補貨的，照廠商排成一段一段的文字，貼到 LINE 就能叫貨。數量照用量抓，貼上後可以改
const orderText = (list, use) => [...list.reduce((m, p) => { const v = vendorName(p) || '還沒填廠商'; return m.set(v, [...(m.get(v) || []), p]); }, new Map())]
  .map(([v, ps]) => `${v}\n${ps.map((p, i) => `${i + 1}. ${p.name} ×${wantOf(p, use(p))}`).join('\n')}`).join('\n\n');

export function Parts({ id, q }) {
  const acc = S.route.tab === 'a', what = acc ? '配件' : '料件', here = acc ? 'a' : 'p';
  const [tab, setTab] = useState('all');
  const [kw, setKw] = useState(q?.get('kw') || '');
  const [max, setMax] = useState(80);
  const [paste, setPaste] = useState(false), [sort, setSort] = useState(() => savedSort(acc)), toPaste = () => (multi() && S.store === ALL ? toast('先在最上面選一家店，再貼上', { bad: true }) : setPaste(true));
  const all = useMemo(() => (S.parts || []).filter((p) => isAcc(p) === acc), [S.parts, acc]), used = useMemo(() => usageOf(S.moves || []), [S.moves]), use = (p) => used.get(p.id) || NONE;
  const soon = (p) => !isLow(p) && daysOf(p, use(p)) <= 7, needs = (p) => isLow(p) || soon(p); // 照用量看，一個禮拜內會用完的也算該補貨
  const cats = useMemo(() => (acc ? [] : PART_CATS.map((c) => [c, all.filter((p) => p.cat === c).length]).filter((x) => x[1])), [all]);
  const low = all.filter(needs), idle = all.filter((p) => p.qty > 0 && !use(p).d30), busy = all.filter((p) => use(p).d30);
  const byName = (a, b) => a.name.localeCompare(b.name, 'zh-Hant', { numeric: true });
  const order = { cat: (a, b) => PART_CATS.indexOf(a.cat) - PART_CATS.indexOf(b.cat), d30: (a, b) => use(b).d30 - use(a).d30, d7: (a, b) => use(b).d7 - use(a).d7 || use(b).d30 - use(a).d30, soon: (a, b) => { const x = daysOf(a, use(a)), y = daysOf(b, use(b)); return x === y ? 0 : x - y; }, less: (a, b) => a.qty - b.qty, name: () => 0 }[sort];
  const k = finder(kw), hit = (p) => k(p.name, p.fit, p.cat, p.place, p.vendor), others = k ? (S.parts || []).filter((p) => isAcc(p) !== acc && hit(p)).length : 0;
  const rows = all.filter((p) => (k ? hit(p) : tab === 'all' || (tab === 'low' ? needs(p) : tab === 'busy' ? use(p).d30 : tab === 'idle' ? p.qty > 0 && !use(p).d30 : p.cat === tab)))
    .sort((a, b) => order(a, b) || byName(a, b));
  const current = (S.parts || []).find((p) => p.id === id), cost = can('cost'), stock = canStock();
  useEffect(() => { if (current && isAcc(current) !== acc) replace(partPath(current)); }, [current, acc]); // 掃標籤、從銷售和進貨單點過來的，或剛改了分類的：換到它自己那一頁
  return html`<section class="list">
    <${Head} title="庫存" sub=${here} kw=${kw} setKw=${setKw} hint=${`${what}名稱、機型、位置`} scan=${html`<${FindScan} kind="p" onText=${setKw} />`} tab=${tab} setTab=${(t) => { setTab(t); setMax(80); }}
      action=${html`<div class="acts">${cost && html`<${SnapButton} />`}${stock && html`<a class="btn line" href=${`#/${here}/new`}>新增</a>`}</div>`}
      tabs=${all.length > 0 && [['all', '全部', all.length], low.length > 0 && ['low', '該補貨', low.length], ...cats.map(([c, n]) => [c, c, n]), busy.length > 0 && idle.length > 0 && ['idle', acc ? '30 天沒賣出' : '30 天沒用到', idle.length]]} />
    ${rows.length > 0 && html`<p class="sum"><span>共 <b>${rows.reduce((a, p) => a + Math.max(0, p.qty), 0).toLocaleString()}</b> 個</span>${cost && html`<span>庫存成本 <b>${money(rows.reduce((a, p) => a + Math.max(0, p.qty) * (p.cost || 0), 0))}</b></span>`}<select class="sortby" aria-label="排序" value=${sort} onChange=${(e) => { setSort(e.target.value); setMax(80); try { localStorage.setItem(sortKey(acc), e.target.value); } catch {} }}>${Object.entries(sortsOf(acc)).map(([v, name]) => html`<option key=${v} value=${v}>${name}</option>`)}</select></p>`}
    ${tab === 'low' && !k && rows.length > 0 && html`<p class="sum"><button class="btn small line" onClick=${() => copy(orderText(rows, use), '叫貨清單已複製，數量是照用量抓的，貼到 LINE 改一下就能傳')}>複製叫貨清單</button></p>`}
    <div class="slips">${rows.slice(0, max).map((p) => html`<${Slip} key=${p.id} href=${`#/${here}/${p.id}`} on=${p.id === id} tint=${p.qty <= 0 ? 'pink' : needs(p) ? 'yellow' : 'grey'} stub=${p.qty} sub=${p.qty <= 0 ? '沒貨' : isLow(p) ? '該補貨' : soon(p) ? (acc ? '快賣完' : '快用完') : '個'} title=${p.name}>
      <span class="l2">${[tagOf(p), p.place && `放在 ${p.place}`, cost && p.cost != null && `進價 ${money(p.cost)}`, p.price ? `${acc ? '售價' : '報價'} ${money(p.price)}` : acc && '還沒標售價'].filter(Boolean).join('，') || p.cat}</span><span class="l2 used-n">${usedText(use(p), acc)}${lastText(p, use(p))}${tab === 'low' ? html`，<b>叫 ${wantOf(p, use(p))} 個</b>` : ''}</span></${Slip}>`)}</div>
    ${rows.length > max && html`<button class="btn line more" onClick=${() => setMax(max + 100)}>再看 ${Math.min(100, rows.length - max)} 項</button>`}
    ${rows.length === 0 && html`<div class="empty"><p>${all.length || k ? `找不到符合的${what}。` : !cost ? `還沒有${what}。` : acc ? '還沒有配件。拍進貨單的時候，保護貼、手機殼、充電線這類的會自己放到這裡；也可以按「新增」。' : '還沒有料件。拍一張進貨單，系統會自己建好；有 Excel 清單也可以整批貼上。'}</p>${!all.length && !k && stock && html`<button class="btn line" onClick=${toPaste}>整批貼上清單</button>`}</div>`}
    ${others > 0 && html`<p class="over"><a href=${`#/${acc ? 'p' : 'a'}?kw=${encodeURIComponent(kw.trim())}`}>「${acc ? '料件' : '配件'}」那一頁有 ${others} 項符合</a></p>`}
    ${rows.length > 0 && !k && stock && html`<p style="padding-top:14px;text-align:center"><button class="plain" onClick=${toPaste}>整批貼上清單</button></p>`}
  </section>
  <${Pane} id=${id} empty=${`點左邊的${what}看內容和進出紀錄`}>
    ${id === 'new' && stock ? html`<${NewPart} acc=${acc} />` : current ? html`<${Part} key=${id} p=${current} />` : html`<${Missing} what=${`這個${what}`} to=${what} />`}
  </${Pane}>
  ${paste && html`<${PasteParts} acc=${acc} onClose=${() => setPaste(false)} />`}`;
}

export const newPartOps = (f) => {
  const id = backend.newId(), qty = f.qty || 0, v = vendorOps(f.vendor);
  const ops = [...v.ops, put('parts', id, { name: f.name, cat: f.cat || guessCat(f.name), fit: f.fit || '', qty, min: f.min ?? 0, cost: f.cost ?? null, price: f.price ?? null, place: f.place || '', vendorId: v.id, vendor: v.name, note: '', createdAt: now() })];
  if (qty) ops.push(partMove(id, { name: f.name, kind: 'first', delta: qty }));
  return { id, ops };
};

// 有數量又有進價的時候要選，不選就不知道該不該算支出
const PAID = ['今天付現金', '今天轉帳', '還沒付', '本來就有的'];
export function NewPart({ acc }) {
  const what = acc ? '配件' : '料件';
  const [f, setF] = useState({ name: '', cat: acc ? '配件' : '', fit: '', qty: '', min: '', cost: '', price: '', place: '', vendor: '', pay: '' });
  const [err, setErr] = useState('');
  const change = (k) => (e) => { setErr(''); setF({ ...f, [k]: e.target.value }); };
  const n = (k) => (e) => { setErr(''); setF({ ...f, [k]: k === 'qty' || k === 'min' ? digits(e.target.value) : amt(e.target.value) }); };
  const worth = (toNum(f.qty) || 0) * (toNum(f.cost) || 0);
  const submit = () => {
    const name = f.name.trim();
    if (!name) return setErr(`${what}要有名稱`);
    if (S.parts.some((p) => norm(p.name) === norm(name))) return setErr('庫存裡已經有同名的了，直接到那一項按「進貨」');
    if (worth && !f.pay) return setErr('選一下這批的錢是今天付的、還沒付，還是本來就有的');
    const it = { name, cat: f.cat || guessCat(name), fit: f.fit.trim(), qty: toNum(f.qty), min: toNum(f.min), cost: toNum(f.cost), price: toNum(f.price), place: f.place.trim(), vendor: f.vendor.trim() };
    if (worth && f.pay !== PAID[3]) { // 新買的：一起開一張進貨單，報表才有這筆支出
      const paid = f.pay !== PAID[2], made = purchaseOps({ vendor: it.vendor, no: '', date: ymd(), paid, payBy: f.pay === PAID[1] ? 'bank' : 'cash', items: [it] });
      save(made.ops, paid ? `${it.cat === '配件' ? '配件' : '料件'}已新增，支出 ${money(worth)} 記在今天` : `${it.cat === '配件' ? '配件' : '料件'}已新增，付款後才算支出`);
      return replace(partPath({ cat: it.cat, id: made.partIds[0] }));
    }
    const made = newPartOps(it);
    save(made.ops, `${it.cat === '配件' ? '配件' : '料件'}已新增`);
    replace(partPath({ cat: it.cat, id: made.id }));
  };
  return html`<${BackBar} to=${what} />
    <div class="sheet"><div class="top" data-tint="grey"><h2>新增${what}</h2></div><div class="sec">
      <${Row} label="名稱"><input autofocus maxlength="80" placeholder=${acc ? '例：iPhone 17 滿版保護貼' : '例：iPhone 13 螢幕（原廠拆機）'} value=${f.name} onInput=${change('name')} /></${Row}>
      ${!acc && html`<${Row} group label="分類" hint=${(f.cat || guessCat(f.name)) === '配件' ? '會放到「配件」那一頁' : ''}><${Chips} options=${PART_CATS} value=${f.cat || (f.name ? guessCat(f.name) : '')} onPick=${(cat) => setF({ ...f, cat })} /></${Row}>`}
      <${Row} label="適用機型"><input maxlength="120" placeholder="例：iPhone 12、iPhone 12 Pro" value=${f.fit} onInput=${change('fit')} /></${Row}>
      <${Row} label="現有數量"><input class="n" inputmode="numeric" placeholder="0" value=${f.qty} onInput=${n('qty')} /></${Row}>
      <${Row} label="剩幾個提醒"><input class="n" inputmode="numeric" value=${f.min} onInput=${n('min')} /></${Row}>
      ${can('cost') && html`<${Row} label="進價"><input class="n" inputmode="numeric" value=${f.cost} onInput=${n('cost')} /></${Row}>`}
      ${worth > 0 && html`<${Row} group label="這批的錢" hint=${{ [PAID[0]]: `支出 ${money(worth)} 會記在今天，從錢櫃扣`, [PAID[1]]: `支出 ${money(worth)} 會記在今天`, [PAID[2]]: '付款那天才算支出', [PAID[3]]: '不算支出' }[f.pay]}><${Chips} options=${PAID} value=${f.pay} onPick=${(pay) => { setErr(''); setF({ ...f, pay }); }} /></${Row}>`}
      <${Row} label=${(f.cat || guessCat(f.name)) === '配件' ? '售價' : '維修報價'}><input class="n" inputmode="numeric" placeholder=${acc ? '選填，賣的時候會帶出來' : '選填，報價時參考'} value=${f.price} onInput=${n('price')} /></${Row}>
      <${Row} label="放哪裡"><input maxlength="30" placeholder="例：A1 抽屜" value=${f.place} onInput=${change('place')} /></${Row}>
      <${Row} label="廠商"><input maxlength="40" list="vendors" placeholder="選填" value=${f.vendor} onInput=${change('vendor')} /></${Row}>
    </div></div>
    <div class="submit">${err && html`<p class="alert" role="alert" style="padding:6px 4px">${err}</p>`}<button class="btn full" onClick=${submit}>新增${what}</button></div>`;
}

export function Part({ p }) {
  const [dlg, setDlg] = useState('');
  const log = useMemo(() => S.moves.filter((m) => m.partId === p.id).sort((a, b) => b.at - a.at), [S.moves, p.id]);
  const [more, setMore] = useState(false), use = useMemo(() => usageOf(S.moves || []).get(p.id) || NONE, [S.moves, p.id]);
  const ngAt = (at) => countOf(S.returns.filter((r) => r.partId === p.id && ngStage(r) === at)), waiting = ngAt('wait'), sent = ngAt('sent'), cost = can('cost'), stock = canStock(), away = elsewhere(p), acc = isAcc(p), what = acc ? '配件' : '料件';
  const edit = (patch, note = '已儲存') => save([up('parts', p.id, patch)], note);
  const sortTo = (cat) => edit({ cat }, (cat === '配件') === acc ? '已儲存' : `已儲存，搬到「${acc ? '料件' : '配件'}」那一頁了`);
  const remove = async () => {
    if (!(await ask({ still: () => S.byPart.has(p.id), title: `刪除「${p.name}」？`, body: p.qty > 0 ? `還有 ${p.qty} 個庫存，刪了就不會再列入。以前維修單上的用料紀錄會留著。` : '以前維修單上的用料紀錄會留著。', ok: '刪除', red: true }))) return;
    save([up('parts', p.id, { deleted: true, gone: gone() })], '已刪除');
    go(acc ? 'a' : 'p');
  };
  return html`<${BackBar} to=${what} />
    <div class="sheet">
      <div class="top" data-tint=${p.qty <= 0 ? 'pink' : isLow(p) ? 'yellow' : 'grey'}><div class="top-row"><span class="big">${p.qty}<small>個</small></span><div class="who"><h2>${p.name}</h2>${isLow(p) && html`<p>${p.qty <= 0 ? '沒貨了' : `剩 ${p.qty} 個，低於提醒量 ${p.min}`}</p>`}</div></div></div>
      <div class="sec"><div class="acts" style="padding-bottom:12px">${acc && html`<a class="btn" href=${'#/k/new?p=' + p.id}>賣出</a>`}${cost && html`<button class=${cx('btn', acc && 'line')} onClick=${() => setDlg('in')}>進貨</button>`}${!acc && html`<a class=${cx('btn', cost && 'line')} href=${'#/k/new?p=' + p.id}>賣出</a>`}<${LabelButton} small=${false} name=${p.name} many=${Math.max(0, p.qty)} draw=${(w, h, k) => partTag(p, w, h, k)} />${stock && html`<button class="btn line" disabled=${p.qty <= 0} onClick=${() => setDlg('ng')}>標 NG</button><button class="btn line" onClick=${() => setDlg('count')}>盤點修正</button>`}${mayMove() && stock && html`<button class="btn line" disabled=${p.qty <= 0} onClick=${() => setDlg('send')}>調到別家店</button>`}</div>
        <p class="fine">${usedText(use, acc)}${lastText(p, use)}。${use.d30 > 0 && lackOf(p, use) > 0 ? `再叫 ${lackOf(p, use)} 個，夠${acc ? '賣' : '用'} 30 天。` : ''}</p>
        ${away.length > 0 && html`<p class="fine">別家店也有：${away.map((x) => `${storeName(x.store)} ${x.qty} 個`).join('、')}</p>`}
        ${waiting > 0 && html`<p class="fine"><a href="#/n">有 ${waiting} 個 NG 等著退廠商</a></p>`}${sent > 0 && html`<p class="fine"><a href="#/n?at=sent">有 ${sent} 個送去廠商了，還在等</a></p>`}
        <fieldset disabled=${!stock}>
        <${Row} label="名稱"><${Auto} value=${p.name} maxlength="80" onSave=${(name) => name && edit({ name })} /></${Row}>
        <${Row} label="分類" hint=${acc ? '選別的分類，就會搬到「料件」那一頁' : ''}><select value=${p.cat} onChange=${(e) => sortTo(e.target.value)}>${PART_CATS.map((c) => html`<option key=${c}>${c}</option>`)}</select></${Row}>
        <${Row} label="適用機型"><${Auto} value=${p.fit} maxlength="120" placeholder=${acc ? '選填' : '填了，用料時會優先跳出來'} onSave=${(fit) => edit({ fit })} /></${Row}>
        <${Row} label="剩幾個提醒"><${Auto} number value=${p.min} placeholder="0" onSave=${(min) => edit({ min: min || 0 })} /></${Row}>
        ${cost && html`<${Row} label="進價"><${Auto} number value=${p.cost} onSave=${(v) => edit({ cost: v })} /></${Row}>`}
        <${Row} label=${acc ? '售價' : '維修報價'}><${Auto} number value=${p.price} placeholder="選填" onSave=${(price) => edit({ price })} /></${Row}>
        <${Row} label="放哪裡"><${Auto} value=${p.place} maxlength="30" placeholder="例：A1 抽屜" onSave=${(place) => edit({ place })} /></${Row}>
        <${Row} label="廠商"><${Auto} value=${vendorName(p)} maxlength="40" list="vendors" placeholder="選填" onSave=${(name) => { const v = vendorOps(name); save([...v.ops, up('parts', p.id, { vendorId: v.id, vendor: v.name })], '已儲存'); }} /></${Row}>
        <${Row} label="備註"><${Auto} area value=${p.note} maxlength="500" onSave=${(note) => edit({ note })} /></${Row}></fieldset></div>
      <${MallSec} k="p" x=${p} />
      <div class="sec"><h3>進出紀錄</h3>${log.length === 0 ? html`<p class="fine">還沒有進出紀錄。</p>` : html`<ul class="log">${log.slice(0, more ? 400 : 12).map((m) => html`<li key=${m.id}><span class="n">${showTime(m.at)}</span><span><${MoveText} m=${m} /></span></li>`)}</ul>${log.length > 12 && !more && html`<p class="fine"><button class="plain" onClick=${() => setMore(true)}>看全部 ${log.length} 筆</button></p>`}`}</div>
    </div>
    ${can('void') && html`<div class="foot"><span></span><button class="plain red" onClick=${remove}>刪除這個${what}</button></div>`}
    ${dlg === 'in' && html`<${StockIn} p=${p} onClose=${() => setDlg('')} />`}
    ${dlg === 'send' && html`<${SendPart} p=${p} onClose=${() => setDlg('')} />`}
    ${dlg === 'ng' && html`<${NgDialog} p=${p} max=${p.qty} onClose=${() => setDlg('')} />`}
    ${dlg === 'count' && html`<${NumberDialog} title="盤點修正" label="實際數到幾個" start=${Math.max(0, p.qty)} ok="改成這個數量" onClose=${() => setDlg('')}
      extra=${() => !cost && html`<p style="padding-top:10px">新到的貨不要在這裡加，拍單子給老闆入庫。不然老闆再入一次，庫存會多算。</p>`} onDone=${(n) => { setDlg(''); if (n !== p.qty) save([up('parts', p.id, { qty: inc(n - p.qty) }), partMove(p.id, { kind: 'count', delta: n - p.qty })], `庫存改成 ${n} 個`); }} />`}`;
}

export function StockIn({ p, onClose }) {
  const [f, setF] = useState({ qty: '', cost: String(p.cost ?? ''), vendor: vendorName(p), paid: true, payBy: 'cash' });
  const change = (patch) => setF((o) => ({ ...o, ...patch }));
  const n = toNum(f.qty), c = toNum(f.cost);
  const done = () => {
    if (!n) return;
    onClose();
    const made = purchaseOps({ vendor: f.vendor, no: '', date: ymd(), paid: f.paid, payBy: f.payBy, items: [{ partId: p.id, name: p.name, qty: n, cost: c }] });
    save(made.ops, `現在有 ${p.qty + n} 個${c ? (f.paid ? `，支出 ${money(n * c)} 記在今天` : '，付款後才算支出') : ''}`);
  };
  return html`<${Modal} title=${`進貨：${p.name}`} onClose=${onClose} end=${html`<button class="btn full" disabled=${!n} onClick=${done}>加進庫存</button>`}>
    <label><p style="margin-bottom:8px">進了幾個</p><input class="big-in" inputmode="numeric" autofocus value=${f.qty} onInput=${(e) => change({ qty: digits(e.target.value).slice(0, 5) })} onKeyDown=${(e) => e.key === 'Enter' && done()} /></label>
    <div class="rows" style="padding:12px 0"><${Row} label="單價" hint="會更新成新的進價"><input class="n" inputmode="numeric" value=${f.cost} onInput=${(e) => change({ cost: amt(e.target.value) })} /></${Row}>
      <${Row} label="廠商"><input list="vendors" maxlength="40" placeholder="選填" value=${f.vendor} onInput=${(e) => change({ vendor: e.target.value })} /></${Row}>
      <${Row} group label="付款"><${PayChips} f=${f} change=${change} /></${Row}></div></${Modal}>`;
}

// 從 Excel、Google 試算表或記事本整批貼上
export const COLS = [['name', '名稱', /名稱|品名|料件|配件|零件|項目/], ['qty', '數量', /數量|庫存/], ['cost', '進價', /進價|成本/], ['price', '維修報價', /售價|報價|維修價/], ['cat', '分類', /分類|類別/], ['fit', '適用機型', /機型|型號/], ['place', '放哪裡', /位置|放|櫃/]];
export function readPaste(text) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim()).map((l) => (l.includes('\t') ? l.split('\t') : l.split(/[,，]/)).map((x) => x.trim()));
  if (!lines.length) return [];
  let order = COLS.map((c) => c[0]);
  const heads = lines[0].map((h) => (COLS.find((c) => c[2].test(h) && h.length <= 8) || [])[0]);
  if (heads.filter(Boolean).length >= 2) { order = heads; lines.shift(); }
  return lines.map((cells) => {
    const r = {};
    cells.forEach((v, i) => { const k = order[i]; if (k) r[k] = ['qty', 'cost', 'price'].includes(k) ? (/^[-−－(（]/.test(v) ? (k === 'qty' ? 0 : null) : toNum(v)) : v.slice(0, 120); }); // 負的庫存當 0
    if (r.cat && !PART_CATS.includes(r.cat)) r.cat = guessCat(r.cat + r.name);
    return r;
  }).filter((r) => r.name);
}
export function PasteParts({ acc, onClose }) {
  const [text, setText] = useState(''), what = acc ? '配件' : '料件';
  const rows = useMemo(() => readPaste(text).map((r) => ({ ...r, cat: r.cat || (acc ? '配件' : guessCat(r.name)) })), [text]);
  const have = new Set(S.parts.map((p) => norm(p.name)));
  const fresh = [], seen = new Set();
  for (const r of rows) { const k = norm(r.name); if (!have.has(k) && !seen.has(k)) { seen.add(k); fresh.push(r); } }
  const done = () => {
    onClose();
    const ops = fresh.flatMap((r) => newPartOps(r).ops);
    for (let i = 0; i < ops.length; i += 200) save(ops.slice(i, i + 200)); // 成本會另外寫一筆，所以一次不要太多
    const moved = fresh.filter((r) => isAcc(r) !== !!acc).length;
    toast(`新增了 ${fresh.length} 項${moved ? `，其中 ${moved} 項放在「${acc ? '料件' : '配件'}」` : what}`);
  };
  return html`<${Modal} wide title=${`整批貼上${what}`} onClose=${onClose} end=${html`<button class="btn full" disabled=${!fresh.length} onClick=${done}>${fresh.length ? `新增 ${fresh.length} 項` : '先貼上資料'}</button>`}>
    <p>從 Excel 或試算表選取後直接貼上，一行一項。欄位順序：名稱、數量、進價、${acc ? '售價' : '維修報價'}、分類、適用機型、放哪裡。只有名稱也可以。第一行是欄位名稱的話會自動對應。</p>
    <p>貼上的會當成本來就有的庫存，不算支出。${can('cost') ? '剛買的貨請用「拍照進貨」。' : '你的帳號看不到成本，進價那一欄不會存。'}</p>
    <textarea class="paste" aria-label=${`貼上${what}清單`} placeholder=${acc ? 'iPhone 17 滿版保護貼, 20, 35, 390\nType-C 充電線 1 米, 10, 40, 250' : 'iPhone 13 電池, 5, 360, 1290\niPhone 14 螢幕, 2, 1500, 3200'} value=${text} onInput=${(e) => setText(e.target.value)}></textarea>
    ${rows.length > 0 && html`<div class="tablewrap"><table><thead><tr><th>名稱</th><th class="r">數量</th><th class="r">進價</th><th class="r">${acc ? '售價' : '報價'}</th><th>分類</th></tr></thead><tbody>${fresh.slice(0, 30).map((r, i) => html`<tr key=${i}><td>${r.name}</td><td class="r">${r.qty ?? 0}</td><td class="r">${r.cost ?? ''}</td><td class="r">${r.price ?? ''}</td><td>${r.cat}</td></tr>`)}</tbody></table></div>
      <p>${fresh.length > 30 ? `只列出前 30 項，總共 ${fresh.length} 項。` : ''}${rows.length > fresh.length ? `有 ${rows.length - fresh.length} 項名稱重複，會跳過。` : ''}</p>`}</${Modal}>`;
}

