// market.js：二手機上網查行情，算標價。只送出機型和容量，不會送出別的
// 行情表：Dennis and AIs 每月整理的台灣二手 iPhone 開價（中位、區間）和店家收購價，一次抓整張，記一天。
// 網拍：BigGo 比價網搜尋結果裡同一款、同容量的開價，記半天。它太忙會擋，過幾秒再試一次就好，不要一直試。
// 兩邊都不給別的網站直接讀，透過 Jina Reader（免費，不用帳號）轉成文字。哪天改版讀不到，還是可以按連結自己看
import { Chips, Modal, S, device, html, keyOf, money, showDate, useEffect, useState } from './core.js?v=32';

const READER = 'https://r.jina.ai/', TABLE = 'https://dennisandais.com/mac-iphone-used-price-guide/';
const searchPage = (h) => `https://biggo.com.tw/s/${encodeURIComponent(`${device(h)} ${(h.storage || '').replace(/GB$/, 'G')} ${h.kind === '全新' ? '全新' : '二手'}`.replace(/\s+/g, ' ').trim())}/`;
const box = { get: (k, ms) => { try { const x = JSON.parse(localStorage.getItem(keyOf('shiji-market-' + k))); return x && Date.now() - x.t < ms ? x.v : null; } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(keyOf('shiji-market-' + k), JSON.stringify({ t: Date.now(), v })); } catch {} } };
async function read(url) {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 25e3);
  try { const r = await fetch(READER + url, { signal: stop.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.text(); } finally { clearTimeout(timer); }
}

// 要找的機型：品名裡要有這一款，而且沒有寫到別款（15 Pro 不能抓到 15 Pro Max、也不要「15 / 15 Pro / 15 Plus」混著賣的）
const TAIL = '(?!\\s*(?:pro|max|plus|mini|ultra|fe|lite|edge|neo|fold|flip|\\+)(?![a-z])|\\s*e(?![a-z])|[a-z]';
export function sameModel(h) {
  const full = String(h.model || '').toLowerCase().replace(/[（(].*$/, '').trim(), apple = /iphone/.test(full) || h.brand === 'iPhone';
  const core = full.replace(/^(?:apple|iphone|samsung|galaxy|google|oppo|vivo|realme|asus|sony|xiaomi|小米|紅米|三星|\s)+/g, '').trim();
  if (!core) return () => false;
  const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), se = apple && /^se\s*([23])$/.exec(core);
  const body = se ? `se\\s*(?:${se[1]}(?![\\d])|[（(]?\\s*第\\s*(?:${se[1]}|${'一二三'[se[1] - 1]})\\s*代|${se[1] === '3' ? '2022' : '2020'})` : core.split(/\s+/).flatMap((x) => x.match(/\d+|\D+/g)).map(esc).join('\\s*') + TAIL + (/\d$/.test(core) ? '|\\d)' : ')');
  const want = new RegExp(apple ? `iphone\\s*${body}` : `(?:^|[^a-z\\d])${body}`), key = core.replace(/\s/g, '');
  return (title) => {
    const t = title.toLowerCase().replace(/５/g, '5');
    if (!want.test(t)) return false;
    if (!apple) return true;
    const all = [...t.matchAll(/(?:iphone\s*(\d{1,2}|se|x[sr]?|air|duo)|(1[0-9]))\s*(pro\s*max|pro|plus|mini|max|e(?![a-z]))?/g)].filter((m) => (m[1] || m[3]) && (m[1] || !/[\d.]/.test(t[m.index - 1] || ''))).map((m) => ((m[1] || m[2]) + (m[3] || '')).replace(/\s/g, ''));
    return all.every((x) => key.startsWith(x) && (x === key || !/^\d+$/.test(x) || key === x) || (se && x === 'se'));
  };
}
const capsIn = (t) => new Set([...String(t).matchAll(/(\d{1,4})\s*(tb|t|gb|g)(?![a-z])/gi)].map((m) => +m[1] * (/t/i.test(m[2]) ? 1024 : 1)).filter((n) => n >= 32));
const JUNK = /破裂|故障|零件|不開機|手機殼|保護殼|保護貼|玻璃貼|總成|維修|模型|樣品|展示用|收購|回收|徵|空盒|螢幕更換|換過螢幕|無法|有鎖|卡貼|租/, USED = /二手|中古|福利|認證|整新|整備|展示機|[ABC]\s?\+*\s*級|(?:^|[^a-z\d])[6-9]\d\s*新(?!機|品|款)|使用痕跡/i;
const num = (s) => +String(s ?? '').replace(/\D/g, '');
// 網頁文字裡每一筆：品名、價錢，挑出同一款、同容量、同新舊的
export function pricesIn(text, h) {
  const same = sameModel(h), cap = [...capsIn(h.storage)][0], fresh = h.kind === '全新', out = [], seen = new Set();
  for (const m of text.matchAll(/\]\((\S+)\s+"([^"]{4,300})"\)([\s\S]*?)(?=\[!\[Image|\[\]\(|$)/g)) {
    const title = m[2].replace(/\s+/g, ' ').trim(), block = m[3];
    const p = /\$\s?([\d,]{4,})(?:\s*~\s*\$\s?([\d,]{4,}))?/.exec(block);
    if (!p || !same(title) || JUNK.test(title) || USED.test(title) === fresh) continue;
    const v = /^([^$\n]{2,80}?)\s*\$\s?([\d,]{4,})\s*$/m.exec(block.slice(p.index + p[0].length)), lo = num(p[1]), hi = p[2] ? num(p[2]) : lo, caps = capsIn(title), vcaps = v ? capsIn(v[1]) : new Set();
    let price = 0;
    if (!cap || (caps.size === 1 && caps.has(cap))) price = hi / lo <= 1.35 ? (lo + hi) / 2 : v ? num(v[2]) : 0;
    else if (vcaps.size === 1 && vcaps.has(cap)) price = num(v[2]);
    const key = `${title.slice(0, 40)}|${price}`;
    if (price >= 500 && !seen.has(key)) { seen.add(key); out.push({ title, price: Math.round(price) }); }
  }
  return out;
}
// 均價：先看中間價，離中間價太遠的不算，再平均
export function average(list) {
  const s = list.map((x) => x.price).sort((a, b) => a - b), mid = s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : 0, near = list.filter((x) => x.price >= mid * 0.7 && x.price <= mid * 1.35).sort((a, b) => a.price - b.price);
  return near.length ? { avg: Math.round(near.reduce((a, x) => a + x.price, 0) / near.length / 100) * 100, lo: near[0].price, hi: near[near.length - 1].price, list: near, off: list.length - near.length } : null;
}

