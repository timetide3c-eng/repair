// camera.js：在網頁裡直接開鏡頭。拍進貨單、拍收件照片、掃 IMEI 條碼、掃自己印的標籤都用這個
import { cx, html, imeiLooksWrong, useEffect, useRef, useState } from './core.js?v=39';

const WHY = {
  NotAllowedError: '相機被擋住了。到瀏覽器的網站設定，把這個網站的「相機」改成允許，再按一次。',
  NotFoundError: '這台裝置找不到相機。',
  NotReadableError: '相機正在被別的 App 使用，關掉那個 App 再試一次。',
  none: '這個瀏覽器不能直接開相機。',
};
async function openLens(wide) {
  const md = navigator.mediaDevices;
  if (!md?.getUserMedia) throw Object.assign(new Error('no camera api'), { name: 'none' });
  try { return await md.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: wide }, height: { ideal: Math.round((wide * 3) / 4) } } }); } catch (e) {
    if (e.name !== 'OverconstrainedError') throw e;
    return md.getUserMedia({ audio: false, video: true });
  }
}

// 讀條碼：Android 的 Chrome 自己就會讀；iPhone 和電腦用 lib-scan.js
let builtin;
async function readCodes(cv, own) {
  if (builtin === undefined) {
    builtin = null;
    try {
      const kinds = await window.BarcodeDetector?.getSupportedFormats();
      if (kinds?.includes('code_128')) builtin = new window.BarcodeDetector({ formats: kinds.filter((k) => ['code_128', 'code_39', 'itf', 'ean_13', 'qr_code', 'data_matrix'].includes(k)) });
    } catch { builtin = null; }
  }
  if (builtin && !own) { try { return (await builtin.detect(cv)).map((c) => ({ text: c.rawValue, y: c.boundingBox.y })); } catch { builtin = null; } }
  const { scanImage } = await import('./lib-scan.js?v=39');
  return scanImage(cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, cv.width, cv.height));
}
// 條碼裡是不是 IMEI：15 碼（後面可能多兩碼版本號），而且檢查碼要對
export const imeisIn = (text) => (String(text).match(/\d+/g) || []).filter((d) => d.length >= 15 && d.length <= 17).map((d) => d.slice(0, 15)).filter((d) => !imeiLooksWrong(d) && +d > 0);

// 自己印的標籤：掃了直接開那張維修單、那支手機或那個料件（#/n/編號，短的是 #n編號）。印給客人的單子上是「我的紀錄」的網址，用裡面的電話找（q/電話）；短的電話和查詢碼連在一起
export const tagsIn = (text) => { const s = String(text), m = /#\/([thpn])\/(?!new\b)([\w-]{2,})/.exec(s) || /#([thpn])([A-Za-z0-9]{20})\b/.exec(s), own = /\/(?:shop-)?my(?:\.html)?(?:\?[^#]*)?#(0\d{9}(?=\d{6}\b)|0\d{8,9}\b)/.exec(s); return m ? [`${m[1]}/${m[2]}`] : own ? [`q/${own[1]}`] : imeisIn(s); };

// 照片縮小再存，不然一張好幾 MB
export async function shrink(file, side, quality) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
    const cv = document.createElement('canvas');
    cv.width = Math.round(img.naturalWidth * k); cv.height = Math.round(img.naturalHeight * k);
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
    return cv.toDataURL('image/jpeg', quality);
  } finally { URL.revokeObjectURL(url); }
}

// 每一格換一種看法（多寬、轉幾度），手拿歪一點、離遠一點都讀得到
const LOOKS = [[700, 0], [1100, 0], [700, -6], [700, 6], [1600, 0], [1100, -5], [1100, 5], [700, -12], [700, 12]];
function draw(cv, img, sx, sy, sw, sh, [wide, turn]) {
  const s = Math.min(1, wide / sw), c = cv.getContext('2d', { willReadFrequently: true });
  cv.width = Math.round(sw * s); cv.height = Math.round(sh * s);
  c.translate(cv.width / 2, cv.height / 2); c.rotate((turn * Math.PI) / 180); c.translate(-cv.width / 2, -cv.height / 2);
  c.drawImage(img, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
}
// 只取框的附近，比較快也比較不會讀錯條
function grab(v, cv, look) {
  const r = v.getBoundingClientRect(), k = Math.max(r.width / v.videoWidth, r.height / v.videoHeight), w = r.width / k, h = (r.height / k) * 0.5;
  draw(cv, v, (v.videoWidth - w) / 2, (v.videoHeight - h) / 2, w, h, look);
}
const TOUCH = matchMedia('(pointer: coarse)').matches;
const rest = (ms) => new Promise((ok) => setTimeout(ok, ms));

// 從一張照片找條碼，由上到下。tries：換幾種看法，不一定有條碼的照片不用看太久
export async function codesIn(file, read, tries = LOOKS.length + 1) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const cv = document.createElement('canvas'), seen = new Map();
    for (const look of [[2400, 0], ...LOOKS].slice(0, tries)) {
      draw(cv, img, 0, 0, img.naturalWidth, img.naturalHeight, look);
      for (const c of await readCodes(cv, true)) for (const n of read(c.text)) if (!seen.has(n)) seen.set(n, c.y / cv.height);
      if (seen.size > 1) break;
    }
    return [...seen].sort((a, b) => a[1] - b[1]).map((x) => x[0]);
  } finally { URL.revokeObjectURL(url); }
}

