// shop.js：店家資訊（電話、LINE、IG、地址、營業時間），老闆在後台「設定」填了才會出現。首頁和填單頁共用
import { FIREBASE } from './config.js?v=11';

function look(ui) {
  const d = document.documentElement, u = ['board', 'meter'].includes(ui) ? ui : 'slip';
  if (!/[?&]ui=/.test(location.search)) d.setAttribute('data-ui', u);
  d.removeAttribute('data-wait');
  try { localStorage.setItem('shiji-shop-ui', u); } catch {}
}
export async function shopInfo(box, demo) {
  let s = {};
  if (demo) s = { ig: 'timetide_3c' };
  else {
    const r = await fetch(`https://firestore.googleapis.com/v1/projects/${FIREBASE.projectId}/databases/(default)/documents/config/shop?key=${FIREBASE.apiKey}`);
    if (r.ok) for (const [k, v] of Object.entries((await r.json()).fields || {})) s[k] = v.stringValue || '';
    look(s.ui);
  }
  if (!box) return;
  const lines = [];
  const link = (href, text) => { const a = document.createElement('a'); a.href = href; a.textContent = text; if (href.startsWith('http')) { a.target = '_blank'; a.rel = 'noopener'; } return a; };
  if (s.tel) lines.push(['電話 ', link('tel:' + s.tel.replace(/[^\d+]/g, ''), s.tel)]);
  if (s.line) lines.push(['LINE ', link('https://line.me/R/ti/p/~' + encodeURIComponent(s.line), s.line)]);
  if (s.ig) lines.push(['IG ', link('https://www.instagram.com/' + encodeURIComponent(s.ig.replace(/^@/, '')), s.ig)]);
  if (s.addr) lines.push([link('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(s.addr), s.addr)]);
  if (s.hours) lines.push([s.hours]);
  box.textContent = '';
  box.append(...lines.map((parts) => { const p = document.createElement('p'); p.append(...parts); return p; }));
  box.hidden = !lines.length;
}
