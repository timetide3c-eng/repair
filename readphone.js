// readphone.js：拍手機的「設定」畫面，自動填「新增手機」。IMEI 的條碼在這台裝置上讀；其他的字傳給 Google 的 AI 讀，照片讀完不留
import { BRANDS, STORAGE, S, go, html, imeiLooksWrong, nowT, replace, useState } from './core.js?v=26';
import { Lens, codesIn, imeisIn, shrink } from './camera.js?v=26';

// Apple 的料號，例 MG8G4ZP/A。斜線前面是在哪裡賣的，開頭是不是整新機、換過的機子。
// iPhone 14 以前 TA 是台版、ZP 是港版。15 開始台灣也用 ZP，跟港版、新加坡版可能是同一組，先當台版，請人對一下（shared）
const WHERE = { TA: '台版', LL: '美版', J: '日版', CH: '陸版' }, BORN = { F: 'Apple 整新機', N: 'Apple 換過的機子' };
export function codeInfo(code, model) {
  const m = /^([MFNP])[A-Z0-9]{4}([A-Z]{1,2})\/[A-Z]$/.exec(String(code || '').toUpperCase().replace(/\s/g, ''));
  if (!m) return { ver: '', born: '', shared: false };
  const late = /iPhone\s*(1[5-9]|[2-9]\d|Air|Duo)/i.test(model || ''), old = /iPhone\s*(?:\d(?!\d)|1[0-4]|X|SE)/i.test(model || ''); // 15 以後的、14 以前的。不知道型號就不猜
  return { ver: { ...WHERE, ...(late ? { ZP: '台版', ZA: '港版' } : old ? { ZP: '港版' } : {}) }[m[2]] || '', born: BORN[m[1]] || '', shared: m[2] === 'ZP' && !old };
}

const word = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
// AI 讀到的整理成表單的樣子。沒讀到的不放，不會把已經填好的蓋成空的。imei：這台裝置從條碼讀到的，比 AI 看字準
export function tidyPhone(r = {}, imei = '') {
  const out = {}, put = (k, v) => { if (v !== '' && v != null) out[k] = v; };
  const model = word(r.model, 40), brand = /iphone|apple/i.test(`${r.brand} ${model}`) ? 'iPhone' : BRANDS.find((b) => `${r.brand} ${model}`.toLowerCase().includes(b.toLowerCase()));
  put('brand', brand); put('model', /^iphone/i.test(model) ? model.replace(/^iphone\s*/i, 'iPhone ') : model);
  const size = word(r.storage, 12).toUpperCase().replace(/\s/g, '').replace(/^(\d+)G$/, '$1GB').replace(/^(\d+)T$/, '$1TB');
  if (STORAGE.includes(size)) out.storage = size;
  put('color', word(r.color, 20)); put('os', (word(r.os, 20).match(/\d+(\.\d+)*/) || [''])[0]);
  const { ver, born, shared } = codeInfo(r.code, model);
  put('ver', ver); if (shared) out.shared = true;
  if (r.battery > 0 && r.battery <= 100) out.battery = String(Math.round(r.battery));
  if (r.cycles >= 0 && r.cycles < 1e4 && r.cycles != null) out.cycles = String(Math.round(r.cycles));
  put('serial', word(r.serial, 20).toUpperCase().replace(/[^A-Z0-9]/g, ''));
  const seen = word(r.imei, 24).replace(/\D/g, '');
  put('imei', imei || (seen.length === 15 && !imeiLooksWrong(seen) ? seen : ''));
  put('swapped', (r.parts || []).filter((x) => x?.name && !/正品|原廠|genuine/i.test(x.state || '')).map((x) => (x.state ? `${word(x.name, 12)}（${word(x.state, 12)}）` : word(x.name, 12))).join('、').slice(0, 80));
  put('born', born);
  return out;
}

// 有 IMEI 條碼的那張只在這裡讀，不傳出去
export async function readPhotos(files, ask) {
  const send = []; let imei = '', fail = '';
  for (const f of files) {
    const list = await codesIn(f, imeisIn, 3).catch(() => []);
    if (list.length) { imei ||= list[0]; continue; }
    send.push(await shrink(f, 1800, 0.85));
  }
  let r = {};
  if (send.length) try { r = await ask(send); } catch (e) {
    console.error('讀手機', e);
    fail = e.code === 'ai/off' ? '自動讀字還沒開通，先自己填。' : /429|quota|exhausted/i.test(e.message || '') ? '今天的免費次數用完了，明天會恢復，先自己填。' : '這次沒讀出來，再拍一次，或先自己填。';
  }
  return { patch: tidyPhone(r, imei), fail };
}

let kept = null;
export const takeKept = () => { const x = kept; kept = null; return x; };
// 拍一張、好幾張，或從相簿一次選好幾張。給了 onFiles 就交給它，沒給就打開「新增手機」
export function PhoneSnap({ label = '拍照新增', small, onFiles }) {
  const [on, setOn] = useState(false), [roll, setRoll] = useState([]);
  const close = () => { roll.forEach((x) => URL.revokeObjectURL(x.src)); setRoll([]); setOn(false); };
  const done = () => { const files = roll.map((x) => x.file); close(); if (onFiles) return onFiles(files); kept = files; const to = 'h/new?p=' + nowT(); if (S.route.tab === 'h' && S.route.id === 'new') replace(to); else go(to); };
  return html`<button type="button" class=${small ? 'btn small line' : 'btn snapbtn'} onClick=${() => setOn(true)}><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M3 7.5h4l1.5-2.5h7L17 7.5h4V19H3z"/><circle cx="12" cy="13" r="3.5"/></svg>${label}</button>${on && html`<${Lens} title="拍手機的設定畫面" hint="關於本機、電池健康度、零件與維修記錄、撥 *#06#，有幾張拍幾張" roll=${roll.map((x) => x.src)} ok=${(n) => `讀這 ${n} 張`} onFile=${(file) => setRoll((r) => (r.length >= 6 ? r : [...r, { file, src: URL.createObjectURL(file) }]))} onDrop=${(i) => setRoll((r) => r.filter((x, n) => { if (n === i) URL.revokeObjectURL(x.src); return n !== i; }))} onDone=${done} onClose=${close} />`}`;
}
