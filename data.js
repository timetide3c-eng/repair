// data.js：後台跟 Firebase 溝通的唯一一層，畫面（admin.js）不直接碰資料庫。
//
// 省流量的做法：每台裝置會把看過的資料存一份在自己身上，下次打開只跟資料庫要
// 「上次之後有變動的」。這樣資料累積到幾千筆，還是在免費額度內，搜尋也不用等網路。
import { FIREBASE, RECAPTCHA_KEY, AI_MODELS } from './config.js?v=7';
import * as fb from './lib-firebase.js?v=7';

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
      tx.oncomplete = () => ok(req.result);
      tx.onerror = tx.onabort = () => no(tx.error);
    });
  };
  return {
    get: (k) => run('readonly', (s) => s.get(k)).catch(() => undefined),
    set: (k, v) => run('readwrite', (s) => s.put(v, k)).catch(() => {}),
    clear: () => run('readwrite', (s) => s.clear()).catch(() => {}),
  };
})();

// Firestore 的時間物件 → 毫秒數字，畫面比較好用
const plain = (id, data) => {
  const out = { id };
  for (const [k, v] of Object.entries(data)) out[k] = v instanceof fb.Timestamp ? v.toMillis() : v;
  return out;
};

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

const TRACKED = new Set(['tickets', 'parts', 'phones', 'customers', 'vendors', 'purchases', 'returns', 'moves', 'expenses', 'sales', 'drawer', 'closes']);
const OVERLAP = 2 * 60 * 1000;

