// 產生租用的店用的網頁：node shoppages.mjs [--fetch]
//
// 網址貼到 LINE、FB 會跳出一張預覽卡片，它讀的是網頁檔案裡寫死的店名和圖，不會等程式換掉。所以同一頁要準備好幾份：
//   shop.html、shop-form.html…　還沒做好的店共用，卡片寫「手機維修」。網址是 /repair/shop.html?s=代號
//   代號/index.html、代號/form.html…　shops.json 裡有的店，卡片是他的店名和 LOGO。網址是 /repair/代號/
// 內容都是從拾機自己的那幾頁（index、form、my、mall、sell、admin）來的，不要直接改產生出來的。
//
// --fetch：先到資料庫看每一家現在的店名和 LOGO，更新 shops.json 和卡片的圖。店名和 LOGO 本來就是大家看得到的。
// GitHub 上的自動工作（.github/workflows/cards.yml）每 15 分鐘、還有每次上傳新版以後，都會跑一次 --fetch，有變才存回去。
// 所以平常不用自己跑，也不要手動改 shops.json 和每一家的資料夾。
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2), dir = args.find((x) => !x.startsWith('-')) || dirname(fileURLToPath(import.meta.url)), HOME = 'https://timetide3c-eng.github.io/repair/';
const LIST = 'shops/_cards/config/shop'; // 有哪幾家店：老闆打開「同行租賃管理」的時候寫進去的（rent.js）
const okId = (id) => /^[a-z0-9]{2,16}$/.test(id), sha = (x) => createHash('sha256').update(x).digest('hex').slice(0, 8);
const safe = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const has = (...p) => existsSync(join(dir, ...p));
let shops = JSON.parse(readFileSync(join(dir, 'shops.json'), 'utf8')); // { 代號: { name: 店名, pic: 圖是照哪一份 LOGO 做的 } }

// ═════════ 店名、LOGO、卡片的圖 ═════════

// 資料庫的地址跟網站用的是同一份，不用另外寫
function database() {
  const rent = /export const RENT = \{([\s\S]*?)\};/.exec(readFileSync(join(dir, 'config.js'), 'utf8'))[1], of = (k) => new RegExp(`${k}: '([^']*)'`).exec(rent)[1];
  return { root: `${process.env.FIRESTORE || 'https://firestore.googleapis.com'}/v1/projects/${of('projectId')}/databases/(default)/documents/`, key: of('apiKey') };
}
async function read({ root, key }, path) {
  const r = await fetch(`${root}${path}?key=${key}`, { headers: { Referer: HOME }, signal: AbortSignal.timeout(20000) });
  if (r.status === 404 || r.status === 403) return null;
  if (!r.ok) throw new Error(`資料庫回 ${r.status}`);
  return (await r.json()).fields || {};
}
const clean = (s) => String(s || '').replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 40);
const okLogo = (s) => (/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]{40,200000}$/.test(s || '') ? s : '');

