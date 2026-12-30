// label.js：標籤。先畫成一張黑白圖，再看怎麼印：直接傳給精臣標籤機、存成圖片給精臣的 App，或用瀏覽器的列印視窗
import { Chips, Modal, Row, S, TENANT, buyOf, customerOf, cx, device, digits, html, shopAt, showDate, tagUrl, tail, toast, useEffect, useState, isCare, vendorName } from './core.js?v=40';
import { keep, prefs, printOut } from './paper.js?v=40';
import { batteryText } from './phones.js?v=40';

// ═════════ 條碼 ═════════

// Code 128。數字兩個兩個一組最短，單數的最後一個另外放。回傳每一條的粗細，黑白輪流
const BARS = '212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112'.split(' ');
export function code128(text) {
  const v = [];
  if (/^\d{4,}$/.test(text)) {
    v.push(105);
    for (let i = 0; i + 1 < text.length; i += 2) v.push(+text.slice(i, i + 2));
    if (text.length % 2) v.push(100, text.charCodeAt(text.length - 1) - 32);
  } else v.push(104, ...[...text].map((c) => c.charCodeAt(0) - 32));
  v.push(v.reduce((a, x, i) => a + x * (i || 1), 0) % 103, 106);
  return v.map((x) => BARS[x]).join('');
}

// ═════════ 方塊碼 ═════════

// 標籤機一毫米 8 個點。一格要剛好是整數個點，不然有的格子寬、有的窄；而且至少 4 個點，3 個點以下熱一點就黏在一起，手機讀不出來
export const makeCode = async (text) => (await import('./lib-qr.js?v=40')).qrSvg(text, 'L');
// 最寬 max 毫米的地方放得下多大的方塊碼（含四周一格白邊）。most：一格最多幾個點
export const sideOf = (code, max, most = 9) => ((code.n + 2) * Math.max(1, Math.min(most, Math.floor((max * 8) / (code.n + 2) + 1e-6)))) / 8;
// 熱感紙印出來的黑點會往外暈，所以黑色的右邊和下面先少印一個點，暈開剛好補滿。回傳一塊一塊 [左, 上, 寬, 高]，單位是點，u：一格幾個點
export function inkOf({ n, dark }, u) {
  const on = (r, c) => r < n && c < n && dark(r, c), less = u > 2 ? 1 : 0, out = [];
  for (let r = 0; r < n; r++) for (const last of less ? [0, 1] : [0]) { // last：這一格最下面那一排，要下面那格也是黑的才印
    let from = -1;
    for (let c = 0; c <= n; c++) {
      const lit = on(r, c) && (!last || on(r + 1, c));
      if (lit && from < 0) from = c;
      if (!lit && from >= 0) { out.push([from * u, r * u + (last ? u - 1 : 0), (c - from) * u - less, last ? 1 : u - less]); from = -1; }
    }
  }
  return out;
}

// ═════════ 畫 ═════════

// 座標都用毫米，k 是一毫米幾個點。精臣 B1 是 8；存圖片、列印視窗用 24，比較細
const family = (name) => getComputedStyle(document.documentElement).getPropertyValue(name);
function pen(w, h, k) {
  const cv = document.createElement('canvas'), c = cv.getContext('2d', { willReadFrequently: true });
  cv.width = Math.round(w * k); cv.height = Math.round(h * k);
  c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height); c.fillStyle = '#000'; c.textBaseline = 'middle';
  const font = (size, num) => { c.font = `700 ${size * k}px ${family(num ? '--num' : '--text')}`; };
  const wide = (text, size, num) => { font(size, num); return c.measureText(text).width / k; };
  return { cv, c, k, wide,
    // 一行字，太長就縮小，縮到七成還放不下就切掉
    text(text, x, y, size, max, { align = 'left', num } = {}) {
      const s = Math.max(size * 0.7, Math.min(size, (size * max) / (wide(text, size, num) || 1)));
      let t = text;
      while (t.length > 1 && wide(t, s, num) > max + 0.05) t = t.slice(0, -1);
      font(s, num); c.textAlign = align; c.fillText(t, x * k, y * k);
    },
    // 切成幾行。中文哪裡都可以斷，英文和數字不從中間斷。max 也可以是「第幾行多寬」
    wrap(text, size, max, rows, num, exact) {
      const most = typeof max === 'function' ? max : () => max;
      if (rows === 1 || wide(text, size, num) * (exact ? 1 : 0.8) <= most(0)) return [text]; // 差一點點就縮小，不要斷成兩行。exact：字一樣大，不縮
      const out = [], bits = [];
      let line = '';
      for (const b of text.match(/[\x21-\x7e]+\s*|\s+|[^\x20-\x7e]/g) || []) { const last = bits.length - 1; if (last >= 0 && (/[（(「『【〈《[]$/.test(bits[last]) || /^[）)」』】〉》\]，。、：；！？]/.test(b))) bits[last] += b; else bits.push(b); } // 前括號不放在行尾，後括號和標點不放在行首
      for (const bit of bits) { if (line && wide((line + bit).trimEnd(), size, num) > most(out.length)) { out.push(line); line = ''; } line += bit; }
      if (line.trim()) out.push(line);
      return (out.length > rows ? [...out.slice(0, rows - 1), out.slice(rows - 1).join('')] : out).map((t) => t.trimEnd());
    },
    // 條碼、方塊碼每一條都是整數個點。存圖片、列印視窗的圖細三倍，縮回標籤機的點才會剛好，不會有的粗有的細
    bars(text, x, y, max, height) {
      const list = code128(text), total = [...list].reduce((a, n) => a + +n, 0), dot = k / 8, unit = Math.max(1, Math.floor((max * 8) / total));
      let at = Math.round(x * 8 + (max * 8 - total * unit) / 2);
      [...list].forEach((n, i) => { if (i % 2 === 0) c.fillRect(at * dot, Math.round(y * 8) * dot, n * unit * dot, Math.round(height * 8) * dot); at += n * unit; });
    },
    // 黑底，角圓一點
    slab(x, y, w, h, r) { c.beginPath(); c.moveTo((x + r) * k, y * k); for (const [a, b, d, e] of [[x + w, y, x + w, y + h], [x + w, y + h, x, y + h], [x, y + h, x, y], [x, y, x + w, y]]) c.arcTo(a * k, b * k, d * k, e * k, r * k); c.closePath(); c.fill(); },
    qr(code, x, y, side) {
      const n = code.n + 2, u = Math.max(1, Math.floor((side * 8) / n + 1e-6)), dot = k / 8, off = Math.round((side * 8 - u * n) / 2) + u, l = Math.round(x * 8) + off, t = Math.round(y * 8) + off;
      for (const [a, b, w, h] of inkOf(code, u)) c.fillRect((l + a) * dot, (t + b) * dot, w * dot, h * dot);
    },
  };
}

