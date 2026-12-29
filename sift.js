// sift.js：商城的搜尋、篩選、排序。
// 客人拿到的商品只有品名、一行說明和價錢，品牌、型號、容量、新舊、電池、版本都從那兩行看出來。
// 那一行說明是 shelf.js 的 about 寫的，那邊改了寫法，這裡要一起改
import { BRANDS, GUESS, MODELS } from './config.js?v=38';
import { finder } from './find.js?v=38';

const SIZES = ['16GB', '32GB', '64GB', '128GB', '256GB', '512GB', '1TB', '2TB'], CONDS = ['全新', '福利品', '二手', '零件機'];
// 配件是哪一種，看品名。前面的先對：「無線充電盤」「有線耳機」都不是線
const TYPES = [['耳機', /耳機|airpods|buds/i], ['行動電源', /行動電源|行充/], ['無線充電', /無線充|充電[盤座板]/], ['充電頭', /充電?[頭器]|豆腐頭|[旅車]充/], ['轉接頭', /轉接|otg|hdmi/i], ['充電線', /線/], ['保護貼', /貼|膜/], ['手機殼', /殼|套/], ['支架', /架|指環/], ['錶帶', /錶帶/], ['記憶卡', /記憶卡|隨身碟/]];
// 「iPhone 14 Pro Max 256GB」算 iPhone 14，「Samsung Galaxy S24 Ultra」算 Galaxy S24，「iPad Air 5」算 iPad Air
function seriesOf(name) {
  const m = name.replace(/\s+(\d+[GT]B)$/i, '').trim(), i = /i ?phone\s*(\d+|se|air|duo|x[rs]?)/i.exec(m), pad = /ipad(?:\s*(air|mini|pro))?/i.exec(m);
  if (pad) return ['iPad', { air: 'Air', mini: 'mini', pro: 'Pro' }[(pad[1] || '').toLowerCase()]].filter(Boolean).join(' ');
  if (i) return `iPhone ${/^(air|duo)$/i.test(i[1]) ? i[1][0].toUpperCase() + i[1].slice(1).toLowerCase() : i[1].toUpperCase()}`;
  return m.replace(/^(samsung|三星|google|asus|華碩)\s+/i, '').replace(/\s+(pro\+?|max|plus|ultra|mini|fe|lite|5g|\+)(?=\s|$)/gi, '').trim();
}
export function factsOf(g) {
  const on = g.k === '手機', sub = g.sub || '', bits = sub.split('，'), cond = on ? bits.find((x) => CONDS.includes(x)) || '' : '', bat = on && /(?:^|，)電池 [^，]*?(\d{2,3})\s*%/.exec(sub); // 「電池 副廠認證電池96%」也算 96
  return {
    price: g.price, shop: g.shop || '',
    type: on ? '' : g.k === '配件' ? (TYPES.find(([, re]) => re.test(g.name)) || ['其他'])[0] : g.k,
    brand: (GUESS.find(([, re]) => re.test(on ? g.name : g.name + sub)) || [on ? '其他' : ''])[0], // 配件是給哪一牌用的
    series: on ? seriesOf(g.name) : '',
    size: (on && /\s(\d+[GT]B)$/i.exec(g.name)?.[1].toUpperCase()) || '',
    cond, ver: (on && bits.find((x) => /^\S{1,3}版$/.test(x))) || '',
    bat: cond === '全新' ? 100 : bat ? +bat[1] : null,
  };
}

// ── 篩選 ──
const NAMES = { type: '種類', brand: '品牌', series: '型號', price: '價格', size: '容量', bat: '電池', cond: '新舊', ver: '版本', shop: '哪一家店' };
const RANK = { type: [...TYPES.map((x) => x[0]), '其他'], brand: BRANDS, size: SIZES, cond: CONDS, ver: ['台版'] };
const place = (key, id) => { const i = key === 'series' ? MODELS.iPhone.findIndex((m) => m.startsWith(id)) : (RANK[key] || []).indexOf(id); return i < 0 ? 99 : i; };
export const ONE = ['bat']; // 只能選一個的