// 行情表：每一格是「容量、中位、區間、收購、近月」，機型寫在那一格的最後面
export function tableOf(text) {
  const out = [];
  for (const m of text.matchAll(/(\d+)\s*(GB|TB)\s+中位\s*([\d,]+)\s+約\s*([\d,]+)\s*[–—-]\s*([\d,]+)\s*元\s+(?:收購\s*(?:([\d,]+)(?:\s*[–—-]\s*([\d,]+))?)?[^\n]*\s+)?近月[^\n]*\n+\s*(iPhone [^/\n]+?)\s*\/\s*\d{4}/g)) out.push({ model: m[8], size: m[1] + m[2], mid: num(m[3]), lo: num(m[4]), hi: num(m[5]), buy: m[6] ? [num(m[6]), num(m[7] || m[6])] : null });
  return out;
}
const flat = (s) => String(s || '').toLowerCase().replace(/\s/g, '');
async function fromTable(h) {
  if (h.kind === '全新' || !/iphone/i.test(device(h))) return null;
  let rows = box.get('table', 864e5);
  if (!rows) { rows = tableOf(await read(TABLE)); if (rows.length < 40) throw new Error('行情表讀不到'); box.set('table', rows); }
  return rows.find((x) => flat(x.model) === flat(device(h)) && x.size === h.storage) || null;
}
async function fromShops(h) {
  const url = searchPage(h), key = 'shop-' + url.slice(24), had = box.get(key, 432e5);
  if (had) return had;
  for (let n = 0; ; n++) {
    const text = await read(url), list = pricesIn(text, h);
    if (!list.length && n < 1 && /429|Too Many|Rate limit/i.test(text.slice(0, 400))) { await new Promise((ok) => setTimeout(ok, 6e3)); continue; }
    if (!list.length && /429|Too Many|Rate limit/i.test(text.slice(0, 400))) throw new Error('太忙');
    const a = average(list);
    if (a) { a.list = a.list.slice(0, 20); box.set(key, a); }
    return a;
  }
}

// ═════════ 畫面 ═════════

const LESS = { 0: '一樣', 300: '便宜 $300', 500: '便宜 $500', 1000: '便宜 $1,000', '3%': '便宜 3%', '5%': '便宜 5%' }, LESS_KEY = keyOf('shiji-less');
const savedLess = () => { try { const k = localStorage.getItem(LESS_KEY); return k in LESS ? k : '500'; } catch { return '500'; } };
// 減完算到整百
export const priceFrom = (base, less) => Math.max(0, Math.floor((/%$/.test(less) ? base * (1 - parseInt(less, 10) / 100) : base - +less) / 100 + 1e-6) * 100);

