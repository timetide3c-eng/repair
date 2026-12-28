// data.js：後台跟 Firebase 溝通的唯一一層，畫面（admin.js）不直接碰資料庫。
//
// 進門分兩步：
//   1. 用准許的 Google 帳號把「這台裝置」登記起來，只要做一次，Google 登入不會留在這台裝置上
//   2. 每個人輸入自己的帳號密碼，能看、能改什麼由資料庫規則（firestore.rules）決定
//
// 省流量的做法：每台裝置會把看過的資料存一份在自己身上，下次打開只跟資料庫要
// 「上次之後有變動的」。這樣資料累積到幾千筆，還是在免費額度內，搜尋也不用等網路。
import { AI_MODELS, BASE, FIREBASE, GOOGLE_ID, RECAPTCHA_KEY, TENANT, keyOf } from './config.js?v=36';
import { byGoogle, cameBack } from './google.js?v=36';
import * as fb from './lib-firebase.js?v=36';
import { cut, hideCosts } from './costs.js?v=36';
import { accountOf, deviceName, hashOf, sees } from './pass.js?v=36';

// ── 存在這台裝置上的快取（IndexedDB） ─────────────────────────────
const local = (() => {
  let opening;
  const open = () => (opening ||= new Promise((ok, no) => {
    const r = indexedDB.open(keyOf('shiji-admin'), 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  }));
  const run = async (mode, fn) => {
    const db = await open();
    return new Promise((ok, no) => {
      const tx = db.transaction('kv', mode);
      const req = fn(tx.objectStore('kv'));
      tx.oncomplete = () => ok(req?.result);
      tx.onerror = tx.onabort = () => no(tx.error);
    });
  };
  return {
    get: (k) => run('readonly', (s) => s.get(k)).catch(() => undefined),
    set: (k, v) => run('readwrite', (s) => s.put(v, k)).catch(() => {}),
    drop: (keys) => run('readwrite', (s) => { keys.forEach((k) => s.delete(k)); }).catch(() => {}),
    // 這個開頭的全部拿出來
    async all(head) {
      const range = IDBKeyRange.bound(head, head + '\uffff');
      let keys;
      const rows = await run('readonly', (s) => { keys = s.getAllKeys(range); return s.getAll(range); }).catch(() => []);
      return (rows || []).map((x, i) => ({ key: keys.result[i], ...x })).filter((x) => Array.isArray(x.ops));
    },
    // 只留這個開頭的，其他的（舊版留下來的）都清掉
    only: (head) => run('readwrite', (s) => { const r = s.getAllKeys(); r.onsuccess = () => r.result.forEach((k) => { if (!String(k).startsWith(head)) s.delete(k); }); }).catch(() => {}),
    clear: () => run('readwrite', (s) => s.clear()).catch(() => {}),
  };
})();

// 小標記存在 localStorage，存不了也不能讓整頁壞掉
const mark = {
  get: (k) => { try { return localStorage.getItem(keyOf(k)); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(keyOf(k), v); } catch {} },
  drop: (...ks) => { try { ks.forEach((k) => localStorage.removeItem(keyOf(k))); } catch {} },
};
const ME = 'shiji-me';         // 這台現在是誰在用，先讓畫面出來，背景再跟資料庫確認
const WIPE = 'shiji-wipe';     // 看過成本的人離開了，這台裝置還沒清乾淨。all：客戶資料也要清
const readMe = () => { try { return JSON.parse(mark.get(ME)); } catch { return null; } };

const fault = (code, more = {}) => Object.assign(new Error(code), { code: 'shiji/' + code, ...more });

// Firestore 的時間物件 → 毫秒數字，畫面比較好用
const plain = (id, data) => {
  const out = { id };
  for (const [k, v] of Object.entries(data)) out[k] = v instanceof fb.Timestamp ? v.toMillis() : v;
  return out;
};
const rowOf = (d) => plain(d.id, d.data({ serverTimestamps: 'estimate' }));

// 畫面丟過來的特殊記號 → Firestore 的對應動作
const encode = (data) => {
  const out = {};
  for (const [k, v] of Object.entries(data)) {
    if (v && typeof v === 'object' && '$inc' in v) out[k] = fb.increment(v.$inc);
    else if (v && typeof v === 'object' && '$now' in v) out[k] = fb.serverTimestamp();
    else if (v && typeof v === 'object' && '$push' in v) out[k] = fb.arrayUnion(...v.$push);
    else if (v && typeof v === 'object' && '$del' in v) out[k] = fb.deleteField();
    else if (v && typeof v === 'object' && '$t' in v) out[k] = fb.Timestamp.fromMillis(v.$t); // 還原備份：照原本的時間寫回去
    else out[k] = v;
  }
  return out;
};

// 還沒收到資料庫回覆之前，先照修改的內容猜一個樣子給畫面看
const guess = (row, { op, data }) => {
  const out = op === 'set' ? { id: row.id } : { ...row };
  for (const [k, v] of Object.entries(data)) {
    const o = v && typeof v === 'object' && !Array.isArray(v) ? v : null;
    if (o && '$inc' in o) out[k] = (out[k] || 0) + o.$inc;
    else if (o && '$now' in o) out[k] = Date.now();
    else if (o && '$push' in o) out[k] = [...(out[k] || []), ...o.$push];
    else if (o && '$del' in o) delete out[k];
    else if (o && '$t' in o) out[k] = o.$t;
    else if (o && op === 'merge') out[k] = { ...out[k], ...o };
    else if (v !== undefined) out[k] = v;
  }
  return out;
};

const WAITS = [6e4, 3e5, 9e5]; // 資料庫斷掉後，隔 1、5、15 分鐘再接接看
const TRACKED = new Set(['tickets', 'parts', 'phones', 'customers', 'vendors', 'purchases', 'returns', 'moves', 'expenses', 'sales', 'drawer', 'closes', 'costs', 'cash']);
const OVERLAP = 2 * 60 * 1000;

// ── 密碼專用的路 ──
// 直接送到資料庫，不經過資料庫套件，所以不會留在這台裝置的快取裡
const TOP = `projects/${FIREBASE.projectId}/databases/(default)/documents`, DOCS = [TOP, ...BASE].join('/');
const typed = (v) => (v == null ? { nullValue: null } : typeof v === 'string' ? { stringValue: v } : typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, typed(x)])) } } : { integerValue: String(v) });
const untyped = (v) => ('mapValue' in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, untyped(x)])) : 'integerValue' in v ? Number(v.integerValue) : 'timestampValue' in v ? Date.parse(v.timestampValue) : 'nullValue' in v ? null : Object.values(v)[0]);
const write = (path, data, stamp = [], fresh) => ({
  update: { name: `${DOCS}/${path.join('/')}`, fields: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, typed(v)])) },
  updateTransforms: stamp.map((fieldPath) => ({ fieldPath, setToServerValue: 'REQUEST_TIME' })),
  ...(fresh && { currentDocument: { exists: false } }),
});
const drop = (path) => ({ delete: `${DOCS}/${path.join('/')}` });
// path：'/資料表/編號' 是讀一份，':commit' 是送出修改
async function call(user, path, body) {
  let r;
  try {
    const token = await user.getIdToken();
    r = await fetch(`https://firestore.googleapis.com/v1/${body ? TOP : DOCS}${path}`, { method: body ? 'POST' : 'GET', cache: 'no-store', headers: { Authorization: `Bearer ${token}`, ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body) });
  } catch (e) { throw Object.assign(new Error('offline'), { code: /^auth\/(user|invalid)/.test(e.code || '') ? 'shiji/device' : 'unavailable' }); }
  const j = await r.json().catch(() => ({}));
  if (r.ok) return j;
  const code = { PERMISSION_DENIED: 'permission-denied', NOT_FOUND: 'not-found', ALREADY_EXISTS: 'already-exists', RESOURCE_EXHAUSTED: 'resource-exhausted' }[j.error?.status];
  throw Object.assign(new Error(j.error?.message || `HTTP ${r.status}`), { code: code || 'unavailable' });
}
const send = (user, writes) => call(user, ':commit', { writes });
const read = async (user, path) => { const r = await call(user, path).catch((e) => { if (e.code === 'not-found') return null; throw e; }); return r && Object.fromEntries(Object.entries(r.fields || {}).map(([k, v]) => [k, untyped(v)])); };

