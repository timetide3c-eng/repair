// restore.js：備份和還原。只有老闆用得到。
import { Modal, NO_LOGIN, S, TENANT, backend, download, html, myName, now, nowT, okPhone, partsOf, put, short, showDate, showTime, toast, up, useState, ymd } from './core.js?v=25';
import { signsOf } from './check.js?v=25';
import { forgotten } from './customers.js?v=25';

// 備份檔裡是資料庫的原樣（成本另外一張表），時間都是毫秒數字。雲端硬碟每小時存的那一份也是同一種格式。

const NAMES = { tickets: ['維修單', '張'], customers: ['客戶', '位'], phones: ['手機', '支'], parts: ['料件', '個'], vendors: ['廠商', '家'], purchases: ['進貨單', '張'], returns: ['NG', '筆'], sales: ['銷售', '筆'], moves: ['進出紀錄', '筆'], drawer: ['錢櫃', '筆'], closes: ['交班', '筆'], expenses: ['轉帳雜支', '筆'], signs: ['客人簽名', '張'], buys: ['賣家資料', '筆'], intakes: ['客人填的單', '張'], costs: ['成本', '筆'], cash: ['錢櫃記號', '筆'] };
const QUIET = ['costs', 'cash']; // 跟著別的資料走的，不用講給人聽
const FAR = ['moves', 'signs', 'buys', 'intakes']; // 平常不會整份放在這台的，要用的時候再抓
const STAMPS = { moves: ['at'], signs: ['at'], buys: ['at'] }; // 除了建立和修改時間，這幾張表的 at 也是資料庫的時間
const TINY = ['updatedAt', 'restored', 'passcode', 'cardSig', 'code', 'codeAt', 'set']; // 不一樣也不用管的

// ── 存一份下來 ──
const shown = (rows) => rows.map(({ passcode, ...r }) => r); // 客人的螢幕密碼不放進備份
export async function exportAll(quiet) {
  if (!quiet) toast('正在整理備份…');
  try {
    const far = await Promise.all(FAR.map((t) => backend.whole(t)));
    const tables = Object.fromEntries(Object.keys(NAMES).map((t) => [t, shown(FAR.includes(t) ? far[FAR.indexOf(t)] : S.whole[t] || [])]));
    download(`${short()}備份_${ymd()}_${showTime(nowT()).split(' ')[1].replace(':', '')}.json`, JSON.stringify({ kind: 'shiji-backup', v: 2, at: nowT(), from: 'app', ...(TENANT && { shop: TENANT }), tables: { ...tables, staff: S.staff, config: [{ id: 'shop', ...S.shop }] } }), 'application/json');
  } catch (e) { console.error(e); toast('備份要連上網路才能存完整，連上再按一次', { bad: true }); return false; }
  const boss = S.staff.find((x) => x.role === 'owner');
  if (boss) backend.commit([up('staff', boss.id, { savedAt: nowT() })]).catch(() => {});
  if (!quiet) toast('完整備份已下載');
  return true;
}

// ── 比對 ──
async function read(file) {
  if (/\.gz$/i.test(file.name) && !window.DecompressionStream) throw new Error('這個瀏覽器太舊，打不開壓縮的備份。換一台電腦或更新系統再試');
  const text = /\.gz$/i.test(file.name) ? await new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).text() : await file.text(), d = JSON.parse(text);
  if (d.kind !== 'shiji-backup' || !d.tables) throw new Error(d.tickets ? 'old' : 'kind');
  if ((d.shop || '') !== TENANT) throw new Error('shop'); // 別家店的，還原進來會整個亂掉
  return d;
}
const tidy = (v) => (Array.isArray(v) ? v.map(tidy) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, tidy(v[k])])) : v);
const face = (r) => JSON.stringify(tidy(Object.fromEntries(Object.entries(r).filter(([k, v]) => !TINY.includes(k) && v != null && v !== '' && v !== false))));

