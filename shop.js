// shop.js：店家資訊（電話、LINE、IG、地址、營業時間、分店），老闆在後台「設定」填了才會出現。首頁、填單頁、我的紀錄共用
// 租用的店：頁面上的店名和 LOGO 也在這裡換成他們的
import { BASE, FIREBASE, TENANT, keyOf } from './config.js?v=38';

// iOS 15.3 以前沒有 <dialog>：當成固定在畫面上的一塊
if (!document.createElement('dialog').showModal) Object.assign(Object.getPrototypeOf(document.createElement('dialog')), { showModal() { this.open = true; this.setAttribute('open', ''); this.style.cssText += ';display:block;position:fixed;z-index:90;left:0;right:0;bottom:0;top:auto;overflow:auto;max-height:92vh;box-shadow:0 0 0 100vh rgba(8,22,29,.66)'; }, close() { this.open = false; this.remove(); } });
const kept = keyOf('shiji-shop-ui'), BRAND = keyOf('shiji-brand');
function look(ui) {
  const d = document.documentElement, u = ['board', 'meter'].includes(ui) ? ui : 'slip';
  if (!/[?&]ui=/.test(location.search)) d.setAttribute('data-ui', u);
  d.removeAttribute('data-wait');
  try { localStorage.setItem(kept, u); } catch {}
}
// 資料庫給的格式 → 一般的物件
const plain = (v) => ('mapValue' in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, plain(x)])) : 'arrayValue' in v ? (v.arrayValue.values || []).map(plain) : 'timestampValue' in v ? Date.parse(v.timestampValue) : v.stringValue ?? v.booleanValue ?? '');
export const DEMO_STORES = [{ id: '', name: '板橋店' }, { id: 'b', name: '中和店', code: 'B', tel: '02-2222-0000', addr: '新北市中和區示範路 8 號', hours: '每天 12:00 到 21:00' }];
export const DEMO_NAME = '示範通訊行';

// ── 租用的店：店名、LOGO ──
export const okLogo = (s) => (/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(s || '') ? s : '');
// 沒有 LOGO 就用店名的第一個字
export const firstOf = (name) => [...(name || '').trim()][0] || '店';
export const lastBrand = () => { try { return JSON.parse(localStorage.getItem(BRAND)) || {}; } catch { return {}; } };
export function keepBrand({ name = '', logo = '' }) { try { localStorage.setItem(BRAND, JSON.stringify({ name, logo: okLogo(logo) })); } catch {} }
// 分頁上的小圖示
export function tabIcon({ name = '', logo = '' }) {
  const l = document.querySelector('link[rel=icon]');
  if (!TENANT || !name || !l) return;
  l.type = '';
  l.href = okLogo(logo) || 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#15242D"/><text x="32" y="47" font-size="42" font-weight="700" text-anchor="middle" fill="#fff" font-family="sans-serif">${firstOf(name).replace(/[<>&]/g, '')}</text></svg>`);
}
// 頁面上寫了 data-shop 的地方換成這家店的
export function dress({ name = '', logo = '' } = {}) {
  if (!TENANT || !name) return;
  for (const e of document.querySelectorAll('[data-shop=name]')) e.textContent = name;
  for (const e of document.querySelectorAll('[data-shop=logo]')) {
    const pic = okLogo(logo), x = document.createElement(pic ? 'img' : 'span');
    x.className = pic ? 'plate' : 'plate one';
    if (pic) { x.src = pic; x.alt = name; } else x.textContent = firstOf(name);
    x.dataset.shop = 'logo';
    e.replaceWith(x);
  }
  const d = document.documentElement;
  document.title = [d.dataset.title, name].filter(Boolean).join('｜');
  d.setAttribute('data-rent', 'ok');
  tabIcon({ name, logo });
}
// 沒有這家店，或是整個鎖住了
export function gone(name) {
  const p = document.createElement('p');
  p.className = 'nobody';
  p.textContent = name ? `${name}的線上系統停用了，請直接跟店家聯絡。` : '找不到這家店。檢查一下網址有沒有少字，或直接問店家。';
  document.body.replaceChildren(p);
  document.documentElement.removeAttribute('data-wait');
}