// 標題的框：外面粗線、四個角往內缺一口，裡面一條細線
function frame({ c, k }, x, y, w, h, s) {
  const box = (d, cut, line) => {
    const [l, t, r, b] = [x + d, y + d, x + w - d, y + h - d].map((v) => v * k), q = cut * k;
    c.beginPath(); c.moveTo(l + q, t); c.lineTo(r - q, t); c.arc(r, t, q, Math.PI, Math.PI / 2, true); c.lineTo(r, b - q); c.arc(r, b, q, -Math.PI / 2, Math.PI, true); c.lineTo(l + q, b); c.arc(l, b, q, 0, -Math.PI / 2, true); c.lineTo(l, t + q); c.arc(l, t, q, Math.PI / 2, 0, true); c.closePath();
    c.lineWidth = Math.max(1, line * k); c.stroke();
  };
  c.strokeStyle = '#000';
  box(0.25 * s, 1.1 * s, 0.42 * s); box(0.95 * s, 1.0 * s, 0.13 * s);
}
export const TAG = TENANT ? '嚴選二手機' : '拾機嚴選二手機';
const titleOf = (h) => { const t = S.shop.tag || TAG; return h.kind === '全新' ? t.replace('二手', '全新') : h.kind === '零件機' ? t.replace('二手機', '零件機') : t; };

// 賣的手機。照店裡原本的樣子：標題、型號、容量、版本、電池、系統、機況、IMEI 條碼
export async function phoneTag(h, W, H, k) {
  const s = Math.min(W / 40, H / 30), ox = (W - 40 * s) / 2, oy = (H - 30 * s) / 2, p = pen(W, H, k), { c } = p, X = (v) => ox + v * s, Y = (v) => oy + v * s;
  frame(p, X(1.3), Y(0.7), 37.4 * s, 7 * s, s);
  const title = titleOf(h), { GLYPH } = await import('./lib-title.js?v=40');
  if ([...title].every((ch) => GLYPH[ch])) {
    const size = Math.min(5, 32 / title.length), gap = size * 0.02, all = title.length * (size + gap) - gap;
    [...title].forEach((ch, i) => { c.save(); c.translate(X(20 - all / 2 + i * (size + gap)) * k, Y(4.2 - size / 2) * k); c.scale((size * s * k) / 500, (size * s * k) / 500); const path = new Path2D(GLYPH[ch]); c.fill(path); c.lineWidth = k > 12 ? 9 : 3; c.lineJoin = 'round'; c.stroke(path); c.restore(); });
  } else p.text(title, X(20), Y(4.25), 4.3 * s, 32 * s, { align: 'center' });
  const imei = (h.imei || '').trim(), rows = [[['型號', device(h)]], [['容量', (h.storage || '').replace(/\s*GB$/i, '')], ['版本', h.ver]], [['電池', h.kind === '全新' ? '' : batteryText(h)], ['系統', h.os]], [['機況', h.look || (h.kind === '二手' ? '' : h.kind)]]].map((r) => r.filter((x) => x[1])).filter((r) => r.length);
  const top = 9.8, end = imei ? 20.5 : 27.4, step = rows.length > 1 ? Math.min(4.4, (end - top) / (rows.length - 1)) : 0;
  rows.forEach((r, i) => r.forEach(([a, b], j) => { const x = r.length > 1 && j ? 20.5 : 2; p.text(`${a}: ${b}`, X(x), Y(top + i * step), 3 * s, (r.length > 1 ? (j ? 17.6 : 17.8) : 36.2) * s); }));
  if (imei) { p.text(imei, X(20), Y(23.6), 2.1 * s, 30 * s, { align: 'center' }); p.bars(imei, X(1.5), Y(24.9), 37 * s, 4.4 * s); }
  return p.cv;
}

