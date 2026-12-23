// report.js：財務報表（日報、週報、月報）和雜支。只有老闆的帳號會載入雜支、看得到這一頁。
import { Chips, Head, Modal, OPEN, Row, S, backend, csv, customerOf, cx, device, digits, dueOf, html, midnight, money, myName, now, partsCost, put, save, showDate, showTime, toNum, up, useMemo, useState, vendorName, ymd } from './core.js?v=5';
import { saleName } from './sales.js?v=5';
import { phoneName } from './phones.js?v=5';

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
const short = (x) => Math.max(0, x.qty * (x.cost || 0) - (x.refund || 0)); // 廠商只退一部分，差額是虧的
const dayMs = (e) => new Date(e.date + 'T12:00').getTime();

// 一段期間的所有數字。
// 賺多少：結案、賣出的那天才算營業額；錢的進出：實際收到、付出的那天算
export function tally(from, to) {
  const hit = (t) => t >= from && t < to;
  const fixed = S.tickets.filter((t) => !OPEN.includes(t.status) && hit(t.closedAt)), phones = S.phones.filter((h) => h.status === 'sold' && hit(h.soldAt));
  const sales = S.sales.filter((x) => !x.voided && hit(x.createdAt)), misc = S.expenses.filter((e) => hit(dayMs(e)));
  const scrap = S.returns.filter((r) => r.status === 'scrap' && hit(r.doneAt)), refunds = S.returns.filter((r) => r.status === 'refund' && hit(r.doneAt));
  const buys = S.purchases.filter((x) => !x.voided && x.paidAt && hit(x.paidAt)), owed = S.purchases.filter((x) => !x.voided && !x.paidAt && hit(x.at));
  const gotPhones = S.phones.filter((h) => h.cost && hit(midnight(h.inAt || h.createdAt))), deposits = S.tickets.filter((t) => t.deposit && hit(t.depositAt || t.createdAt));
  const r = {
    fixed, phones, sales, misc, scrap, refunds, buys, owed, gotPhones, deposits,
    repair: total(fixed, (t) => t.price), phone: total(phones, (h) => h.soldPrice), goods: total(sales, (x) => x.total),
    partCost: total(fixed, partsCost), extra: total(fixed, (t) => t.extraCost), phoneCost: total(phones, (h) => h.cost),
    goodsCost: total(sales, (x) => total(x.items, (i) => i.qty * i.cost)), loss: total(scrap, (x) => x.qty * x.cost) + total(refunds, short), spend: total(misc, (e) => e.amount),
    inTail: total(fixed, (t) => t.paid ?? dueOf(t)), inDeposit: total(deposits, (t) => t.deposit), inRefund: total(refunds, (x) => x.refund),
    outBuy: total(buys, (x) => x.total), outPhone: total(gotPhones, (h) => h.cost),
  };
  r.revenue = r.repair + r.phone + r.goods;
  r.cost = r.partCost + r.extra + r.phoneCost + r.goodsCost + r.loss;
  r.gross = r.revenue - r.cost;
  r.net = r.gross - r.spend;
  r.in = r.inTail + r.inDeposit + r.phone + r.goods + r.inRefund;
  r.out = r.outBuy + r.outPhone + r.spend;
  return r;
}
function entries(r) {
  const out = [];
  for (const t of r.fixed) out.push({ t: t.closedAt, kind: t.status === 'returned' ? '未修退回' : '維修', what: device(t), who: customerOf(t).name, in: t.price || 0, cost: partsCost(t) + (t.extraCost || 0), href: '#/t/' + t.id });
  for (const h of r.phones) out.push({ t: h.soldAt, kind: '賣手機', what: phoneName(h), who: customerOf(h).name, in: h.soldPrice || 0, cost: h.cost || 0, href: '#/h/' + h.id });
  for (const x of r.sales) out.push({ t: x.createdAt, kind: '賣配件', what: saleName(x), who: customerOf(x).name, in: x.total, cost: total(x.items, (i) => i.qty * i.cost), href: '#/k/' + x.id });
  for (const x of r.scrap) out.push({ t: x.doneAt, kind: 'NG 報廢', what: x.name, who: vendorName(x), in: 0, cost: x.qty * x.cost, href: '#/n/' + x.id });
  for (const x of r.refunds) if (short(x)) out.push({ t: x.doneAt, kind: 'NG 退款差額', what: x.name, who: vendorName(x), in: 0, cost: short(x), href: '#/n/' + x.id });
  for (const e of r.misc) out.push({ t: dayMs(e), kind: e.cat, what: e.note, who: '', in: 0, cost: e.amount, misc: e });
  return out.sort((a, b) => b.t - a.t);
}

