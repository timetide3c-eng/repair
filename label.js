// label.js：標籤。先畫成一張黑白圖，再看怎麼印：直接傳給精臣標籤機、存成圖片給精臣的 App，或用瀏覽器的列印視窗
import { Chips, Modal, Row, S, TENANT, customerOf, cx, device, digits, html, showDate, siteUrl, tail, toast, useEffect, useState } from './core.js?v=17';
import { keep, prefs, printOut } from './paper.js?v=17';
import { batteryText } from './phones.js?v=17';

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
    // 切成幾行。中文哪裡都可以斷，英文和數字不從中間斷
    wrap(text, size, max, rows, num) {
      if (rows === 1 || wide(text, size, num) * 0.8 <= max) return [text]; // 差一點點就縮小，不要斷成兩行
      const out = [];
      let line = '';
      for (const bit of text.match(/[\x21-\x7e]+\s*|\s+|[^\x20-\x7e]/g) || []) { if (line && wide((line + bit).trimEnd(), size, num) > max) { out.push(line.trimEnd()); line = ''; } line += bit; }
      if (line.trim()) out.push(line.trimEnd());
      return out.length > rows ? [...out.slice(0, rows - 1), out.slice(rows - 1).join('')] : out;
    },
    bars(text, x, y, max, height) {
      const list = code128(text), total = [...list].reduce((a, n) => a + +n, 0), unit = Math.max(1, Math.floor((max * k) / total));
      let at = Math.round(x * k + (max * k - total * unit) / 2);
      [...list].forEach((n, i) => { if (i % 2 === 0) c.fillRect(at, Math.round(y * k), n * unit, Math.round(height * k)); at += n * unit; });
    },
    qr(code, x, y, side) {
      const unit = Math.max(1, Math.floor((side * k) / (code.size - 6))), off = Math.round((side * k - unit * (code.size - 6)) / 2);
      c.save(); c.translate(Math.round(x * k) + off - 3 * unit, Math.round(y * k) + off - 3 * unit); c.scale(unit, unit); c.fill(new Path2D(code.path)); c.restore();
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
  const title = titleOf(h), { GLYPH } = await import('./lib-title.js?v=17');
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

// 送修的手機。左邊方塊碼掃了直接開那張單，右邊大字是末三碼。不印全名、電話、螢幕密碼，手機放在桌上別人也看得到
export async function ticketTag(t, W, H, k) {
  const { qrSvg } = await import('./lib-qr.js?v=17'), code = qrSvg(`${siteUrl('admin.html')}#/t/${t.id}`), p = pen(W, H, k), tall = H > W, pad = Math.min(1.5, W * 0.04);
  const side = tall ? Math.min(W - 2 * pad - 2, H * 0.5) : Math.min(W * 0.42, H - 2 * pad), x = tall ? pad : pad + side + 1.4, room = W - x - pad, big = tail(customerOf(t).phone) || t.no.split('-')[1] || t.no;
  const s = Math.min(W / 40, H / (tall ? 60 : 30)) * (tall ? 1.35 : 1), lines = [[big, 8.6, 1, true], [device(t), 3.2, 2], [(t.issues || []).filter((v) => v !== '其他').join('、'), 2.7, 2], [`${t.no}　${showDate(t.createdAt)}`, 2.5, 1]].filter((v) => v[0]);
  const free = tall ? H - side - 2 * pad - 1 : H - 2 * pad;
  let f = s, made, high;
  // 字太多就縮小，縮到放得下為止
  for (;; f *= 0.94) { made = lines.flatMap(([v, size, rows, num]) => p.wrap(v, size * f, room, rows, num).map((text, i) => ({ text, size: size * f, num, gap: i ? 1.22 : num ? 1.02 : 1.36 }))); high = made.reduce((a, v) => a + v.size * v.gap, 0); if (high <= free || f < s * 0.55) break; }
  p.qr(code, tall ? (W - side) / 2 : pad, tall ? pad : (H - side) / 2, side);
  let y = (tall ? side + pad + 1 : pad) + (free - high) / 2;
  for (const v of made) { p.text(v.text, tall ? W / 2 : x, y + (v.size * v.gap) / 2, v.size, room, { align: tall ? 'center' : 'left', num: v.num }); y += v.size * v.gap; }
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
  const lib = await import('./lib-niimbot.js?v=17');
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
async function sendTo(way, cv) {
  clearTimeout(nap);
  const at = await reach(way), { ImageEncoder, PageColorType } = await import('./lib-niimbot.js?v=17');
  const task = at.protocol.newPrintTask(at.getPrintTaskType() || 'B1', { totalPages: 1, density: at.getModelMetadata()?.densityDefault || 3, statusPollIntervalMs: 200, statusTimeoutMs: 8000 });
  try {
    await task.printInit();
    await task.printPage(ImageEncoder.encodeCanvas(hard(cv), PageColorType.SingleColor, 'top'), 1);
    await Promise.race([task.waitForFinished(), new Promise((_, no) => setTimeout(() => no(new Error('等太久')), 25e3))]);
  } finally {
    await at.protocol.printEnd().catch(() => {});
    nap = setTimeout(() => { printer?.at.disconnect().catch(() => {}); printer = null; }, 9e4); // 放著就斷線，不然手機的 App 會連不上
  }
}
const reason = (e, way) => (e.name === 'NotFoundError' || e.name === 'NotAllowedError'
  ? (/adapter|globally/i.test(e.message) ? '這台裝置的藍牙沒有開' : /permission/i.test(e.message) ? '瀏覽器還不能用藍牙。到手機的設定，把 Chrome 的「附近裝置」和「位置」打開' : `沒有選標籤機。清單裡找不到的話，看一下${way === 'usb' ? '線有沒有插好、' : ''}有沒有開機`)
  : TROUBLE[e.reasonId] || '連不上標籤機。確認有開機、沒有被手機 App 或精臣的電腦版連著，再試一次');

// ═════════ 三種印法 ═════════

async function putOut(draw, size, way, name) {
  if (way === 'usb' || way === 'ble') {
    const [w] = mm(size), cv = await drawn(draw, size, 8);
    // B1 最寬印 48mm，50mm 的標籤兩邊各少 1mm
    const cut = document.createElement('canvas'), wide = Math.min(cv.width, 384);
    cut.width = wide; cut.height = cv.height;
    cut.getContext('2d', { willReadFrequently: true }).drawImage(cv, w > 48 ? (wide - cv.width) / 2 : 0, 0);
    toast('正在傳給標籤機…');
    await sendTo(way, cut);
    return toast('印好了');
  }
  const cv = await drawn(draw, size, 24);
  if (way === 'dialog') { const [w, h] = mm(size); return printOut(html`<img src=${hard(cv).toDataURL()} alt="" style=${`display:block;width:${w}mm;height:${h}mm`} />`, { w, h }); }
  const file = new File([await new Promise((ok) => cv.toBlob(ok, 'image/png'))], `標籤_${name.replace(/[\\/:*?"<>|\s]+/g, '_')}.png`, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) return navigator.share({ files: [file] }).catch((e) => { if (e.name !== 'AbortError') throw e; });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
  toast('圖片存好了');
}

const usable = (way) => way in WAYS, first = () => Object.keys(WAYS)[0];
export const HOW = { usb: '第一次要選一下標籤機，之後直接印。精臣的電腦版要先關掉。', ble: '先把手機上精臣 App 的連線關掉，標籤機一次只能連一台。', image: '存到相簿，再到精臣 App 按「圖片」選這張。', dialog: '電腦要先裝好印表機，紙張大小選跟這裡一樣的。' };
export function LabelButton({ draw, name, label = '印標籤', small = true, line = true }) {
  const [ask, setAsk] = useState(false), [busy, setBusy] = useState(false);
  const go = async (size, way) => {
    if (busy) return;
    setBusy(true);
    try { await putOut(draw, size, way, name); } catch (e) { console.error('標籤', e); toast(way === 'usb' || way === 'ble' ? reason(e, way) : '印不出來，再試一次', { bad: true }); if (way === 'ble') device0 = null; }
    setBusy(false);
  };
  return html`<button type="button" class=${cx('btn', small && 'small', line && 'line')} disabled=${busy} onClick=${() => { const p = prefs(); if (p.label && usable(p.way)) go(p.label, p.way); else setAsk(true); }}>${busy ? '印標籤中…' : label}</button>
    ${ask && html`<${LabelDialog} draw=${draw} onClose=${() => setAsk(false)} onGo=${(size, way) => { setAsk(false); go(size, way); }} />`}`;
}
// 第一次印：看一下樣子，選大小和怎麼印。之後照選過的直接印
function LabelDialog({ draw, onClose, onGo }) {
  const p = prefs(), [size, setSize] = useState(p.label || '40×30'), [way, setWay] = useState(usable(p.way) ? p.way : first());
  useEffect(() => { if (USB || BLE) import('./lib-niimbot.js?v=17').catch(() => {}); }, []);
  return html`<${Modal} title="印標籤" onClose=${onClose} end=${html`<button class="btn full" onClick=${() => { keep({ label: size, way }); onGo(size, way); }}>${way === 'image' ? '存成圖片' : '印出來'}</button>`}>
    <${Preview} draw=${draw} size=${size} />
    <h3 class="askh">標籤多大</h3><${Sizes} value=${size} onPick=${setSize} />
    <h3 class="askh">怎麼印</h3><${Chips} options=${Object.keys(WAYS)} names=${(k) => WAYS[k]} value=${way} onPick=${(k) => k && setWay(k)} />
    <p class="fine" style="padding-top:8px">${HOW[way]}這台裝置會記住，之後按一下就印，要改到「設定」的「列印」。</p></${Modal}>`;
}
export function Preview({ draw, size }) {
  const [src, setSrc] = useState('');
  useEffect(() => { let on = true; drawn(draw, size, 16).then((cv) => on && setSrc(cv.toDataURL())); return () => { on = false; }; }, [size]);
  return html`<div class="tagview">${src && html`<img src=${src} alt="標籤的樣子" />`}</div>`;
}
const SIZES = ['40×30', '50×30', '60×40', '50×50', '40×60'];
export function Sizes({ value, onPick }) {
  const [w, setW] = useState(''), [h, setH] = useState(''), ok = +w >= 20 && +w <= 110 && +h >= 15 && +h <= 150;
  return html`<${Chips} options=${[...new Set([...SIZES, ...(value ? [value] : [])])]} value=${value} onPick=${(v) => v && onPick(v)} /><div class="sizein"><input class="n" inputmode="numeric" aria-label="寬，毫米" placeholder="寬" value=${w} onInput=${(e) => setW(digits(e.target.value).slice(0, 3))} /><span>×</span><input class="n" inputmode="numeric" aria-label="高，毫米" placeholder="高" value=${h} onInput=${(e) => setH(digits(e.target.value).slice(0, 3))} /><span>mm</span><button type="button" class="btn small line" disabled=${!ok} onClick=${() => onPick(`${+w}×${+h}`)}>用這個大小</button></div>`;
}
export function LabelSettings({ t }) {
  const p = prefs(), way = usable(p.way) ? p.way : '';
  return html`<${Row} group label="標籤大小"><${Sizes} value=${p.label} onPick=${(label) => keep({ label })} /></${Row}>
    <${Row} group label="標籤怎麼印" hint=${HOW[way] || ''}><${Chips} options=${Object.keys(WAYS)} names=${(k) => WAYS[k]} value=${way} onPick=${(k) => k && keep({ way: k })} /></${Row}>
    <div class="acts" style="padding:10px 0 14px"><${LabelButton} label="試印標籤" name="試印" draw=${(w, h, k) => (t ? ticketTag(t, w, h, k) : phoneTag({ brand: 'iPhone', model: 'iPhone 13 Pro', storage: '128GB', ver: '台版', battery: 88, os: '26.2', look: '漂亮', kind: '二手', imei: '355786379444990' }, w, h, k))} /></div>`;
}
