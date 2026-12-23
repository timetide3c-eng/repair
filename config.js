// 拾機維修系統的設定檔。
// FIREBASE 這段是「資料庫的地址」，不是密碼，放在公開的 GitHub 沒有關係；
// 真正擋人的是 Firebase 裡的安全規則（firestore.rules）。
export const FIREBASE = {
  apiKey: 'AIzaSyCx8vO3UCgO81B3u0ri7E4mInBrvMRCBgc',
  authDomain: 'shiji-repair.firebaseapp.com',
  projectId: 'shiji-repair',
  appId: '1:712169324897:web:b2e8bc78ae40c67c964520',
};

// 拍照進貨用的 AI。RECAPTCHA_KEY 空著就代表還沒開通，拍照後要自己輸入內容
export const RECAPTCHA_KEY = '6Lf9-U4uAAAAAKYpq_HaQH4GMUvXfT0-s72aggEf';
export const AI_MODELS = ['gemini-4-hydrogen', 'gemini-3.8-flash', 'gemini-3.5-flash-lite'];

export const SHOP_NAME = '拾機手機現場快速維修';
// 系統是誰的。店名和 LOGO 之後可以換成別家的，這一行不會變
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