// 跟現在的資料庫比。lost：整筆不見的、diff：內容不一樣的（刪掉、作廢的也算）、later：備份之後才新增的
async function compare(d) {
  const names = Object.keys(NAMES), map = (rows) => new Map((rows || []).map((r) => [r.id, r]));
  const cur = Object.fromEntries((await Promise.all(names.map((t) => backend.whole(t)))).map((rows, i) => [names[i], map(rows)])), old = Object.fromEntries(names.map((t) => [t, map(d.tables[t])]));
  // 客人要求刪掉個資的（purged），還原也不能把他救回來。合併的（into）不算。
  // 第 12 版以前沒有記是哪一種：他的單現在在另一位名下、又沒有一張寫著「已刪除的客人」，才是合併
  const theirs = ['tickets', 'sales', 'phones'], blank = (t) => !!t && !t.customerId && t.name === forgotten('tickets', t).name;
  const merged = (c) => { let moved = false; for (const t of theirs) for (const r of old[t].values()) if (r.customerId === c.id) { const x = cur[t].get(r.id); if (t === 'tickets' && blank(x)) return false; if (x?.customerId && x.customerId !== c.id) moved = true; } return moved; };
  const shy = new Set([...cur.customers.values()].filter((c) => c.deleted && !c.name && !c.phone && (c.purged || (!c.into && !merged(c)))).map((c) => c.id));
  for (let more = true; more;) { more = false; for (const c of cur.customers.values()) if (c.into && shy.has(c.into) && !shy.has(c.id)) { shy.add(c.id); more = true; } } // 以前合併到他名下的那幾份，也是他
  const shyPhones = new Set([...shy].map((id) => old.customers.get(id)?.phone).filter(Boolean));
  for (const r of old.phones.values()) if (shyPhones.has(r.hold?.phone)) old.phones.set(r.id, { ...r, hold: null, ...(r.status === 'hold' && { status: 'stock' }) });
  for (const t of theirs) for (const r of old[t].values()) if (shy.has(r.customerId)) old[t].set(r.id, { ...r, ...forgotten(t, r) });
  for (const id of shy) old.customers.delete(id);
  // 客人填的單收件以後變成哪一張維修單（倒回過的會有 -2）
  const madeFrom = (map, id) => [...map.values()].filter((t) => t.id === 'i' + id || t.id.startsWith(`i${id}-`));
  // 簽名和賣家資料：單子上沒有連到的，是刪掉的，不用救
  const list = names.map((t) => {
    const x = { t, lost: [], diff: [], later: [] };
    if (!d.tables[t]) return x; // 檔案裡沒有這張表，不是「那時候是空的」
    for (const r of old[t].values()) {
      const have = cur[t].get(r.id);
      if (t === 'signs' && !signsOf(cur.tickets.get(r.ticketId) || old.tickets.get(r.ticketId) || {}).includes(r.id)) continue;
      if (t === 'buys' && !(cur.phones.get(r.id) || old.phones.get(r.id))?.deed) continue;
      if (t === 'intakes' && (shyPhones.has(r.phone) || madeFrom(cur.tickets, r.id).some(blank))) continue;
      if (!have) x.lost.push(r); else if (face(have) !== face(r)) x.diff.push({ ...r, ...(t === 'customers' && (have.phone === r.phone ? { code: have.code || '', codeAt: have.codeAt || null, set: !!have.set, cardSig: have.cardSig || '' } : NO_LOGIN)), ...(t === 'tickets' && { passcode: have.passcode || '' }) });
    }
    if (t === 'intakes') x.later = [...cur[t].values()].filter((r) => !old[t].has(r.id) && madeFrom(old.tickets, r.id).some((k) => !k.deleted)); // 那時候已經收件的，清單上不能再出現一次
    else if (!['signs', 'buys'].includes(t)) for (const r of cur[t].values()) if (!old[t].has(r.id) && !r.deleted && !(t === 'customers' && shy.has(r.id))) x.later.push(r);
    return x;
  });
  // 之後才加的成本：單子是舊的，成本要一起拿掉；單子也是新的就不用管
  const costs = list.find((x) => x.t === 'costs');
  costs.later = costs.later.filter((r) => { const i = r.id.indexOf('_'); return old[r.id.slice(0, i)]?.has(r.id.slice(i + 1)); });
  // 查紀錄的帳號（查詢碼、密碼）不在備份裡。電話換過的、整筆不見的、這次會拿掉的，帳號要重來，不然新的查詢碼會設不了。
  // 還有別的客人好好地在用的電話不動
  const live = [...cur.customers.values()].filter((c) => !c.deleted), who = list.find((x) => x.t === 'customers'), lost = who.lost.map((r) => r.phone);
  const changed = who.diff.filter((r) => cur.customers.get(r.id).phone !== r.phone), odd = new Set([...changed, ...who.later].map((r) => r.id));
  const reset = (phones, stay) => [...new Set(phones)].filter((p) => okPhone(p) && !stay.some((c) => c.phone === p));
  return { list, bare: !cur.tickets.size, shop: d.tables.config?.find((x) => x.id === 'shop'), fix: reset(lost, live), fixAll: reset([...lost, ...changed.flatMap((r) => [r.phone, cur.customers.get(r.id).phone]), ...who.later.map((r) => r.phone)], live.filter((c) => !odd.has(c.id))) };
}

