// member.js：客人用電話和密碼登入。「我的紀錄」和商城共用同一個登入，在一邊登入，另一邊就不用再登入。
//
// 兩種密碼：
//   用查詢碼設的（keys）：查詢碼印在維修單上，所以知道電話真的是他的，看得到維修紀錄，也能預訂
//   自己設的（buyers）　：沒來過的客人在商城下單時當場設的。電話沒有人確認過，只能預訂、看自己的預訂（self）
import { BASE, FIREBASE, keyOf } from './config.js?v=34';
import { hashOf } from './pass.js?v=34';

export const cleanPhone = (s) => { const d = String(s).normalize('NFKC').replace(/\D/g, ''); return (d.length >= 11 ? d.replace(/^(00)?8860?/, '0') : d).slice(0, 10); };
export const showPhone = (p) => (/^09\d{8}$/.test(p || '') ? `${p.slice(0, 4)}-${p.slice(4, 7)}-${p.slice(7)}` : p || '');
export const okPhone = (p) => /^(09\d{8}|0[1-8]\d{7,8})$/.test(p);
const wrong = (code) => Object.assign(new Error(code), { code });

export async function connect(demo) {
  if (demo) return (await import('./demo.js?v=34')).demoMember();
  const fb = await import('./lib-firebase.js?v=34');
  const app = fb.initializeApp(FIREBASE, keyOf('[DEFAULT]'));
  const auth = fb.initializeAuth(app, { persistence: [fb.indexedDBLocalPersistence, fb.browserLocalPersistence] });
  const db = fb.initializeFirestore(app, {}), at = (...p) => fb.doc(db, ...BASE, ...p), now = fb.serverTimestamp;
  await auth.authStateReady();
  // 一組一起送。不准的話丟出 why（空的就回 false，換下一種試）
  const step = async (why, f) => { const b = fb.writeBatch(db); f(b); try { await b.commit(); return true; } catch (e) { if (!['permission-denied', 'not-found'].includes(e.code)) throw e; if (why) throw wrong(why); return false; } };
  const mine = ({ phone, self }, n = 30) => fb.query(fb.collection(db, ...BASE, 'orders'), fb.where('phone', '==', phone), ...(self ? [fb.where('self', '==', true)] : []), fb.limit(n));
  let stops = [];
  const watch = (what, cb, bad) => { const stop = fb.onSnapshot(what, cb, bad); stops.push(stop); return stop; };
  return {
    // 上次登入過、還有效的話，回傳 { phone, self }
    async who() { const u = auth.currentUser; if (!u) return null; const d = (await fb.getDocFromServer(at('guests', u.uid))).data(); return d ? { phone: d.phone, self: !!d.self } : null; },
    // code：用查詢碼設密碼。open：沒有帳號的話，就用這組開一個（商城用）。
    // 每試一次都會先記一筆，連錯十次以後一分鐘只能試一次
    async enter(phone, password, { code = '', open = false } = {}) {
      const u = auth.currentUser || (await fb.signInAnonymously(auth)).user, proof = await hashOf(phone, password), me = at('guests', u.uid), done = (b) => b.delete(at('asks', u.uid));
      await step('wait', (b) => { b.set(at('asks', u.uid), { phone, proof, code, at: now() }); b.set(at('knocks', phone), { n: fb.increment(1), at: now() }, { merge: true }); });
      if (await step(code && 'wrong', (b) => { if (code) { b.set(at('keys', phone), { hash: proof, code: '', at: now() }); b.delete(at('buyers', phone)); } b.set(me, { phone, at: now() }); b.delete(at('knocks', phone)); done(b); })) return { phone, self: false };
      const self = { phone, self: true }, enter = (b) => { b.set(me, { ...self, at: now() }); done(b); }, make = (b) => { b.set(at('buyers', phone), { hash: proof, createdAt: now() }); enter(b); }, slot = at('limits', 'buyers');
      if (await step('', enter)) return self;
      if (open && ((await step('', (b) => { make(b); b.update(slot, { id: phone, n: fb.increment(1), at: now() }); })) || (await step('', (b) => { make(b); b.set(slot, { id: phone, n: 1, from: now(), at: now() }); })) || (await step('', (b) => { make(b); b.update(slot, { id: phone, n: fb.increment(1), at: now() }); })))) return self; // 最後再試一次加一：別人可能剛好先用掉今天的第一個
      throw wrong('wrong');
    },
    async leave() { try { sessionStorage.removeItem(keyOf('shiji-me')); } catch {} // 記著的姓名電話也忘掉
      stops.forEach((f) => f()); stops = []; const u = auth.currentUser; // 先停止盯著，不然會以為是被店家重設
      if (u) { await fb.deleteDoc(at('guests', u.uid)).catch(() => {}); await fb.signOut(auth); } },
    card: (phone, cb, bad) => watch(at('cards', phone), (s) => cb(s.exists() ? s.data() : null), bad),
    // 自己的預訂。還沒幫他留之前可以自己取消
    orders: (who, cb, bad) => watch(mine(who), (s) => cb(s.docs.map((d) => ({ ...d.data(), id: d.id, createdAt: d.data().createdAt?.toMillis() || Date.now() })).sort((a, b) => b.createdAt - a.createdAt)), bad),
    cancel: (id) => fb.deleteDoc(at('orders', id)),
    // 現在有哪些預訂，送出之前看一次。店家重設過密碼的話讀不到，要重新登入
    list: (who) => fb.getDocs(mine(who)).then((s) => { if (s.metadata.fromCache) throw new Error('offline'); return s.docs.map((d) => ({ ...d.data(), id: d.id })); }), // 連不到資料庫的時候套件會給空的，不能當成「沒有訂過」
    // 預訂要帶著登入的證明送
    token: () => auth.currentUser.getIdToken(),
  };
}
export const DOWN = '沒有成功，檢查網路再試一次。', WAIT = '試太多次了，等一分鐘再試。';
