// order.js：建議叫貨。不夠「要放幾個」的，照廠商分好，改好數量就能傳給廠商；每一樣要放幾個也在這裡填
import { Auto, Head, Missing, Pane, S, adviseOf, can, canStock, copy, cx, daysAgo, device, finder, html, isAcc, lackOf, money, myName, nowT, onWay, save, shopAt, showDate, single, tagOf, up, usage, useState, vendorName } from './core.js?v=40';
import { Part, goalText, usedText } from './stock.js?v=40';
import { SnapButton } from './purchases.js?v=40';

let mine = {}; // 自己改過的數量。看完別頁再回來還在，重新整理才會照建議重算
const byName = (a, b) => a.name.localeCompare(b.name, 'zh-Hant', { numeric: true });
// 照廠商分。list 先排好：急的在前面，那一家就排在前面。沒填廠商的放最後
const byVendor = (list) => [...list.reduce((m, p) => { const v = vendorName(p); return m.set(v, [...(m.get(v) || []), p]); }, new Map())].sort(([a], [b]) => !a - !b);
const setKeep = (p, keep) => up('parts', p.id, { keep, ...(p.min > 0 && { min: 0 }) });
const add = (list, n) => list.reduce((a, p) => a + n(p), 0);

export function Orders({ id, q }) {
  const [tab, setTab] = useState(['sent', 'goal'].includes(q.get('at')) ? q.get('at') : 'want'), [kw, setKw] = useState(''), [max, setMax] = useState(80), [num, setNum] = useState(mine), [gave, setGave] = useState('');
  const all = S.parts || [], cost = can('cost'), stock = canStock(), k = finder(kw), current = all.find((p) => p.id === id), waits = (S.tickets || []).filter((t) => t.status === 'wait'), days = daysAgo((S.moves || []).reduce((a, m) => Math.min(a, m.at || a), nowT())) + 1; // days：紀錄從幾天前開始
  const want = all.filter(lackOf).sort((a, b) => (a.qty > 0) - (b.qty > 0) || usage(b).d30 - usage(a).d30 || byName(a, b)), sent = all.filter(onWay).sort((a, b) => a.ordered.at - b.ordered.at || byName(a, b));
  const goals = all.filter((p) => !k || k(p.name, p.fit, p.cat, p.place, vendorName(p))).sort((a, b) => usage(b).d30 - usage(a).d30 || (b.qty > 0) - (a.qty > 0) || byName(a, b));
  const swap = (S.returns || []).reduce((m, r) => (r.status === 'wait' ? m.set(r.partId, (m.get(r.partId) || 0) + r.qty) : m), new Map()); // 退給廠商的，換新的回來就不用叫
  const nOf = (p) => num[p.id] ?? lackOf(p), change = (next) => setNum((mine = next)), worth = (list, n) => add(list, (p) => n(p) * (p.cost || 0));
  const line = (p, i, n, more = '') => `${i + 1}. ${p.name} ×${n}${tagOf(p) ? `，${tagOf(p)}` : ''}${more}`, hi = (v) => (v ? `${v}您好，` : '您好，');
  const orderText = (v, list) => `${hi(v)}要叫這幾樣：\n${list.map((p, i) => line(p, i, nOf(p))).join('\n')}\n共 ${add(list, nOf)} 個。${shopAt().name}`;
  const chaseText = (v, list) => `${hi(v)}想問這幾樣什麼時候會到：\n${list.map((p, i) => line(p, i, onWay(p), `（${showDate(p.ordered.at)} 叫的）`)).join('\n')}\n${shopAt().name}`;
  // 叫了：從這裡移走，明天才不會又列一次。貨到了記進貨，就會自己扣掉
  const ordered = (list) => {
    const at = nowT();
    save(list.map((p) => up('parts', p.id, { ordered: { qty: onWay(p) + nOf(p), at, by: myName() } })), `${list.length} 樣移到「叫了，還沒到」`, () => list.map((p) => up('parts', p.id, { ordered: p.ordered || null })));
    change(Object.fromEntries(Object.entries(num).filter(([key]) => !list.some((p) => p.id === key)))); setGave('');
  };
  // 大數字是要叫幾個，旁邊加減。tools：最後一行右邊的小按鈕，more：再下面一行
  const Card = (p, n, small, tint, about, step, tools, more) => html`<div class=${cx('slip want', !n && 'off', p.id === id && 'on')} key=${p.id} data-tint=${tint}><span class="stub"><b>${n}</b><small>${small}</small></span>
    <div class="in"><a class="l1" href=${'#/o/' + p.id}><strong>${p.name}</strong></a><span class="l2">${[tagOf(p), ...about].filter(Boolean).join('，')}</span><div class="l2 used-n tail"><span>${usedText(p)}</span>${tools}</div>${more}</div>${step}</div>`;
  // 還沒填廠商的，當場選一家
  const give = (p, v) => v && save([up('parts', p.id, { vendorId: v.id, vendor: v.name })], `移到「${v.name}」了`, () => [up('parts', p.id, { vendorId: p.vendorId || '', vendor: p.vendor || '' })]);
  const Whose = (p) => html`<select class="whose" aria-label=${`${p.name} 跟哪一家叫`} value="" onChange=${(e) => give(p, S.byVendor.get(e.target.value))}><option value="">跟哪一家叫？</option>${[...S.vendors].sort(byName).map((v) => html`<option key=${v.id} value=${v.id}>${v.name}</option>`)}</select>`;

  return html`<section class="list"><${Head} title="庫存" sub="o" kw=${kw} setKw=${(v) => { setKw(v); setMax(80); }} hint="品名、機型、廠商" tab=${tab} setTab=${(t) => { setTab(t); setMax(80); }} action=${cost && html`<${SnapButton} />`}
      tabs=${[['want', '要叫的', want.length], ['sent', '叫了，還沒到', sent.length], ['goal', '每樣放幾個']]} />
    ${!k && tab === 'want' && html`${want.length > 0 && html`<p class="sum"><span>共 <b>${add(want, nOf)}</b> 個</span>${cost && html`<span>大約 <b>${money(worth(want, nOf))}</b></span>`}</p>`}
      ${waits.length > 0 && html`<p class="fine">有 ${waits.length} 張維修單在等料件，要叫的別漏了：${waits.slice(0, 8).map((t, i) => html`${i ? '、' : ''}<a href=${'#/t/' + t.id}>${device(t)}${t.issues?.length ? `（${t.issues.join('、')}）` : ''}</a>`)}</p>`}
      ${byVendor(want).map(([v, list]) => { const go = list.filter(nOf), text = orderText(v, go), told = gave === v + '~'; return html`<div key=${v}><div class="group"><span>${v || '還沒填廠商'}</span><span class="n">${add(list, nOf)}</span>${cost && html`<span class="muted n">${money(worth(list, nOf))}</span>`}</div>
        ${!v && html`<p class="fine">選一下跟哪一家叫，下次就會自己分好。新的廠商點品名進去填。</p>`}
        <div class="slips">${list.map((p) => { const n = nOf(p); return Card(p, n, n ? '個' : '這次不叫', p.qty <= 0 ? 'pink' : 'yellow', [p.qty > 0 ? `剩 ${p.qty} 個` : '沒貨了', goalText(p), onWay(p) > 0 && `已經叫了 ${onWay(p)} 個`, swap.get(p.id) > 0 && `另外 ${swap.get(p.id)} 個 NG 在退換`],
          html`<span class="step"><button aria-label=${`少叫一個 ${p.name}`} disabled=${n <= 0} onClick=${() => change({ ...num, [p.id]: n - 1 })}>−</button><button aria-label=${`多叫一個 ${p.name}`} onClick=${() => change({ ...num, [p.id]: n + 1 })}>＋</button></span>`,
          stock && p.keep == null && html`<button class="plain" onClick=${() => save([setKeep(p, 0)], '以後不會再列這一樣', () => [up('parts', p.id, { keep: null, min: p.min || 0 })])}>不用囤</button>`,
          !v && stock && S.vendors.length > 0 && Whose(p)); })}</div>
        ${go.length > 0 && html`<div class="acts sendall"><a class=${cx('btn small', told && 'line')} href=${'https://line.me/R/share?text=' + encodeURIComponent(text)} target="_blank" rel="noopener" onClick=${() => setGave(v + '~')}>用 LINE 傳</a><button class="btn small line" onClick=${() => { copy(text, '清單已複製，貼給廠商就可以'); setGave(v + '~'); }}>複製清單</button>${stock && html`<button class=${cx('btn small', !told && 'line')} onClick=${single(() => ordered(go))}>這 ${go.length} 樣叫了</button>`}</div>${told && stock && html`<p class="fine">傳給廠商以後按「這 ${go.length} 樣叫了」，明天才不會又列一次。</p>`}`}</div>`; })}
      ${want.length === 0 && html`<div class="empty"><p>${all.length ? '現在沒有要叫的。用掉、賣掉，少於「每樣放幾個」的，就會自己列在這裡。' : '還沒有料件和配件。拍一張進貨單，系統會自己建好。'}</p></div>`}`}
    ${!k && tab === 'sent' && html`${sent.length > 0 && html`<p class="fine">貨到了就拍進貨單，或按「到貨了」，會自己從這裡拿掉。</p>`}
      ${byVendor(sent).map(([v, list]) => html`<div key=${v}><div class="group"><span>${v || '還沒填廠商'}</span><span class="n">${add(list, onWay)}</span>${cost && html`<span class="muted n">${money(worth(list, onWay))}</span>`}<button class="plain" style="margin-left:auto;padding:0" onClick=${() => copy(chaseText(v, list), '已複製，貼給廠商問進度')}>複製訊息問進度</button></div>
        <div class="slips">${list.map((p) => { const d = daysAgo(p.ordered.at); return Card(p, onWay(p), d ? `等 ${d} 天` : '今天叫', d > 3 ? 'pink' : 'yellow', [`${showDate(p.ordered.at)} ${p.ordered.by || ''} 叫的`.replace('  ', ' '), p.qty > 0 ? `現在剩 ${p.qty} 個` : '現在沒貨'], null, stock && html`<button class="plain" onClick=${() => save([up('parts', p.id, { ordered: null })], '拿掉了，不等這一批', () => [up('parts', p.id, { ordered: p.ordered })])}>不等了</button>`); })}</div>
        ${cost && html`<div class="acts sendall"><a class="btn small line" href=${'#/i/new?o=' + encodeURIComponent(v)}>到貨了，記進貨單</a></div>`}</div>`)}
      ${sent.length === 0 && html`<div class="empty"><p>沒有在等的貨。在「要叫的」按「叫了」，就會移到這裡。</p></div>`}`}
    ${(k || tab === 'goal') && html`${!k && goals.length > 0 && html`<p class="fine">灰色的是建議：最近一個月平均下來，一個禮拜的量，週末叫不到貨也撐得過。不填就照建議，不用囤的填 0。${days < 30 ? `現在才 ${days} 天的紀錄，滿一個月會比較準。` : ''}</p>`}
      ${goals.length > 0 && html`<div class="sheet goals"><p class="goal goal-top"><span>料件和配件</span><b>要放幾個</b></p>${goals.slice(0, max).map((p) => html`<div class=${cx('goal', p.id === id && 'on')} key=${p.id}><a href=${'#/o/' + p.id}><strong>${p.name}</strong><small>${[tagOf(p), p.qty > 0 ? `剩 ${p.qty} 個` : '沒貨', usage(p).d30 ? `30 天${isAcc(p) ? '賣' : '用'} ${usage(p).d30}` : `30 天沒${isAcc(p) ? '賣出' : '用到'}`, `建議 ${adviseOf(p)}`].filter(Boolean).join('，')}</small></a><${Auto} number maxlength="4" value=${p.keep} placeholder=${String(adviseOf(p))} disabled=${!stock} aria-label=${`${p.name} 要放幾個`} onSave=${(keep) => save([setKeep(p, keep)], keep == null ? '改回照建議' : keep ? `要放 ${keep} 個` : '不用囤，不會列進要叫的')} /></div>`)}</div>`}
      ${goals.length > max && html`<button class="btn line more" onClick=${() => setMax(max + 100)}>再看 ${Math.min(100, goals.length - max)} 樣</button>`}
      ${goals.length === 0 && html`<div class="empty"><p>${k ? '找不到符合的品項。' : '還沒有料件和配件。拍一張進貨單，系統會自己建好。'}</p></div>`}`}
  </section>
  <${Pane} id=${id} empty="點品名看內容，改要放幾個、換廠商">${current ? html`<${Part} key=${id} p=${current} home="建議叫貨" />` : html`<${Missing} what="這一樣" to="建議叫貨" />`}</${Pane}>`;
}
