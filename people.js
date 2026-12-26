// people.js：員工帳號、准許的 Google 帳號、驗證過的裝置。只有老闆看得到這幾塊
import { PERMS, accountOf, badAccount, badPassword, sees } from './pass.js?v=18';
import { Auto, Modal, Row, S, ask, backend, html, multi, now, put, save, showTime, storeName, stores, toast, up, useEffect, useState } from './core.js?v=18';
import { StorePick } from './stores.js?v=18';
import { Secret } from './door.js?v=18';

export const permText = (s) => (s.role === 'owner' ? '老闆，全部都可以' : PERMS.filter(([k]) => sees(s, k)).map((x) => x[1]).join('、') || '收件、修機、賣東西、交班');

// 新增員工，或改一個人的名字、密碼、權限
function Person({ s, busyOn, onClose }) {
  const fresh = !s.role, boss = s.role === 'owner', self = s.id && s.id === S.me.id;
  const [f, setF] = useState({ name: s.name || '', account: '', password: '', cost: !!s.cost, report: !!s.report, stock: fresh || !!s.stock, void: !!s.void, off: !!s.off, stores: s.stores || [] });
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const change = (patch) => { setErr(''); setF((o) => ({ ...o, ...patch })); };
  const id = fresh ? accountOf(f.account || f.name) : s.id, uids = busyOn.filter((x) => x.who === s.id && x.id !== S.me.uid).map((x) => x.id); // 他登入中的（不含我自己這一台）
  const done = async () => {
    const name = f.name.trim();
    const bad = (!name && '填一下名字') || (fresh && badAccount(id)) || ((fresh || f.password) && badPassword(f.password, id))
      || (S.staff.some((x) => x.role && x.id !== s.id && x.name === name) && '已經有同名的人了，換個叫法，紀錄才分得出是誰');
    if (bad) return setErr(bad);
    setBusy(true);
    const data = { name, role: s.role || 'staff', cost: f.cost || f.report, report: f.report, stock: f.stock, void: f.void, off: f.off, ...(multi() && { stores: f.stores.length === stores().length ? [] : f.stores }) };
    try {
      if (fresh) {
        await backend.hire(id, data, f.password);
        if (s.id) await backend.commit([{ op: 'delete', path: ['staff', s.id] }]);
      } else {
        await backend.commit([up('staff', id, boss ? { name } : data)]);
        if (f.password) await backend.newPassword(id, f.password, uids);
      }
      onClose();
      toast(fresh ? `${name} 可以登入了，帳號「${id}」` : f.password ? `已儲存，${name} 要用新密碼重新登入` : '已儲存，馬上生效');
    } catch (e) { console.warn(e); setBusy(false); setErr(e.code === 'already-exists' || e.code === 'failed-precondition' ? `帳號「${id}」已經有人用了，換一個` : `沒存進去：${e.code === 'unavailable' ? '連不上網路' : e.code || e.message}`); }
  };
  const fire = async () => {
    if (!(await ask({ title: `刪除 ${s.name} 的帳號？`, body: '他會馬上被登出，之後不能再登入。以前的紀錄和交班都會留著他的名字。', ok: '刪除帳號', red: true }))) return;
    onClose();
    save([{ op: 'delete', path: ['staff', s.id] }, { op: 'delete', path: ['secrets', s.id] }, ...uids.map((u) => ({ op: 'delete', path: ['sessions', u] }))], '帳號已刪除');
  };
  return html`<${Modal} title=${fresh ? '新增員工' : s.name} onClose=${onClose} end=${html`<div class="endcol">${err && html`<p class="alert" role="alert">${err}</p>`}<button class="btn full" disabled=${busy} onClick=${done}>${busy ? '儲存中…' : fresh ? '新增' : '儲存'}</button></div>`}>
    <div class="rows">
      <${Row} label="名字"><input autocomplete="off" maxlength="20" autofocus=${fresh} placeholder="交班和紀錄上會顯示" value=${f.name} onInput=${(e) => change({ name: e.target.value })} /></${Row}>
      <${Row} label="帳號">${fresh ? html`<input autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="20" placeholder=${f.name ? `空著就用「${accountOf(f.name)}」` : '中文、英文都可以'} value=${f.account} onInput=${(e) => change({ account: e.target.value })} />` : html`<p class="static">${s.id}</p>`}</${Row}>
      <${Row} group label=${fresh ? '密碼' : '新密碼'}><${Secret} label=${fresh ? '密碼' : '新密碼'} placeholder=${fresh ? '至少 6 個字' : '不改就空著'} value=${f.password} onInput=${(password) => change({ password })} /></${Row}></div>
    ${boss ? html`<p class="fine">老闆的帳號全部都可以看、可以改。</p>` : html`<h3 class="permhead">可以做什麼</h3><p class="fine">收件、改維修進度、用料、賣東西、交班，每個人都可以。其他的打勾才可以：</p>
      ${PERMS.map(([k, name, about]) => html`<label class="tick" key=${k}><input type="checkbox" checked=${k === 'cost' ? f.cost || f.report : f[k]} disabled=${k === 'cost' && f.report} onChange=${(e) => change({ [k]: e.target.checked })} /><span>${name}<small>${about}</small></span></label>`)}
      <${StorePick} value=${f.stores} onPick=${(list) => change({ stores: list })} />
      ${!fresh && html`<label class="tick"><input type="checkbox" checked=${f.off} onChange=${(e) => change({ off: e.target.checked })} /><span>停用這個帳號<small>馬上登出，不能再進來。之後可以再打開</small></span></label>`}`}
    ${!fresh && !self && html`<p style="padding:4px 0 10px"><button class="plain red" onClick=${fire}>刪除這個帳號</button></p>`}</${Modal}>`;
}