// 料件。配件印品名和價錢，掛在架上；維修用的印放哪裡、適用機型，貼在盒子或抽屜，不印報價，客人看得到。掃方塊碼：賣的時候直接帶進結帳，平常打開那一項
export async function partTag(x, W, H, k) {
  const code = await makeCode(tagUrl('p', x.id)), p = pen(W, H, k), pad = W > 48 ? 2.4 : 1.6, edge = Math.min(pad, H * 0.055), room = W - 2 * pad, tall = H > W * 1.1, s = Math.min(W / 40, H / (tall ? 50 : 30), 1.6);
  const sale = x.cat === '配件', price = sale && x.price > 0 ? `$${Math.round(x.price).toLocaleString('en-US')}` : '', big = price || (sale ? '' : (x.place || '').trim()), fit = (x.fit || '').trim() && !x.name.includes((x.fit || '').trim()) ? `適用 ${x.fit.trim()}` : '', shop = sale ? shopAt(x).name : '';
  // 品名太長就縮小，縮到兩行（高的標籤三行）放得下，而且方塊碼一格還有 4 個點
  const rows = tall ? 3 : 2, unit = Math.round((tall ? 5 : 4) * Math.max(1, s)); // unit：方塊碼一格最多幾個點
  const need = Math.min((code.n + 2) / 2, sideOf(code, room * (tall ? 0.7 : 0.48)));
  let size = 3.7 * s, name, top, left, side;
  for (;; size *= 0.94) {
    name = p.wrap(x.name, size, room, 9); top = Math.min(rows, name.length) * size * 1.28 + 0.8; left = H - 2 * edge - top;
    side = sideOf(code, tall ? Math.min(room * 0.7, left * 0.6) : Math.min(room * 0.48, left), unit);
    if ((name.length <= rows && side >= need) || size < 2.1 * s) break;
  }
  name = name.slice(0, rows);
  name.forEach((t, i) => p.text(t, tall ? W / 2 : pad, edge + (i + 0.5) * size * 1.28, size, room, { align: tall ? 'center' : 'left' }));
  const at = tall ? { x: pad, max: room, y: edge + top, h: left - side - 0.8 } : { x: pad + side + 1.4, max: room - side - 1.4, y: edge + top, h: left };
  p.qr(code, tall ? (W - side) / 2 : pad, tall ? H - edge - side : edge + top + (left - side) / 2, side);
  const small = [fit, shop].filter(Boolean).slice(0, big ? 2 : 3).flatMap((t) => p.wrap(t, 2.2 * s, at.max, 2)), under = small.length * 2.2 * s * 1.32, plain = /^[\x20-\x7e]+$/.test(big), most = Math.min(9 * s, (at.h - under) * 0.8, 13), high = big ? Math.min(most, (most * at.max) / p.wide(big, most, plain)) : 0; // 價錢一定要整個放得下，不能切掉
  let y = at.y + Math.max(0, (at.h - high * 1.15 - under) / 2);
  if (big) { p.text(big, at.x + at.max / 2, y + high * 0.57, high, at.max, { num: plain, align: 'center' }); y += high * 1.15; }
  for (const t of small) { p.text(t, at.x + at.max / 2, y + 1.45 * s, 2.2 * s, at.max, { align: 'center' }); y += 2.2 * s * 1.32; }
  return p.cv;
}

// 送修的手機。左邊方塊碼掃了直接開那張單，右邊大字是末三碼。不印全名、電話、螢幕密碼，手機放在桌上別人也看得到
export async function ticketTag(t, W, H, k) {
  const code = await makeCode(tagUrl('t', t.id)), p = pen(W, H, k), tall = H > W, pad = Math.min(1.5, W * 0.04);
  const side = sideOf(code, tall ? Math.min(W - 2 * pad - 2, H * 0.5) : Math.min(W * 0.44, H - 2 * pad)), x = tall ? pad : pad + side + 1.4, room = W - x - pad, big = tail(customerOf(t).phone) || t.no.split('-')[1] || t.no;
  const s = Math.min(W / 40, H / (tall ? 60 : 30)) * (tall ? 1.35 : 1), lines = [[big, 8.6, 1, true], [device(t), 3.2, 2], [`${isCare(t) ? '出保固　' : ''}${(t.issues || []).filter((v) => v !== '其他').join('、')}`, 2.7, 2], [`${t.no}　${showDate(t.createdAt)}`, 2.5, 1]].filter((v) => v[0]);
  const free = tall ? H - side - 2 * pad - 1 : H - 2 * pad;
  let f = s, made, high;
  // 字太多就縮小，縮到放得下為止
  for (;; f *= 0.94) { made = lines.flatMap(([v, size, rows, num]) => p.wrap(v, size * f, room, rows, num).map((text, i) => ({ text, size: size * f, num, gap: i ? 1.22 : num ? 1.02 : 1.36 }))); high = made.reduce((a, v) => a + v.size * v.gap, 0); if (high <= free || f < s * 0.55) break; }
  p.qr(code, tall ? (W - side) / 2 : pad, tall ? pad : (H - side) / 2, side);
  let y = (tall ? side + pad + 1 : pad) + (free - high) / 2;
  for (const v of made) { p.text(v.text, tall ? W / 2 : x, y + (v.size * v.gap) / 2, v.size, room, { align: tall ? 'center' : 'left', num: v.num }); y += v.size * v.gap; }
  return p.cv;
}