// ── 寫回去 ──
const stamp = (t, r) => {
  const { id, ...x } = r, by = ['createdAt', 'updatedAt', 'codeAt', ...(STAMPS[t] || [])], data = Object.fromEntries(Object.entries(x).map(([k, v]) => [k, by.includes(k) && typeof v === 'number' ? { $t: v } : v]));
  return { op: 'set', path: [t, id], data: { ...data, restored: now() } }; // 不能用 put：總店的資料沒有寫是哪一家，put 會補成現在畫面上的那家店
};
const lostOps = (x) => x.lost.map((r) => stamp(x.t, x.t === 'customers' ? { ...r, ...NO_LOGIN } : r));
const loginOps = (phones) => phones.flatMap((p) => ['cards', 'keys', 'knocks', 'buyers'].map((t) => ({ op: 'delete', path: [t, p] })));
// 之後才新增的只是標成刪除，沒有真的抹掉。料件的數量已經倒回去了，所以記下用過什麼，單子救回來的時候再扣
const laterOps = (x) => x.later.map((r) => (x.t === 'costs' ? put(x.t, r.id, { restored: now() }) : x.t === 'intakes' ? { op: 'delete', path: [x.t, r.id] } : up(x.t, r.id, { deleted: true, ...(x.t === 'customers' && NO_LOGIN), restored: now(), gone: { t: nowT(), by: myName(), back: true, ...(x.t === 'tickets' && r.parts?.length && { parts: partsOf(r).map((p) => ({ id: p.id, name: p.name, qty: p.qty })) }) } })));

// 備份資料夾裡的照片檔，檔名最後面是編號
const PHOTO = /^(進貨單|收件)_\d{4}-\d\d-\d\d_([\w-]+)\.jpe?g$/;
const pictureOf = async (file) => {
  const [, kind, id] = PHOTO.exec(file.name.normalize('NFC')) || [];
  if (!id) return null;
  const buy = kind === '進貨單', t = !buy && S.all.tickets.find((x) => x.shots?.some((s) => s.id === id)), shot = t && t.shots.find((s) => s.id === id), x = buy && S.all.purchases.find((p) => p.id === id);
  if (!shot && !x) return null;
  if (buy ? await backend.photo(id) : await backend.shot(id)) return null; // 還在的不用動
  const img = await new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = no; f.readAsDataURL(file); });
  return buy ? put('photos', id, { img, at: { $t: x.at }, restored: now() }) : put('shots', id, { img, ticketId: t.id, by: shot.by, at: { $t: shot.t }, restored: now() });
};

