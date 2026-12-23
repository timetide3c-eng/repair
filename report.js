// report.js：財務報表（日報、週報、月報）。只有老闆的帳號看得到這一頁，數字都從 money.js 來。
import { Head, S, csv, cx, html, midnight, money, showDate, showTime, useMemo, useState, ymd } from './core.js?v=8';
import { GROUPS, allMoney, bizDay, closeOf, counts, drawerNow, gapText, tally } from './money.js?v=8';
import { CloseList, DrawerBox, DrawerDialogs, MoneyRow } from './drawer.js?v=8';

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

export function Report() {
  const [kind, setKind] = useState('day'), [day, setDay] = useState(() => midnight(Date.now())), [dlg, setDlg] = useState(''), [max, setMax] = useState(40);
  const all = allMoney(), p = periodOf(kind, day), nowIn = Date.now() >= p.from && Date.now() < p.to, today = kind === 'day' && nowIn;
  const r = useMemo(() => tally(p.from, p.to), [all, p.from, p.to]);
  // 日報只看一天會有正有負，旁邊直接寫那一週、那個月加起來是多少
  const wide = useMemo(() => ['week', 'month'].map((k) => { const q = periodOf(k, p.from); return [k, tally(q.from, q.to).left, Date.now() >= q.from && Date.now() < q.to]; }), [all, p.from]);
  const owed = S.purchases.filter((x) => !x.voided && !x.paidAt && x.at < p.to), list = r.rows.filter((e) => !e.quiet), side = all.filter((e) => e.only && e.t >= p.from && e.t < p.to);
  const seen = counts(), used = seen.length > 0 && seen[seen.length - 1].at < p.to; // 開始用錢櫃之後，才分得出現金和轉帳
  const closes = seen.filter((c) => c.kind === 'close' && midnight(c.date) >= p.from && midnight(c.date) < p.to), done = kind === 'day' && (today ? closeOf(bizDay()) : closes[0]);
  const move = (n) => { setDay(shift(kind, day, n)); setMax(40); };
  const Line = ({ name, v, strong, n }) => (v || strong ? html`<div class=${cx('sumline', strong && 'strong')}><span>${name}${n ? html` <small class="n">${n}</small>` : ''}</span><b class="n">${money(v)}</b></div>` : null);
  const lines = (side) => GROUPS[side].map(([g, name, unit]) => html`<${Line} key=${g} name=${name} n=${r.n[g] ? `${r.n[g]} ${unit}` : ''} v=${r.v[g]} />`);
  const split = (sum, bank, word) => used && bank > 0 && html`<p class="fine">現金 ${money(sum - bank)}，${word} ${money(bank)}</p>`;
  const exportIt = () => { csv(`拾機${{ day: '日報', week: '週報', month: '月報' }[kind]}_${ymd(p.from)}`, [['日期', (e) => ymd(e.t)], ['類型', (e) => e.kind], ['內容', (e) => e.what], ['客人或廠商', (e) => e.who], ['收入', (e) => e.in], ['支出', (e) => e.out], ['方式', (e) => (e.bank ? (e.out ? '轉帳' : '轉帳或刷卡') : '現金')]], [...list].reverse()); };

  // 最上面的大數字：今天看錢櫃該有多少；以前的日子看日結數到多少；週報、月報看結餘
  const face = today ? { v: drawerNow().due, name: '錢櫃該有', sub: done ? `${showTime(done.at).split(' ')[1]} ${done.who}已日結，${gapText(done.off)}` : '還沒日結', tint: !done ? 'yellow' : done.off < 0 ? 'pink' : 'green' }
    : done ? { v: done.count, name: '錢櫃實際', sub: `該有 ${money(done.due)}，${gapText(done.off)}`, tint: done.off < 0 ? 'pink' : 'green' }
      : { v: r.left, name: { day: '當天', week: '一週', month: '整個月' }[kind] + '結餘', sub: kind === 'day' && used ? '這天沒有日結' : '收入減支出', tint: r.left >= 0 ? 'green' : kind === 'day' ? 'grey' : 'pink' };

  return html`<section class="list wide-page"><${Head} title="財務報表" action=${html`<button class="btn" onClick=${() => setDlg('spend')}>記雜支</button>`} />
    <div class="period"><div class="tabs">${[['day', '日報'], ['week', '週報'], ['month', '月報']].map(([k, n]) => html`<button key=${k} aria-pressed=${kind === k ? 'true' : 'false'} onClick=${() => { setKind(k); setMax(40); }}>${n}</button>`)}</div>
      <div class="stepper"><button aria-label="往前" onClick=${() => move(-1)}>‹</button><strong>${labelOf(kind, p)}</strong><button aria-label="往後" disabled=${nowIn} onClick=${() => move(1)}>›</button>${!nowIn && html`<button class="plain" onClick=${() => setDay(midnight(Date.now()))}>回到${{ day: '今天', week: '這週', month: '這個月' }[kind]}</button>`}</div></div>
    <div class="cols">
      <div class="sheet"><div class="top" data-tint=${face.tint}><div class="top-row"><span class="big mid">${money(face.v)}</span><div class="who"><h2>${face.name}</h2><p>${face.sub}</p></div></div>
          ${kind === 'day' && html`<p class="wide">${wide.map(([k, left, cur]) => html`<button key=${k} onClick=${() => { setKind(k); setMax(40); }}>${{ week: cur ? '這週' : '那一週', month: cur ? '這個月' : '那個月' }[k]}結餘 <b class=${cx('n', left < 0 && 'alert')}>${money(left)}</b></button>`)}</p>`}</div>
        ${today && html`<${DrawerBox} setDlg=${setDlg} />`}
        <div class="sec"><h3>收入</h3>${lines('in')}<${Line} strong name="收入合計" v=${r.in} />${split(r.in, r.bankIn, '轉帳或刷卡')}</div>
        <div class="sec"><h3>支出</h3>${lines('out')}<${Line} strong name="支出合計" v=${r.out} />${split(r.out, r.bankOut, '轉帳')}
          ${kind === 'day' && html`<${Line} strong name=${`${today ? '今天' : '當天'}結餘`} v=${r.left} />`}
          <p class="fine" style="padding-top:8px">進貨付款那天就算支出，賣掉只加收入，不會再扣一次。${owed.length ? `還有 ${owed.length} 張進貨單沒付，共 ${money(owed.reduce((a, x) => a + x.total, 0))}，付款那天才算。` : ''}</p></div></div>
      ${kind !== 'day' && html`<div class="sheet"><div class="sec"><h3>每天收入</h3><${Bars} from=${p.from} to=${p.to} onPick=${(d) => { setKind('day'); setDay(d); scrollTo(0, 0); }} /></div></div>`}
      ${closes.length > 0 && html`<div class="sheet"><${CloseList} rows=${closes} setDlg=${setDlg} /></div>`}
      <div class="sheet"><div class="sec"><h3>明細${list.length > 0 && html`<button class="btn small line" onClick=${exportIt}>匯出</button>`}</h3>
          ${list.slice(0, max).map((e, i) => html`<${MoneyRow} key=${i} e=${e} day=${kind === 'day'} setDlg=${setDlg} />`)}
          ${list.length > max && html`<button class="btn line more" style="margin-bottom:14px" onClick=${() => setMax(max + 100)}>再看 ${Math.min(100, list.length - max)} 筆</button>`}
          ${list.length === 0 && html`<p class="fine">這段期間還沒有收入或支出。</p>`}</div>
        ${side.length > 0 && html`<div class="sec"><h3>收走、放進錢櫃</h3>${side.map((e, i) => html`<${MoneyRow} key=${i} e=${e} day=${kind === 'day'} setDlg=${setDlg} />`)}</div>`}</div>
    </div>
    <${DrawerDialogs} dlg=${dlg} day=${kind === 'day' ? p.from : Date.now()} onClose=${() => setDlg('')} /></section>`;
}

