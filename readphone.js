// readphone.js：自動填「新增手機」。拍手機的「設定」畫面，或是手機接電腦、把愛思助手的資料貼過來。
// IMEI 的條碼、愛思助手的文字在這台裝置上讀；照片和截圖的字傳給 Google 的 AI 讀，讀完不留
import { BRANDS, STORAGE, S, go, cx, html, imeiLooksWrong, nowT, replace, toast, useEffect, useRef, useState } from './core.js?v=40';
import { Lens, codesIn, imeisIn, shrink } from './camera.js?v=40';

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
// 愛思助手寫的是簡體字和大陸的顏色名稱，換成 Apple 台灣的叫法（上架到商城，客人看得到）
const HANT = { 蓝: '藍', 绿: '綠', 黄: '黃', 红: '紅', 银: '銀', 钛: '鈦', 属: '屬', 远: '遠', 苍: '蒼', 岭: '嶺', 云: '雲', 浅: '淺', 雾: '霧' };
const TW = { 遠峰藍: '天峰藍', 蒼嶺綠: '松嶺青', 海藍: '太平洋藍', 暗夜綠: '夜幕綠', 暗紫: '深紫', 深空黑: '太空黑', 深空灰: '太空灰', 群青: '湛海藍', 深青: '湖水綠', 星宇橙: '宇宙橙', 深藍: '藏藍', 青霧藍: '霧藍', 粉: '粉紅', 亮黑: '曜石黑', 勃艮第紅: '勃根地紅' };
const colorOf = (v, apple) => { const t = word(v, 20).replace(/./g, (c) => HANT[c] || c), name = apple && TW[t.replace(/色$/, '')]; return name ? name + '色' : t; };
// AI 讀到的整理成表單的樣子。沒讀到的不放，不會把已經填好的蓋成空的。imei：這台裝置從條碼讀到的，比 AI 看字準
export function tidyPhone(r = {}, imei = '') {
  const out = {}, put = (k, v) => { if (v !== '' && v != null) out[k] = v; };
  const model = word(r.model, 40), brand = /iphone|apple/i.test(`${r.brand} ${model}`) ? 'iPhone' : BRANDS.find((b) => `${r.brand} ${model}`.toLowerCase().includes(b.toLowerCase()));
  put('brand', brand); put('model', /^iphone/i.test(model) ? model.replace(/^iphone\s*/i, 'iPhone ') : model);
  const size = word(r.storage, 12).toUpperCase().replace(/\s/g, '').replace(/^(\d+)G$/, '$1GB').replace(/^(\d+)T$/, '$1TB');
  if (STORAGE.includes(size)) out.storage = size;
  put('color', colorOf(r.color, brand === 'iPhone')); put('os', (word(r.os, 20).match(/\d+(\.\d+)*/) || [''])[0]);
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

// ═════════ 愛思助手 ═════════
// 「設備詳情」有兩種拿法：截圖貼過來（容量、顏色、電池都有，交給 AI 讀），或是「在記事本中打開」的文字（IMEI、序號一個字都不會錯，但是沒有容量、顏色、電池）
const IDS = { '8,1': '6s', '8,2': '6s Plus', '8,4': 'SE', '9,1': '7', '9,3': '7', '9,2': '7 Plus', '9,4': '7 Plus', '10,1': '8', '10,4': '8', '10,2': '8 Plus', '10,5': '8 Plus', '10,3': 'X', '10,6': 'X', '11,2': 'XS', '11,4': 'XS Max', '11,6': 'XS Max', '11,8': 'XR',
  '12,1': '11', '12,3': '11 Pro', '12,5': '11 Pro Max', '12,8': 'SE 2', '13,1': '12 mini', '13,2': '12', '13,3': '12 Pro', '13,4': '12 Pro Max', '14,4': '13 mini', '14,5': '13', '14,2': '13 Pro', '14,3': '13 Pro Max', '14,6': 'SE 3', '14,7': '14', '14,8': '14 Plus', '15,2': '14 Pro', '15,3': '14 Pro Max',
  '15,4': '15', '15,5': '15 Plus', '16,1': '15 Pro', '16,2': '15 Pro Max', '17,3': '16', '17,4': '16 Plus', '17,1': '16 Pro', '17,2': '16 Pro Max', '17,5': '16e', '18,3': '17', '18,1': '17 Pro', '18,2': '17 Pro Max', '18,4': 'Air', '18,5': '17e', '19,2': '18 Pro', '19,3': '18 Pro Max', '19,7': '18 Pro Max', '19,4': 'Duo' };
export function phoneFromText(text) {
  const v = {};
  for (const line of String(text || '').split(/\r?\n/)) { const m = /^\s*([A-Za-z]\w*)(?:\s*[:：]\s*|\s+)(\S.*?)\s*$/.exec(line); if (m) v[m[1]] ??= m[2]; }
  const id = /^iPhone(\d+,\d+)$/.exec(v.ProductType || '')?.[1];
  return id ? { brand: 'iPhone', model: IDS[id] ? `iPhone ${IDS[id]}` : '', code: `${v.ModelNumber || ''}${v.RegionInfo || ''}`, os: v.ProductVersion, imei: v.InternationalMobileEquipmentIdentity, serial: v.SerialNumber, id: v.ProductType } : null;
}
const fromText = (info) => ({ patch: tidyPhone(info), fail: info.model ? '' : `型號代碼 ${info.id} 還沒有對照，型號自己填。`, more: '文字裡沒有容量、顏色、電池。再貼一次「截圖到剪貼板」的圖，就會補上。' });
// 拿到的東西讀成表單的樣子。x：{ files } 照片、截圖，或 { info } 愛思助手的文字
export const readAny = (x, ask) => (x.info ? Promise.resolve(fromText(x.info)) : readPhotos(x.files, ask));

// 按 Ctrl+V：貼的是圖片，或是愛思助手的文字，才接手；其他的照平常貼進格子裡。onGet 有用到就回傳 true
export function usePaste(onGet) {
  const run = useRef(); run.current = onGet;
  useEffect(() => {
    const on = (e) => {
      if (document.querySelector('dialog[open]')) return;
      const files = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith('image/')), info = files.length ? null : phoneFromText(e.clipboardData?.getData('text/plain'));
      if ((files.length || info) && run.current(files.length ? { files: files.slice(0, 6) } : { info })) e.preventDefault();
    };
    document.addEventListener('paste', on);
    return () => document.removeEventListener('paste', on);
  }, []);
}
// 愛思助手只有電腦有，手機和平板不放這顆
export const ON_PC = matchMedia('(hover: hover) and (pointer: fine)').matches;
export function PhonePaste({ small, onGet = openWith }) {
  const run = async () => {
    try {
      const items = await navigator.clipboard.read();
      for (const it of items) { const type = it.types.find((t) => t.startsWith('image/')); if (type) return onGet({ files: [new File([await it.getType(type)], 'i4', { type })] }); }
      for (const it of items) { const info = it.types.includes('text/plain') && phoneFromText(await (await it.getType('text/plain')).text()); if (info) return onGet({ info }); }
      toast('剪貼簿裡沒有手機資料。先在愛思助手的「設備詳情」按「截圖到剪貼板」，再回來按一次。', { bad: true });
    } catch (e) { console.warn('剪貼簿', e); toast('瀏覽器沒讓我們看剪貼簿，直接按 Ctrl+V 也可以。', { bad: true }); }
  };
  return ON_PC && html`<button type="button" class=${cx('btn line', small && 'small')} onClick=${run}>貼上愛思資料</button>`;
}

