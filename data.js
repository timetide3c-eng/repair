// data.js：後台跟 Firebase 溝通的唯一一層，畫面（admin.js）不直接碰資料庫。
//
// 進門分兩步：
//   1. 用准許的 Google 帳號把「這台裝置」登記起來，只要做一次，Google 登入不會留在這台裝置上
//   2. 每個人輸入自己的帳號密碼，能看、能改什麼由資料庫規則（firestore.rules）決定
//
// 省流量的做法：每台裝置會把看過的資料存一份在自己身上，下次打開只跟資料庫要
// 「上次之後有變動的」。這樣資料累積到幾千筆，還是在免費額度內，搜尋也不用等網路。
import { FIREBASE, RECAPTCHA_KEY, AI_MODELS } from './config.js?v=10';
import * as fb from './lib-firebase.js?v=10';
import { cut, hideCosts } from './costs.js?v=10';
import { accountOf, deviceName, hashOf, sees } from './pass.js?v=10';

// ── 存在這台裝置上的快取（IndexedDB） ─────────────────────────────
const local = (() => {
  let opening;
  const open = () => (opening ||= new Promise((ok, no) => {
    const r = indexedDB.open('shiji-admin', 1);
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
    // 只留這個開頭的，其他的（舊版留下來的）都清掉
    only: (head) => run('readwrite', (s) => { const r = s.getAllKeys(); r.onsuccess = () => r.result.forEach((k) => { if (!String(k).startsWith(head)) s.delete(k); }); }).catch(() => {}),
    clear: () => run('readwrite', (s) => s.clear()).catch(() => {}),
  };
})();

// 小標記存在 localStorage，存不了也不能讓整頁壞掉
const mark = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
  drop: (...ks) => { try { ks.forEach((k) => localStorage.removeItem(k)); } catch {} },
};
const ME = 'shiji-me';         // 這台現在是誰在用，先讓畫面出來，背景再跟資料庫確認
const WIPE = 'shiji-wipe';     // 看過成本的人離開了，資料庫套件自己的快取還沒清乾淨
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
    else if (v && typeof v === 'object' && '$push' in v) out[k] = fb.arrayUnion(v.$push);
    else if (v && typeof v === 'object' && '$del' in v) out[k] = fb.deleteField();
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
    else if (o && '$push' in o) out[k] = [...(out[k] || []), o.$push];
    else if (o && '$del' in o) delete out[k];
    else if (o && op === 'merge') out[k] = { ...out[k], ...o };
    else if (v !== undefined) out[k] = v;
  }
  return out;
};

const TRACKED = new Set(['tickets', 'parts', 'phones', 'customers', 'vendors', 'purchases', 'returns', 'moves', 'expenses', 'sales', 'drawer', 'closes', 'costs', 'cash']);
const OVERLAP = 2 * 60 * 1000;

// ── 密碼專用的路 ──
// 直接送到資料庫，不經過資料庫套件，所以不會留在這台裝置的快取裡
const DOCS = `projects/${FIREBASE.projectId}/databases/(default)/documents`;
const typed = (v) => (v == null ? { nullValue: null } : typeof v === 'string' ? { stringValue: v } : typeof v === 'boolean' ? { booleanValue: v } : { integerValue: String(v) });
const write = (path, data, stamp = [], fresh) => ({
  update: { name: `${DOCS}/${path.join('/')}`, fields: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, typed(v)])) },
  updateTransforms: stamp.map((fieldPath) => ({ fieldPath, setToServerValue: 'REQUEST_TIME' })),
  ...(fresh && { currentDocument: { exists: false } }),
});
const drop = (path) => ({ delete: `${DOCS}/${path.join('/')}` });
async function call(user, path, body) {
  let r;
  try {
    const token = await user.getIdToken();
    r = await fetch(`https://firestore.googleapis.com/v1/${DOCS}${path}`, { method: body ? 'POST' : 'GET', headers: { Authorization: `Bearer ${token}`, ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body) });
  } catch (e) { throw Object.assign(new Error('offline'), { code: /^auth\/(user|invalid)/.test(e.code || '') ? 'shiji/device' : 'unavailable' }); }
  const j = await r.json().catch(() => ({}));
  if (r.ok) return j;
  const code = { PERMISSION_DENIED: 'permission-denied', NOT_FOUND: 'not-found', ALREADY_EXISTS: 'already-exists', RESOURCE_EXHAUSTED: 'resource-exhausted' }[j.error?.status];
  throw Object.assign(new Error(j.error?.message || `HTTP ${r.status}`), { code: code || 'unavailable' });
}
const send = (user, writes) => call(user, ':commit', { writes });

