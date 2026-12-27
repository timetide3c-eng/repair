// inbox.js：客人送東西進來。手機回收同意書不用登入，送出以後連自己都讀不到；商城預訂要登入
import { BASE, FIREBASE } from './config.js?v=26';

const root = ['projects', FIREBASE.projectId, 'databases/(default)/documents'].join('/'), path = (...p) => [root, ...BASE, ...p].join('/');
const typed = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'number' ? { integerValue: String(v) } : typeof v === 'boolean' ? { booleanValue: v } : { stringValue: v }]));
const now = (fieldPath) => ({ fieldPath, setToServerValue: 'REQUEST_TIME' });
const make = (p, data, stamp) => ({ update: { name: path(...p), fields: typed(data) }, updateTransforms: [now(stamp)], currentDocument: { exists: false } });
export const randomId = () => { const a = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'; return [...crypto.getRandomValues(new Uint8Array(20))].map((n) => a[n % a.length]).join(''); };

const post = async (writes, token) => {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 45000);
  try { return (await fetch(`https://firestore.googleapis.com/v1/${root}:commit?key=${FIREBASE.apiKey}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) }, signal: stop.signal, body: JSON.stringify({ writes }) })).status; } finally { clearTimeout(timer); }
};
const REFUSED = [400, 403, 404, 409];

// kind：intakes（維修單）、sells（回收同意書）、orders（預訂）。more：要一起送的，[[資料表, 編號], 內容]，少一樣就整份不收。token：登入的證明，預訂才要
// 維修單以外的，每一份都要同時在 limits 記一次，資料庫規則才會收，一天的份數有上限。自己設密碼的客人（self）另外算
export async function sendIn(kind, id, data, more = [], token = '') {
  const writes = [make([kind, id], data, 'createdAt'), ...more.map(([p, d]) => make(p, d, 'at'))], slot = { name: path('limits', data.self ? 'selfs' : kind) };
  const counts = kind === 'intakes' ? [null] : [
    { update: { ...slot, fields: typed({ id }) }, updateMask: { fieldPaths: ['id'] }, updateTransforms: [{ fieldPath: 'n', increment: { integerValue: '1' } }, now('at')], currentDocument: { exists: true } },
    { update: { ...slot, fields: typed({ id, n: 1 }) }, updateTransforms: [now('from'), now('at')] }, // 今天的第一份
  ];
  let status, clash = false; // clash：同一秒也有別人在送，資料庫請我們再送一次
  for (let turn = 0; turn < 4; turn++) {
    if (turn) await new Promise((ok) => setTimeout(ok, 250 * turn + Math.random() * 500));
    const list = turn && !clash ? counts.slice(0, 1) : counts; // 剛剛兩種都被擋：可能別人剛好先送了今天的第一份，再加一次就好
    clash = false;
    for (const count of list) {
      status = await post(count ? [...writes, count] : writes, token);
      if (status === 200) return;
      if (!REFUSED.includes(status)) break;
      clash = clash || status === 409; // 不能寫 ||=，iOS 13 看不懂
    }
    // 被擋下來，也可能是前一次其實有送到、只是沒收到回覆：同一份再送一次（不含照片），收的話就是已經在裡面了。預訂在送之前就查過了（mall.js）
    if (kind !== 'orders' && REFUSED.includes(status) && (await post([{ ...writes[0], currentDocument: { exists: true } }], token)) === 200) return;
    if (!clash && (turn || counts.length < 2 || status !== 403)) break;
  }
  throw Object.assign(new Error('HTTP ' + status), { shut: BASE.length > 0 && status === 403, no: status === 403, taken: status === 409 }); // taken：太多人同時送，或這個編號已經有了
}