const CUTS = [0, 300, 500, 1000, 3000, 5000, 10000, 15000, 20000, 30000, 40000, 60000, Infinity];
function pricesOf(rows) {
  const b = CUTS.slice(1).map((hi, i) => ({ lo: CUTS[i], hi, n: rows.filter((x) => x.f.price >= CUTS[i] && x.f.price < hi).length })).filter((x) => x.n);
  while (b.length > 6) { // 太多格不好選，東西最少的兩格併成一格
    let at = 0;
    for (let i = 1; i < b.length - 1; i++) if (b[i].n + b[i + 1].n < b[at].n + b[at + 1].n) at = i;
    b.splice(at, 2, { lo: b[at].lo, hi: b[at + 1].hi, n: b[at].n + b[at + 1].n });
  }
  return b.map((x, i) => `${i ? x.lo : 0}-${i < b.length - 1 ? x.hi : ''}`);
}
// 有幾支達得到就列，跟上一格一樣多、或每支都達得到的不用列
function batsOf(rows) {
  const phones = rows.filter((x) => x.g.k === '手機'), out = [];
  let last = 0;
  for (const n of [90, 85, 80]) { const c = phones.filter((x) => x.f.bat >= n).length; if (c > last && c < phones.length) { out.push(String(n)); last = c; } }
  return out;
}
// 這些商品可以怎麼篩。大家都一樣的那一項不用列；已經選著的一定要在，才取消得掉
export function groupsOf(rows, want = {}) {
  return Object.entries(NAMES).map(([key, name]) => {
    const all = key === 'price' ? pricesOf(rows) : key === 'bat' ? batsOf(rows) : [...new Set(rows.map((x) => x.f[key]).filter(Boolean))].sort((a, b) => place(key, a) - place(key, b) || a.localeCompare(b, 'zh-Hant', { numeric: true }));
    return { key, name: key === 'brand' && !rows.some((x) => x.g.k === '手機') ? '適用手機' : name, ids: [...new Set([...(all.length > (key === 'bat' ? 0 : 1) ? all : []), ...(want[key] || [])])] };
  }).filter((x) => x.ids.length);
}
const amount = (n) => (n < 10000 ? n.toLocaleString('en-US') : `${Math.floor(n / 10000)} 萬${n % 10000 ? ` ${(n % 10000) / 1000}` : ''}`), unit = (n) => (n < 10000 ? ' 元' : '');
export function labelOf(key, id) {
  if (key === 'bat') return `${id}% 以上`;
  if (key !== 'price') return id;
  const [lo, hi] = id.split('-').map(Number);
  return !hi ? `${amount(lo)}${unit(lo)}以上` : !lo ? `${amount(hi)}${unit(hi)}以下` : `${amount(lo)}${/\d$/.test(amount(lo)) ? ' ' : ''}到 ${amount(hi)}${unit(hi)}`;
}
const meets = (f, key, id) => { if (key === 'bat') return f.bat >= +id; if (key !== 'price') return f[key] === id; const [lo, hi] = id.split('-').map(Number); return f.price >= lo && f.price <= (hi || Infinity); };
// 同一項裡選好幾個，合一個就算；不同項的都要合。skip：這一項先不看
export const fits = (f, want, skip) => Object.entries(want).every(([key, ids]) => key === skip || !ids.length || ids.some((id) => meets(f, key, id)));

// ── 排序、搜尋 ──
export const SORTS = { new: '最新上架', low: '價格低到高', high: '價格高到低', bat: '電池高到低' };
const ORDER = { low: (a, b) => a.f.price - b.f.price, high: (a, b) => b.f.price - a.f.price, bat: (a, b) => (b.f.bat ?? -1) - (a.f.bat ?? -1) };
export const sorted = (rows, how) => (ORDER[how] ? [...rows].sort(ORDER[how]) : rows);
// 先找品名和那一行說明，都沒有才找店家寫的介紹：找「充電線」不要跑出「附充電線」的手機
export function search(rows, kw) {
  const k = finder(kw), at = ({ g, f }) => [g.name, g.sub, g.k, g.shop, f.type, f.brand];
  if (!k) return rows;
  const hits = rows.filter((x) => k(...at(x)));
  return hits.length ? hits : rows.filter((x) => k(...at(x), x.g.text));
}