// scan：掃條碼，讀到就呼叫 onCode（read 決定哪些算數，沒給就是只認 IMEI）。沒有 scan：拍一張照片，呼叫 onFile
// roll：可以連拍，已經拍好的排在下面，按「存這幾張」（ok 可以換字，onDone）才算數
export function Lens({ title, hint, scan, read = imeisIn, onFile, onCode, onClose, roll, onDrop, onDone, ok = (n) => `存這 ${n} 張` }) {
  const box = useRef(), video = useRef(), stream = useRef(null);
  const [state, setState] = useState('open'), [why, setWhy] = useState(''), [tip, setTip] = useState(''), [can, setCan] = useState({}), [near, setNear] = useState(false), [lamp, setLamp] = useState(false), [many, setMany] = useState(null), [busy, setBusy] = useState(false);
  const track = () => stream.current?.getVideoTracks()[0];
  const tune = (want) => track()?.applyConstraints({ advanced: [want] }).catch(() => {});
  const zoomTo = (z, on) => { setNear(on); tune({ zoom: on ? Math.min(z.max, z.min * 2) : z.min }); };

  useEffect(() => { const d = box.current; d.showModal(); return () => d.open && d.close(); }, []);
  useEffect(() => {
    let on = true;
    const start = async () => {
      setState('open');
      try {
        const s = await openLens(scan ? 1920 : 2560);
        if (!on) return s.getTracks().forEach((t) => t.stop());
        stream.current = s;
        video.current.srcObject = s;
        video.current.play().catch(() => {});
        const caps = track().getCapabilities?.() || {}, zoom = caps.zoom?.max >= caps.zoom?.min * 2 ? caps.zoom : null;
        setCan({ torch: !!caps.torch, zoom });
        // 新手機的鏡頭太近會對不到焦，放大兩倍就可以拿遠一點掃
        if (scan && zoom) zoomTo(zoom, true);
        setState('live');
      } catch (e) {
        console.warn('camera', e.name, e.message);
        if (on) { setWhy(WHY[e.name] || WHY.none); setState('off'); }
      }
    };
    start();
    // 切去別的 App 再回來，有些手機會把鏡頭關掉
    const resume = () => { if (document.hidden) return; if (track()?.readyState === 'ended') start(); else video.current?.play().catch(() => {}); };
    document.addEventListener('visibilitychange', resume);
    return () => { on = false; document.removeEventListener('visibilitychange', resume); stream.current?.getTracks().forEach((t) => t.stop()); };
  }, []);

  const found = (list) => { navigator.vibrate?.(60); if (list.length === 1 || read !== imeisIn) onCode(list[0]); else setMany(list); };
  useEffect(() => {
    if (!scan || state !== 'live' || many) return;
    let on = true, misses = 0, turn = 0, first = 0, other = 0, lucky = LOOKS[0];
    const cv = document.createElement('canvas'), seen = new Map(), began = Date.now();
    (async () => {
      while (on) {
        const v = video.current;
        if (v?.videoWidth && !document.hidden) {
          // 讀到第一組後，用同一種看法再找旁邊有沒有第二組
          const look = first && turn % 2 ? lucky : LOOKS[turn % LOOKS.length];
          turn++;
          grab(v, cv, look);
          let codes = [];
          try { codes = await readCodes(cv, misses > 25 && misses % 2 === 0); } catch (e) { console.warn('scan', e); if (on) setTip('條碼功能沒載下來，檢查一下網路。'); await rest(1500); continue; }
          if (!on) return;
          for (const c of codes) for (const n of read(c.text)) if (!seen.has(n)) { seen.set(n, c.y); if (!first) { first = Date.now(); lucky = look; } }
          // 雙卡手機兩條 IMEI 靠在一起，多看一下，才不會只抓到第二組
          if (seen.size && (read !== imeisIn || Date.now() - first > 600)) return found([...seen].sort((a, b) => a[1] - b[1]).map((x) => x[0]));
          if (!seen.size) {
            misses++;
            if (codes.length) other = Date.now();
            setTip(Date.now() - other < 1500 ? (read === imeisIn ? '這條不是 IMEI，移到旁邊寫著 IMEI 的那一條' : '這不是我們印的標籤') : Date.now() - began > 8000 ? '讀不到的話，拿遠一點或開燈。也可以拍照，從相簿選' : '');
          }
        }
        await rest(70);
      }
    })();
    return () => { on = false; };
  }, [state, many]);

  const shoot = async () => {
    setBusy(true);
    let blob = null;
    if (window.ImageCapture && track()) { try { blob = await Promise.race([new window.ImageCapture(track()).takePhoto(), rest(2500)]); } catch { blob = null; } }
    if (!blob) {
      const v = video.current, cv = document.createElement('canvas');
      cv.width = v.videoWidth; cv.height = v.videoHeight; cv.getContext('2d').drawImage(v, 0, 0);
      blob = await new Promise((ok) => cv.toBlob(ok, 'image/jpeg', 0.92));
    }
    setBusy(false);
    if (blob) onFile(blob);
  };
  const pick = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (roll) { for (const f of e.target.files) await onFile(f); e.target.value = ''; return; }
    if (!scan) return onFile(file);
    setBusy(true); setTip('正在看這張照片…');
    try {
      const list = await codesIn(file, read);
      if (list.length) found(list); else setTip(read === imeisIn ? '這張照片裡找不到 IMEI 條碼，拍近一點再試。' : '這張照片裡找不到標籤，拍近一點再試。');
    } catch (err) { console.warn('photo', err); setTip('這張照片打不開，換一張試試。'); }
    setBusy(false);
  };
  // 選相簿的不能有 capture，空的也不行（手機一看到就直接開相機）。給 null 會變成空的，要給 undefined
  const file = (text, direct, line) => html`<label class=${cx('btn', line && 'line', 'snap')}><input type="file" accept="image/*" capture=${direct ? 'environment' : undefined} multiple=${!!roll && !direct} onChange=${pick} />${text}</label>`;

  const taken = roll && roll.length > 0 && html`<div class="roll"><div>${roll.map((src, i) => html`<button type="button" key=${i} aria-label=${`拿掉第 ${i + 1} 張`} onClick=${() => onDrop(i)}><img src=${src} alt="" /><span aria-hidden="true">✕</span></button>`)}</div><button type="button" class="btn amber" onClick=${onDone}>${ok(roll.length)}</button></div>`;
  return html`<dialog ref=${box} class="lens" aria-label=${title} onCancel=${(e) => { e.preventDefault(); onClose(); }}>
    <header><h2>${title}</h2><button type="button" class="x" aria-label="關閉" onClick=${onClose}>✕</button></header>
    ${many ? html`<div class="off"><p>讀到 ${many.length} 組 IMEI，要用哪一組？<small>雙卡手機會有兩組，通常用上面那一組。</small></p>${many.map((n, i) => html`<button type="button" key=${n} class="btn full" onClick=${() => onCode(n)}><span class="n">${n}</span>${i === 0 ? '（上面）' : ''}</button>`)}<button type="button" class="btn line full" onClick=${() => setMany(null)}>重掃</button></div>`
      : state === 'off' ? html`<div class="off"><p>${why}<small>${scan ? '也可以選一張條碼的照片來讀，或關掉直接打號碼。' : TOUCH ? '可以改用下面的方式。' : '選已經拍好的照片也可以；用手機開後台，直接拍最快。'}</small></p>${tip && html`<p role="status">${tip}</p>`}${TOUCH ? html`${file('用手機相機拍', true)}${file('從相簿選', false, true)}` : file('選照片檔案')}${taken}</div>`
        : html`<div class="view"><video ref=${video} playsinline muted autoplay></video>${scan && html`<span class="band" aria-hidden="true"></span>`}${state === 'open' && html`<p class="wait">正在開相機…<br />跳出詢問時，請按「允許」</p>`}</div>
      <p class="say" role="status">${tip || hint}</p>${taken}
      <div class="tools">${file('從相簿選', false, true)}${!scan && html`<button type="button" class="shutter" aria-label="拍照" disabled=${state !== 'live' || busy} onClick=${shoot}></button>`}<span class="side">${can.zoom && html`<button type="button" class="btn line" aria-pressed=${near ? 'true' : 'false'} onClick=${() => zoomTo(can.zoom, !near)}>2×</button>`}${can.torch && html`<button type="button" class="btn line" aria-pressed=${lamp ? 'true' : 'false'} onClick=${() => { tune({ torch: !lamp }); setLamp(!lamp); }}>開燈</button>`}</span></div>`}
  </dialog>`;
}

export function ScanButton({ onCode, read, title = '掃 IMEI 條碼', hint = '把條碼放進框裡。盒子上有，也可以撥 *#06#，螢幕上就會出現' }) {
  const [on, setOn] = useState(false);
  return html`<button type="button" class="btn small line scan" aria-label=${read ? '掃標籤' : '掃條碼'} title=${read ? '掃標籤或 IMEI' : '掃條碼'} onClick=${() => setOn(true)}><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M3 8V4h4M17 4h4v4M21 16v4h-4M7 20H3v-4"/><path d="M7 8.5v7M10 8.5v7M12.5 8.5v7M15 8.5v7M17 8.5v7"/></svg></button>${on && html`<${Lens} scan read=${read} title=${title} hint=${hint} onCode=${(n) => { setOn(false); onCode(n); }} onClose=${() => setOn(false)} />`}`;
}
