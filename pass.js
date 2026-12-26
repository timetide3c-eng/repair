// pass.js：帳號、密碼和權限。後台畫面和資料層共用
import { BASE, FIREBASE } from './config.js?v=19';

// 每個人可以分開開關的權限。老闆全部都有
export const PERMS = [
  ['cost', '看成本和進貨', '進價、毛利、進貨單、拍照進貨'],
  ['report', '看財務報表', '日報、週報、月報，還有房租、薪水'],
  ['stock', '改庫存', '新增料件和手機、改售價、盤點、標 NG'],
  ['void', '作廢和刪除', '作廢銷售、取消售出、刪除維修單和客戶'],
];
// 看報表一定看得到成本，所以有報表就算有成本
export const sees = (who, p) => !!who && (who.role === 'owner' || !!who[p] || (p === 'cost' && !!who.report));

// 帳號會當成資料庫的文件名稱：全形轉半形、不分大小寫、不能有空白和斜線
export const accountOf = (s) => String(s ?? '').normalize('NFKC').toLowerCase().replace(/[\s/\\]+/g, '').slice(0, 20);
export const badAccount = (id) => (id.length < 2 ? '帳號至少兩個字' : /^\.+$|^__.*__$/.test(id) ? '換一個帳號，這個不能用' : '');
export const badPassword = (p, id) => (p.length < 6 ? '密碼至少 6 個字' : accountOf(p) === id ? '密碼不能跟帳號一樣' : /^(.)\1+$/.test(p) || '01234567890'.includes(p) || '09876543210'.includes(p) ? '這個密碼太好猜，換一個' : '');

// 密碼不會送出去，也不會存起來。送的是用帳號和密碼算出來的一串字，算不回原本的密碼
export async function hashOf(id, password) {
  const bytes = (t) => new TextEncoder().encode(t);
  const key = await crypto.subtle.importKey('raw', bytes(String(password).normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  const out = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes([FIREBASE.projectId, ...BASE, id].join('/')), iterations: 300000 }, key, 256);
  return [...new Uint8Array(out)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// 這台是什麼裝置，老闆在設定裡才認得出來
export function deviceName() {
  const u = navigator.userAgent, touchMac = /Macintosh/.test(u) && navigator.maxTouchPoints > 1;
  const os = /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) || touchMac ? 'iPad' : /Android/.test(u) ? (/Mobile/.test(u) ? 'Android 手機' : 'Android 平板') : /Windows/.test(u) ? 'Windows 電腦' : /Macintosh/.test(u) ? 'Mac 電腦' : '電腦';
  const by = /Edg/.test(u) ? 'Edge' : /SamsungBrowser/.test(u) ? '三星瀏覽器' : /Firefox|FxiOS/.test(u) ? 'Firefox' : /Chrome|CriOS/.test(u) ? 'Chrome' : /Safari/.test(u) ? 'Safari' : '';
  return `${os} ${by}`.trim();
}