export function MarketDialog({ h, onUse, onClose }) {
  const [table, setTable] = useState(undefined), [shops, setShops] = useState(undefined), [pick, setPick] = useState(''), [less, setLess] = useState(savedLess), [all, setAll] = useState(false);
  useEffect(() => {
    let on = true; const put = (set) => (v) => on && set(v), bad = (set) => (e) => { console.warn('行情', e); if (on) set(false); };
    fromTable(h).then(put(setTable), bad(setTable)); fromShops(h).then(put(setShops), bad(setShops));
    return () => { on = false; };
  }, []);
  const base = { table: table && table.mid, shops: shops && shops.avg }, use = base[pick] ? pick : base.table ? 'table' : base.shops ? 'shops' : '', price = use ? priceFrom(base[use], less) : 0, busy = table === undefined || shops === undefined;
  const own = S.phones.filter((x) => x.status === 'sold' && x.soldPrice > 0 && x.id !== h.id && flat(device(x)) === flat(device(h)) && x.storage === h.storage).sort((a, b) => b.soldAt - a.soldAt).slice(0, 4);
  const line = (k, name, v, sub) => html`<button type="button" class="pick market" aria-pressed=${use === k ? 'true' : 'false'} onClick=${() => setPick(k)}><span><strong>${name}</strong><small>${sub}</small></span><span class="n">${money(v)}</span></button>`;
  return html`<${Modal} title=${`${device(h)} ${h.storage} ${h.kind === '全新' ? '全新' : '二手'}行情`} onClose=${onClose} end=${html`<button class="btn full" disabled=${!price} onClick=${() => { try { localStorage.setItem(LESS_KEY, less); } catch {} onClose(); onUse(price); }}>${price ? `標價填 ${money(price)}` : busy ? '正在查…' : '查不到，自己填'}</button>`}>
    ${busy && html`<p role="status">正在上網查，大概 10 秒…</p>`}
    ${table && line('table', '行情表', table.mid, `大多開 ${money(table.lo)} 到 ${money(table.hi)}`)}
    ${shops && line('shops', '網拍均價', shops.avg, `${shops.list.length} 筆，${money(shops.lo)} 到 ${money(shops.hi)}${shops.list.length < 4 ? '，筆數少，參考就好' : ''}`)}
    ${table?.buy && html`<p class="fine">店家收購：${money(table.buy[0])}${table.buy[1] > table.buy[0] ? ` 到 ${money(table.buy[1])}` : ''}</p>`}
    ${own.length > 0 && html`<p class="fine">你自己賣過：${own.map((x) => `${showDate(x.soldAt)} ${money(x.soldPrice)}`).join('、')}</p>`}
    ${!busy && !use && html`<p>兩邊都沒有這一款的價錢，可能太新、太舊，或網站現在太忙，過幾分鐘再查。</p>`}
    ${!busy && use && shops === false && html`<p class="fine">網拍那邊現在太忙，查不到，過幾分鐘再試。</p>`}
    ${use && html`<h3 class="askh">比${use === 'table' ? '行情表' : '網拍均價'}</h3><${Chips} options=${Object.keys(LESS)} value=${less} onPick=${(k) => k && setLess(k)} names=${(k) => LESS[k]} />`}
    ${shops && html`<p class="fine" style="padding-top:10px"><button type="button" class="plain" onClick=${() => setAll(!all)}>${all ? '收起' : `看網拍這 ${shops.list.length} 筆`}</button></p>${all && html`<ul class="log market-list">${shops.list.map((x, i) => html`<li key=${i}><span class="n">${money(x.price)}</span><span>${x.title}</span></li>`)}</ul>`}`}
    <p class="fine" style="padding-top:8px">這些是別人的開價，不是成交價。電池、外觀、換過的零件，自己再加減。來源：<a href=${TABLE} target="_blank" rel="noopener">Dennis and AIs 行情表</a>、<a href=${searchPage(h)} target="_blank" rel="noopener">BigGo 比價</a></p></${Modal}>`;
}
// 標價旁邊的按鈕。零件機沒有行情可以查
export function MarketButton({ h, onUse }) {
  const [on, setOn] = useState(false), ok = !!(h.model || '').trim() && h.kind !== '零件機';
  return html`${ok && html`<button type="button" class="btn small line" disabled=${!h.storage} title=${h.storage ? '上網查二手行情' : '先選容量'} onClick=${() => setOn(true)}>查行情</button>`}${on && html`<${MarketDialog} h=${h} onUse=${onUse} onClose=${() => setOn(false)} />`}`;
}
