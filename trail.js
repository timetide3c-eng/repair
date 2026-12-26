// trail.js：最近改過、刪掉的。每個人有自己的帳號，誰改了金額、重開、退款、刪除、作廢，老闆在這裡看得到，刪掉的也救得回來
import { S, STATUS, device, html, inStore, money, nowT, save, showDate, showTime, tagOf, takePartOps, up, useState, vendorName } from './core.js?v=19';
import { saleName } from './sales.js?v=19';
import { phoneName } from './phones.js?v=19';

const DAYS = 60;
// 一般的報價、收訂金不用列，只列動到已經記好的錢
const ODD = /改成|重開|退|便宜|加價|拿掉|欠/;
const LOST = { tickets: ['維修單', (x) => `${x.no} ${device(x)}`, 't'], parts: ['料件', (x) => x.name, 'p'], phones: ['手機', phoneName, 'h'], drawer: ['錢櫃的一筆', (x) => `${x.note || x.cat || ''} ${money(x.amount)}`.trim(), ''], expenses: ['雜支', (x) => `${x.note || x.cat} ${money(x.amount)}`, ''] };

export function events() {
  const from = nowT() - DAYS * 864e5, out = [], here = (x) => (tagOf(x) ? `${tagOf(x)}　` : '');
  for (const t of S.tickets) for (const l of t.log || []) if (l.note && l.t > from && ODD.test(l.note)) out.push({ t: l.t, by: l.by, what: `${here(t)}${t.no} ${device(t)}`, note: [l.s !== 'edit' && STATUS[l.s]?.name, l.note].filter(Boolean).join('，'), href: '#/t/' + t.id });
  for (const [list, what, tab] of [[S.sales, saleName, 'k'], [S.phones, phoneName, 'h'], [S.purchases, (x) => `${vendorName(x) || '沒填廠商'} ${x.no}`.trim(), 'i']]) for (const x of list) for (const l of x.log || []) if (l.t > from) out.push({ t: l.t, by: l.by, what: here(x) + what(x), note: l.note, href: `#/${tab}/${x.id}` });
  for (const [col, [kind, name]] of Object.entries(LOST)) for (const x of S.whole[col] || []) if (x.deleted && x.gone?.t > from && inStore(x)) out.push({ t: x.gone.t, by: x.gone.by, what: here(x) + name(x), note: `${x.gone.back ? `倒回備份時拿掉的${kind}` : `刪除${kind}`}${col === 'tickets' && x.price ? `，總共 ${money(x.price)}` : ''}`, back: () => save([up(col, x.id, { deleted: false, gone: null }), ...(x.gone.parts || []).flatMap((p) => (S.byPart.has(p.id) ? takePartOps(x, { id: p.id, name: p.name }, p.qty, x.gone.back) : []))], x.gone.parts ? '救回來了，用掉的料件也扣回去了' : '救回來了') });
  for (const x of S.sales) if (x.voided && x.gone?.t > from) out.push({ t: x.gone.t, by: x.gone.by, what: here(x) + saleName(x), note: `作廢銷售 ${money(x.total)}`, href: '#/k/' + x.id });
  for (const x of S.purchases) if (x.voided && x.gone?.t > from) out.push({ t: x.gone.t, by: x.gone.by, what: here(x) + (vendorName(x) || '沒填廠商'), note: `作廢進貨單 ${money(x.total)}`, href: '#/i/' + x.id });
  for (const c of S.whole.closes || []) if (c.voided && c.gone?.t > from && inStore(c)) out.push({ t: c.gone.t, by: c.gone.by, what: `${here(c)}${showDate(c.date)} ${c.shift || ''} ${c.who}`, note: `作廢交班，那次數到 ${money(c.count)}` });
  return out.sort((a, b) => b.t - a.t);
}

export function Trail() {
  const [max, setMax] = useState(6), rows = events();
  return html`<div class="sheet"><div class="sec"><h3>最近改過、刪掉的</h3><p class="fine">改金額、改收款方式、重開、退款、刪除、作廢，${DAYS} 天內的都在這裡。</p>
    ${rows.slice(0, max).map((e, i) => html`<div class="entry" key=${i}><span class="n">${showTime(e.t).split(' ')[0]}</span><div><p>${e.href ? html`<a href=${e.href}>${e.what}</a>` : e.what}</p><p class="l2">${e.note}</p><p class="l2">${showTime(e.t).split(' ')[1]} ${e.by}</p></div>${e.back ? html`<button class="btn small line" onClick=${e.back}>還原</button>` : html`<span></span>`}</div>`)}
    ${rows.length > max && html`<p style="padding:10px 0 14px"><button class="plain" onClick=${() => setMax(max + 40)}>再看更早的（共 ${rows.length} 筆）</button></p>`}
    ${!rows.length && html`<p class="fine">還沒有。</p>`}</div></div>`;
}