const say = (list, key) => list.filter((x) => x[key].length && !QUIET.includes(x.t)).map((x) => `${NAMES[x.t][0]} ${x[key].length} ${NAMES[x.t][1]}`).join('、') || '沒有';
export function Restore() {
  const [plan, setPlan] = useState(null), [all, setAll] = useState(false), [busy, setBusy] = useState('');
  const pick = async (e) => {
    const files = [...e.target.files], pics = files.filter((f) => /\.jpe?g$/i.test(f.name)), file = files.find((f) => !pics.includes(f));
    e.target.value = '';
    if (!files.length) return;
    setBusy('正在跟現在的資料比對…');
    try {
      const d = file && (await read(file));
      setAll(false);
      setPlan({ d, at: d?.at, pics, ...(d ? await compare(d) : { list: [] }) });
    } catch (x) {
      console.error(x);
      toast(x.message === 'old' ? '這是第 11 版以前存的備份，這裡還原不了' : x.message === 'shop' ? '這是別家店的備份，不能還原到這裡' : x.message === 'kind' || x instanceof SyntaxError ? '這不是這個系統的備份檔' : '讀不了。檔案壞了，或是現在沒有網路', { bad: true });
    }
    setBusy('');
  };
  const count = (key) => (plan ? plan.list.reduce((n, x) => n + x[key].length, 0) : 0);
  const some = (x) => all || plan?.bare || x.t !== 'intakes', pick1 = (x) => (some(x) ? lostOps(x) : []); // 清單上不見的「客人填的單」多半是收件了，只有整個資料庫都空的才補
  const n = (plan?.list || []).filter(some).reduce((n, x) => n + x.lost.length, 0) + (all ? count('diff') + count('later') : 0), pics = plan?.pics.length || 0;
  const go = async () => {
    try {
      setBusy('再看一次現在的樣子…');
      const p = plan.d ? await compare(plan.d) : plan; // 視窗開著的時候，別台可能又改了
      const ops = p.list.flatMap((x) => [...pick1(x), ...(all ? [...x.diff.map((r) => stamp(x.t, r)), ...laterOps(x)] : [])]);
      if (ops.length) ops.push(...loginOps(all ? p.fixAll : p.fix));
      // 換了一個全新的資料庫：店家資訊（還有分店的名單）也一起，要最先寫
      // 店家資訊也不見了（租用的店，開店的時候會先放好店名和租到哪一天，不能用備份的蓋掉）
      if (p.shop && Object.keys(S.shop).every((k) => ['name', 'logo', 'rent'].includes(k))) ops.unshift({ op: 'merge', path: ['config', 'shop'], data: { ...Object.fromEntries(Object.entries(p.shop).filter(([k]) => k !== 'id' && k !== 'rent')), ...(S.shop.name && { name: S.shop.name }) } });
      if (ops.length) { setBusy('先把現在的樣子存一份…'); if (!(await exportAll(true))) return setBusy(''); }
      for (let i = 0; i < ops.length; i += 200) { setBusy(`寫回去 ${i}／${ops.length}`); await backend.commit(ops.slice(i, i + 200)); }
      let done = 0;
      for (const [i, f] of plan.pics.entries()) { setBusy(`照片 ${i}／${pics}`); const op = await pictureOf(f); if (op) { await backend.commit([op]); done++; } }
      setPlan(null);
      toast([ops.length && '還原好了', pics && `補回 ${done} 張照片`].filter(Boolean).join('，') || '沒有要還原的');
    } catch (e) { console.error(e); toast(e.code === 'resource-exhausted' ? '今天的免費額度用完了。下午 4 點以後再選同一個檔按一次，會接著做' : '中途停了。再選同一個檔按一次，會接著做', { bad: true }); }
    setBusy('');
  };
  const clock = plan?.at && `${showDate(plan.at)} ${showTime(plan.at).split(' ')[1]}`;
  return html`<label class="btn small line snap"><input type="file" multiple accept=".json,.gz,.jpg,.jpeg" disabled=${!!busy} onChange=${pick} />${busy && !plan ? '比對中…' : '從備份還原'}</label>
    ${plan && html`<${Modal} title="從備份還原" onClose=${() => !busy && setPlan(null)} end=${html`<button class="btn line" disabled=${!!busy} onClick=${() => setPlan(null)}>先不要</button><button class=${all ? 'btn red' : 'btn'} disabled=${!(n || pics) || !!busy} onClick=${go}>${busy || (n ? (all ? `倒回 ${clock}` : `補回 ${n} 筆`) : pics ? '補回照片' : '沒有要補的')}</button>`}>
      ${clock && html`<p>這份備份是 <b>${clock}</b> 存的。跟現在比：</p>
      <dl class="facts"><dt>不見的</dt><dd>${say(plan.list.filter(some), 'lost')}</dd><dt>改過的</dt><dd>${say(plan.list, 'diff')}</dd><dt>之後新增</dt><dd>${say(plan.list, 'later')}</dd></dl>
      <div class="ticks"><label class="tick"><input type="radio" name="how" checked=${!all} onChange=${() => setAll(false)} /><span>只補回不見的<small>其他的都不動</small></span></label>
        <label class="tick"><input type="radio" name="how" checked=${all} onChange=${() => setAll(true)} /><span>整個倒回那時候<small>改過的變回去，之後新增的拿掉，錢和庫存才對得起來。倒回去的時候，大家先不要用後台。「設定」裡的東西不會動。</small></span></label></div>
      <p class="fine">動手之前會先把現在的樣子存到這台裝置，選錯了可以用那一份再倒回來。</p>`}
      ${pics > 0 && html`<p>選了 ${pics} 張照片，不見的會補回去。</p>`}</${Modal}>`}`;
}
