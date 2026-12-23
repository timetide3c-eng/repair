// report.js：財務報表（日報、週報、月報）和雜支。只有老闆的帳號會載入雜支、看得到這一頁。
import { Chips, Head, Modal, OPEN, Row, S, backend, csv, customerOf, cx, device, digits, dueOf, html, midnight, money, myName, now, put, save, showDate, showTime, tail, toNum, up, useMemo, useState, vendorName, ymd } from './core.js?v=6';
import { saleName } from './sales.js?v=6';
import { phoneName } from './phones.js?v=6';

const at = (y, m, d) => new Date(y, m, d).getTime();
export function periodOf(kind, day) {
  const d = new Date(midnight(day)), y = d.getFullYear(), m = d.getMonth(), n = d.getDate(), w = (d.getDay() + 6) % 7;
  if (kind === 'day') return { from: at(y, m, n), to: at(y, m, n + 1) };
  if (kind === 'week') return { from: at(y, m, n - w), to: at(y, m, n - w + 7) };
  return { from: at(y, m, 1), to: at(y, m + 1, 1) };
}
export function shift(kind, day, n) {
  const d = new Date(midnight(day));
  if (kind === 'month') return at(d.getFullYear(), d.getMonth() + n, 1);
  return at(d.getFullYear(), d.getMonth(), d.getDate() + n * (kind === 'week' ? 7 : 1));
}
const WD = '日一二三四五六';
const labelOf = (kind, { from, to }) => (kind === 'day' ? `${showDate(from)}（${WD[new Date(from).getDay()]}）` : kind === 'week' ? `${showDate(from)} 到 ${showDate(to - 1)}` : `${new Date(from).getFullYear()} 年 ${new Date(from).getMonth() + 1} 月`);
const total = (list, f) => list.reduce((a, x) => a + (f(x) || 0), 0);
const dayMs = (e) => new Date(e.date + 'T12:00').getTime();

// 一段期間的所有數字。
// 只看錢的進出：實際收到、付出的那天算。進貨付款當天就是支出，之後賣掉只會多收入，進價不會再扣一次。
// 所以進貨多的那天是負的很正常，要看週報和月報。
export function tally(from, to) {
  const hit = (t) => t >= from && t < to;
  const fixed = S.tickets.filter((t) => !OPEN.includes(t.status) && hit(t.closedAt)), phones = S.phones.filter((h) => h.status === 'sold' && hit(h.soldAt));
  const sales = S.sales.filter((x) => !x.voided && hit(x.createdAt)), misc = S.expenses.filter((e) => hit(dayMs(e)));
  const refunds = S.returns.filter((r) => r.status === 'refund' && r.refund && hit(r.doneAt));
  const buys = S.purchases.filter((x) => !x.voided && x.paidAt && hit(x.paidAt)), owed = S.purchases.filter((x) => !x.voided && !x.paidAt && x.at < to);
  const gotPhones = S.phones.filter((h) => h.cost && hit(midnight(h.inAt || h.createdAt))), deposits = S.tickets.filter((t) => t.deposit && hit(t.depositAt || t.createdAt));
  const r = {
    fixed, phones, sales, misc, refunds, buys, owed, gotPhones, deposits,
    inTail: total(fixed, (t) => t.paid ?? dueOf(t)), inDeposit: total(deposits, (t) => t.deposit), inPhone: total(phones, (h) => h.soldPrice), inGoods: total(sales, (x) => x.total), inRefund: total(refunds, (x) => x.refund),
    outBuy: total(buys, (x) => x.total), outPhone: total(gotPhones, (h) => h.cost), outExtra: total(fixed, (t) => t.extraCost), outMisc: total(misc, (e) => e.amount),
  };
  r.in = r.inTail + r.inDeposit + r.inPhone + r.inGoods + r.inRefund;
  r.out = r.outBuy + r.outPhone + r.outExtra + r.outMisc;
  r.left = r.in - r.out;
  return r;
}
// 明細：每一行都是一筆真的收到或付出的錢，加起來就是上面的結餘
function entries(r) {
  const out = [];
  for (const t of r.fixed) {
    const tail = t.paid ?? dueOf(t), kind = t.status === 'returned' ? (tail < 0 ? '退訂金' : '未修退回') : t.deposit ? '維修尾款' : '維修';
    if (tail || !t.deposit) out.push({ t: t.closedAt, kind, what: device(t), who: customerOf(t).name, in: tail, out: 0, note: t.deposit && t.price ? `總價 ${money(t.price)}，先收過訂金 ${money(t.deposit)}` : '', href: '#/t/' + t.id });
    if (t.extraCost) out.push({ t: t.closedAt, kind: '外購料和其他', what: device(t), who: '', in: 0, out: t.extraCost, href: '#/t/' + t.id });
  }
  for (const t of r.deposits) out.push({ t: t.depositAt || t.createdAt, kind: '收訂金', what: device(t), who: customerOf(t).name, in: t.deposit, out: 0, href: '#/t/' + t.id });
  for (const h of r.phones) out.push({ t: h.soldAt, kind: '賣手機', what: phoneName(h), who: customerOf(h).name, in: h.soldPrice || 0, out: 0, href: '#/h/' + h.id });
  for (const x of r.sales) out.push({ t: x.createdAt, kind: '賣配件', what: saleName(x), who: customerOf(x).name, in: x.total, out: 0, href: '#/k/' + x.id });
  for (const x of r.refunds) out.push({ t: x.doneAt, kind: '廠商退款', what: x.name, who: vendorName(x), in: x.refund, out: 0, href: '#/n/' + x.id });
  for (const x of r.buys) out.push({ t: x.paidAt, kind: '進貨', what: x.items.map((i) => (i.qty > 1 ? `${i.name}×${i.qty}` : i.name)).join('、'), who: vendorName(x), in: 0, out: x.total, href: '#/i/' + x.id });
  for (const h of r.gotPhones) out.push({ t: midnight(h.inAt || h.createdAt), day: true, kind: '進手機', what: phoneName(h), who: h.source || '', in: 0, out: h.cost, href: '#/h/' + h.id });
  for (const e of r.misc) out.push({ t: dayMs(e), day: true, kind: e.cat, what: e.note, who: '', in: 0, out: e.amount, misc: e });
  return out.sort((a, b) => b.t - a.t);
}