export function People() {
  const [who, setWho] = useState(null), [devices, setDevices] = useState([]), [on, setOn] = useState([]), [gates, setGates] = useState([]), [mail, setMail] = useState('');
  useEffect(() => {
    const quiet = (e) => console.warn(e), stops = [backend.watchList('devices', setDevices, quiet), backend.watchList('sessions', setOn, quiet), backend.watchList('gates', setGates, quiet)];
    return () => stops.forEach((stop) => stop());
  }, []);
  const staff = S.staff.filter((s) => s.role).sort((a, b) => (b.role === 'owner') - (a.role === 'owner') || (a.addedAt || 0) - (b.addedAt || 0)), names = S.staff.filter((s) => !s.role);
  const good = /^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(mail.trim());
  const addGate = () => { const id = mail.trim().toLowerCase(); save([put('gates', id, { at: now() })], `${id} 可以用來驗證裝置了`); setMail(''); };
  const dropGate = async (g) => { if (await ask({ title: `移除 ${g.id}？`, body: '之後不能再用它驗證新的裝置。已經驗證過的裝置不受影響，要一起停就到下面移除裝置。', ok: '移除', red: true })) save([{ op: 'delete', path: ['gates', g.id] }], '已移除'); };
  const dropName = async (s) => { if (await ask({ title: `移除 ${s.name}？`, body: '交班時就選不到他了，以前的交班紀錄會留著。', ok: '移除', red: true })) save([{ op: 'delete', path: ['staff', s.id] }], '已移除'); };
  const using = (d) => on.filter((x) => x.by === d.id).sort((a, b) => b.at - a.at), end = (d) => using(d).map((x) => ({ op: 'delete', path: ['sessions', x.id] }));
  const kick = (d) => save(end(d), `${d.label} 已登出`);
  const dropDevice = async (d) => { if (await ask({ title: `移除「${d.label}」？`, body: '會馬上登出，那台要重新用 Google 驗證才能再登入。', ok: '移除', red: true })) save([{ op: 'delete', path: ['devices', d.id] }, ...end(d)], '已移除'); };
  return html`<div class="sheet"><div class="sec"><h3>員工帳號<button class="btn small" disabled=${S.dirty !== 0} onClick=${() => setWho({})}>新增員工</button></h3>
      <p class="fine">${S.dirty !== 0 ? `正在把舊資料裡的成本收起來${S.dirty ? `（剩 ${S.dirty} 筆）` : ''}，好了才能加員工。等太久就重新整理這一頁。` : '每個人用自己的帳號密碼進後台，可以看什麼、改什麼分開設定，改了馬上生效。'}</p>
      ${staff.map((s) => html`<div class="who-row" key=${s.id}><div><p><b>${s.name}</b>${s.off ? '（停用中）' : s.id === S.me.id ? '（你）' : ''}</p><p>帳號 ${s.id}</p><p>${permText(s)}${s.role !== 'owner' && s.stores?.length && multi() ? `，在${s.stores.map(storeName).join('、')}` : ''}</p></div><button class="btn small line" aria-label=${`設定 ${s.name}`} onClick=${() => setWho(s)}>設定</button></div>`)}
      ${names.map((s) => html`<div class="who-row" key=${s.id}><div><p>${s.name}</p><p>還沒有帳號，只有交班時選得到</p></div><span class="acts tight"><button class="btn small line" disabled=${S.dirty !== 0} onClick=${() => setWho(s)}>給他帳號</button><button class="btn small line" onClick=${() => dropName(s)}>移除</button></span></div>`)}</div></div>
    <div class="sheet"><div class="sec"><h3>准許的 Google 帳號</h3><p class="fine">每台裝置第一次進後台，要用這裡的 Google 帳號驗證一次。你自己的不用加。員工要用自己的手機，就把他的 Gmail 加進來。</p>
      <p class="note warn">店裡共用的電腦不要登入你自己的 Google。員工可以從同一個瀏覽器打開你的 Gmail 和資料庫，權限就等於沒設。請用另一個店用的 Gmail 驗證。</p>
      ${gates.map((g) => html`<div class="who-row" key=${g.id}><p>${g.id}</p><button class="btn small line" onClick=${() => dropGate(g)}>移除</button></div>`)}
      <div class="addstaff"><input type="email" autocomplete="off" placeholder="例：shop@gmail.com" aria-label="准許的 Google 帳號" value=${mail} onInput=${(e) => setMail(e.target.value)} onKeyDown=${(e) => e.key === 'Enter' && good && addGate()} /><button class="btn" disabled=${!good} onClick=${addGate}>加入</button></div></div></div>
    <div class="sheet"><div class="sec"><h3>驗證過的裝置</h3><p class="fine">名稱可以改，之後比較好認。手機掉了或員工離職，把那台移除。</p>
      ${[...devices].sort((a, b) => (b.at || 0) - (a.at || 0)).map((d) => { const [s] = using(d), name = s && (S.staff.find((x) => x.id === s.who)?.name || s.who), here = d.id === S.me.dev; return html`<div class="who-row device" key=${d.id}><div><${Auto} value=${d.label} maxlength="40" aria-label="裝置名稱" onSave=${(label) => (label ? save([up('devices', d.id, { label })], '已儲存') : false)} /><p>${s ? `${name} 登入中，${showTime(s.at)} 開始` : '沒有人登入'}${here ? '（就是這台）' : ''}</p><p>用 ${d.gate} 驗證</p></div>${!here && html`<span class="acts tight">${s && html`<button class="btn small line" onClick=${() => kick(d)}>登出</button>`}<button class="btn small line" onClick=${() => dropDevice(d)}>移除</button></span>`}</div>`; })}
      ${!devices.length && html`<p class="fine">還沒有。</p>`}</div></div>
    ${who && html`<${Person} key=${who.id || 'new'} s=${who} busyOn=${on} onClose=${() => setWho(null)} />`}`;
}