// NG 的東西。最上面黑底「NG，退給哪一家」，不會跟好的混在一起；下面是品名、問題、哪天進的貨、我們的店名，廠商看了就能處理。
// 不印金額。掃方塊碼開那一筆。字太多就一起縮小，再不行從比較不重要的小字開始拿掉
export async function ngTag(r, W, H, k) {
  const code = await makeCode(tagUrl('n', r.id)), p = pen(W, H, k), { c } = p, tall = H > W * 1.1, s = Math.min(W / 40, H / (tall ? 52 : 30));
  const pad = W > 90 ? 4 : W > 48 ? 2 : 1.4, edge = H > 90 ? 4 : H > 45 ? 2 : 1.4, room = W - 2 * pad, head = 5.4 * s, gap = 0.7 * s, top = edge + head + gap, end = H - edge; // pad：左右留白，edge：上下留白。top 到 end：黑條下面可以用的地方
  const side = sideOf(code, tall ? Math.min(room * 0.62, (end - top) * 0.5) : Math.min(room * 0.48, (end - top) * (H < 26 ? 0.92 : 0.84)), Math.round((tall ? 5 : 4) * Math.max(1, s))), low = end - side, x = tall ? pad : pad + side + 1.3 * s, wide = W - pad - x; // 方塊碼在左下角（直的標籤在下面中間）。x、wide：它旁邊那一欄
  const vendor = vendorName(r), buy = buyOf(r), shop = shopAt(r), title = r.name + (r.qty > 1 ? ` ×${r.qty}` : '');
  const small = [[buy && `${showDate(buy.date)} 進貨${buy.no ? ` ${buy.no}` : ''}`, 1], [`${showDate(r.createdAt || Date.now())} 標 NG`, 3], [shop.name, 2], [shop.tel, 4]].filter((v) => v[0]); // 後面的數字越大越先拿掉
  // 切成幾行。行數不變，每行差不多長，最後一行才不會只剩一個字
  const cut = (text, size, max) => { let made = p.wrap(text, size, max, 99, false, true); for (let m = max - 1; made.length > 1 && m > max * 0.5; m--) { const t = p.wrap(text, size, m, 99, false, true); if (t.length > made.length) break; made = t; } return made; };
  // 排一次，放不下就回傳 null。around：品名太長，從方塊碼上面繞到旁邊去
  const lay = (f, drop, around) => {
    const out = [], big = 2.75 * f, mid = 3.1 * f, rest = small.filter((v) => v[1] <= 4 - drop), tiny = Math.max(1.8 * Math.min(f, s), Math.min(2.15 * f, ...rest.map((v) => (2.15 * f * wide) / p.wide(v[0], 2.15 * f)))) - 0.01; // 小字盡量一行寫完
    let y = top;
    const put = (text, size, h, full, lines) => {
      const open = (i) => (around ? y + (i + 1) * h <= low - 0.2 : full), most = (i) => (open(i) ? room : wide); // 這一行可不可以用整個寬度
      lines ||= p.wrap(text, size, most, 99, false, true);
      lines.forEach((t, i) => out.push({ t, size, x: open(i) ? pad : x, max: most(i), y: y + (i + 0.5) * h }));
      y += lines.length * h;
    };
    put(title, big, big * 1.26, true, around ? null : cut(title, big, room));
    y += around ? gap / 2 : gap;
    const qr = tall || around ? low : y; // 方塊碼的上緣
    if (r.reason) { put(r.reason, mid, mid * 1.26, false, around ? null : cut(r.reason, mid, wide)); y += 0.4 * f; }
    for (const v of rest) put(v[0], tiny, tiny * 1.3);
    const spare = tall ? low - 1.6 * gap - y : end - Math.max(y, qr + side);
    return spare > -0.01 ? { out, qr, spare } : null;
  };
  // 有空位字就大一點。放不下：先縮一點，再拿掉小字，再縮
  let made;
  for (const [drop, from, to] of [[0, 1.4, 0.8], [1, 1, 0.8], [2, 1, 0.68], [3, 0.8, 0.3]]) for (let f = from * s; f >= to * s && !made; f *= 0.97) made = lay(f, drop) || (tall ? null : lay(f, drop, true));
  // 最上面那一條
  p.slab(pad, edge, room, head, 0.9 * s); c.fillStyle = '#fff';
  const ng = p.wide('NG', 4.3 * s, true); p.text('NG', pad + 1.3 * s, edge + head / 2 + 0.1 * s, 4.3 * s, ng + 1, { num: true });
  p.text(vendor ? `退給 ${vendor}` : '壞的，不要用', pad + ng + 3 * s, edge + head / 2, 3.1 * s, room - ng - 4.2 * s); c.fillStyle = '#000';
  made ||= { out: [{ t: title, size: 2.4 * s, x: pad, max: room, y: top + 1.5 * s }], qr: low, spare: 0 };
  const down = made.spare * 0.3; // 有剩就往下一點，不要全擠在上面
  p.qr(code, tall ? (W - side) / 2 : pad, Math.min(low, made.qr + down), side);
  for (const v of made.out) p.text(v.t, v.x, v.y + down, v.size, v.max);
  return p.cv;
}

// ═════════ 維修單、收據印在標籤紙上 ═════════