export function Report() {
  const [kind, setKind] = useState('day'), [day, setDay] = useState(() => midnight(Date.now())), [dlg, setDlg] = useState(null), [max, setMax] = useState(40);
  const p = periodOf(kind, day), nowIn = Date.now() >= p.from && Date.now() < p.to;
  const deps = [S.tickets, S.phones, S.sales, S.expenses, S.returns, S.purchases, p.from, p.to];
  const r = useMemo(() => tally(p.from, p.to), deps), list = useMemo(() => entries(r), [r]);
  // 日報只看一天會有正有負，旁邊直接寫那一週、那個月加起來是多少
  const wide = useMemo(() => ['week', 'month'].map((k) => { const q = periodOf(k, p.from); return [k, tally(q.from, q.to).left, Date.now() >= q.from && Date.now() < q.to]; }), deps);
  const move = (n) => { setDay(shift(kind, day, n)); setMax(40); };
  const Line = ({ name, v, strong, n }) => (v || strong ? html`<div class=${cx('sumline', strong && 'strong')}><span>${name}${n ? html` <small class="n">${n}</small>` : ''}</span><b class="n">${money(v)}</b></div>` : null);
  const exportIt = () => { csv(`拾機${{ day: '日報', week: '週報', month: '月報' }[kind]}_${ymd(p.from)}`, [['日期', (e) => ymd(e.t)], ['類型', (e) => e.kind], ['內容', (e) => e.what], ['客人或廠商', (e) => e.who], ['收入', (e) => e.in], ['支出', (e) => e.out]], [...list].reverse()); };

  return html`<section class="list wide-page"><${Head} title="財務報表" action=${html`<button class="btn" onClick=${() => setDlg({})}>記雜支</button>`} />
    <div class="period"><div class="tabs">${[['day', '日報'], ['week', '週報'], ['month', '月報']].map(([k, n]) => html`<button key=${k} aria-pressed=${kind === k ? 'true' : 'false'} onClick=${() => { setKind(k); setMax(40); }}>${n}</button>`)}</div>
      <div class="stepper"><button aria-label="往前" onClick=${() => move(-1)}>‹</button><strong>${labelOf(kind, p)}</strong><button aria-label="往後" disabled=${nowIn} onClick=${() => move(1)}>›</button>${!nowIn && html`<button class="plain" onClick=${() => setDay(midnight(Date.now()))}>回到${{ day: '今天', week: '這週', month: '這個月' }[kind]}</button>`}</div></div>
    <div class="cols">
      <div class="sheet"><div class="top" data-tint=${r.left >= 0 ? 'green' : kind === 'day' ? 'grey' : 'pink'}><div class="top-row"><span class="big mid">${money(r.left)}</span><div class="who"><h2>${{ day: '當天', week: '一週', month: '整個月' }[kind]}結餘</h2><p>收入減支出</p></div></div>
          ${kind === 'day' && html`<p class="wide">${wide.map(([k, left, cur]) => html`<button key=${k} onClick=${() => { setKind(k); setMax(40); }}>${{ week: cur ? '這週' : '那一週', month: cur ? '這個月' : '那個月' }[k]} <b class=${cx('n', left < 0 && 'alert')}>${money(left)}</b></button>`)}</p>`}</div>
        <div class="sec"><h3>收入</h3>
          <${Line} name="維修" n=${r.fixed.length ? `${r.fixed.length} 張` : ''} v=${r.inTail} /><${Line} name="收到的訂金" n=${r.deposits.length ? `${r.deposits.length} 筆` : ''} v=${r.inDeposit} /><${Line} name="賣手機" n=${r.phones.length ? `${r.phones.length} 支` : ''} v=${r.inPhone} /><${Line} name="賣配件" n=${r.sales.length ? `${r.sales.length} 筆` : ''} v=${r.inGoods} /><${Line} name="廠商退款" n=${r.refunds.length ? `${r.refunds.length} 筆` : ''} v=${r.inRefund} />
          <${Line} strong name="收入合計" v=${r.in} /></div>
        <div class="sec"><h3>支出</h3>
          <${Line} name="進貨" n=${r.buys.length ? `${r.buys.length} 張` : ''} v=${r.outBuy} /><${Line} name="進手機" n=${r.gotPhones.length ? `${r.gotPhones.length} 支` : ''} v=${r.outPhone} /><${Line} name="外購料和其他" v=${r.outExtra} /><${Line} name="雜支" n=${r.misc.length ? `${r.misc.length} 筆` : ''} v=${r.outMisc} />
          <${Line} strong name="支出合計" v=${r.out} />
          <p class="fine" style="padding-top:8px">進貨付款那天就算支出，賣掉只加收入，不會再扣一次。${r.owed.length ? `還有 ${r.owed.length} 張進貨單沒付，共 ${money(total(r.owed, (x) => x.total))}，付款那天才算。` : ''}</p></div></div>
      ${kind !== 'day' && html`<div class="sheet"><div class="sec"><h3>每天收入</h3><${Bars} from=${p.from} to=${p.to} onPick=${(d) => { setKind('day'); setDay(d); scrollTo(0, 0); }} /></div></div>`}
      <div class="sheet"><div class="sec"><h3>明細${list.length > 0 && html`<button class="btn small line" onClick=${exportIt}>匯出</button>`}</h3>
          ${list.slice(0, max).map((e, i) => html`<div class="entry" key=${i}><span class="n">${kind === 'day' ? (e.day ? '' : showTime(e.t).split(' ')[1]) : showDate(e.t)}</span><div><p>${e.href ? html`<a href=${e.href}>${e.what}</a>` : html`<button class="plain" onClick=${() => setDlg(e.misc)}>${e.what || e.kind}</button>`}</p><p class="l2">${[e.kind, e.who].filter(Boolean).join('，')}</p>${e.note && html`<p class="l2">${e.note}</p>`}</div><b class=${cx('n', e.in - e.out < 0 && 'alert')}>${e.out ? '-' + money(e.out) : (e.in > 0 ? '+' : '') + money(e.in)}</b></div>`)}
          ${list.length > max && html`<button class="btn line more" style="margin-bottom:14px" onClick=${() => setMax(max + 100)}>再看 ${Math.min(100, list.length - max)} 筆</button>`}
          ${list.length === 0 && html`<p class="fine">這段期間還沒有收入或支出。</p>`}</div></div>
    </div>
    ${dlg && html`<${Expense} e=${dlg} day=${kind === 'day' ? p.from : Date.now()} onClose=${() => setDlg(null)} />`}</section>`;
}

