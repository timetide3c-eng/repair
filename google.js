// google.js：用 Google 登入，後台和租用管理共用。
// 平常開 Firebase 的小視窗。但 iPhone 從 iOS 27 起，會把那個視窗中途暫存的東西清掉，選完帳號就停在一頁英文
// （Unable to process request due to missing initial state），所以 Apple 的瀏覽器改成整頁過去 Google，登入完跳回 signin.html，再回到原本那一頁。
// signin.html 的網址要先加在 Google Cloud →「用戶端」→「已授權的重新導向 URI」，兩個專案都要
const GO = 'shiji-go', BACK = 'shiji-back', both = [() => sessionStorage, () => localStorage];
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const random = () => hex(crypto.getRandomValues(new Uint8Array(20)));
const closed = () => Object.assign(new Error('closed'), { code: 'auth/popup-closed-by-user' });

// iPhone、iPad 上的每一種瀏覽器，還有 Mac 的 Safari
export const viaPage = () => /apple/i.test(navigator.vendor || '');

// 整頁過去。what：回來以後要接著做什麼；shop：哪一家租用的店。這一頁會換掉，所以不會有回傳值；按「上一頁」回來的話當作沒登入
export async function leaveFor(id, what, shop = '') {
  const raw = random(), state = `${random()}.${what === 'rent' ? 'r' : 'a'}${shop}`;
  const nonce = hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw)));
  const go = JSON.stringify({ state, raw, what, to: location.pathname + location.search + location.hash, at: Date.now() });
  for (const box of both) try { box().setItem(GO, go); } catch {}
  const back = new URL('signin.html', location.origin + location.pathname).href;
  const wait = new Promise((ok, no) => addEventListener('pageshow', (e) => e.persisted && no(closed())));
  location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: id, redirect_uri: back, response_type: 'id_token', scope: 'openid email profile', state, nonce, prompt: 'select_account' }));
  return wait;
}

// 剛從 Google 回來的話，拿到那張通行證。只能拿一次
export function cameBack(...whats) {
  try {
    const x = JSON.parse(sessionStorage.getItem(BACK));
    if (!x || !whats.includes(x.what)) return null;
    sessionStorage.removeItem(BACK);
    return Date.now() - x.at < 12e4 ? x : null;
  } catch { return null; }
}

// 登入，回傳是誰。back：cameBack 拿到的那一張
export async function byGoogle(fb, auth, { id, what, shop, back }) {
  if (back) {
    if (!back.token) throw back.error === 'access_denied' ? closed() : Object.assign(new Error(back.error || 'no token'), { code: `google/${back.error || 'empty'}` });
    return (await fb.signInWithCredential(auth, new fb.OAuthProvider('google.com').credential({ idToken: back.token, rawNonce: back.raw }))).user;
  }
  if (id && viaPage()) return leaveFor(id, what, shop);
  const by = new fb.GoogleAuthProvider();
  by.setCustomParameters({ prompt: 'select_account' });
  try { return (await fb.signInWithPopup(auth, by)).user; } catch (e) { if (id && e.code === 'auth/popup-blocked') return leaveFor(id, what, shop); throw e; }
}