// 本來是印在收據紙的（paper.js）。只有標籤機的店，整理成標籤大小：放得下的全放，放不下就從比較不重要的開始拿掉。
// d 跟收據用的是同一份：{ shop, title, no, blocks: [[[欄位, 內容, 要大字]]], words, sign, name, foot, code: { text, link, scan } }，scan 是印成方塊碼用的短網址
const LATER = { 客人: 1, 訂金: 1, 已收訂金: 1, 收件: 2, 取件: 2, 日期: 2, 付款: 2, 收款: 2, 取件收: 2, 顏色: 3, 版本: 3, IMEI: 3, 機況: 3, 出保固: 3, 聯絡電話: 3, 原價: 3, 留在店裡: 3, 外觀: 4, 有問題: 4, 開機: 4, 補充: 4, 正常: 5, 沒測: 5, 說明: 5 }; // 數字越大越先拿掉，沒寫的一定要有
const BARE = ['手機', '故障', '維修', '說明', '收件', '取件', '日期', '客人']; // 小張的不用寫欄位名稱，看內容就知道
const figure = (v) => /^-?\$[\d,]+$|^\d{6}$/.test(v); // 金額、查詢碼：靠右對齊
export async function slipTag(d, W, H, k) {
  const p = pen(W, H, k), { c } = p, pad = W > 48 ? 2.4 : 1.6, room = W - 2 * pad, tall = H >= 45;
  const code = d.code?.link ? await makeCode(d.code.scan || d.code.link) : null, side = code ? sideOf(code, Math.min(room * 0.48, H * 0.6), Math.max(4, Math.min(7, Math.floor(H / 15)))) : 0; // 標籤越高，方塊碼越大
  const line = (y, dash) => { if (!dash) return c.fillRect(pad * k, Math.round(y * k), room * k, Math.max(2, 0.32 * k)); for (let x = pad; x < pad + room - 0.5; x += 1.5) c.fillRect(Math.round(x * k), Math.round(y * k), Math.round(0.8 * k), Math.max(1, 0.16 * k)); };
  // 一段一段往下排。先算好每一段多高，全部放得下才畫
  const part = (h, draw) => ({ h, draw }), high = (list) => list.reduce((a, v) => a + v.h, 0), down = (list, y) => { for (const v of list) { v.draw(y); y += v.h; } };
  const say = (text, size, { max = room, x = pad, rows = 1, num, align, exact, gap = 1.36 } = {}) => { const made = p.wrap(text, size, max, rows, num, exact); return part(made.length * size * gap, (y) => made.forEach((t, i) => p.text(t, align === 'center' ? x + max / 2 : x, y + (i + 0.5) * size * gap, size, max, { num, align }))); };
  const rowsOf = (drop) => d.blocks.map((b) => b.filter((r) => r && r[1] !== '' && r[1] != null && (LATER[r[0]] || 0) <= 5 - drop)).filter((b) => b.length);
  const row = ([name, v, big], f, max = room, x = pad) => {
    const size = 2.65 * f * (big ? 1.2 : 1), left = Math.min(max * 0.62, Math.max(8.6 * f, p.wide(name, 2.4 * f) + 1.4));
    if (figure(v)) { // 「查詢碼 123456」這種短的，擠不下就兩邊一起縮，不要切掉字
      const a = 2.4 * f * (big ? 1.15 : 1), z = name.length > 5 ? 1 : Math.max(0.7, Math.min(1, max / (p.wide(name, a) + p.wide(v, size, true) + 1.2)));
      return part(size * 1.36, (y) => { p.text(v, x + max, y + size * 0.68, size * z, max * 0.66, { num: true, align: 'right' }); p.text(name, x, y + size * 0.68, a * z, max - p.wide(v, size * z, true) - 1.1); });
    }
    const text = say(v, size, { max: max - left, x: x + left, rows: 3 });
    return part(text.h, (y) => { p.text(name, x, y + size * 0.68, 2.4 * f, left - 0.8); text.draw(y); });
  };
  const signed = (f) => part(9, (y) => {
    const text = `${d.name || '客人'} 簽名`, w = p.wide(text, 2.3 * f) + 1.5;
    p.text(text, pad, y + 7, 2.3 * f, room * 0.45);
    if (!d.sign?.path) return c.fillRect((pad + w) * k, Math.round((y + 7.8) * k), (room - w) * k, Math.max(1, 0.16 * k));
    const [sx, sy, sw, sh] = d.sign.box.split(' ').map(Number), z = Math.min((room - w) / sw, 8.4 / sh) * k;
    c.save(); c.translate((pad + w) * k, (y + 0.4) * k); c.scale(z, z); c.translate(-sx, -sy); c.lineWidth = Math.max((0.28 * k) / z, 2 / z); c.lineCap = c.lineJoin = 'round'; c.stroke(new Path2D(d.sign.path)); c.restore();
  });
  const look = (f) => { // 方塊碼，和旁邊那幾行字
    const at = { x: pad + side + 2, max: room - side - 2 }, words = [say('掃碼看維修進度', 2.4 * f, { ...at, rows: 2 }), ...(d.code.text ? [say('第一次用，查詢碼', 2.2 * f, { ...at, rows: 2 }), say(d.code.text, 4 * f, { ...at, num: true, gap: 1.2 })] : [say('用電話和密碼登入', 2.2 * f, { ...at, rows: 2 })])];
    return part(Math.max(side, high(words)) + 0.6, (y) => { p.qr(code, pad, y, side); down(words, y + Math.max(0, (side - high(words)) / 2)); });
  };
  // 長的標籤：跟收據紙一樣，從上排到下。words：同意事項和簽名，放得下才放
  const full = (f, drop, words) => {
    const out = [say(d.shop.name, 3.5 * f, { rows: 2 })], rule = (dash) => out.push(part(dash ? 1.2 : 1, (y) => line(y + (dash ? 0.5 : 0.3), dash)));
    if (d.shop.tel) out.push(say(d.shop.tel, 2.5 * f, { num: true }));
    rule(); out.push(part(3.5 * f * 1.4, (y) => { p.text(d.title, pad, y + 2.45 * f, 3.5 * f, room * 0.55); p.text(d.no || '', pad + room, y + 2.45 * f, 3.3 * f, room * 0.5, { num: true, align: 'right' }); })); rule();
    rowsOf(drop).forEach((b, i) => { if (i) rule(true); for (const r of b) out.push(row(r, f)); });
    if (words) {
      if (d.words) { rule(true); for (const w of d.words.split('\n').filter((x) => x.trim())) { const t = say(w, 2.05, { x: pad + 2.1, max: room - 2.1, rows: 5, gap: 1.3, exact: true }); out.push(part(t.h, (y) => { p.text('・', pad - 0.4, y + 1.33, 2.05, 3); t.draw(y); })); } }
      if (d.sign !== undefined) out.push(signed(f));
    }
    if (code) { rule(true); out.push(look(f)); }
    for (const x of [d.foot].flat().filter(Boolean)) if (drop < 3) out.push(say(x, 2.1 * f, { rows: 2, align: 'center' }));
    return high(out) <= H - 2 * pad && (() => down(out, pad));
  };
  // 小張的標籤：上面店名和單號，左邊方塊碼，右邊型號、故障、金額、查詢碼
  const small = (f, drop) => {
    const no = d.no || d.title, noWide = Math.min(room * 0.45, p.wide(no, 2.6, true)), edge = pad * 0.7, top = edge + 4.6, body = H - top - edge - 3;
    const box = side <= body ? side : body >= 9 ? sideOf(code, body) : 0, tip = box + 2.7 <= body ? 2.7 : 0, x = pad + (box ? box + 1.8 : 0), max = pad + room - x; // 標籤太矮：方塊碼縮小，再不行就不放
    const list = rowsOf(drop).flat().map((r) => (figure(r[1]) ? row(r, f, max, x) : say(BARE.includes(r[0]) ? r[1] : `${r[0]} ${r[1]}`, (r[0] === '手機' ? 3.2 : 2.6) * f, { x, max, rows: 2 })));
    if (d.code?.text) list.push(row(['查詢碼', d.code.text, true], f, max, x));
    return high(list) <= body && (() => {
      p.text(d.shop.name, pad, edge + 1.6, 2.9, room - noWide - 1.5); p.text(no, pad + room, edge + 1.6, 2.6, noWide + 0.1, { num: !!d.no, align: 'right' }); line(edge + 3.5);
      down(list, top + (body - high(list)) / 2);
      if (box) { const y = top + (body - box - tip) / 2; p.qr(code, pad, y, box); if (tip) p.text('掃碼看進度', pad + box / 2, y + box + 1.4, 2.1, box, { align: 'center' }); }
      p.text([d.shop.tel, d.title !== no && d.title].filter(Boolean).join('　'), W / 2, H - edge - 1.3, 2.2, room, { align: 'center' });
    });
  };
  const tries = tall ? [...[0, 1, 2].map((n) => [n, true]), ...[0, 1, 2, 3, 4, 5].map((n) => [n, false])] : [0, 1, 2, 3, 4, 5].map((n) => [n]), most = tall ? Math.min(1.25, W / 46) : Math.min(1.35, W / 38, H / 28), least = tall ? 0.86 : 0.9;
  for (const [drop, words] of tries) for (let f = most; f >= least; f -= 0.03) { const go = (tall ? full : small)(f, drop, words); if (go) { go(); return p.cv; } }
  for (let f = least; f > 0.4; f -= 0.03) { const go = (tall ? full : small)(f, 5, false); if (go) { go(); return p.cv; } } // 標籤太小，字只好再縮
  p.text(d.no || d.title, W / 2, H * 0.38, H * 0.3, room, { num: !!d.no, align: 'center' }); p.text(d.shop.tel || d.shop.name, W / 2, H * 0.74, H * 0.18, room, { align: 'center' }); // 真的太小：只印單號和電話
  return p.cv;
}