function Bars({ from, to, onPick }) {
  const days = useMemo(() => { const out = []; for (let d = from; d < to; d = shift('day', d, 1)) { const r = tally(d, shift('day', d, 1)); out.push({ d, sum: r.in, out: r.out }); } return out; }, [from, to, S.tickets, S.phones, S.sales, S.returns, S.purchases, S.expenses]);
  const [hot, setHot] = useState(null);
  const top = Math.max(...days.map((x) => x.sum), 0), step = 10 ** Math.floor(Math.log10(top || 1)), roof = top ? [1, 2, 2.5, 5, 10].map((k) => k * step).find((v) => v >= top) : 0;
  const best = top ? days.reduce((a, x) => (x.sum > a.sum ? x : a)) : null, on = hot != null ? days[hot] : best;
  if (!top) return html`<p class="fine">這段期間還沒有收入。</p>`;
  return html`<p class="readout" aria-live="polite"><b class="n">${money(on.sum)}</b> ${showDate(on.d)}（${WD[new Date(on.d).getDay()]}）${hot == null ? '最高' : ''}，支出 <span class="n">${money(on.out)}</span></p>
    <div class=${cx('bars', days.length > 7 && 'many')} onPointerLeave=${() => setHot(null)}><span class="roof n">${money(roof)}</span>
      ${days.map((x, i) => html`<button key=${x.d} class=${cx(on === x && 'on')} aria-label=${`${showDate(x.d)} 收入 ${money(x.sum)}，支出 ${money(x.out)}，看這天的日報`} onPointerEnter=${() => setHot(i)} onFocus=${() => setHot(i)} onBlur=${() => setHot(null)} onClick=${() => onPick(x.d)}><i style=${`height:${(Math.max(0, x.sum) / roof) * 100}%`}></i><small class="n">${days.length > 7 ? ([1, 5, 10, 15, 20, 25, 30].includes(new Date(x.d).getDate()) ? new Date(x.d).getDate() : '') : ''}${days.length <= 7 ? WD[new Date(x.d).getDay()] : ''}</small></button>`)}</div>
    <p class="fine">點一根長條，看那天的日報。</p>`;
}