export function Report() {
  const [kind, setKind] = useState('day'), [day, setDay] = useState(() => midnight(Date.now())), [dlg, setDlg] = useState(null), [max, setMax] = useState(40);
  const p = periodOf(kind, day), nowIn = Date.now() >= p.from && Date.now() < p.to;
  const deps = [S.tickets, S.phones, S.sales, S.expenses, S.returns, S.purchases, p.from, p.to];
  const r = useMemo(() => tally(p.from, p.to), deps), list = useMemo(() => entries(r), [r]);
  const prev = useMemo(() => { const q = periodOf(kind, shift(kind, day, -1)); return tally(q.from, q.to); }, deps);
  const diff = r.revenue - prev.revenue, before = { day: '前一天', week: '前一週', month: '前一個月' }[kind];
  const move = (n) => { setDay(shift(kind, day, n)); setMax(40); };
  const Line = ({ name, v, minus, strong, n }) => (v || strong ? html`<div class=${cx('sumline', strong && 'strong')}><span>${name}${n ? html` <small class="n">${n}</small>` : ''}</span><b class="n">${minus && v > 0 ? '-' : ''}${money(v)}</b></div>` : null);
  const exportIt = () => { csv(`拾機${{ day: '日報', week: '週報', month: '月報' }[kind]}_${ymd(p.from)}`, [['日期', (e) => ymd(e.t)], ['類型', (e) => e.kind], ['內容', (e) => e.what], ['客人或廠商', (e) => e.who], ['收入', (e) => e.in], ['成本或支出', (e) => e.cost], ['賺', (e) => e.in - e.cost]], [...list].reverse()); };

  return html`<section class="list wide-page"><${Head} title="財務報表" action=${html`<button class="btn" onClick=${() => setDlg({})}>記雜支</button>`} />
    <div class="period"><div class="tabs">${[['day', '日報'], ['week', '週報'], ['month', '月報']].map(([k, n]) => html`<button key=${k} aria-pressed=${kind === k ? 'true' : 'false'} onClick=${() => { setKind(k); setMax(40); }}>${n}</button>`)}</div>
      <div class="stepper"><button aria-label="往前" onClick=${() => move(-1)}>‹</button><strong>${labelOf(kind, p)}</strong><button aria-label="往後" disabled=${nowIn} onClick=${() => move(1)}>›</button>${!nowIn && html`<button class="plain" onClick=${() => setDay(midnight(Date.now()))}>回到${{ day: '今天', week: '這週', month: '這個月' }[kind]}</button>`}</div></div>
    <div class="cols">
      <div class="sheet"><div class="top" data-tint=${r.net < 0 ? 'pink' : 'green'}><div class="top-row"><span class="big mid">${money(r.net)}</span><div class="who"><h2>淨利</h2><p>${r.revenue || prev.revenue ? `營業額比${before}${diff >= 0 ? '多' : '少'} ${money(Math.abs(diff))}` : '這段期間沒有營業額'}</p></div></div></div>
        <div class="sec"><h3>賺多少</h3>
          <${Line} name="維修" n=${r.fixed.length ? `${r.fixed.length} 張` : ''} v=${r.repair} /><${Line} name="賣手機" n=${r.phones.length ? `${r.phones.length} 支` : ''} v=${r.phone} /><${Line} name="賣配件" n=${r.sales.length ? `${r.sales.length} 筆` : ''} v=${r.goods} />
          <${Line} strong name="營業額" v=${r.revenue} />
          <${Line} minus name="維修料件" v=${r.partCost} /><${Line} minus name="外購料和其他" v=${r.extra} /><${Line} minus name="手機進價" v=${r.phoneCost} /><${Line} minus name="配件進價" v=${r.goodsCost} /><${Line} minus name="NG 損失" v=${r.loss} />
          <${Line} strong name="毛利" v=${r.gross} />
          <${Line} minus name="雜支" n=${r.misc.length ? `${r.misc.length} 筆` : ''} v=${r.spend} />
          <${Line} strong name="淨利" v=${r.net} /></div></div>
      ${kind !== 'day' && html`<div class="sheet"><div class="sec"><h3>每天營業額</h3><${Bars} from=${p.from} to=${p.to} onPick=${(d) => { setKind('day'); setDay(d); scrollTo(0, 0); }} /></div></div>`}
      <div class="sheet"><div class="sec"><h3>錢的進出</h3>
          <${Line} name="維修尾款" v=${r.inTail} /><${Line} name="收到的訂金" n=${r.deposits.length ? `${r.deposits.length} 筆` : ''} v=${r.inDeposit} /><${Line} name="賣手機" v=${r.phone} /><${Line} name="賣配件" v=${r.goods} /><${Line} name="廠商退款" v=${r.inRefund} />
          <${Line} strong name="收進來" v=${r.in} />
          <${Line} minus name="付進貨款" n=${r.buys.length ? `${r.buys.length} 張` : ''} v=${r.outBuy} /><${Line} minus name="進手機" n=${r.gotPhones.length ? `${r.gotPhones.length} 支` : ''} v=${r.outPhone} /><${Line} minus name="雜支" v=${r.spend} />
          <${Line} strong name="付出去" v=${r.out} />
          <${Line} strong name=${r.in - r.out >= 0 ? '多出來' : '少掉'} v=${Math.abs(r.in - r.out)} />
          <p class="fine" style="padding-top:8px">進貨當天付的錢算在這裡，料用掉或賣掉那天才算成本，所以跟上面的淨利不會一樣。${r.owed.length ? `這段期間還有 ${r.owed.length} 張進貨單沒付，${money(total(r.owed, (x) => x.total))}。` : ''}</p></div></div>
      <div class="sheet"><div class="sec"><h3>明細${list.length > 0 && html`<button class="btn small line" onClick=${exportIt}>匯出</button>`}</h3>
          ${list.slice(0, max).map((e, i) => html`<div class="entry" key=${i}><span class="n">${kind === 'day' ? (e.misc ? '' : showTime(e.t).split(' ')[1]) : showDate(e.t)}</span><div><p>${e.href ? html`<a href=${e.href}>${e.what}</a>` : html`<button class="plain" onClick=${() => setDlg(e.misc)}>${e.what || e.kind}</button>`}</p><p class="l2">${[e.kind, e.who].filter(Boolean).join('，')}</p></div><b class=${cx('n', e.in - e.cost < 0 && 'alert')}>${e.in || !e.cost ? money(e.in) : '-' + money(e.cost)}</b></div>`)}
          ${list.length > max && html`<button class="btn line more" style="margin-bottom:14px" onClick=${() => setMax(max + 100)}>再看 ${Math.min(100, list.length - max)} 筆</button>`}
          ${list.length === 0 && html`<p class="fine">這段期間還沒有收入或支出。</p>`}</div></div>
    </div>
    ${dlg && html`<${Expense} e=${dlg} day=${kind === 'day' ? p.from : Date.now()} onClose=${() => setDlg(null)} />`}</section>`;
}