// 只剩黑和白，標籤機沒有灰色
function hard(cv) {
  const c = cv.getContext('2d'), d = c.getImageData(0, 0, cv.width, cv.height), a = d.data;
  for (let i = 0; i < a.length; i += 4) { const v = a[i] + a[i + 1] + a[i + 2] < 420 ? 0 : 255; a[i] = a[i + 1] = a[i + 2] = v; a[i + 3] = 255; }
  c.putImageData(d, 0, 0);
  return cv;
}
const mm = (s) => String(s).split('×').map(Number);
// 字型要先到齊，不然第一張會用別的字
const drawn = async (draw, size, k) => { const [w, h] = mm(size); await Promise.all(['--text', '--num'].map((n) => document.fonts.load(`700 24px ${family(n)}`, '拾機 iPhone 0123').catch(() => {}))); return draw(w, h, k); };

// ═════════ 精臣標籤機 ═════════

// 用 USB 線或藍牙直接傳給標籤機，不用開精臣的 App。電腦和 Android 的 Chrome、Edge 才做得到，iPhone 不行
const USB = typeof navigator.serial?.requestPort === 'function', BLE = typeof navigator.bluetooth?.requestDevice === 'function';
const usb = USB && { usb: '精臣，插 USB 線' }, ble = BLE && { ble: '精臣，藍牙' }, phone = matchMedia('(pointer: coarse)').matches;
const WAYS = { ...(phone ? { ...ble, ...usb } : { ...usb, ...ble }), image: '存成圖片', dialog: '列印視窗' }; // 手機先用藍牙，電腦先用線
const TROUBLE = { 1: '蓋子沒有關好', 2: '沒有標籤紙了', 3: '標籤機快沒電了', 5: '在標籤機上按了取消', 7: '標籤機太熱了，放一下再印', 8: '標籤紙用完了', 9: '標籤機還在忙，等一下再印', 16: '標籤紙不對，或是沒有裝好' };
let printer = null, device0 = null, nap; // printer：連著的那一台。device0：選過的藍牙標籤機，同一頁不用再選
async function reach(way) {
  if (printer?.way === way && printer.at.isConnected()) return printer.at;
  await printer?.at.disconnect().catch(() => {});
  const lib = await import('./lib-niimbot.js?v=40');
  let at;
  if (way === 'usb') {
    at = new lib.NiimbotSerialClient();
    const port = (await navigator.serial.getPorts())[0] || (await navigator.serial.requestPort()); // 選過的那個接頭，下次就不會再問
    await at.connect({ authorizedPort: port });
  } else {
    at = new lib.NiimbotBluetoothClient();
    device0 ||= await navigator.bluetooth.requestDevice({ filters: ['B1', 'B2', 'B3', 'D1'].map((namePrefix) => ({ namePrefix })), optionalServices: ['e7810a71-73ae-499d-8c15-faa9aef0c3f2'] });
    await at.connect({ authorizedDevice: device0 });
  }
  printer = { way, at };
  return at;
}
async function sendTo(way, cv, n = 1) {
  clearTimeout(nap);
  const at = await reach(way), { ImageEncoder, PageColorType } = await import('./lib-niimbot.js?v=40');
  const task = at.protocol.newPrintTask(at.getPrintTaskType() || 'B1', { totalPages: n, density: at.getModelMetadata()?.densityDefault || 3, statusPollIntervalMs: 200, statusTimeoutMs: 8000 });
  try {
    await task.printInit();
    await task.printPage(ImageEncoder.encodeCanvas(hard(cv), PageColorType.SingleColor, 'top'), n);
    await Promise.race([task.waitForFinished(), new Promise((_, no) => setTimeout(() => no(new Error('等太久')), 25e3 + (n - 1) * 3e3))]);
  } finally {
    await at.protocol.printEnd().catch(() => {});
    nap = setTimeout(() => { printer?.at.disconnect().catch(() => {}); printer = null; }, 9e4); // 放著就斷線，不然手機的 App 會連不上
  }
}
const reason = (e, way) => (e.name === 'NotFoundError' || e.name === 'NotAllowedError'
  ? (/adapter|globally/i.test(e.message) ? '這台裝置的藍牙沒有開' : /permission/i.test(e.message) ? '瀏覽器還不能用藍牙。到手機的設定，把 Chrome 的「附近裝置」和「位置」打開' : `沒有選標籤機。清單裡找不到的話，看一下${way === 'usb' ? '線有沒有插好、' : ''}有沒有開機`)
  : TROUBLE[e.reasonId] || '連不上標籤機。確認有開機、沒有被手機 App 或精臣的電腦版連著，再試一次');