// 用瀏覽器畫成圖。有 LOGO 就放在白底上，沒有就用店名的第一個字，跟網站上看到的一樣
function draw(id, name, logo) {
  const box = mkdtempSync(join(tmpdir(), 'card-')), first = safe([...name][0]);
  const chrome = ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((x) => existsSync(x));
  if (!chrome) throw new Error('沒有瀏覽器可以畫圖');
  const font = () => spawnSync('fc-list', [':lang=zh-tw']).stdout?.length > 0;
  if (!logo && !font()) { // 沒有中文字型會畫成空的框。GitHub 的機器可以自己裝
    if (process.env.CI) spawnSync('sudo', ['sh', '-c', 'apt-get update -qq; apt-get install -y -qq fonts-noto-cjk'], { stdio: 'ignore', timeout: 240000 });
    if (!font()) throw new Error('沒有中文字型');
  }
  const shot = (file, w, h, body) => {
    const page = join(box, `${file}.html`), out = join(box, file);
    writeFileSync(page, `<!doctype html><meta charset="utf-8"><style>*{box-sizing:border-box}html,body{margin:0;width:${w}px;height:${h}px;overflow:hidden}body{display:grid;place-items:center;background:#17556B}${body}`);
    for (const more of [[], ['--no-sandbox']]) { spawnSync(chrome, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1', ...more, `--window-size=${w},${h}`, `--user-data-dir=${join(box, 'p')}`, `--screenshot=${out}`, `file://${page}`], { stdio: 'ignore', timeout: 60000 }); if (existsSync(out)) break; }
    if (!existsSync(out) || statSync(out).size < 300) throw new Error('圖沒有畫出來');
    return readFileSync(out);
  };
  try {
    const plate = (size, r, font) => `i{display:grid;place-items:center;width:${size}px;height:${size}px;border-radius:${r}px;background:#15242D;color:#fff;font:800 ${font}px/1 "Noto Sans CJK TC","Noto Sans TC","Noto Sans CJK JP",sans-serif}`;
    const card = shot('card.png', 1200, 630, `body{background-image:linear-gradient(rgba(255,255,255,.08) 2px,transparent 2px),linear-gradient(90deg,rgba(255,255,255,.08) 2px,transparent 2px);background-size:42px 42px}${logo ? `div{display:grid;place-items:center;width:880px;height:440px;padding:40px;border-radius:44px;background:#fff}img{width:800px;height:360px;object-fit:contain}</style><div><img src="${logo}"></div>` : `${plate(330, 56, 204)}i{box-shadow:0 0 0 10px #fff}</style><i>${first}</i>`}`);
    const icon = shot('icon.png', 540, 540, logo ? `body{background:#fff}img{width:468px;height:468px;object-fit:contain}</style><img src="${logo}">` : `${plate(540, 0, 336)}</style><i>${first}</i>`); // 視窗小於 500 會畫不完整
    mkdirSync(join(dir, id), { recursive: true });
    writeFileSync(join(dir, id, 'card.png'), card); writeFileSync(join(dir, id, 'icon.png'), icon);
  } finally { rmSync(box, { recursive: true, force: true }); }
}

async function update() {
  const db = database(), list = await read(db, LIST), was = shops, now = {};
  const got = (list?.rent?.mapValue?.fields?.ids?.arrayValue?.values || []).map((v) => v.stringValue).filter((x) => typeof x === 'string' && okId(x)), ids = got.length ? got : Object.keys(was); // 清單還沒有、或是空的：照原本的，不要整個刪掉
  for (const id of [...new Set(ids)].sort().slice(0, 200)) {
    const x = await read(db, `shops/${id}/config/shop`), name = clean(x?.name?.stringValue), logo = okLogo(x?.logo?.stringValue);
    if (!name) { if (was[id]) now[id] = was[id]; continue; } // 這次讀不到：照原本的
    const pic = sha(logo || `字${[...name][0]}`);
    let done = was[id]?.pic === pic && has(id, 'card.png') && has(id, 'icon.png');
    if (!done) try { draw(id, name, logo); done = true; } catch (e) { console.log(`::warning::${id} 的圖沒有畫成功：${e.message}`); }
    now[id] = { name, pic: done ? pic : '' }; // 沒畫成功的下次再試，先用共用的圖
  }
  for (const id of Object.keys(was)) if (!now[id] && okId(id)) rmSync(join(dir, id), { recursive: true, force: true }); // 刪掉的店
  shops = now;
  writeFileSync(join(dir, 'shops.json'), JSON.stringify(shops, null, 2) + '\n');
}

// ═════════ 網頁 ═════════

// 檔名：[共用的那一份叫什麼, 標題, 說明, 有店名的時候標題怎麼寫]
const PAGES = {
  'index.html': ['shop.html', '手機維修', '線上填維修單，查維修進度、花費和保固。', (n) => n],
  'form.html': ['shop-form.html', '填維修單', '手機送修先填這張，填完跟店員報手機末三碼就可以。', (n) => `填維修單｜${n}`],
  'my.html': ['shop-my.html', '我的紀錄', '用電話登入，看維修進度、購買紀錄、花費和保固。', (n) => `我的紀錄｜${n}`],
  'mall.html': ['shop-mall.html', '商城', '二手機、保護貼、充電線。先在線上預訂，到店看過再付錢。', (n) => `商城｜${n}`],
  'sell.html': ['shop-sell.html', '手機回收同意書', '要把手機賣給店裡，先填這張同意書。', (n) => `手機回收同意書｜${n}`],
  'admin.html': ['shop-admin.html', '店家後台', '維修單、庫存、報表，店裡的人登入。', (n) => `${n}後台`],
};

// shop：{ id, name } 是有自己資料夾的，沒有就是共用的
function make(from, shop) {
  const [to, title, about, named] = PAGES[from], home = from === 'index.html';
  let page = readFileSync(join(dir, from), 'utf8');
  // 每一處都要剛好找到，找不到就停下來，不要產生一份漏換的
  const swap = (what, now, must = true) => { const n = typeof what === 'string' ? page.split(what).length - 1 : (page.match(new RegExp(what.source, 'g')) || []).length; if (n !== 1 && (must || n)) throw new Error(`${from}：找到 ${n} 個「${what}」`); page = page.replace(what, () => now); };
  const own = shop && has(shop.id, 'card.png') && has(shop.id, 'icon.png'), head = safe(shop ? named(shop.name) : title);
  // 換了圖，網址要跟著變，不然 LINE 會一直用舊的那張
  const image = own ? `${HOME}${shop.id}/card.png?h=${sha(readFileSync(join(dir, shop.id, 'card.png')))}` : `${HOME}shop-card.png`, icon = own ? 'icon.png' : 'shop-icon.png';
  swap('<!doctype html>\n', `<!doctype html>\n<!-- 從 ${from} 產生的，不要直接改（shoppages.mjs） -->\n`);
  // 第一段程式：開錯頁的轉過去
  swap(/<script>\/\[\?&\]s=\/i\.test\(location\.search\) && .*<\/script>\n/, shop
    ? `<script>window.SHIJI_SHOP = '${shop.id}'; /* 這個資料夾是哪一家店 */</script>\n`
    : `<script>/* 沒寫是哪一家店，就是拾機自己的。有自己資料夾的店，轉到他的網址 */ (function () { var q = location.search, s = /[?&]s=([^&]*)/i.exec(q), id = s && s[1].toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16); if (!s) location.replace('${home ? './' : from}' + q + location.hash); else if (${JSON.stringify(Object.keys(shops)).replace(/"/g, "'")}.indexOf(id) >= 0) location.replace(id + '/${home ? '' : from}' + q.replace(/([?&])s=[^&]*&?/i, '$1').replace(/[?&]$/, '') + location.hash); })();</script>\n`);
  swap(/<title>.*<\/title>\n(?:<meta name="description" content="[^"]*">\n)?/, `<title>${head}</title>\n<meta name="description" content="${about}">\n<meta property="og:type" content="website">\n<meta property="og:title" content="${head}">\n<meta property="og:description" content="${about}">\n<meta property="og:image" content="${image}">\n`);
  swap('<link rel="icon" href="icon.svg" type="image/svg+xml">', `<link rel="icon" href="${icon}">`);
  swap('<link rel="apple-touch-icon" href="apple-touch-icon.png">', `<link rel="apple-touch-icon" href="${icon}">`);
  swap('<link rel="manifest" href="site.webmanifest">\n', '', false);
  if (home && !shop) swap("location.replace('admin.html' + location.search + location.hash)", "location.replace('shop-admin.html' + location.search + location.hash)"); // 掃標籤進來的
  // 店名和 LOGO 等程式換上去，之前先空著
  page = page.replace(/<img data-shop="logo" src="logo\.svg" alt="拾機"[^>]*>/g, '<span class="plate one" data-shop="logo"></span>').replace(/(<(h1|p) data-shop="name">).*?(<\/\2>)/g, '$1　$3').replace(/(<span data-shop="name">).*?(<\/span>)/g, '$1店家$2');
  if (shop) {
    swap('l = location.search, s = ', `l = '?s=${shop.id}&' + location.search.slice(1), s = `);
    if (home) swap(".exec(location.search); try { if (localStorage.getItem('shiji-role'", `.exec('?s=${shop.id}'); try { if (localStorage.getItem('shiji-role'`);
    // 往上一層才找得到程式、樣式和字型。自己的圖示就在同一個資料夾
    const mine = own ? ' href="icon.png"' : '';
    page = page.replace(/ (src|href)="([\w.-]+\.(?:css|js|png|svg)(?:\?v=\d+)?)"/g, (all, k, file) => (all === mine ? all : ` ${k}="../${file}"`)).replace(/url\(num-/g, 'url(../num-').replace(/(from |import\()'\.\//g, "$1'../");
    const lost = (page.match(/ (?:src|href)="(?!\.\.\/|https?:|#|\.\/|data:)[\w.-]+\.(?!html")[a-z]+[^"]*"|url\((?!\.\.\/|["']?data:)[^)]*\)|(?:from |import\()'(?!\.\.\/)[^']*'/g) || []).filter((x) => x !== mine);
    if (lost.length) throw new Error(`${from}：這幾個檔案的位置沒有換到 ${lost.join('、')}`);
  }
  const left = page.split('\n').map((x, i) => [i + 1, x]).filter(([, x]) => /拾機|logo\.svg|"(?:\.\.\/)?icon\.svg|apple-touch-icon\.png/.test(x.replace(/<!--.*?-->|\/\*.*?\*\//g, '').replace(/<footer class="own">.*?<\/footer>|<span class="rented">.*?<\/span>/g, '').replace(shop ? safe(shop.name) : '\n', '')));
  if (left.length) throw new Error(`${from}：還有拾機的字\n${left.map((x) => x.join(': ')).join('\n').slice(0, 600)}`);
  if (shop) mkdirSync(join(dir, shop.id), { recursive: true });
  writeFileSync(shop ? join(dir, shop.id, from) : join(dir, to), page);
}

if (args.includes('--fetch')) try { await update(); } catch (e) { console.log(`::warning::這次沒讀到店名和 LOGO，照原本的做：${e.message}`); }
for (const from of Object.keys(PAGES)) make(from);
for (const [id, x] of Object.entries(shops)) {
  if (!okId(id) || typeof x?.name !== 'string' || !x.name.trim()) throw new Error(`shops.json 的「${id}」不對`);
  try { for (const from of Object.keys(PAGES)) make(from, { id, name: x.name }); } catch (e) { if (!args.includes('--fetch')) throw e; console.log(`::warning::${id} 的網頁沒有做好，先照原本的：${e.message}`); } // 一家有問題，不要害別家也沒更新
}
console.log(`做好了：共用的一套，${Object.keys(shops).length} 家店有自己的資料夾`);
