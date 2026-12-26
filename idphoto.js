// idphoto.js：證件照片。在拍的那台裝置上就縮小、蓋好浮水印，送出去的只有蓋過的那張。客人填的同意書和後台共用
export const SIDES = [['a', '正面'], ['b', '反面']];
const LONG = 1200, MOST = 380000; // 長邊幾個點；存成文字最多多長（資料庫規則超過 40 萬字就不收）
const FACE = 'system-ui, -apple-system, "PingFang TC", "Noto Sans TC", "Noto Sans CJK TC", "Microsoft JhengHei", sans-serif';

export const markOf = (shop, t = new Date()) => [`僅供${shop}回收手機使用`, `${t.getFullYear()}/${t.getMonth() + 1}/${t.getDate()}　其他用途無效`];

// 斜的蓋滿整張，剪掉哪一塊都還有。蓋兩次：第一次在淺色的地方看得到、不會蓋掉下面的黑字，第二次讓深色的地方也看得到
export function mark(c, w, h, lines) {
  const size = Math.max(16, Math.round(Math.max(w, h) / 34)), far = Math.hypot(w, h);
  c.save();
  c.translate(w / 2, h / 2); c.rotate(-Math.PI / 7);
  c.font = `700 ${size}px ${FACE}`; c.textBaseline = 'middle';
  for (const [mix, color] of [['multiply', 'rgb(208,112,108)'], ['screen', 'rgb(74,40,38)']]) {
    c.globalCompositeOperation = mix; c.fillStyle = color;
    for (let y = -far / 2, i = 0; y < far / 2; y += size * 2.6, i++) {
      const text = lines[i % lines.length], step = c.measureText(text).width + size * 2.2;
      for (let x = -far / 2 - (i % 4) * step * 0.27; x < far / 2; x += step) c.fillText(text, x, y);
    }
  }
  c.restore();
}

export async function idPhoto(file, lines) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, LONG / Math.max(img.naturalWidth, img.naturalHeight)), w = Math.round(img.naturalWidth * k), h = Math.round(img.naturalHeight * k);
    const cv = document.createElement('canvas'), c = cv.getContext('2d');
    cv.width = w; cv.height = h;
    c.fillStyle = '#fff'; c.fillRect(0, 0, w, h);
    c.drawImage(img, 0, 0, w, h);
    mark(c, w, h, lines);
    let out = '';
    for (const q of [0.6, 0.5, 0.38, 0.26]) { out = cv.toDataURL('image/jpeg', q); if (out.length < MOST) break; }
    if (out.length >= MOST || !out.startsWith('data:image/jpeg')) throw new Error('too big');
    return out;
  } finally { URL.revokeObjectURL(url); }
}
// 從資料庫拿回來的，確定是照片才放到畫面上
export const okPic = (s) => (/^data:image\/jpeg;base64,/.test(s || '') ? s : '');