// ═════════ 三種印法 ═════════

// draw：怎麼畫，好幾張不一樣的就給一串。n：每張印幾份。存成圖片、列印視窗的份數在那邊選
async function putOut(draw, size, way, name, n = 1) {
  const list = [draw].flat(), [w, h] = mm(size), many = list.length > 1;
  if (way === 'usb' || way === 'ble') {
    for (const [i, one] of list.entries()) {
      const cv = await drawn(one, size, 8);
      // B1 最寬印 48mm，50mm 的標籤兩邊各少 1mm
      const cut = document.createElement('canvas'), wide = Math.min(cv.width, 384);
      cut.width = wide; cut.height = cv.height;
      cut.getContext('2d', { willReadFrequently: true }).drawImage(cv, w > 48 ? (wide - cv.width) / 2 : 0, 0);
      toast(many ? `正在印第 ${i + 1} 張，共 ${list.length} 張…` : '正在傳給標籤機…');
      try { await sendTo(way, cut, n); } catch (e) { if (i) e.done = i; throw e; }
    }
    return toast(many || n > 1 ? `${list.length * n} 張都印好了` : '印好了');
  }
  const made = []; // 一張一張畫，畫完就放掉，手機的記憶體才夠
  for (const [i, one] of list.entries()) {
    const cv = await drawn(one, size, 24);
    made.push(way === 'dialog' ? hard(cv).toDataURL() : new File([await new Promise((ok) => cv.toBlob(ok, 'image/png'))], `${name.replace(/[\\/:*?"<>|\s]+/g, '_')}${many ? `_${i + 1}` : ''}.png`, { type: 'image/png' }));
    cv.width = cv.height = 0;
  }
  if (way === 'dialog') return printOut(html`${made.map((src, i) => html`<div key=${i} style=${i ? 'page-break-before:always' : null}><img src=${src} alt="" style=${`display:block;width:${w}mm;height:${h}mm`} /></div>`)}`, { w, h });
  if (navigator.canShare?.({ files: made })) return navigator.share({ files: made }).then(() => null, (e) => { if (e.name === 'NotAllowedError') return made; if (e.name !== 'AbortError') throw e; }); // 按完太久，系統不讓網頁自己跳分享：把圖給他看，再按一次
  for (const file of made) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file); a.download = file.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
    if (many) await new Promise((ok) => setTimeout(ok, 250)); // 一次存好幾個檔案，太快瀏覽器會漏掉
  }
  toast(many ? `${made.length} 張圖片存好了` : '圖片存好了');
}