export function createBackend() {
  // admin.html?root：老闆的救命入口，用老闆的 Google 直接進去。重新整理就登出，什麼都不留在裝置上
  const ROOT = new URLSearchParams(location.search).has('root');
  const stay = [fb.indexedDBLocalPersistence, fb.browserLocalPersistence];
  // box：這台裝置的身分，Google 驗證過一次就一直留著，只能拿來登入，看不到任何資料
  // auth：這次登入的通行證，每次登入都換新的，換人就作廢
  const box = ROOT ? null : fb.initializeAuth(fb.initializeApp(FIREBASE, 'box'), { persistence: stay });
  const app = fb.initializeApp(FIREBASE, ROOT ? 'root' : 'admin');
  const auth = fb.initializeAuth(app, ROOT ? { persistence: fb.inMemoryPersistence, popupRedirectResolver: fb.browserPopupRedirectResolver } : { persistence: stay });
  const db = fb.initializeFirestore(app, ROOT ? { ignoreUndefinedProperties: true } : {
    ignoreUndefinedProperties: true,
    localCache: fb.persistentLocalCache({ tabManager: fb.persistentMultipleTabManager() }),
  });
  const store = ROOT ? { get: async () => undefined, set() {}, drop: async () => {}, only: async () => {}, clear: async () => {} } : local;
  const stops = new Set();
  const keep = (stop) => { stops.add(stop); return () => { stops.delete(stop); stop(); }; };
  const at = (...path) => fb.doc(db, ...path);
  const views = new Map(); // 正在盯著的資料表，送出修改時先把畫面改好
  let appCheck, tell = () => {}, mine = null, guest = null, leaving = false;

  // ── 進門 ──

  // 老闆或員工用 Google 驗證時的臨時身分，只放在記憶體。要先準備好，不然手機會擋掉彈出視窗
  let google;
  const ready = () => {
    if (google) return google;
    const a = fb.initializeApp(FIREBASE, 'google'), au = fb.initializeAuth(a, { persistence: fb.inMemoryPersistence, popupRedirectResolver: fb.browserPopupRedirectResolver });
    return (google = { auth: au, db: fb.initializeFirestore(a, {}) });
  };
  const popup = async (au) => {
    const by = new fb.GoogleAuthProvider();
    by.setCustomParameters({ prompt: 'select_account' });
    return (await fb.signInWithPopup(au, by)).user;
  };
  // 舊版自己的資料庫快取，裡面有成本
  const dropOld = () => { try { indexedDB.deleteDatabase(`firestore/[DEFAULT]/${FIREBASE.projectId}/main`); } catch {} };
  // 舊版（用 Google 直接進後台）留下來的登入，拿來登記這台裝置，用完就登出
  const oldLogin = async () => {
    let uid;
    try { [uid] = JSON.parse(mark.get('shiji-role') || '[]'); } catch {}
    if (!uid || uid === 'v10') return null;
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
  const isRoot = (g) => fb.getDocFromServer(fb.doc(g.db, 'probe', 'owner')).then(() => true, (e) => { if (e.code === 'permission-denied') return false; throw e; });
  const register = async (g) => {
    const user = box.currentUser || (await fb.signInAnonymously(box)).user;
    await fb.setDoc(fb.doc(g.db, 'devices', user.uid), { label: deviceName(), gate: g.user.email.toLowerCase(), at: fb.serverTimestamp() });
  };
  // 有人用 Google 驗證了：准許的就登記這台裝置；老闆還沒設過帳號、或是要重設密碼，就先設
  const knock = async (g, reset) => {
    const mail = g.user.email.toLowerCase(), root = await isRoot(g);
    if (!root && (reset || !(await fb.getDocFromServer(fb.doc(g.db, 'gates', mail))).exists())) { await g.done(); throw fault(reset ? 'not-owner' : 'stranger', { mail }); }
    if (root) {
      const list = (await fb.getDocs(fb.collection(g.db, 'staff'))).docs.map((d) => plain(d.id, d.data())), owner = list.find((x) => x.role === 'owner');
      if (!owner || reset) { guest = g; return tell({ step: 'first', owner, name: owner?.name || g.user.displayName || '', taken: list.filter((x) => x.role && x.role !== 'owner').map((x) => x.id) }); }
    }
    await register(g);
    await g.done();
    tell({ step: 'login', fresh: true });
  };

  const profile = (id, d) => (!d || d.off || !d.role ? null : { uid: auth.currentUser.uid, dev: box.currentUser?.uid || '', id, name: d.name || id, role: d.role, ...Object.fromEntries(['cost', 'report', 'stock', 'void'].map((p) => [p, sees(d, p)])) });
  const come = async (me) => {
    mine = me;
    if (!ROOT) { mark.set(ME, JSON.stringify(me)); mark.set('shiji-role', JSON.stringify(['v10', me.role])); }
    // 舊版的分頁沒關的話，會在清掉之後又存回來，所以每次進來都再清一次
    await store.only(me.dev + ':');
    if (!sees(me, 'cost')) dropOld();
    // 換成看不到成本的人：上一個人留在這台裝置上的成本先清掉
    const gone = [...(sees(me, 'cost') ? [] : ['costs', 'purchases']), ...(sees(me, 'report') ? [] : ['expenses'])];
    if (gone.length) await store.drop(gone.map((t) => `${me.dev}:${t}`));
    tell({ step: 'in', me });
    if (!ROOT) guard(me);
  };
  // 開著的時候一直盯著：被老闆登出、停用、改了權限，馬上生效
  const guard = (me) => {
    keep(fb.onSnapshot(at('sessions', me.uid), (s) => { if (!s.metadata.fromCache && s.data()?.who !== me.id) out('kick'); }, (e) => { if (e.code === 'permission-denied') out('kick'); }));
    keep(fb.onSnapshot(at('staff', me.id), (s) => {
      if (s.metadata.fromCache) return;
      const now = profile(me.id, s.data());
      if (!now) return out('kick');
      if (JSON.stringify(now) !== JSON.stringify(me)) { mark.set(ME, JSON.stringify(now)); out('', true); }
    }, (e) => { if (e.code === 'permission-denied') out('kick'); }));
  };
  // 離開這個畫面：該清的清掉再重新整理。same：還是同一個人，只是權限變了
  const out = async (why, same, all, told = true) => {
    if (leaving) return;
    leaving = true;
    stops.forEach((s) => s());
    const saw = sees(mine, 'cost') || all;
    if (!same) mark.drop(ME);
    try { sessionStorage.clear(); if (why) sessionStorage.setItem('shiji-why', why); } catch {}
    if (all) await store.clear(); else await store.drop(['costs', 'purchases', 'expenses'].map((t) => `${mine?.dev}:${t}`));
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
  addEventListener('storage', (e) => { if (e.key === ME && !ROOT && !leaving) { leaving = true; stops.forEach((s) => s()); fb.terminate(db).catch(() => {}).finally(() => location.reload()); } });

  return {
    demo: false,
    root: ROOT,

    // cb 會收到現在該顯示哪一步：google、first、login、in、offline
    async start(cb) {
      tell = cb;
      if (mark.get(WIPE)) await fb.clearIndexedDbPersistence(db).then(() => mark.drop(WIPE), () => {});
      if (ROOT) return tell({ step: 'root' });
      await Promise.all([auth.authStateReady(), box.authStateReady()]);
      const me = readMe();
      if (auth.currentUser && box.currentUser && me?.uid === auth.currentUser.uid) return come(me);
      return next();
    },
    again: () => next(),

    // 用 Google 驗證。reset：老闆忘記密碼
    async google(reset) {
      if (ROOT) {
        const user = await popup(auth);
        if (!(await isRoot({ db }))) { await fb.signOut(auth); throw fault('not-owner', { mail: user.email }); }
        return come({ uid: user.uid, dev: '', id: '', name: user.displayName || '老闆', role: 'owner', cost: true, report: true, stock: true, void: true });
      }
      const g = ready();
      const user = await popup(g.auth);
      return knock({ user, db: g.db, done: () => fb.signOut(g.auth) }, reset);
    },
    prepare: () => { if (!ROOT) ready(); },

    // 老闆設自己的帳號密碼
    async setOwner({ account, name, password }) {
      const g = guest, id = accountOf(account);
      await send(g.user, [write(['staff', id], { name, role: 'owner' }, ['addedAt']), write(['secrets', id], { hash: await hashOf(id, password) }, ['at']), drop(['tries', id])]);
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

    // 換人或登出。all：連這台裝置的登記和客戶資料一起清掉，下次要重新用 Google 驗證
    async leave(all, why = '') {
      if (ROOT) return location.reload();
      stops.forEach((s) => s()); stops.clear();
      mark.drop(ME);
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
    watchList: (name, onData, onError) => keep(fb.onSnapshot(fb.collection(db, name), (s) => onData(s.docs.map(rowOf)), onError)),

    // ── 資料 ──

    // 盯著一整個資料表；onData(清單, { all, live })：all 連刪掉的都有，live 代表已經跟資料庫對過
    // days：只要最近幾天的（進銷存紀錄會越積越多）
    watchAll(name, onData, onError, { days } = {}) {
      const col = fb.collection(db, name);
      const key = `${mine.dev}:${name}`;
      const rows = new Map();   // 畫面看到的（含還沒上傳的修改）
      const solid = new Map();  // 資料庫確認過的，存到這台裝置的是這份
      const wet = new Map();   // 自己剛送出、資料庫還沒回覆的修改
      const floor = days ? Date.now() - days * 864e5 : 0;
      const whole = floor ? fb.query(col, fb.where('updatedAt', '>', fb.Timestamp.fromMillis(floor))) : col;
      let since = 0, checked = false, dead = false, live = false, saving, again, stop = () => {};

      const emit = () => { const all = [...rows.values()]; onData(all.filter((r) => !r.deleted), { all, live }); };
      const newest = () => { let m = 0; for (const r of solid.values()) if (r.updatedAt > m) m = r.updatedAt; return m; };
      const keepIt = () => {
        clearTimeout(saving);
        saving = setTimeout(() => store.set(key, { since, rows: [...solid.values()] }), 600);
      };
      const redraw = (id) => { const list = wet.get(id) || [], row = list.reduce(guess, solid.get(id) || { id }); if (list.length || solid.has(id)) rows.set(id, row); else rows.delete(id); };
      // 送出修改的當下畫面就先變；失敗的話 undo 會變回來
      views.set(name, { emit,
        put(id, op) {
          if (op.op === 'update' && !rows.has(id)) return () => {};
          wet.set(id, [...(wet.get(id) || []), op]);
          rows.set(id, guess(rows.get(id) || { id }, op));
          return () => { const left = (wet.get(id) || []).filter((x) => x !== op); if (left.length) wet.set(id, left); else wet.delete(id); redraw(id); };
        } });

      const listen = (full) => {
        stop();
        let waitingFull = full;
        const part = !full || !!floor;
        const q = full ? whole : fb.query(col, fb.where('updatedAt', '>', fb.Timestamp.fromMillis(since - OVERLAP)));
        stop = fb.onSnapshot(q, { includeMetadataChanges: true }, (snap) => {
          const put = (d) => {
            // 資料庫確認過的才算數；還在上傳的，自己送的上面已經先畫好了，別的分頁送的先照它的
            if (!d.metadata.hasPendingWrites) { solid.set(d.id, rowOf(d)); wet.delete(d.id); rows.set(d.id, solid.get(d.id)); } else if (!wet.has(d.id)) rows.set(d.id, rowOf(d));
          };
          if (waitingFull && !snap.metadata.fromCache) {
            waitingFull = false;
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
          if (!snap.metadata.fromCache) { live = true; since = Math.max(since, newest()); keepIt(); verify(); }
          emit();
        }, onError);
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
        if (saved?.since && saved.rows?.length) {
          since = saved.since;
          for (const r of saved.rows) if (r.updatedAt > floor) { solid.set(r.id, r); redraw(r.id); }
          emit();
          listen(false);
        } else {
          checked = true;
          listen(true);
        }
      });
      return keep(() => { dead = true; clearTimeout(saving); clearTimeout(again); views.delete(name); stop(); });
    },

    // 客人剛送出、還沒收的單
    watchIntakes(onData, onError) {
      const q = fb.query(fb.collection(db, 'intakes'), fb.orderBy('createdAt', 'desc'), fb.limit(50));
      return keep(fb.onSnapshot(q, (s) => onData(s.docs.map(rowOf)), onError));
    },
    // 客人申請連結帳號，還沒確認的
    watchLinks(onData, onError) {
      const q = fb.query(fb.collection(db, 'links'), fb.where('status', '==', 'wait'), fb.limit(50));
      return keep(fb.onSnapshot(q, (s) => onData(s.docs.map(rowOf)), onError));
    },
    watchShop(onData, onError) {
      return keep(fb.onSnapshot(at('config', 'shop'), (s) => onData(s.data() || {}), onError));
    },

    // 進貨單照片，點開才讀
    async photo(id) {
      const s = await fb.getDoc(at('photos', id));
      return s.exists() ? s.data().img : '';
    },

    // 讀進貨單照片。只有按「拍照進貨」時才會呼叫，把那一張照片送給 Google Gemini
    async readSlip(dataUrl) {
      if (!RECAPTCHA_KEY) throw Object.assign(new Error('off'), { code: 'ai/off' });
      appCheck ||= fb.initializeAppCheck(app, { provider: new fb.ReCaptchaEnterpriseProvider(RECAPTCHA_KEY), isTokenAutoRefreshEnabled: false });
      const { Schema } = fb;
      const text = (description) => Schema.string({ nullable: true, description });
      const num = (description) => Schema.number({ nullable: true, description });
      const responseSchema = Schema.object({ properties: {
        vendor: text('開這張單的廠商名稱，通常印在最上面。不是客戶、不是收件人'),
        no: text('單號'),
        date: text('開單日期，格式 YYYY-MM-DD，民國年要換成西元年'),
        total: num('整張單的總金額'),
        items: Schema.array({ items: Schema.object({ properties: { name: Schema.string({ description: '品名，照單子上的字' }), spec: text('規格、顏色、等級'), qty: num('數量'), price: num('單價') } }) }),
      } });
      const prompt = '這是台灣手機零件廠商開的銷售單或出貨單照片，可能是橫的、有皺摺、被手指擋到一部分。請把內容讀出來。每一列商品一筆，跨行的品名要接回同一筆。看不清楚或被擋住的欄位填 null，不要猜。如果單價被擋住但看得到金額和數量，用金額除以數量。不要輸出客戶的姓名、電話、地址。';
      const ai = fb.getAI(app, { backend: new fb.GoogleAIBackend() });
      let last;
      for (const model of AI_MODELS) {
        try {
          const m = fb.getGenerativeModel(ai, { model, generationConfig: { responseMimeType: 'application/json', responseSchema, temperature: 0 } });
          const res = await m.generateContent([{ inlineData: { mimeType: 'image/jpeg', data: dataUrl.split(',')[1] } }, { text: prompt }]);
          return JSON.parse(res.response.text());
        } catch (e) { last = e; console.warn(model, e); }
      }
      throw last;
    },

    newId: () => fb.doc(fb.collection(db, 'tickets')).id,

    // 一次送出一組修改：全部成功或全部不動。成本會自動拆到 costs
    commit(ops) {
      const batch = fb.writeBatch(db), undo = [], touched = new Set();
      for (const o of hideCosts(ops, sees(mine, 'cost'))) {
        const { op, path: [col, id], data } = o, ref = at(col, id);
        if (op === 'delete') { batch.delete(ref); continue; }
        const body = encode(data);
        if (TRACKED.has(col)) body.updatedAt = fb.serverTimestamp();
        if (op === 'set') batch.set(ref, body);
        else if (op === 'merge') batch.set(ref, body, { merge: true });
        else batch.update(ref, body);
        const v = views.get(col);
        if (v) { undo.push(v.put(id, { ...o, data: { ...data, updatedAt: { $now: true } } })); touched.add(v); }
      }
      const sent = batch.commit();
      touched.forEach((v) => v.emit());
      return sent.catch((e) => { undo.reverse().forEach((f) => f()); touched.forEach((v) => v.emit()); throw e; });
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