let kept = null;
// 從清單拿到照片或愛思助手的資料：先留著，打開「新增手機」再讀
export function openWith(x) { kept = x; const to = 'h/new?p=' + nowT(); if (S.route.tab === 'h' && S.route.id === 'new') replace(to); else go(to); }
export const takeKept = () => { const x = kept; kept = null; return x; };
// 拍一張、好幾張，或從相簿一次選好幾張。給了 onFiles 就交給它，沒給就打開「新增手機」
export function PhoneSnap({ label = '拍照新增', small, onFiles }) {
  const [on, setOn] = useState(false), [roll, setRoll] = useState([]);
  const close = () => { roll.forEach((x) => URL.revokeObjectURL(x.src)); setRoll([]); setOn(false); };
  const done = () => { const files = roll.map((x) => x.file); close(); return onFiles ? onFiles(files) : openWith({ files }); };
  return html`<button type="button" class=${small ? 'btn small line' : 'btn snapbtn'} onClick=${() => setOn(true)}><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M3 7.5h4l1.5-2.5h7L17 7.5h4V19H3z"/><circle cx="12" cy="13" r="3.5"/></svg>${label}</button>${on && html`<${Lens} title="拍手機的設定畫面" hint="關於本機、電池健康度、零件與維修記錄、撥 *#06#，有幾張拍幾張" roll=${roll.map((x) => x.src)} ok=${(n) => `讀這 ${n} 張`} onFile=${(file) => setRoll((r) => (r.length >= 6 ? r : [...r, { file, src: URL.createObjectURL(file) }]))} onDrop=${(i) => setRoll((r) => r.filter((x, n) => { if (n === i) URL.revokeObjectURL(x.src); return n !== i; }))} onDone=${done} onClose=${close} />`}`;
}