function Bars({ from, to, onPick }) {
  const days = useMemo(() => { const out = []; for (let d = from; d < to; d = shift('day', d, 1)) { const r = tally(d, shift('day', d, 1)); out.push({ d, revenue: r.revenue, gross: r.gross }); } return out; }, [from, to, S.tickets, S.phones, S.sales, S.returns]);
  const [hot, setHot] = useState(null);
  const top = Math.max(...days.map((x) => x.revenue), 0), step = 10 ** Math.floor(Math.log10(top || 1)), roof = top ? [1, 2, 2.5, 5, 10].map((k) => k * step).find((v) => v >= top) : 0;
  const best = top ? days.reduce((a, x) => (x.revenue > a.revenue ? x : a)) : null, on = hot != null ? days[hot] : best;
  if (!top) return html`<p class="fine">這段期間還沒有營業額。</p>`;
  return html`<p class="readout" aria-live="polite"><b class="n">${money(on.revenue)}</b> ${showDate(on.d)}（${WD[new Date(on.d).getDay()]}）${hot == null ? '最高' : ''}，毛利 <span class="n">${money(on.gross)}</span></p>
    <div class=${cx('bars', days.length > 7 && 'many')} onPointerLeave=${() => setHot(null)}><span class="roof n">${money(roof)}</span>
      ${days.map((x, i) => html`<button key=${x.d} class=${cx(on === x && 'on')} aria-label=${`${showDate(x.d)} 營業額 ${money(x.revenue)}，毛利 ${money(x.gross)}，看這天的日報`} onPointerEnter=${() => setHot(i)} onFocus=${() => setHot(i)} onBlur=${() => setHot(null)} onClick=${() => onPick(x.d)}><i style=${`height:${(x.revenue / roof) * 100}%`}></i><small class="n">${days.length > 7 ? ([1, 5, 10, 15, 20, 25, 30].includes(new Date(x.d).getDate()) ? new Date(x.d).getDate() : '') : ''}${days.length <= 7 ? WD[new Date(x.d).getDay()] : ''}</small></button>`)}</div>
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