export function createBackend() {
  const app = fb.initializeApp(FIREBASE);
  const auth = fb.initializeAuth(app, {
    persistence: [fb.indexedDBLocalPersistence, fb.browserLocalPersistence],
    popupRedirectResolver: fb.browserPopupRedirectResolver,
  });
  const db = fb.initializeFirestore(app, {
    ignoreUndefinedProperties: true,
    localCache: fb.persistentLocalCache({ tabManager: fb.persistentMultipleTabManager() }),
  });
  const stops = new Set();
  let appCheck;
  const keep = (stop) => { stops.add(stop); return () => { stops.delete(stop); stop(); }; };

  return {
    demo: false,

    onUser: (cb) => fb.onAuthStateChanged(auth, cb),

    async signIn() {
      const google = new fb.GoogleAuthProvider();
      google.setCustomParameters({ prompt: 'select_account' });
      await fb.signInWithPopup(auth, google);
    },

    async signOut() {
      stops.forEach((s) => s());
      try { localStorage.removeItem('shiji-role'); sessionStorage.clear(); } catch {}
      await fb.signOut(auth);
      await local.clear();
      // 把這台裝置上的客戶資料一起清掉
      try { await fb.terminate(db); await fb.clearIndexedDbPersistence(db); } catch {}
      location.reload();
    },

    // 上次確認過的身分，讓畫面先出來；access() 會在背景重新確認
    cachedRole(user) {
      try {
        const [uid, role] = JSON.parse(localStorage.getItem('shiji-role') || '[]');
        return uid === user.uid ? role : null;
      } catch { return null; }
    },

    // 回傳 'owner' | 'staff' | null（沒權限）；連不上網路時沿用上次的結果
    async access(user) {
      const look = (...path) => fb.getDocFromServer(fb.doc(db, ...path))
        .then((s) => (s.exists() ? 'yes' : 'empty'), (e) => (e.code === 'permission-denied' ? 'no' : 'offline'));
      const remember = (role) => { try { localStorage.setItem('shiji-role', JSON.stringify([user.uid, role])); } catch {} return role; };
      const owner = await look('probe', 'owner');
      if (owner === 'yes' || owner === 'empty') return remember('owner');
      if (owner === 'no') {
        const staff = await look('staff', user.email.toLowerCase());
        if (staff === 'yes') return remember('staff');
        if (staff !== 'offline') return remember(null);
      }
      const role = this.cachedRole(user);
      if (role) return role;
      throw new Error('offline');
    },

    // 盯著一整個資料表；onData 每次都拿到完整清單。days：只要最近幾天的（進銷存紀錄會越積越多）
    watchAll(name, onData, onError, { days } = {}) {
      const col = fb.collection(db, name);
      const key = `${auth.currentUser.uid}:${name}`;
      const rows = new Map();   // 畫面看到的（含還沒上傳的修改）
      const solid = new Map();  // 資料庫確認過的，存到這台裝置的是這份
      const floor = days ? Date.now() - days * 864e5 : 0;
      const whole = floor ? fb.query(col, fb.where('updatedAt', '>', fb.Timestamp.fromMillis(floor))) : col;
      let since = 0, checked = false, dead = false, saving, stop = () => {};

      const emit = () => onData([...rows.values()].filter((r) => !r.deleted));
      const newest = () => { let m = 0; for (const r of solid.values()) if (r.updatedAt > m) m = r.updatedAt; return m; };
      const store = () => {
        clearTimeout(saving);
        saving = setTimeout(() => local.set(key, { since, rows: [...solid.values()] }), 600);
      };

      const listen = (full) => {
        stop();
        let waitingFull = full;
        const q = full ? whole : fb.query(col, fb.where('updatedAt', '>', fb.Timestamp.fromMillis(since - OVERLAP)));
        stop = fb.onSnapshot(q, { includeMetadataChanges: true }, (snap) => {
          const put = (d) => {
            const row = plain(d.id, d.data({ serverTimestamps: 'estimate' }));
            rows.set(d.id, row);
            if (!d.metadata.hasPendingWrites) solid.set(d.id, row);
          };
          if (waitingFull && !snap.metadata.fromCache) {
            waitingFull = false;
            rows.clear(); solid.clear();
            snap.docs.forEach(put);
          } else {
            for (const ch of snap.docChanges({ includeMetadataChanges: true })) {
              if (ch.type === 'removed') { rows.delete(ch.doc.id); solid.delete(ch.doc.id); } else put(ch.doc);
            }
          }
          if (!snap.metadata.fromCache) { since = Math.max(since, newest()); store(); verify(); }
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

      local.get(key).then((saved) => {
        if (dead) return;
        if (saved?.since && saved.rows?.length) {
          since = saved.since;
          for (const r of saved.rows) if (r.updatedAt > floor) { rows.set(r.id, r); solid.set(r.id, r); }
          emit();
          listen(false);
        } else {
          checked = true;
          listen(true);
        }
      });
      return keep(() => { dead = true; clearTimeout(saving); stop(); });
    },

    // 客人剛送出、還沒收的單
    watchIntakes(onData, onError) {
      const q = fb.query(fb.collection(db, 'intakes'), fb.orderBy('createdAt', 'desc'), fb.limit(50));
      return keep(fb.onSnapshot(q, (s) => onData(s.docs.map((d) => plain(d.id, d.data({ serverTimestamps: 'estimate' })))), onError));
    },
    // 客人申請連結帳號，還沒確認的
    watchLinks(onData, onError) {
      const q = fb.query(fb.collection(db, 'links'), fb.where('status', '==', 'wait'), fb.limit(50));
      return keep(fb.onSnapshot(q, (s) => onData(s.docs.map((d) => plain(d.id, d.data({ serverTimestamps: 'estimate' })))), onError));
    },
    watchStaff(onData, onError) {
      return keep(fb.onSnapshot(fb.collection(db, 'staff'), (s) => onData(s.docs.map((d) => plain(d.id, d.data()))), onError));
    },
    watchShop(onData, onError) {
      return keep(fb.onSnapshot(fb.doc(db, 'config', 'shop'), (s) => onData(s.data() || {}), onError));
    },

    // 進貨單照片，點開才讀
    async photo(id) {
      const s = await fb.getDoc(fb.doc(db, 'photos', id));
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

    // 一次送出一組修改：全部成功或全部不動
    commit(ops) {
      const batch = fb.writeBatch(db);
      for (const { op, path, data } of ops) {
        const ref = fb.doc(db, ...path);
        if (op === 'delete') { batch.delete(ref); continue; }
        const body = encode(data);
        if (path.length === 2 && TRACKED.has(path[0])) body.updatedAt = fb.serverTimestamp();
        if (op === 'set') batch.set(ref, body);
        else batch.update(ref, body);
      }
      return batch.commit();
    },
  };
}