export function createBackend() {
  // admin.html?root：老闆的救命入口，用老闆的 Google 直接進去。重新整理就登出，什麼都不留在裝置上
  const ROOT = new URLSearchParams(location.search).has('root');
  const stay = [fb.indexedDBLocalPersistence, fb.browserLocalPersistence];
  // box：這台裝置的身分，Google 驗證過一次就一直留著，只能拿來登入，看不到任何資料
  // auth：這次登入的通行證，每次登入都換新的，換人就作廢
  const box = ROOT ? null : fb.initializeAuth(fb.initializeApp(FIREBASE, keyOf('box')), { persistence: stay });
  const app = fb.initializeApp(FIREBASE, keyOf(ROOT ? 'root' : 'admin'));
  const auth = fb.initializeAuth(app, ROOT ? { persistence: fb.inMemoryPersistence, popupRedirectResolver: fb.browserPopupRedirectResolver } : { persistence: stay });
  const db = fb.initializeFirestore(app, ROOT ? { ignoreUndefinedProperties: true } : {
    ignoreUndefinedProperties: true,
    localCache: fb.persistentLocalCache({ tabManager: fb.persistentMultipleTabManager() }),
  });
  const store = ROOT ? { get: async () => undefined, set() {}, drop: async () => {}, all: async () => [], only: async () => {}, clear: async () => {} } : local;
  const stops = new Set();
  const keep = (stop) => { stops.add(stop); return () => { stops.delete(stop); stop(); }; };
  const at = (...path) => fb.doc(db, ...BASE, ...path), listOf = (name, d = db) => fb.collection(d, ...BASE, name);
  const views = new Map(); // 正在盯著的資料表，送出修改時先把畫面改好
  let appCheck, tell = () => {}, mine = null, guest = null, leaving = false, parting = false; // parting：自己在登出，還在等資料庫回覆
  // 還沒上傳的修改。資料庫套件自己會留著、連上網路就補送，但重新整理後畫面看不到、換人時也不會提醒，
  // 所以這裡另外記一份：重開時先畫上去，也才知道還有幾筆沒送完
  let left = [], seq = 0;
  const guestsOf = async (phone) => (await fb.getDocs(fb.query(listOf('guests'), fb.where('phone', '==', phone), fb.limit(200)))).docs.map(rowOf);
  const outbox = () => `${mine.dev}:out:${mine.uid}:`;
  const kinds = () => { const { Schema } = fb; return { Schema, text: (description) => Schema.string({ nullable: true, description }), num: (description) => Schema.number({ nullable: true, description }) }; };
  // 照片（或文字）給 Google Gemini 讀，照給的格式回來。幾個模型同時問：比較會讀的排前面，但是免費的有時候會塞車，
  // 最多等 wait 毫秒，時間到就用已經回來的裡面最好的；都還沒回來就用第一個回來的
  const look = (images, responseSchema, prompt, wait = 2e4) => {
    if (!RECAPTCHA_KEY) return Promise.reject(Object.assign(new Error('off'), { code: 'ai/off' }));
    appCheck ||= fb.initializeAppCheck(app, { provider: new fb.ReCaptchaEnterpriseProvider(RECAPTCHA_KEY), isTokenAutoRefreshEnabled: false });
    const ai = fb.getAI(app, { backend: new fb.GoogleAIBackend() }), got = AI_MODELS.map(() => null), fails = [];
    return new Promise((ok, no) => {
      let late = false;
      const settle = () => {
        const best = got.findIndex((x) => x?.v);
        if (best >= 0 && (late || got.slice(0, best).every(Boolean))) ok(got[best].v);
        else if (got.every(Boolean)) no(fails.find((x) => /429|quota/i.test(x.message)) || fails[0]);
      };
      setTimeout(() => { late = true; settle(); }, wait);
      AI_MODELS.forEach(async (model, i) => {
        try {
          const m = fb.getGenerativeModel(ai, { model, generationConfig: { responseMimeType: 'application/json', responseSchema, temperature: 0 } }, { timeout: 6e4 });
          const res = await m.generateContent([...images.map((x) => ({ inlineData: { mimeType: 'image/jpeg', data: x.split(',')[1] } })), { text: prompt }]);
          got[i] = { v: JSON.parse(res.response.text()) };
        } catch (e) { console.warn(model, e); fails.push(e); got[i] = {}; }
        settle();
      });
    });
  };
  // 一組修改打包成一次送出
  const pack = (ops) => {
    const batch = fb.writeBatch(db);
    for (const { op, path: [col, id], data } of ops) {
      const ref = at(col, id);
      if (op === 'delete') { batch.delete(ref); continue; }
      const body = encode(data);
      if (TRACKED.has(col)) body.updatedAt = fb.serverTimestamp();
      if (op === 'set') batch.set(ref, body);
      else if (op === 'merge') batch.set(ref, body, { merge: true });
      else batch.update(ref, body);
    }
    return batch;
  };
  // 盯著一份資料。出錯會停掉，隔一陣子再接回來，不然畫面會一直停在舊的
  const hold = (open, onError) => {
    let stop = () => {}, fails = 0, timer, dead = false;
    const go = () => { stop(); stop = open(() => { fails = 0; }, (e) => { onError(e); if (!dead) timer = setTimeout(go, WAITS[Math.min(fails++, WAITS.length - 1)]); }); };
    go();
    return keep(() => { dead = true; clearTimeout(timer); stop(); });
  };

  // ── 進門 ──

  // 老闆或員工用 Google 驗證時的臨時身分，只放在記憶體。要先準備好，不然手機會擋掉彈出視窗
  let google;
  const ready = () => {
    if (google) return google;
    const a = fb.initializeApp(FIREBASE, keyOf('google')), au = fb.initializeAuth(a, { persistence: fb.inMemoryPersistence, popupRedirectResolver: fb.browserPopupRedirectResolver });
    return (google = { auth: au, db: fb.initializeFirestore(a, {}) });
  };
  // what：door 驗證這台裝置、reset 老闆重設密碼、root 備用入口。back：在 Apple 的瀏覽器是整頁過去 Google，回來以後接著做
  const popup = (au, what, back) => byGoogle(fb, au, { id: GOOGLE_ID, what, shop: TENANT, back });
  // 舊版自己的資料庫快取，裡面有成本
  const dropOld = () => { try { indexedDB.deleteDatabase(`firestore/[DEFAULT]/${FIREBASE.projectId}/main`); } catch {} };
  // 舊版（用 Google 直接進後台）留下來的登入，拿來登記這台裝置，用完就登出
  const oldLogin = async () => {
    let uid;
    try { [uid] = JSON.parse(mark.get('shiji-role') || '[]'); } catch {}
    if (!uid || uid === 'v10' || TENANT) return null;
    const a = fb.initializeApp(FIREBASE), au = fb.initializeAuth(a, { persistence: stay });
    await au.authStateReady();
    if (au.currentUser?.uid !== uid || !au.currentUser.email) return null;
    return { user: au.currentUser, db: fb.initializeFirestore(a, {}), async done() {
      mark.drop('shiji-role');
      await local.clear();
      await fb.signOut(au);
      dropOld();
    } };
  };
  const isRoot = (g) => fb.getDocFromServer(fb.doc(g.db, ...BASE, 'probe', 'owner')).then(() => true, (e) => { if (e.code === 'permission-denied') return false; throw e; });
  const register = async (g) => {
    const user = box.currentUser || (await fb.signInAnonymously(box)).user;
    await fb.setDoc(fb.doc(g.db, ...BASE, 'devices', user.uid), { label: deviceName(), gate: g.user.email.toLowerCase(), at: fb.serverTimestamp() });
  };
  // 有人用 Google 驗證了：准許的就登記這台裝置；老闆還沒設過帳號、或是要重設密碼，就先設
  const knock = async (g, reset) => {
    const mail = g.user.email.toLowerCase(), root = await isRoot(g);
    if (!root && (reset || !(await fb.getDocFromServer(fb.doc(g.db, ...BASE, 'gates', mail))).exists())) { await g.done(); throw fault(reset ? 'not-owner' : 'stranger', { mail }); }
    if (root) {
      const list = (await fb.getDocs(listOf('staff', g.db))).docs.map((d) => plain(d.id, d.data())), owner = list.find((x) => x.role === 'owner');
      if (!owner || reset) { guest = g; return tell({ step: 'first', owner, name: owner?.name || g.user.displayName || '', taken: list.filter((x) => x.role && x.role !== 'owner').map((x) => x.id) }); }
    }
    await register(g);
    await g.done();
    tell({ step: 'login', fresh: true });
  };

  const profile = (id, d) => (!d || d.off || !d.role ? null : { uid: auth.currentUser.uid, dev: box.currentUser?.uid || '', id, name: d.name || id, role: d.role, ...Object.fromEntries(['cost', 'report', 'stock', 'void'].map((p) => [p, sees(d, p)])), ...(d.stores?.length && { stores: d.stores }) });
  // ── 成本鎖在這台裝置上 ──
  // 看得到成本的人登出以後，成本和進貨單不能留著給下一個人看。但是每次登入都整份重抓，資料多了會把一天的免費額度用完。
  // 所以登出的時候用一把鑰匙鎖起來，鑰匙放在資料庫的 costs/~lock，只有看得到成本的人讀得到。再登入時打開，就只要抓有變動的
  const LOCK = '~lock', SAFE = ['costs', 'purchases'];
  const lockKey = (key, use) => crypto.subtle.importKey('raw', Uint8Array.from(atob(key), (c) => c.charCodeAt(0)), 'AES-GCM', false, [use]);
  const lockUp = async (dev) => {
    const kept = await Promise.all(SAFE.map((t) => store.get(`${dev}:${t}`))), key = kept[0]?.rows?.find((r) => r.id === LOCK)?.key;
    if (!key) return;
    const k = await lockKey(key, 'encrypt');
    for (const [i, t] of SAFE.entries()) if (kept[i]) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      await store.set(`${dev}:lock:${t}`, { iv, data: await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(JSON.stringify(kept[i]))) });
    }
  };
  const unlock = async (dev) => {
    if (await store.get(`${dev}:costs`)) return; // 沒登出過，原本那份還在
    const saved = await Promise.all(SAFE.map((t) => store.get(`${dev}:lock:${t}`))), key = (await read(auth.currentUser, `/costs/${LOCK}`))?.key;
    if (!key) return send(auth.currentUser, [write(['costs', LOCK], { key: btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))) }, ['updatedAt'], true)]); // 第一次用：做一把
    if (!saved.some(Boolean)) return;
    const k = await lockKey(key, 'decrypt');
    for (const [i, t] of SAFE.entries()) if (saved[i]) await store.set(`${dev}:${t}`, JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: saved[i].iv }, k, saved[i].data))));
    await store.drop(SAFE.map((t) => `${dev}:lock:${t}`));
  };
  const come = async (me) => {
    mine = me;
    if (!ROOT) { mark.set(ME, JSON.stringify(me)); mark.set('shiji-role', JSON.stringify(['v10', me.role])); }
    // 舊版的分頁沒關的話，會在清掉之後又存回來，所以每次進來都再清一次
    await store.only(me.dev + ':');
    if (!sees(me, 'cost')) dropOld();
    // 換成看不到成本的人：上一個人留在這台裝置上的成本先清掉
    const gone = [...(sees(me, 'cost') ? [] : ['costs', 'purchases']), ...(sees(me, 'report') ? [] : ['expenses'])];
    if (gone.length) await store.drop(gone.map((t) => `${me.dev}:${t}`));
    if (!ROOT && sees(me, 'cost')) await Promise.race([unlock(me.dev).catch((e) => console.warn('成本', e.code || e)), new Promise((ok) => setTimeout(ok, 5000))]); // 打不開就整份重抓，跟以前一樣
    const kept = await store.all(`${me.dev}:out:`);
    left = kept.filter((x) => x.key.startsWith(outbox()));
    await store.drop(kept.filter((x) => !left.includes(x)).map((x) => x.key));
    const old = left, wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const flushed = old.length ? fb.waitForPendingWrites(db).catch(() => {}).then(() => { left = []; store.drop(old.map((x) => x.key)); }) : null;
    // 送完以後對一次：資料庫那份跟當時改的不一樣，就是被退回來了（通常是別台先改過），要講出來。慢的網路多等一下再對一次
    const count = () => [...views.values()].reduce((n, v) => n + v.forget(old), 0);
    const lost = flushed?.then(resend(old)).then(() => wait(3000)).then(() => count() && wait(8000).then(count));
    tell({ step: 'in', me, left: old.length, flushed, lost });
    if (!ROOT && !parting) guard(me); // 太久沒人用的，一進來（tell 裡面）就已經在登出了
  };
  // 資料庫套件那邊的排隊有可能不見（清快取、瀏覽器不給存），這裡留的那份還在。新建的那筆資料庫裡沒有，就照原樣再送一次；
  // 其實有送到的話，再送會被規則擋下來，不會記兩遍
  const resend = (old) => async () => {
    for (const { ops } of old) {
      const made = ops.find((o) => o.op === 'set' && o.path[1].length === 20);
      if (made && !(await fb.getDocFromServer(at(...made.path)).then((d) => d.exists(), () => true))) await pack(ops).commit().catch((e) => console.error('再送一次', e));
    }
  };
  // 開著的時候一直盯著：被老闆登出、停用、改了權限，馬上生效
  const guard = (me) => {
    const kicked = (e) => { if (e.code === 'permission-denied') out('kick', false, true); };
    hold((ok, bad) => fb.onSnapshot(at('sessions', me.uid), (s) => { ok(); if (!s.metadata.fromCache && s.data()?.who !== me.id) out('kick', false, true); }, bad), kicked);
    let turning = false;
    hold((ok, bad) => fb.onSnapshot(at('staff', me.id), async (s) => {
      ok();
      if (s.metadata.fromCache || turning) return;
      const now = profile(me.id, s.data());
      if (!now) return out('kick', false, true);
      if (JSON.stringify(now) === JSON.stringify(me)) return;
      turning = true;
      // 權限改了要重開。還沒送完的先等它送完，不然等一下清快取會一起清掉
      await Promise.race([fb.waitForPendingWrites(db).catch(() => {}), new Promise((done) => setTimeout(done, 3e4))]);
      mark.set(ME, JSON.stringify(now));
      out('', now);
    }, bad), kicked);
  };
  // 離開這個畫面：該清的清掉再重新整理。same：還是同一個人，只是權限變成這樣
  const out = async (why, same, all, told = true) => {
    if (leaving || (parting && why === 'kick')) return; // 自己登出的，資料庫說「你已經登出」不用理
    leaving = true;
    stops.forEach((s) => s());
    const saw = (sees(mine, 'cost') && !(same && sees(same, 'cost'))) || all;
    if (!same) mark.drop(ME);
    try { sessionStorage.clear(); if (why) sessionStorage.setItem(keyOf('shiji-why'), why); } catch {}
    if (!all && !same && !ROOT && sees(mine, 'cost')) await lockUp(mine.dev).catch((e) => console.warn('成本', e));
    if (all) await store.clear(); else if (!same) await store.drop([...['costs', 'purchases', 'expenses'].map((t) => `${mine?.dev}:${t}`), ...(await store.all(`${mine?.dev}:out:`)).map((x) => x.key)]); // 同一個人的，重開時會照新的權限清
    // 通行證丟掉，下一個人登入會拿到新的。told：還沒跟資料庫說已經離開的話先留著，下次打開再補
    if (!same && told) await fb.signOut(auth).catch(() => {});
    if (saw && !ROOT) {
      mark.set(WIPE, '1');
      try { await fb.terminate(db); await fb.clearIndexedDbPersistence(db); mark.drop(WIPE); } catch {}
    }
    location.reload();
  };
  const bye = () => send(auth.currentUser, [drop(['sessions', auth.currentUser.uid])]);
  const next = async () => {
    try {
      if (auth.currentUser) { await bye(); await fb.signOut(auth); }
      if (box.currentUser && (await call(box.currentUser, `/devices/${box.currentUser.uid}`).catch((e) => { if (e.code === 'not-found' || e.code === 'shiji/device') return null; throw e; }))) return tell({ step: 'login' });
      if (box.currentUser) { await store.clear(); await fb.clearIndexedDbPersistence(db).catch(() => mark.set(WIPE, '1')); } // 這台被老闆移除了：留在這台的客戶資料也清掉
      const old = await oldLogin();
      if (old) return await knock(old);
      ready();
      tell({ step: 'google' });
    } catch (e) {
      console.error(e);
      if (e.code === 'shiji/stranger') { ready(); return tell({ step: 'google', error: e }); }
      tell({ step: 'offline', error: e });
    }
  };
  // 別的分頁換人或登出，這一頁也要跟著
  addEventListener('storage', (e) => { if (e.key === keyOf(ME) && !ROOT && !leaving) { leaving = true; stops.forEach((s) => s()); fb.terminate(db).catch(() => {}).finally(() => location.reload()); } });

  return {
    demo: false,
    root: ROOT,

    // cb 會收到現在該顯示哪一步：google、first、login、in、offline
    async start(cb) {
      tell = cb;
      const wipe = mark.get(WIPE);
      if (wipe) await fb.clearIndexedDbPersistence(db).then(() => mark.drop(WIPE), () => {});
      const back = cameBack(...(ROOT ? ['root'] : ['door', 'reset']));
      if (ROOT) return back ? this.google(false, back).catch((error) => tell({ step: 'root', error })) : tell({ step: 'root' });
      await Promise.all([auth.authStateReady(), box.authStateReady()]);
      const me = readMe(), dev = box.currentUser?.uid;
      // 上次登出到一半，分頁就被關掉了：現在才鎖、才清
      if (wipe === 'all') await store.clear(); else if (wipe && !me && dev) { await lockUp(dev).catch((e) => console.warn('成本', e)); await store.drop(['costs', 'purchases', 'expenses'].map((t) => `${dev}:${t}`)); }
      if (auth.currentUser && box.currentUser && me?.uid === auth.currentUser.uid) return come(me);
      if (back) try { return await this.google(back.what === 'reset', back); } catch (error) { console.warn(error); ready(); return tell({ step: back.what === 'reset' ? 'login' : 'google', error }); }
      return next();
    },
    again: () => next(),

    // 用 Google 驗證。reset：老闆忘記密碼。back：剛從 Google 那邊回來，接著做
    async google(reset, back) {
      if (ROOT) {
        const user = await popup(auth, 'root', back);
        if (!(await isRoot({ db }))) { await fb.signOut(auth); throw fault('not-owner', { mail: user.email }); }
        return come({ uid: user.uid, dev: '', id: '', name: user.displayName || '老闆', role: 'owner', cost: true, report: true, stock: true, void: true });
      }
      const g = ready();
      const user = await popup(g.auth, reset ? 'reset' : 'door', back);
      return knock({ user, db: g.db, done: () => fb.signOut(g.auth) }, reset);
    },
    prepare: () => { if (!ROOT) ready(); },

    // 老闆設自己的帳號密碼
    async setOwner({ account, name, password, deal }) {
      const g = guest, id = accountOf(account);
      await send(g.user, [write(['staff', id], { name, role: 'owner' }, ['addedAt']), write(['secrets', id], { hash: await hashOf(id, password) }, ['at']), drop(['tries', id]), ...(deal ? [write(['config', 'deal'], { v: deal, who: name, mail: g.user.email }, ['at'])] : [])]);
      await register(g);
      await g.done();
      guest = null;
      return this.login(id, password);
    },

    // 帳號密碼登入。每試一次都會先記一筆，連錯十次以後一分鐘只能試一次
    async login(account, password) {
      const id = accountOf(account), here = box.currentUser;
      if (!id || !password) throw fault('wrong');
      if (!here) throw fault('device');
      const proof = await hashOf(id, password);
      const seen = await call(here, `/tries/${encodeURIComponent(id)}`).catch((e) => { if (e.code === 'not-found') return null; throw e.code === 'permission-denied' ? fault('device') : e; });
      const n = Number(seen?.fields?.n?.integerValue || 0), last = Date.parse(seen?.fields?.at?.timestampValue || '') || 0;
      if (n >= 10 && last + 6e4 > Date.now()) throw fault('wait', { seconds: Math.ceil((last + 6e4 - Date.now()) / 1000) });
      const user = auth.currentUser || (await fb.signInAnonymously(auth)).user;
      try {
        await send(here, [write(['proofs', here.uid], { who: id, proof, to: user.uid }, ['at']), write(['tries', id], { n: n + 1 }, ['at'])]);
        await send(user, [write(['sessions', user.uid], { who: id, by: here.uid }, ['at']), write(['tries', id], { n: 0 }, ['at'])]);
      } catch (e) { throw e.code === 'permission-denied' ? fault('wrong', { n: n + 1 }) : e; }
      send(here, [drop(['proofs', here.uid])]).catch(() => {});
      const me = profile(id, (await fb.getDocFromServer(at('staff', id))).data());
      if (!me) throw fault('wrong');
      return come(me);
    },

    // 現在連不連得到資料庫。交班前問一次，斷線的橫條有時候要等一兩分鐘才會出來
    reach: () => Promise.race([fb.getDocFromServer(at('config', 'shop')).then(() => true, () => false), new Promise((ok) => setTimeout(ok, 5000, false))]),
    // 還有幾筆沒送完，連同一台別的分頁的也算。真的送完了沒，資料庫套件自己最清楚
    async unsent() {
      const rows = mine ? await store.all(outbox()) : [];
      if (!rows.length) return 0;
      const done = await Promise.race([fb.waitForPendingWrites(db).then(() => true, () => false), new Promise((ok) => setTimeout(ok, 1500, false))]);
      if (!done) return rows.length;
      await store.drop(rows.map((x) => x.key));
      return 0;
    },
    // 換人或登出。all：連這台裝置的登記和客戶資料一起清掉，下次要重新用 Google 驗證
    async leave(all, why = '') {
      if (ROOT) return location.reload();
      parting = true;
      stops.forEach((s) => s()); stops.clear();
      mark.drop(ME);
      if (all || sees(mine, 'cost')) mark.set(WIPE, all ? 'all' : '1'); // 先記著。等一下還沒清完就被關掉的話，下次打開會接著清
      if (!all && sees(mine, 'cost')) { await lockUp(mine.dev).catch((e) => console.warn('成本', e)); await store.drop(['costs', 'purchases', 'expenses'].map((t) => `${mine.dev}:${t}`)); } // 先鎖好。下面要等資料庫回覆，最多 4 秒
      const told = await Promise.race([bye().then(() => true, () => false), new Promise((ok) => setTimeout(ok, 4000, false))]);
      if (all) { mark.drop('shiji-role'); await fb.signOut(box).catch(() => {}); }
      return out(why, false, all, told);
    },

    // ── 員工（只有老闆） ──
    async hire(id, data, password) {
      const hash = await hashOf(id, password);
      await send(auth.currentUser, [write(['staff', id], data, ['addedAt'], true), write(['secrets', id], { hash }, ['at']), drop(['tries', id])]);
    },
    // 換密碼，順便把他登入中的裝置都登出
    async newPassword(id, password, uids = []) {
      const hash = await hashOf(id, password);
      await send(auth.currentUser, [write(['secrets', id], { hash }, ['at']), drop(['tries', id]), ...uids.map((u) => drop(['sessions', u]))]);
    },
    watchList: (name, onData, onError) => hold((ok, bad) => fb.onSnapshot(listOf(name), (s) => { ok(); onData(s.docs.map(rowOf)); }, bad), onError),

    // ── 資料 ──

    // 盯著一整個資料表；onData(清單, { all, live, cold })：all 連刪掉的都有，live 代表已經跟資料庫對過，cold 代表現在沒連著
    // days：只要最近幾天的（進銷存紀錄會越積越多）
    watchAll(name, onData, onError, { days } = {}) {
      const col = listOf(name);
      const key = `${mine.dev}:${name}`;
      const rows = new Map();   // 畫面看到的（含還沒上傳的修改）
      const solid = new Map();  // 資料庫確認過的，存到這台裝置的是這份
      const wet = new Map();   // 自己剛送出、資料庫還沒回覆的修改
      const floor = days ? Date.now() - days * 864e5 : 0;
      const whole = floor ? fb.query(col, fb.where('updatedAt', '>', fb.Timestamp.fromMillis(floor))) : col;
      let since = 0, checked = false, dead = false, live = false, known = false, cold = true, saving, again, retry, fails = 0, stop = () => {};

      // known：這台存過、或資料庫回過，才拿給畫面。不然第一次還在下載（或被擋）的時候，看起來會像店裡什麼都沒有
      const emit = () => { if (!known) return; const all = [...rows.values()]; onData(all.filter((r) => !r.deleted), { all, live, cold }); };
      const newest = () => { let m = 0; for (const r of solid.values()) if (r.updatedAt > m) m = r.updatedAt; return m; };
      const keepIt = () => {
        clearTimeout(saving);
        saving = setTimeout(() => store.set(key, { since, rows: [...solid.values()] }), 600);
      };
      const redraw = (id) => { const list = wet.get(id) || [], base = solid.get(id); if (base || (list.length && list[0].op !== 'update')) rows.set(id, list.reduce(guess, base || { id })); else rows.delete(id); };
      const touch = (o) => ({ ...o, old: true, data: { ...o.data, updatedAt: { $now: true } } });
      for (const { ops } of left) for (const o of ops) if (o.path[0] === name && o.op !== 'delete') wet.set(o.path[1], [...(wet.get(o.path[1]) || []), touch(o)]); // 上次沒送完的先畫上去
      // 送出修改的當下畫面就先變；失敗的話 undo 會變回來
      views.set(name, { emit,
        put(id, op) {
          if (op.op === 'update' && !rows.has(id)) return () => {};
          wet.set(id, [...(wet.get(id) || []), op]);
          rows.set(id, guess(rows.get(id) || { id }, op));
          return () => { const rest = (wet.get(id) || []).filter((x) => x !== op); if (rest.length) wet.set(id, rest); else wet.delete(id); redraw(id); };
        },
        // 上次留下來的都送完了：畫面上先畫的拿掉，回傳有幾筆跟資料庫對不上。同一筆這次又改過的先不動，等那次也送完，資料庫會給一份新的
        forget(old) {
          const want = new Map();
          let odd = 0;
          for (const { ops } of old) for (const o of ops) if (o.path[0] === name && o.op !== 'delete') want.set(o.path[1], { ...want.get(o.path[1]), ...o.data });
          for (const [id, data] of want) {
            const list = wet.get(id) || [], got = solid.get(id);
            if (list.some((o) => !o.old)) continue;
            if (!got || Object.entries(data).some(([k, v]) => (v === null || typeof v !== 'object') && (got[k] ?? null) !== (v ?? null))) odd++;
            if (wet.delete(id)) redraw(id);
          }
          if (want.size) emit();
          return odd;
        } });
      const failed = (e) => { onError(e); clearTimeout(retry); if (!dead) retry = setTimeout(() => dead || listen(!known), WAITS[Math.min(fails++, WAITS.length - 1)]); };

      const listen = (full) => {
        stop();
        let waitingFull = full, narrow = false;
        const part = !full || !!floor;
        const q = full ? whole : fb.query(col, fb.where('updatedAt', '>', fb.Timestamp.fromMillis(since - OVERLAP)));
        stop = fb.onSnapshot(q, { includeMetadataChanges: true }, (snap) => {
          cold = snap.metadata.fromCache; // 斷線超過幾秒，資料庫套件會改說「這是快取的」
          const put = (d) => {
            // 資料庫確認過的才算數；還在上傳的，自己送的上面已經先畫好了，別的分頁送的先照它的
            if (!d.metadata.hasPendingWrites) { solid.set(d.id, rowOf(d)); wet.delete(d.id); rows.set(d.id, solid.get(d.id)); } else if (!wet.has(d.id)) rows.set(d.id, rowOf(d));
          };
          if (waitingFull && !snap.metadata.fromCache) {
            waitingFull = false;
            narrow = known = true; // 整份拿到了，之後只聽有變動的，不然每次斷線再連都會整份重算一次
            solid.clear();
            for (const id of [...rows.keys()]) if (!wet.has(id)) rows.delete(id);
            snap.docs.forEach(put);
          } else {
            for (const ch of snap.docChanges({ includeMetadataChanges: true })) {
              if (ch.type !== 'removed') put(ch.doc);
              else if (!part) { rows.delete(ch.doc.id); solid.delete(ch.doc.id); wet.delete(ch.doc.id); }
              // 還在上傳的修改，時間還沒定，會暫時離開「最近有變動」的範圍，不是真的刪掉。過幾秒再對一次筆數
              else if (!wet.has(ch.doc.id)) { clearTimeout(again); again = setTimeout(() => { checked = false; verify(); }, 5000); }
            }
          }
          if (!snap.metadata.fromCache) { live = true; fails = 0; since = Math.max(since, newest()); keepIt(); verify(); if (narrow) { narrow = false; setTimeout(() => dead || listen(false), 0); } }
          emit();
        }, failed);
      };

      // 每次打開對一次總筆數（只花 1 次讀取），對不上就整份重抓
      const verify = async () => {
        if (checked) return;
        checked = true;
        try {
          const server = (await fb.getCountFromServer(whole)).data().count;
          if (!dead && server !== solid.size) listen(true);
        } catch {}
      };

      store.get(key).then((saved) => {
        if (dead) return;
        known = !!saved?.rows; // 上次對過是空的也算知道
        since = saved?.since || 0;
        for (const r of saved?.rows || []) if (r.updatedAt > floor) solid.set(r.id, r);
        for (const id of new Set([...solid.keys(), ...wet.keys()])) redraw(id);
        emit();
        const some = since > 0 && solid.size > 0;
        if (!some) checked = true;
        listen(!some);
      });
      return keep(() => { dead = true; clearTimeout(saving); clearTimeout(again); clearTimeout(retry); views.delete(name); stop(); });
    },

    // 客人剛送出、還沒處理的：intakes 維修單、sells 回收同意書、orders 商城預訂
    watchInbox(name, onData, onError) {
      const q = fb.query(listOf(name), fb.orderBy('createdAt', 'desc'), fb.limit(50));
      return hold((ok, bad) => fb.onSnapshot(q, (s) => { ok(); onData(s.docs.map(rowOf)); }, bad), onError);
    },
    watchShop(onData, onError) {
      return hold((ok, bad) => fb.onSnapshot(at('config', 'shop'), (s) => { ok(); onData(s.data() || {}); }, bad), onError);
    },
    // 租用的店：租到哪一天、是不是停用了。拾機改了，馬上就會知道
    watchLease(onData, onError) {
      return hold((ok, bad) => fb.onSnapshot(fb.doc(db, ...BASE), (s) => { ok(); if (s.exists()) onData(rowOf(s)); }, bad), onError);
    },

    // 進貨單照片，點開才讀
    async photo(id) {
      const s = await fb.getDoc(at('photos', id));
      return s.exists() ? s.data().img : '';
    },
    // 收件照片、客人簽名，也是點開才讀
    async shot(id) { const s = await fb.getDoc(at('shots', id)); return s.exists() ? s.data().img : ''; },
    async signature(id) { const s = await fb.getDoc(at('signs', id)); return s.exists() ? rowOf(s) : null; },
    // 這支電話的客人登入過沒有，最近一次什麼時候。visitors：登入過的每一台
    async joined(phone) { return (await guestsOf(phone)).filter((x) => !x.self).reduce((m, x) => Math.max(m, x.at || 0), 0) || null; },
    visitors: async (phone) => (await guestsOf(phone)).map((x) => x.id),
    // 二手機賣家的個資、證件照片：直接跟資料庫說，不經過套件，這台裝置才不會留一份。所以一定要有網路
    // pics：店員自己拍的證件照片 { a, b }，跟賣家資料一起送，不會只存到一半
    saveSeller: (id, data, pics = {}) => send(auth.currentUser, [write(['buys', id], data, ['at']), ...Object.entries(pics).map(([k, img]) => write(['idpics', `${id}-${k}`], { img, of: id }, ['at']))]),
    async seller(id) { const r = await read(auth.currentUser, `/buys/${id}`); return r && { id, ...r }; },
    idPic: async (id) => (await read(auth.currentUser, `/idpics/${id}`))?.img || '',
    // 商城：商品照片，和現在給客人看的清單是哪一份
    async mallPic(id) { const s = await fb.getDoc(at('mallpics', id)); return s.exists() ? s.data().img : ''; },
    async shelfNow() { const s = await fb.getDocFromServer(at('shelf', '99')); return s.exists() ? s.data() : null; },
    // 整個資料表，備份用（畫面上的進出紀錄只有最近 400 天）
    // 備份用，整份都要。沒連上網路時只拿得到這台存的一部分，那不能算備份
    async whole(name) {
      const s = await fb.getDocs(listOf(name));
      if (s.metadata.fromCache) throw fault('offline');
      return s.docs.map(rowOf);
    },

    // 讀進貨單照片。只有按「拍照進貨」時才會呼叫，把那一張照片送給 Google Gemini
    readSlip(dataUrl) {
      const { Schema, text, num } = kinds();
      const responseSchema = Schema.object({ properties: {
        vendor: text('開這張單的廠商名稱，通常印在最上面。不是客戶、不是收件人'),
        no: text('單號'),
        date: text('開單日期，格式 YYYY-MM-DD，民國年要換成西元年'),
        total: num('整張單最後要付的總金額（扣掉折扣和補貼、加上運費和稅之後的）'),
        items: Schema.array({ items: Schema.object({ properties: { name: Schema.string({ description: '品名，照單子上的字' }), spec: text('規格、顏色、等級'), qty: num('數量'), price: num('單價') } }) }),
        extras: Schema.array({ description: '不是商品的列：運費、運費補貼、折扣、折讓、稅、手續費。沒有就給空的', items: Schema.object({ properties: { name: Schema.string({ description: '名稱，照單子上的字' }), amount: num('金額。單子上寫負數，或是補貼、折扣這種要扣掉的，填負數；要另外加收的填正數') } }) }),
      } });
      const prompt = '這是台灣手機零件廠商開的銷售單或出貨單照片，可能是橫的、有皺摺、被手指擋到一部分。請把內容讀出來。每一列商品一筆，跨行的品名要接回同一筆。看不清楚或被擋住的欄位填 null，不要猜。如果單價被擋住但看得到金額和數量，用金額除以數量。運費、補貼、折扣、稅這種不是商品的列放到 extras，不要放在 items，負號要照單子保留。不要輸出客戶的姓名、電話、地址。';
      return look([dataUrl], responseSchema, prompt);
    },
    // 讀手機「設定」畫面的照片。只有按「拍照新增」時才會呼叫。有 IMEI 條碼的那張在裝置上就讀好了，不會送過來
    readPhone(images) {
      const { Schema, text, num } = kinds();
      const responseSchema = Schema.object({ properties: {
        brand: text('品牌，例如 iPhone、Samsung。畫面是 iPhone 的設定就填 iPhone'),
        model: text('機型名稱，例如 iPhone 17 Pro、Galaxy S24。不要寫容量'),
        code: text('機型型號（料號），照畫面上的字，例如 MG8G4ZP/A'),
        storage: text('總容量，例如 256GB'),
        color: text('顏色。畫面上有寫才填，不要從料號猜。簡體字換成繁體字'),
        os: text('系統版本，只要數字，例如 27.2.1'),
        battery: num('電池健康度：「最大容量」或「电池寿命」的百分比，只要數字。右上角狀態列的電量、「剩余电量」都不是'),
        cycles: num('電池循環使用次數，或「充电次数」'),
        imei: text('IMEI，15 個數字。有兩組填第一組'),
        serial: text('手機的序號，或「序列号」。主板、电池、屏幕、基带的序列号都不是'),
        parts: Schema.array({ description: '「零件與維修」畫面列出來的零件。沒有這個畫面就給空的', items: Schema.object({ properties: { name: Schema.string({ description: '零件，例如 螢幕、電池、相機' }), state: text('畫面上寫的狀態，照字，例如 二手、未知零件、正品 Apple 零件') } }) }),
      } });
      return look(images, responseSchema, '這是同一支手機「設定」畫面的截圖，或是用另一支手機拍的照片（可能歪、有反光）。可能有好幾張：關於本機、電池健康度、零件與維修記錄。也可能是電腦軟體「爱思助手」的「设备详情」（簡體字）：「设备型号」是機型名稱，「容量颜色」前面是容量、後面是顏色，「销售型号」是料號（例如 MLVD3 TA/A），「固件版本」是系統版本。把看得到的填進對應的欄位，看不到、看不清楚的填 null，不要猜。不要輸出手機的名稱（通常有主人的名字）、電話號碼、EID。', 9e3);
    },

    newId: () => fb.doc(listOf('tickets')).id,

    // 一次送出一組修改：全部成功或全部不動。成本會自動拆到 costs
    // auto：自動整理的，不是人改的，沒送出去也不用提醒，別台會再整理
    commit(ops, auto) {
      const undo = [], touched = new Set(), all = hideCosts(ops, sees(mine, 'cost')), key = `${outbox()}${Date.now()}-${++seq}`;
      if (!auto) store.set(key, { ops: all });
      for (const o of all) {
        const { op, path: [col, id], data } = o, v = op !== 'delete' && views.get(col);
        if (v) { undo.push(v.put(id, { ...o, data: { ...data, updatedAt: { $now: true } } })); touched.add(v); }
      }
      const sent = pack(all).commit();
      touched.forEach((v) => v.emit());
      const done = () => store.drop([key]);
      sent.then(done, done);
      // 存好了但回覆在半路掉了的話，資料庫套件會自己再送一次，那次會被規則擋下來。剛剛新建的那筆已經在了，就是有存進去
      const made = all.find((o) => o.op === 'set' && o.path[1].length === 20);
      const stored = async () => !!made && (await fb.getDocFromServer(at(...made.path))).exists();
      return sent.catch(async (e) => {
        const fine = e.code === 'permission-denied' && (await stored().catch(() => false));
        undo.reverse().forEach((f) => f());
        touched.forEach((v) => v.emit());
        if (!fine) throw e;
      });
    },

    // 舊版把成本寫在大家看得到的資料裡，搬到 costs。一次一小批，現讀現搬，中途有人改也不會蓋掉。
    // 搬之前的樣子留一份在 backup（只有被動到的欄位，沒有客人資料），萬一要還原用
    async tidy(col, ids) {
      for (let i = 0; i < ids.length; i += 20) {
        await fb.runTransaction(db, async (tx) => {
          const set = [];
          for (const id of ids.slice(i, i + 20)) {
            const ref = at(col, id), row = await tx.get(ref);
            if (!row.exists()) continue;
            const old = row.data(), { open, secret } = cut(col, old), patch = {};
            for (const k of Object.keys(old)) if (!(k in open)) patch[k] = fb.deleteField(); else if (Array.isArray(old[k]) && JSON.stringify(old[k]) !== JSON.stringify(open[k])) patch[k] = open[k];
            if (!Object.keys(patch).length) continue;
            const to = at('costs', `${col}_${id}`), have = col === 'moves' ? null : (await tx.get(to)).data() || {}, add = {};
            if (have) for (const [k, v] of Object.entries(secret)) {
              if (v && typeof v === 'object') { const more = Object.fromEntries(Object.entries(v).filter(([p]) => have[k]?.[p] == null)); if (Object.keys(more).length) add[k] = more; } else if (v != null && have[k] == null) add[k] = v;
            }
            set.push([ref, patch, to, add, at('backup', `${col}_${id}`), Object.fromEntries(Object.keys(patch).map((k) => [k, old[k]]))]);
          }
          for (const [ref, patch, to, add, copy, was] of set) {
            tx.set(copy, { was, at: fb.serverTimestamp() });
            tx.update(ref, { ...patch, updatedAt: fb.serverTimestamp() });
            if (Object.keys(add).length) tx.set(to, { ...add, updatedAt: fb.serverTimestamp() }, { merge: true });
          }
        });
      }
    },
  };
}
