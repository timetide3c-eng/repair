// find.js：找東西。後台每一頁的搜尋、客人商城的搜尋，都用這一份
export const norm = (s) => String(s ?? '').toLowerCase().replace(/[\s\-－（）()／/]/g, '');

// 同一樣東西的不同叫法。找的字和被找的字都先換成同一種；原本的寫法也還是找得到，所以加在這裡只會多找到，不會少
const SAME = [
  [/三星/g, 'samsung'], [/蘋果|哀鳳|愛瘋/g, 'iphone'], [/紅米/g, 'redmi'],
  [/(^|[^a-z])ip?(?=(?:1\d|[6-9])(?!\d))/g, '$1iphone'], [/(1[1-9])pm(?![a-z])/g, '$1promax'], [/(1[1-9])p(?![a-z])/g, '$1pro'], // i14、14pm、14p
  [/(?:玻璃|鋼化|螢幕|滿版)+(?:保護)?貼|保貼|(?:玻璃|鋼化|螢幕)膜/g, '保護貼'], [/(?:手機|保護|防摔|透明)+殼|皮套|保護套/g, '殼'],
  [/快充線|傳輸線|數據線/g, '充電線'], [/快充頭|充電器|豆腐頭|旅充頭?/g, '充電頭'], [/行充/g, '行動電源'],
  [/尾插/g, '充電孔'], [/二手機|中古機?/g, '二手'], [/全新機/g, '全新'], [/色/g, ''],
];
// 寫著這個的，用後面那個字也找得到。反過來不行：找「紅米」不要跑出全部的小米
const ALSO = [[/redmi|poco/, '小米'], [/galaxy/, 'samsung'], [/ipad/, '平板'], [/午夜|石墨|曜石|太空灰/, '黑'], [/星光/, '白'], [/松嶺青/, '綠'], [/沙漠/, '金']];

// 兩個數字中間留一個記號：「iPhone 14 128GB」「13／14」擠在一起會變成 14128、1314，找 14 就找不到了
const GAP = '\u0001', clean = (s) => norm(String(s ?? '').normalize('NFKC').replace(/(\d)[\s\-()/]+(?=\d)/g, '$1' + GAP));
const whole = (t) => t.split(GAP).join(''), swap = (t) => SAME.reduce((x, [re, to]) => x.replace(re, to), t);
// 「13」不要找到 2013、130
const has = (t, w) => {
  if (!/^\d{1,2}$/.test(w)) return whole(t).includes(w);
  for (let i = t.indexOf(w); i >= 0; i = t.indexOf(w, i + 1)) if (!/\d/.test(t[i - 1] || '') && !/\d/.test(t[i + w.length] || '')) return true;
  return false;
};
const seen = new Map(); // 同一行字每打一個字就要找一次，整理過的留著
function ready(text) {
  let x = seen.get(text);
  if (!x) { const a = clean(text), b = swap(a); if (seen.size > 8000) seen.clear(); seen.set(text, (x = [a, b + ALSO.map(([re, to]) => (re.test(b) ? '|' + to : '')).join('')])); }
  return x;
}
// 每個字都要有，順序不管。黏在一起打也分得開：「藍色14」「13螢幕」「蘋果手機」「iphone14」（配件常寫「iPhone 13／14」，要分開才對得到）
const CUT = [[/([\u4e00-\u9fff])(?=[a-z\d])/gi, '$1 '], [/([a-z\d])(?=[\u4e00-\u9fff])/gi, '$1 '], [/([^\s二])手機(?![殼套膜貼架支包袋])/g, '$1 手機'], [/(1[1-9])\s*pm(?![a-z])/gi, '$1 pro max'], [/(^|[^a-z])i(?:p|phone)?(?=(?:1\d|[6-9])(?!\d))/gi, '$1iphone ']];
export function finder(kw) {
  const raw = String(kw ?? '').trim(), text = raw.replace(/[\u02c7\u02ca\u02cb\u02d9\u3105-\u312f\u31a0-\u31bf]+/g, ' ').normalize('NFKC'); // 注音打到一半的先不管
  const words = CUT.reduce((t, [re, to]) => t.replace(re, to), text).split(/[\s,、|]+/).map((w) => whole(clean(w))).filter(Boolean).map((w) => [w, swap(w)]);
  if (!words.length) return norm(raw) ? () => true : null;
  return (...texts) => { const [a, b] = ready(texts.filter(Boolean).join('|')); return words.every(([w, v]) => has(a, w) || (v && has(b, v))); };
}