const SPEND = ['房租', '水電', '薪水', '運費', '餐飲', '廣告', '工具', '其他'];
function Expense({ e, day, onClose }) {
  const [f, setF] = useState({ amount: String(e.amount ?? ''), cat: e.cat || '其他', note: e.note || '', date: e.date || ymd(Math.min(day, Date.now())) });
  const change = (patch) => setF((o) => ({ ...o, ...patch })), n = toNum(f.amount);
  const done = () => { if (!n) return; onClose(); const data = { ...f, amount: n, note: f.note.trim() }; save([e.id ? up('expenses', e.id, data) : put('expenses', backend.newId(), { ...data, by: myName(), createdAt: now() })], e.id ? '已儲存' : `已記下 ${f.cat} ${money(n)}`); };
  const drop = () => { onClose(); save([up('expenses', e.id, { deleted: true })], '已刪除'); };
  return html`<${Modal} title=${e.id ? '修改雜支' : '記雜支'} onClose=${onClose} end=${html`${e.id && html`<button class="btn line" onClick=${drop}>刪除</button>`}<button class="btn full" disabled=${!n} onClick=${done}>${e.id ? '儲存' : '記下來'}</button>`}>
    <label><p style="margin-bottom:8px">花了多少</p><input class="big-in" inputmode="numeric" autofocus value=${f.amount} onInput=${(x) => change({ amount: digits(x.target.value).slice(0, 8) })} onKeyDown=${(x) => x.key === 'Enter' && done()} /></label>
    <div class="rows" style="padding:10px 0"><${Row} group label="類別"><${Chips} options=${SPEND} value=${f.cat} onPick=${(cat) => change({ cat: cat || '其他' })} /></${Row}>
      <${Row} label="項目"><input maxlength="60" placeholder="例：12 月店租" value=${f.note} onInput=${(x) => change({ note: x.target.value })} /></${Row}>
      <${Row} label="日期"><input type="date" max=${ymd()} value=${f.date} onInput=${(x) => change({ date: x.target.value || ymd() })} /></${Row}></div></${Modal}>`;
}