const usable = (way) => way in WAYS, first = () => Object.keys(WAYS)[0];
export const HOW = { usb: '第一次要選一下標籤機，之後直接印。精臣的電腦版要先關掉。', ble: '先把手機上精臣 App 的連線關掉，標籤機一次只能連一台。', image: '存到相簿，再到精臣 App 按「圖片」選這張。', dialog: '電腦要先裝好印表機，紙張大小選跟這裡一樣的。' };
// 印一張標籤。上次用多大、怎麼印，這台都記得，就直接印；第一次先問。key：大小記在哪一格（手機標籤 label，維修單和收據 slipSize）
// many：架上有幾個。有給的話每次都先問要印幾張。each：「跟庫存一樣」換個說法
export function useLabel(name, key = 'label', many, each) {
  const [ask, setAsk] = useState(null), [busy, setBusy] = useState(false), [pic, setPic] = useState(null);
  const go = async (draw, size, way, n) => {
    if (busy) return;
    setBusy(true);
    try { setPic((await putOut(draw, size, way, name, n)) || null); } catch (e) { console.error('標籤', e); toast(`${e.done ? `印了 ${e.done} 張就停了。` : ''}${way === 'usb' || way === 'ble' ? reason(e, way) : '印不出來，再試一次'}`, { bad: true }); if (way === 'ble') device0 = null; }
    setBusy(false);
  };
  return {
    busy,
    start(draw) { const p = prefs(); if (many == null && p[key] && usable(p.way)) go(draw, p[key], p.way); else setAsk(() => draw); },
    box: html`${ask && html`<${LabelDialog} of=${key} many=${many} each=${each} draw=${ask} onClose=${() => setAsk(null)} onGo=${(size, way, n) => { setAsk(null); go(ask, size, way, n); }} />`}${pic && html`<${PicBox} files=${pic} onClose=${() => setPic(null)} />`}`,
  };
}
// auto：一打開這一頁就印（剛標完 NG，按「印標籤」過來的）
export function LabelButton({ draw, name, label = '印標籤', small = true, line = true, many, each, auto }) {
  const { start, busy, box } = useLabel(`標籤 ${name}`, 'label', many, each);
  useEffect(() => { if (auto) start(draw); }, []);
  return html`<button type="button" class=${cx('btn', small && 'small', line && 'line')} disabled=${busy} onClick=${() => start(draw)}>${busy ? '印標籤中…' : label}</button>${box}`;
}
// 圖畫好了，等他按一下才能開分享
function PicBox({ files, onClose }) {
  const [list] = useState(() => files.map((f) => URL.createObjectURL(f)));
  useEffect(() => () => list.forEach((src) => URL.revokeObjectURL(src)), []);
  return html`<${Modal} title=${files.length > 1 ? `${files.length} 張圖片好了` : '圖片好了'} onClose=${onClose} end=${html`<button class="btn full" onClick=${() => navigator.share({ files }).then(onClose, () => {})}>存起來或傳出去</button>`}>${list.map((src) => html`<div class="tagview" key=${src}><img src=${src} alt="要印的樣子" /></div>`)}<p class="fine">也可以按住圖片，選「儲存到照片」。</p></${Modal}>`;
}
// 第一次印：看一下樣子，選大小和怎麼印。之後照選過的直接印
function LabelDialog({ of, draw, many, each = '跟庫存一樣', onClose, onGo }) {
  const [n, setN] = useState('1'), count = Math.min(200, Math.max(1, +n || 1)), direct = (w) => w === 'usb' || w === 'ble', pages = [draw].flat();
  const p = prefs(), slip = of !== 'label', [size, setSize] = useState(p[of] || p.label || '40×30'), [way, setWay] = useState(usable(p.way) ? p.way : first());
  useEffect(() => { if (USB || BLE) import('./lib-niimbot.js?v=40').catch(() => {}); }, []);
  return html`<${Modal} title=${slip ? '印在標籤紙上' : pages.length > 1 ? `印標籤，共 ${pages.length} 張` : '印標籤'} onClose=${onClose} end=${html`<button class="btn full" onClick=${() => { keep({ [of]: size, way }); onGo(size, way, direct(way) ? count : 1); }}>${way === 'image' ? '存成圖片' : many != null && direct(way) ? `印 ${count} 張` : '印出來'}</button>`}>
    <${Preview} draw=${pages[0]} size=${size} />${pages.length > 1 && html`<p class="fine" style="margin:-6px 0 6px">這是第 1 張。一件一張，會一次印完。</p>`}
    ${many != null && direct(way) && html`<h3 class="askh">印幾張</h3><div class="sizein"><input class="n" inputmode="numeric" aria-label="印幾張" value=${n} onInput=${(e) => setN(digits(e.target.value).slice(0, 3))} />${many > 1 && html`<button type="button" class="btn small line" onClick=${() => setN(String(Math.min(200, many)))}>${each}，${Math.min(200, many)} 張</button>`}</div>`}
    <h3 class="askh">標籤多大</h3><${Sizes} list=${slip ? SLIPS : SIZES} value=${size} onPick=${setSize} />
    <h3 class="askh">怎麼印</h3><${Chips} options=${Object.keys(WAYS)} names=${(k) => WAYS[k]} value=${way} onPick=${(k) => k && setWay(k)} />
    <p class="fine" style="padding-top:8px">${HOW[way]}${many == null ? '這台裝置會記住，之後按一下就印，要改按「列印設定」。' : direct(way) ? '' : way === 'image' ? '要印幾張，在精臣 App 裡選。' : '要印幾張，在列印視窗的「份數」選。'}</p></${Modal}>`;
}
export function Preview({ draw, size }) {
  const [src, setSrc] = useState('');
  useEffect(() => { let on = true; drawn(draw, size, 16).then((cv) => on && setSrc(cv.toDataURL())); return () => { on = false; }; }, [size]);
  return html`<div class="tagview">${src && html`<img src=${src} alt="標籤的樣子" />`}</div>`;
}
const SIZES = ['40×30', '50×30', '60×40', '50×50', '40×60'];
export const SLIPS = ['40×30', '50×30', '50×50', '40×60', '50×80']; // 維修單印在標籤上，高一點放得比較多
export function Sizes({ list = SIZES, top = [110, 150], value, onPick }) {
  const [w, setW] = useState(''), [h, setH] = useState(''), ok = +w >= 20 && +w <= top[0] && +h >= 15 && +h <= top[1];
  return html`<${Chips} options=${[...new Set([...list, ...(value ? [value] : [])])]} value=${value} onPick=${(v) => v && onPick(v)} /><div class="sizein"><input class="n" inputmode="numeric" aria-label="寬，毫米" placeholder="寬" value=${w} onInput=${(e) => setW(digits(e.target.value).slice(0, 3))} /><span>×</span><input class="n" inputmode="numeric" aria-label="高，毫米" placeholder="高" value=${h} onInput=${(e) => setH(digits(e.target.value).slice(0, 3))} /><span>mm</span><button type="button" class="btn small line" disabled=${!ok} onClick=${() => onPick(`${+w}×${+h}`)}>用這個大小</button></div>`;
}
export function LabelSettings({ t, test }) {
  const p = prefs(), way = usable(p.way) ? p.way : '';
  return html`<${Row} group label="標籤大小"><${Sizes} value=${p.label} onPick=${(label) => keep({ label })} /></${Row}>
    <${Row} group label="標籤怎麼印" hint=${HOW[way] || ''}><${Chips} options=${Object.keys(WAYS)} names=${(k) => WAYS[k]} value=${way} onPick=${(k) => k && keep({ way: k })} /></${Row}>
    ${test && html`<div class="acts" style="padding:10px 0 14px"><${LabelButton} label="試印標籤" name="試印" draw=${(w, h, k) => (t ? ticketTag(t, w, h, k) : phoneTag({ brand: 'iPhone', model: 'iPhone 13 Pro', storage: '128GB', ver: '台版', battery: 88, os: '26.2', look: '漂亮', kind: '二手', imei: '355786379444990' }, w, h, k))} /></div>`}`;
}