function Bars({ from, to, onPick }) {
  const days = useMemo(() => { const out = []; for (let d = from; d < to; d = shift('day', d, 1)) { const r = tally(d, shift('day', d, 1)); out.push({ d, sum: r.in, out: r.out }); } return out; }, [from, to, allMoney()]);
  const [hot, setHot] = useState(null);
  const top = Math.max(...days.map((x) => x.sum), 0), step = 10 ** Math.floor(Math.log10(top || 1)), roof = top ? [1, 2, 2.5, 5, 10].map((k) => k * step).find((v) => v >= top) : 0;
  const best = top ? days.reduce((a, x) => (x.sum > a.sum ? x : a)) : null, on = hot != null ? days[hot] : best;
  if (!top) return html`<p class="fine">這段期間還沒有收入。</p>`;
  return html`<p class="readout" aria-live="polite"><b class="n">${money(on.sum)}</b> ${showDate(on.d)}（${WD[new Date(on.d).getDay()]}）${hot == null ? '最高' : ''}，支出 <span class="n">${money(on.out)}</span></p>
    <div class=${cx('bars', days.length > 7 && 'many')} onPointerLeave=${() => setHot(null)}><span class="roof n">${money(roof)}</span>
      ${days.map((x, i) => html`<button key=${x.d} class=${cx(on === x && 'on')} aria-label=${`${showDate(x.d)} 收入 ${money(x.sum)}，支出 ${money(x.out)}，看這天的日報`} onPointerEnter=${() => setHot(i)} onFocus=${() => setHot(i)} onBlur=${() => setHot(null)} onClick=${() => onPick(x.d)}><i style=${`height:${(Math.max(0, x.sum) / roof) * 100}%`}></i><small class="n">${days.length > 7 ? ([1, 5, 10, 15, 20, 25, 30].includes(new Date(x.d).getDate()) ? new Date(x.d).getDate() : '') : ''}${days.length <= 7 ? WD[new Date(x.d).getDay()] : ''}</small></button>`)}</div>
    <p class="fine">點一根長條，看那天的日報。</p>`;
}
