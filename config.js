// 拾機維修系統的設定檔。
// FIREBASE 這段是「資料庫的地址」，不是密碼，放在公開的 GitHub 沒有關係；
// 真正擋人的是 Firebase 裡的安全規則（firestore.rules）。
// recaptcha 是拍照進貨的 AI 用的，空著就代表還沒開通，拍照後要自己輸入內容；
// google 是「用 Google 登入」的編號，一樣不是密碼（google.js）
const OWN = {
  apiKey: 'AIzaSyCx8vO3UCgO81B3u0ri7E4mInBrvMRCBgc',
  authDomain: 'shiji-repair.firebaseapp.com',
  projectId: 'shiji-repair',
  appId: '1:712169324897:web:b2e8bc78ae40c67c964520',
  recaptcha: '6Lf9-U4uAAAAAKYpq_HaQH4GMUvXfT0-s72aggEf',
  google: '712169324897-kfc093ttto8bko683og0b9psglskeiab.apps.googleusercontent.com',
};
// 租給同行的店，資料放在另一個 Firebase 專案，不會跟拾機的混在一起，也不會用掉拾機的免費額度
export const RENT = {
  apiKey: 'AIzaSyBWT0E3M6cPXq3owCkH5K_gBzsjiDTgsis',
  authDomain: 'shiji-rent.firebaseapp.com',
  projectId: 'shiji-rent',
  appId: '1:3943390824:web:fd405b91a2ef2705cc25dd',
  recaptcha: '',
  google: '3943390824-0p6mii478d0vgq7fiscsus3enun86a6m.apps.googleusercontent.com',
};

// 是哪一家租用的店，沒有就是拾機自己。有自己資料夾的（/repair/代號/）寫在那一頁的 SHIJI_SHOP，其他的看網址後面的 ?s=代號
const at = new URLSearchParams(location.search), own = window.SHIJI_SHOP, s = own ?? at.get('s') ?? at.get('S');
export const TENANT = s == null ? '' : s.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16) || '-';
export const { recaptcha: RECAPTCHA_KEY, google: GOOGLE_ID, ...FIREBASE } = TENANT ? RENT : OWN;
export const BASE = TENANT ? ['shops', TENANT] : []; // 這家店的資料放在資料庫的哪一層
// 存在瀏覽器裡的東西：每家店分開，示範版也另外放，在示範版玩過不會動到真的
const demo = new URLSearchParams(location.search).has('demo') || !!window.SHIJI_DEMO;
export const shopKey = (k) => (TENANT ? `${k}@${TENANT}` : k);
export const keyOf = (k) => shopKey(k) + (demo ? '~demo' : '');
// LINE、FB 的預覽卡片讀的是網頁檔案裡寫死的字，同一個檔案沒辦法一下寫拾機、一下寫別家，所以租用的店另外有網頁（shoppages.mjs 產生的）：
// 做好的店在自己的資料夾，卡片是他的店名和 LOGO；還沒做的共用 shop.html、shop-form.html…，卡片只寫「手機維修」
export const shopPage = (file = '') => (file ? `shop-${file}` : 'shop.html');
// 站內的連結，要一直帶著是哪一家店
export const pageUrl = (file = '', q = '') => { const any = TENANT && !own, all = [any && `s=${TENANT}`, q].filter(Boolean).join('&'); return (any ? shopPage(file) : file || './') + (all && `?${all}`); };

export const AI_MODELS = ['gemini-4-hydrogen', 'gemini-3.8-flash', 'gemini-3.5-flash-lite'];

export const SHOP_NAME = '拾機手機現場快速維修';
export const SHORT = '拾機';
// 系統是誰的。租用的店，店名和 LOGO 會換成他們的，這一行不會變
export const OWNED = '系統由拾機提供 © 2026 拾機手機現場快速維修，未經同意不得複製、轉售';

// 客人填單頁和後台共用的選項
export const BRANDS = ['iPhone', 'Samsung', 'OPPO', 'Google Pixel', '小米', 'vivo', 'realme', 'ASUS', 'Sony', '平板', '其他'];

export const ISSUES = [
  '螢幕破裂', '螢幕沒畫面', '觸控失靈', '電池不耐用', '電池膨脹', '充不進電', '不開機',
  '鏡頭故障', '聽筒／喇叭', '麥克風', '按鍵故障', '背蓋破裂', '進水', '其他',
];

export const MODELS = {
  iPhone: [
    'iPhone 18 Pro Max', 'iPhone 18 Pro', 'iPhone Duo', 'iPhone Air',
    'iPhone 17 Pro Max', 'iPhone 17 Pro', 'iPhone 17', 'iPhone 17e',
    'iPhone 16 Pro Max', 'iPhone 16 Pro', 'iPhone 16 Plus', 'iPhone 16', 'iPhone 16e',
    'iPhone 15 Pro Max', 'iPhone 15 Pro', 'iPhone 15 Plus', 'iPhone 15',
    'iPhone 14 Pro Max', 'iPhone 14 Pro', 'iPhone 14 Plus', 'iPhone 14',
    'iPhone 13 Pro Max', 'iPhone 13 Pro', 'iPhone 13', 'iPhone 13 mini',
    'iPhone 12 Pro Max', 'iPhone 12 Pro', 'iPhone 12', 'iPhone 12 mini',
    'iPhone 11 Pro Max', 'iPhone 11 Pro', 'iPhone 11',
    'iPhone SE 3', 'iPhone SE 2', 'iPhone XS Max', 'iPhone XS', 'iPhone XR', 'iPhone X', 'iPhone 8 Plus', 'iPhone 8',
  ],
};
// 先打型號的話，品牌自動點好：打「三星 A54」就是 Samsung
export const GUESS = [['iPhone', /i ?phone|蘋果|哀鳳/i], ['Samsung', /三星|samsung|galaxy/i], ['OPPO', /oppo|reno/i], ['Google Pixel', /pixel/i], ['小米', /小米|紅米|redmi|poco/i], ['vivo', /vivo/i], ['realme', /realme/i], ['ASUS', /asus|華碩|zenfone|rog/i], ['Sony', /sony|xperia/i], ['平板', /ipad|平板/i]];

// 客人賣手機給店裡，自己填的「手機回收同意書」。老闆在「設定」可以改；客人簽的當下看到什麼，就跟著那一份存什麼
export const SELL_WORDS = ['這支手機是我本人的，來源正當，不是偷來、撿到或騙來的，也沒有分期沒繳完。', '我滿 18 歲。', '我同意照跟店家談好的價錢賣掉。收到錢以後，手機就歸店家，之後不會要求拿回來。', '手機裡的資料我自己備份好了，Apple ID、Google 帳號會登出，店家可以全部清除。', '上面寫的如果不是真的，我願意退還價錢，並負擔店家的損失和法律責任。', '我同意店家留存我的姓名、電話、住址和身分證正反面照片，只用來證明手機的來源，保存 5 年，警察或法院依法來查才會提供。沒有成交的話，7 天內刪掉。要查詢、更正或刪除，可以跟店家說。'].join('\n');