// 租約停在哪：到期 7 天後只能看（closed），60 天後整個鎖住（shut）。跟 firestore-rent.rules 一樣
const stopped = (r, days, key) => !!r && (r[key] === true || Date.now() > r.until + days * 864e5);
// 店家資訊的原樣。gone：沒有這家店。shut：整個鎖住了。bad：這次沒讀到（額度用完、伺服器忙），不代表商城關了
export async function getShop() {
  const s = {}, r = await fetch(`https://firestore.googleapis.com/v1/${['projects', FIREBASE.projectId, 'databases/(default)/documents', ...BASE, 'config/shop'].join('/')}?key=${FIREBASE.apiKey}`);
  if (r.ok) for (const [k, v] of Object.entries((await r.json()).fields || {})) s[k] = plain(v);
  else if (TENANT && (r.status === 403 || r.status === 404)) return { gone: true };
  else if (r.status !== 404) s.bad = true;
  if (TENANT && s.name) keepBrand(s);
  s.shut = stopped(s.rent, 60, 'shut');
  return s;
}
// 給客人的頁面用的。stores 只有還在營業的分店，只有一家店的話是空的。closed：租約到期，不能填單
export async function shopInfo(box, demo) {
  let s = {};
  if (demo) s = { mall: true, ...(TENANT ? { name: DEMO_NAME } : { ig: 'timetide_3c' }), ...(/[?&]stores/.test(location.search) && { stores: DEMO_STORES }) };
  else {
    s = await getShop();
    if (s.gone) return { ...s, stores: [] };
    if (s.bad) return { ...s, closed: false, stores: [] }; // 沒讀到：介面、電話都照原本的
    look(s.ui);
  }
  s.closed = s.shut || stopped(s.rent, 7, 'off');
  s.stores = (s.stores || []).filter((x) => !x.off);
  if (s.stores.length < 2) s.stores = [];
  if (!box) return s;
  const lines = [], where = (addr) => link('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(addr), addr), call = (tel) => link('tel:' + tel.replace(/[^\d+]/g, ''), tel);
  const link = (href, text) => { const a = document.createElement('a'); a.href = href; a.textContent = text; if (href.startsWith('http')) { a.target = '_blank'; a.rel = 'noopener'; } return a; };
  // 有分店的時候一家一段，總店用上面「店家資訊」的
  for (const x of s.stores) { const own = x.id ? x : s; lines.push([Object.assign(document.createElement('b'), { textContent: x.name })]); if (own.tel) lines.push(['電話 ', call(own.tel)]); if (own.addr) lines.push([where(own.addr)]); if (own.hours || s.hours) lines.push([own.hours || s.hours]); }
  if (s.tel && !s.stores.length) lines.push(['電話 ', call(s.tel)]);
  if (s.line) lines.push(['LINE ', link('https://line.me/R/ti/p/' + (s.line.trim()[0] === '@' ? '' : '~') + encodeURIComponent(s.line.trim()), s.line)]);
  if (s.ig) lines.push(['IG ', link('https://www.instagram.com/' + encodeURIComponent(s.ig.replace(/^.*instagram\.com\//i, '').replace(/^@/, '').split(/[/?#]/)[0]), s.ig)]);
  if (s.addr && !s.stores.length) lines.push([where(s.addr)]);
  if (s.hours && !s.stores.length) lines.push([s.hours]);
  const next = document.createElement('div');
  next.append(...lines.map((parts) => { const p = document.createElement('p'); p.append(...parts); return p; }));
  if (next.innerHTML !== box.innerHTML) { box.textContent = ''; box.append(...next.childNodes); } // 沒變就不要動，客人可能正要點電話
  box.hidden = !lines.length;
  return s;
}
// 換店名和 LOGO：先用上次看過的，店家資訊到了再換一次
export function dressed(box, demo) {
  if (TENANT && !demo) dress(lastBrand());
  return shopInfo(box, demo).then((s) => { if (s.gone || s.shut) gone(s.name); else dress(s); return s; });
}
