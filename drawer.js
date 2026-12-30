// drawer.js：錢櫃和交班。老闆在「報表」的日報裡用；店員的選單上直接就是「交班」。
import { ALL, Chips, DateIn, Head, Modal, NumberDialog, PayBy, Row, S, amt, ask, backend, can, cx, dayAt, gone, html, midnight, money, multi, myName, myStores, now, nowT, payName, put, quit, save, showDate, showTime, tagOf, toNum, up, useEffect, useState, wall, ymd } from './core.js?v=39';
import { SOON, bizDay, cashOp, closeOf, counts, drawerNow, gapOf, gapText, passed, recount, redate, splitText, when } from './money.js?v=39';

const clock = (t) => showTime(t).split(' ')[1];
const WD = '日一二三四五六';
const dayName = (date) => `${showDate(date)}（${WD[wall(date).getUTCDay()]}）`;

// ═════════ 交班 ═════════

const SHIFTS = ['早班', '晚班', '全天'];
// 這次大概是哪一班：只有一班的店一直是全天；今天交過早班，接著就是晚班；不然看時間，下午五點以前算早班
const nextShift = () => {
  const last = counts().find((c) => c.kind === 'close');
  if (last?.shift === '全天') return '全天';
  if (closeOf(bizDay())?.shift === '早班') return '晚班';
  return wall(nowT() - 5 * 36e5).getUTCHours() < 12 ? '早班' : '晚班';
};
export const crew = (c) => [c.shift, c.who].filter(Boolean).join(' ');

// 填實際數到多少，記下跟「該有」差多少、是誰數的。店員填完才看得到差額
export function CloseDialog({ onClose }) {
  const d = drawerNow(), seen = nowT(), boss = S.role === 'owner', date = bizDay();
  const people = boss ? [...new Set([myName(), ...S.staff.filter((x) => !x.off).map((x) => x.name)])] : [myName()];
  const [far, setFar] = useState(false);
  useEffect(() => { backend.reach().then((ok) => setFar(!ok)); }, []);
  const [f, setF] = useState({ shift: nextShift(), count: '', take: '', who: people.length === 1 ? people[0] : '', extra: false, name: '', note: '' }), [err, setErr] = useState('');
  const change = (patch) => { setErr(''); setF((o) => ({ ...o, ...patch })); };
  const blind = d.secret && !can('cost'); // 這一班付過貨款，又看不到成本：只記下數到多少
  const n = toNum(f.count), take = toNum(f.take) || 0, off = n == null || blind ? null : n - d.due, name = f.extra ? f.name.trim() : f.who;
  const done = async () => {
    if (n == null) return setErr('先填實際數到多少');
    if (take > n) return setErr('收走的比數到的還多，看一下有沒有打錯');
    if (!name) return setErr('選一下是誰交班');
    // 差很多通常是打錯。只請他再看一次，不說該有多少
    const gap = blind ? 0 : Math.abs(n - d.due);
    if (gap >= 500 && gap > Math.abs(d.due) * 0.3 && !(await ask({ title: `錢櫃有 ${money(n)}，對嗎？`, body: '跟系統算的差滿多的，再看一眼有沒有少打或多打一個數字。沒錯的話照樣交班。', ok: '沒錯，交班', no: '回去改' }))) return;
    onClose();
    // 算到按下去那一刻為止：之後（例如再確認一次的時候）別台才收的錢，算下一班的。
    // 也不能比算進去的任何一筆早，不然那筆下一班會再算一遍
    const at = Math.min(seen + SOON, Math.max(seen, ...d.rows.map((e) => e.at), ...d.marks.map((e) => e.at))), id = backend.newId();
    // 交班紀錄大家都看得到，所以只寫大家本來就知道的；廠商退款、付貨款的真正數字放在 costs
    const sums = { cashIn: d.in, cashOut: d.out, added: d.add, due: d.due, off, bankIn: d.bankIn, bankBy: d.bankBy };
    const ops = [put('closes', id, { kind: 'close', shift: f.shift, date, at, start: d.keep, taken: d.take, ...d.open, ...(d.secret ? { due: null, off: null, secret: true } : { due: d.due, off }), count: n, take, keep: n - take, who: name, by: myName(), acct: S.me.id, note: f.note.trim(), createdAt: now() })];
    if (!blind && (d.secret || d.bankIn !== d.open.bankIn)) ops.push({ op: 'merge', path: ['costs', 'closes_' + id], data: sums });
    if (boss && f.extra && !people.includes(name)) ops.push(put('staff', 'n-' + backend.newId(), { name, addedAt: now() }));
    save(ops, `${f.shift}交班完成，${blind ? `記下 ${money(n)}` : off ? `錢櫃${gapText(off)}` : '金額剛剛好'}`);
    // 下一班的人要用自己的帳號，紀錄才不會記到別人頭上
    if (!boss && (await ask({ title: blind ? '交班完成' : `交班完成，錢櫃${off ? gapText(off) : '剛剛好'}`, body: `${blind ? '這一班從錢櫃付過貨款，差多少由老闆對。' : ''}換下一班的人用自己的帳號登入嗎？`, ok: '換人登入' }))) quit();
  };
  return html`<${Modal} title=${`交班 ${dayName(date)}`} onClose=${onClose} end=${html`<div class="endcol">${err && html`<p class="alert" role="alert">${err}</p>`}<button class="btn full" onClick=${done}>完成交班</button></div>`}>
    ${(S.error || S.stuck || S.cold || far) && html`<p class="alert" style="margin-bottom:12px">現在連不上資料庫，別台剛收的錢可能還沒算進來，差多少先不要當真。</p>`}
    <div class="shifts"><${Chips} options=${SHIFTS} value=${f.shift} onPick=${(shift) => shift && change({ shift })} /></div>
    <label><p style="margin-bottom:8px">錢櫃實際數到多少</p><input class="big-in" inputmode="numeric" autofocus value=${f.count} onInput=${(e) => change({ count: amt(e.target.value) })} /></label>
    ${boss && n != null && html`<p class=${cx('gap', off < 0 && 'alert')} role="status">該有 ${money(d.due)}，${off ? html`<b>${gapText(off)}</b>` : '剛剛好'}</p>`}
    <div class="rows" style="padding:8px 0">
      <${Row} label="收走多少" hint=${n != null && take <= n ? `留給下一班 ${money(n - take)}` : ''}><input class="n" inputmode="numeric" placeholder="都留在錢櫃就空著" value=${f.take} onInput=${(e) => change({ take: amt(e.target.value) })} /></${Row}>
      <${Row} group label="交班人員">${boss ? html`<div class="chips">${people.map((x) => html`<button type="button" key=${x} aria-pressed=${!f.extra && f.who === x ? 'true' : 'false'} onClick=${() => change({ who: x, extra: false })}>${x}</button>`)}<button type="button" aria-pressed=${f.extra ? 'true' : 'false'} onClick=${() => change({ extra: !f.extra })}>加人</button></div>${f.extra && html`<input class="under" autofocus maxlength="20" placeholder="名字，下次就選得到" aria-label="新的交班人員名字" value=${f.name} onInput=${(e) => change({ name: e.target.value })} />`}` : html`<p class="static">${people[0]}</p>`}</${Row}>
      <${Row} label="備註"><input maxlength="100" placeholder="選填，例：找錯錢" value=${f.note} onInput=${(e) => change({ note: e.target.value })} /></${Row}></div></${Modal}>`;
}

// 放零錢進去，或是從錢櫃收走
function CashDialog({ onClose, e }) {
  const [f, setF] = useState({ kind: e?.kind || 'take', amount: String(e?.amount ?? ''), note: e?.note || '' });
  const change = (patch) => setF((o) => ({ ...o, ...patch })), n = toNum(f.amount);
  const done = () => { if (!n) return; onClose(); save([e ? up('drawer', e.id, { kind: f.kind, amount: n, note: f.note.trim() }) : cashOp(f.kind, n, f.note.trim())], f.kind === 'take' ? `記下收走 ${money(n)}` : `記下放進 ${money(n)}`); };
  const drop = () => { onClose(); save([up('drawer', e.id, { deleted: true, gone: gone() })], '已刪除'); };
  return html`<${Modal} title=${e ? '修改' : '收走或放進錢櫃'} onClose=${onClose} end=${html`${e && can('void') && html`<button class="btn line" onClick=${drop}>刪除</button>`}<button class="btn full" disabled=${!n} onClick=${done}>${e ? '儲存' : '記下來'}</button>`}>
    <${Chips} options=${['take', 'add']} value=${f.kind} onPick=${(kind) => kind && change({ kind })} names=${(k) => (k === 'take' ? '從錢櫃收走' : '放錢進錢櫃')} />
    <label><p style="margin:12px 0 8px">多少錢</p><input class="big-in" inputmode="numeric" autofocus value=${f.amount} onInput=${(x) => change({ amount: amt(x.target.value) })} onKeyDown=${(x) => x.key === 'Enter' && done()} /></label>
    <div class="rows" style="padding:8px 0"><${Row} label="備註"><input maxlength="60" placeholder=${f.kind === 'take' ? '例：老闆收走、拿去存' : '例：補零錢'} value=${f.note} onInput=${(x) => change({ note: x.target.value })} /></${Row}></div>
    <p class="fine">只會改「錢櫃該有」的金額，不算收入也不算支出。</p></${Modal}>`;
}

const SPEND = ['房租', '水電', '薪水', '運費', '餐飲', '廣告', '工具', '其他'];
// 記雜支。現金的從錢櫃扣，大家交班時看得到；轉帳的只有看得到報表的人知道
export function Expense({ e = {}, day = nowT(), onClose }) {
  const boss = can('report');
  const [f, setF] = useState({ amount: String(e.amount ?? ''), cat: e.cat || '其他', note: e.note || '', date: e.date || (day < midnight(nowT()) ? ymd(day) : ''), pay: e.pay || 'cash', early: false }), date = f.date || ymd(); // 沒選日期就是今天，開著過了半夜也對
  const change = (patch) => setF((o) => ({ ...o, ...patch })), n = toNum(f.amount);
  const which = S.store === ALL && multi() && !e.id, [where, setWhere] = useState(null); // 全部一起看的時候，要選是哪一家店花的
  // 剛交完班才想到前一班付過的：要算在前一班，不然兩班的差額都會錯
  // 補記以前的，那天交過兩次班以上也要選，不然一律算在中午那一班
  // open：過了半夜、晚班還沒交，補記昨天的，這一班也算昨天。改舊的只有換到別天才問
  const cur = date === ymd(), skip = (e.id && (cur || date === e.date)) || f.pay === 'bank' || (which && where == null), list = skip ? [] : counts(which ? where : e.id ? e.store || '' : undefined);
  const open = !cur && date === bizDay() && list[0] && ymd(list[0].at) === date && !['晚班', '全天'].includes(list[0].shift) ? list[0] : null, shifts = list.filter((c) => c.kind === 'close' && (cur ? ymd(c.at) : c.date) === date);
  const late = shifts.length > (cur || open ? 0 : 1), last = late && (shifts.find((c) => c.id === f.early) || (cur || open ? null : shifts.find((c) => c.at - (list[list.indexOf(c) + 1]?.at || 0) > 18e5) || shifts[0])); // 沒選就是最後一班。連按兩次交班的那種空的班不算
  const then = last ? Math.min(last.at, dayAt(date, 24)) - 1e3 : open ? open.at + 1e3 : 0;
  const home = (pay) => (pay === 'bank' ? 'expenses' : 'drawer');
  const done = () => {
    if (!n || (which && where == null)) return;
    onClose();
    const { pay } = f, data = { amount: n, cat: f.cat, note: f.note.trim(), date, ...(pay === 'bank' ? { pay } : { kind: 'out' }) };
    const fresh = () => put(home(pay), backend.newId(), { ...data, ...(e.id ? { store: e.store || '' } : which && { store: where }), by: e.by || myName(), madeAt: then || (e.id && date <= ymd(e.madeAt || e.createdAt) ? e.madeAt || e.createdAt : nowT()), createdAt: now() });
    save(!e.id ? [fresh()] : pay === e.pay ? [up(home(pay), e.id, { ...data, ...(then ? { madeAt: then } : redate(date, e.madeAt || e.createdAt)) })] : [up(home(e.pay), e.id, { deleted: true }), fresh()], e.id ? '已儲存' : `已記下 ${f.cat} ${money(n)}`);
  };
  const drop = () => { onClose(); save([up(home(e.pay), e.id, { deleted: true, gone: gone() })], '已刪除'); };
  return html`<${Modal} title=${e.id ? '修改雜支' : '記雜支'} onClose=${onClose} end=${html`${e.id && can('void') && html`<button class="btn line" onClick=${drop}>刪除</button>`}<button class="btn full" disabled=${!n || (which && where == null)} onClick=${done}>${e.id ? '儲存' : '記下來'}</button>`}>
    ${which && html`<p style="margin-bottom:8px">哪一家店</p><div class="chips" style="margin-bottom:14px">${myStores().filter((x) => !x.off).map((x) => html`<button type="button" key=${x.id} aria-pressed=${where === x.id ? 'true' : 'false'} onClick=${() => setWhere(x.id)}>${x.name}</button>`)}</div>`}
    <label><p style="margin-bottom:8px">花了多少</p><input class="big-in" inputmode="numeric" autofocus value=${f.amount} onInput=${(x) => change({ amount: amt(x.target.value) })} onKeyDown=${(x) => x.key === 'Enter' && done()} /></label>
    <div class="rows" style="padding:10px 0"><${Row} group label="類別"><${Chips} options=${boss ? SPEND : SPEND.filter((x) => x !== '薪水' && x !== '房租')} value=${f.cat} onPick=${(cat) => change({ cat: cat || '其他' })} /></${Row}>
      ${boss && html`<${Row} group label="怎麼付" hint=${f.pay === 'bank' ? '只有看得到報表的人知道，錢櫃不會變' : '從錢櫃拿的，交班的人看得到這筆'}>${e.id && !can('void') ? html`<p class="static">${payName(f.pay)}</p>` : html`<${PayBy} out value=${f.pay} onPick=${(pay) => change({ pay })} />`}</${Row}>`}
      ${late && html`<${Row} group label="哪一班付的" hint=${last ? `算在${crew(last)}，現在的錢櫃不會變` : '會從現在的錢櫃扣'}><${Chips} options=${[...(cur || open ? ['now'] : []), ...shifts.map((c) => c.id)]} value=${last ? last.id : 'now'} names=${(k) => { const c = shifts.find((x) => x.id === k); return c ? `${shifts.filter((x) => x.shift === c.shift).length > 1 ? `${c.shift || ''} ${clock(c.at)} `.trimStart() : c.shift || clock(c.at)}${cur || open ? '交班以前' : ''}`.trim() : '這一班'; }} onPick=${(k) => k && change({ early: k })} /></${Row}>`}
      <${Row} label="項目"><input maxlength="60" placeholder=${boss ? '例：12 月店租' : '例：便當、寄件'} value=${f.note} onInput=${(x) => change({ note: x.target.value })} /></${Row}>
      <${Row} label="日期" hint=${f.pay === 'bank' || cur || late ? '' : passed(when(date, e.madeAt || e.createdAt), which ? where || '' : e.id ? e.store || '' : undefined) ? '那天的錢櫃數過了，這筆不會從現在的錢櫃扣。錢是今天拿的，日期就選今天' : '從那天到現在還沒交過班，會從現在的錢櫃扣'}><${DateIn} value=${date} onPick=${(to) => change({ date: to === ymd() ? '' : to })} /></${Row}></div></${Modal}>`;
}

// ═════════ 畫面 ═════════

const Sum = ({ name, v, strong, children }) => html`<div class=${cx('sumline', strong && 'strong')}><span>${name}${children}</span><b class="n">${v}</b></div>`;

// 錢櫃該有多少、怎麼算出來的、交班按鈕。blind：店員交班前不寫該有多少，先數再對
export function DrawerBox({ setDlg, blind }) {
  const d = drawerNow(), first = !d.base || d.base.kind === 'open', day = d.base && d.base.date !== ymd() ? showDate(d.base.date) + ' ' : '';
  return html`<div class="sec"><h3>錢櫃</h3>
    <${Sum} name=${first ? `${day}開店時` : `${day}${crew(d.base)}留下`} v=${money(d.keep)}>${first && can('void') && html` <button class="plain" onClick=${() => setDlg('open')}>${d.base ? '改' : '填一下有多少'}</button>`}${!d.base && !can('void') && html`<small class="muted">　請老闆先填開店時有多少</small>`}</${Sum}>
    ${!blind && html`${(d.in !== 0 || !d.rows.length) && html`<${Sum} name="收現金" v=${(d.in > 0 ? '+' : '') + money(d.in)} />`}${d.out > 0 && html`<${Sum} name="付現金" v=${'-' + money(d.out)} />`}${d.add > 0 && html`<${Sum} name="放進錢櫃" v=${'+' + money(d.add)} />`}${d.take > 0 && html`<${Sum} name="收走" v=${'-' + money(d.take)} />`}
      <${Sum} strong name="錢櫃該有" v=${money(d.due)} />
      ${d.due < 0 && html`<p class="fine">是負的，代表有些錢不是從錢櫃付的。把那筆改成「轉帳」，或按「收走、放錢」補記放進去的錢。</p>`}`}
    <div class="acts" style="padding:8px 0 14px"><button class="btn" onClick=${() => setDlg('close')}>交班</button><button class="btn line" onClick=${() => setDlg('cash')}>收走、放錢</button></div></div>`;
}

// 交班紀錄，點開看那一班收了多少、付了多少
export function CloseList({ rows, setDlg }) {
  const [all, setAll] = useState(false);
  if (!rows.length) return null;
  const off = rows.reduce((a, c) => a + (c.off || 0), 0), each = new Map();
  for (const c of rows) each.set(c.who, (each.get(c.who) || 0) + (c.off || 0));
  const who = [...each].filter((x) => x[1]).map(([name, v]) => `${name}${gapText(v)}`);
  return html`<div class="sec"><h3>交班紀錄${rows.length > 1 && html`<span class="muted">合計${gapText(off)}</span>`}</h3>
    ${rows.length > 1 && who.length > 0 && html`<p class="fine">${who.join('，')}</p>`}
    ${rows.slice(0, all ? 400 : 8).map((c) => html`<div class="entry" key=${c.id}><span class="n">${showDate(c.date)}</span><div><p><button class="plain" onClick=${() => setDlg(c)}>${crew(c)}</button></p><p class="l2">${tagOf(c) && `${tagOf(c)}，`}${clock(c.at)}${c.cashIn == null ? '' : `，這班收 ${money(c.cashIn + (c.bankIn || 0))}`}</p><p class="l2">數到 ${money(c.count)}${c.take ? `，收走 ${money(c.take)}` : ''}</p>${c.note && html`<p class="l2">${c.note}</p>`}${(() => { const r = recount(c); return r && html`<p class="l2">交班後補記、改過帳，現在算是${gapText(r.off)}</p>`; })()}</div>${c.off == null && c.secret ? html`<span class="muted">老闆對</span>` : html`<b class=${cx('n', c.off < 0 && 'alert')}>${gapText(c.off)}</b>`}</div>`)}
    ${rows.length > 8 && !all && html`<p style="padding:10px 0 14px"><button class="plain" onClick=${() => setAll(true)}>看全部 ${rows.length} 筆</button></p>`}</div>`;
}
function CloseDetail({ c, onClose }) {
  const drop = async () => { onClose(); if (await ask({ still: () => S.closes.some((x) => x.id === c.id && !x.voided), title: '作廢這次交班？', body: `${showDate(c.date)} ${crew(c)}數的 ${money(c.count)} 會拿掉，錢櫃該有的金額會從再上一次交班開始算。`, ok: '作廢', red: true })) save([up('closes', c.id, { voided: true, gone: gone() })], '這次交班已作廢'); };
  return html`<${Modal} title=${`${dayName(c.date)}${c.shift || '交班'}`} onClose=${onClose} end=${S.role === 'owner' && html`<button class="btn line" onClick=${drop}>作廢這次交班</button>`}>
    ${c.cashIn != null && html`<${Sum} name="接班時" v=${money(c.start)} /><${Sum} name="收現金" v=${(c.cashIn > 0 ? '+' : '') + money(c.cashIn)} />${c.cashOut > 0 && html`<${Sum} name="付現金" v=${'-' + money(c.cashOut)} />`}${c.added > 0 && html`<${Sum} name="放進錢櫃" v=${'+' + money(c.added)} />`}${c.taken > 0 && html`<${Sum} name="中途收走" v=${'-' + money(c.taken)} />`}`}
    ${c.due != null && html`<${Sum} strong name="錢櫃該有" v=${money(c.due)} />`}<${Sum} name="實際數到" v=${money(c.count)} />${c.due != null ? html`<${Sum} strong name="差額" v=${gapText(c.off)} />` : html`<p class="fine">這一班從錢櫃付過貨款，該有多少、差多少由老闆對。</p>`}
    <${Sum} name="交班時收走" v=${money(c.take)} /><${Sum} name="留給下一班" v=${money(c.keep)} />
    <div class="rows" style="padding:8px 0">${c.bankIn > 0 && html`<${Row} group label="沒進錢櫃的"><p class="static">${c.bankBy ? splitText(c.bankBy) : `轉帳或刷卡收了 ${money(c.bankIn)}`}</p></${Row}>`}<${Row} group label="交班人員"><p class="static">${c.who}</p></${Row}><${Row} group label="時間"><p class="static">${showTime(c.at)}</p></${Row}><${Row} group label="登入帳號"><p class="static">${c.acct || c.mail || c.by}</p></${Row}>${c.note && html`<${Row} group label="備註"><p class="static">${c.note}</p></${Row}>`}</div></${Modal}>`;
}

export function DrawerDialogs({ dlg, onClose, day }) {
  const openAs = (n) => { const at = midnight(nowT()); onClose(); save([put('closes', backend.newId(), { kind: 'open', date: ymd(), at, due: null, count: n, off: null, take: 0, keep: n, who: myName(), by: myName(), acct: S.me.id, note: '', createdAt: now() })], `開店時 ${money(n)}，之後會自動算`); };
  if (dlg === 'close') return html`<${CloseDialog} onClose=${onClose} />`;
  if (dlg === 'cash') return html`<${CashDialog} onClose=${onClose} />`;
  if (dlg === 'open') return html`<${NumberDialog} title="開店時錢櫃有多少" label="今天開店、還沒收錢之前的金額" start=${counts()[0]?.keep ?? ''} ok="就從這裡開始算" onClose=${onClose} onDone=${openAs} />`;
  if (dlg === 'spend') return html`<${Expense} day=${day} onClose=${onClose} />`;
  if (dlg?.kind === 'close') return html`<${CloseDetail} c=${dlg} onClose=${onClose} />`;
  if (dlg?.kind === 'add' || dlg?.kind === 'take') return html`<${CashDialog} e=${dlg} onClose=${onClose} />`;
  if (dlg?.id) return html`<${Expense} e=${dlg} onClose=${onClose} />`;
  return null;
}

// 一筆一筆的錢。day：同一天的只要寫幾點
export const MoneyRow = ({ e, day, setDlg }) => {
  const v = e.in - e.out, mine = e.edit && (can('void') || e.edit.by === myName()); // 別人記的，沒有「作廢和刪除」的權限不能改
  return html`<div class="entry"><span class="n">${day ? (e.day ? '' : clock(e.t)) : showDate(e.t)}</span><div><p>${e.href ? html`<a href=${e.href}>${e.what}</a>` : mine ? html`<button class="plain" onClick=${() => setDlg(e.edit)}>${e.what || e.kind}</button>` : e.what || e.kind}</p><p class="l2">${[tagOf(e), e.kind, e.who, e.bank && !(e.edit && !e.edit.madeAt) && payName(e.by)].filter(Boolean).join('，')}</p>${e.note && html`<p class="l2">${e.note}</p>`}</div><b class=${cx('n', v < 0 && 'alert')}>${v > 0 ? '+' : ''}${money(v)}</b></div>`;
};

// 「交班」頁：給看不到報表的人用
export function Daily() {
  const [dlg, setDlg] = useState('');
  const d = drawerNow(), date = bizDay(), done = closeOf(date), past = counts().filter((c) => c.kind === 'close').slice(0, 60);
  return html`<section class="list wide-page"><${Head} title="交班" action=${html`<button class="btn line" onClick=${() => setDlg('spend')}>記雜支</button>`} />
    <div class="cols">
      <div class="sheet"><div class="top" data-tint=${!done ? 'yellow' : done.off == null ? 'grey' : done.off < 0 ? 'pink' : 'green'}><div class="top-row">${done && html`<span class="big mid">${money(done.count)}</span>`}<div class="who" style=${done ? '' : 'text-align:left'}><h2>${done ? `${done.shift || ''}已交班` : `${dayName(date)}還沒交班`}</h2><p>${done ? `${done.who} ${clock(done.at)}，${gapOf(done)}` : '把錢櫃的現金數一遍，再按交班'}</p></div></div></div>
        <${DrawerBox} setDlg=${setDlg} blind /></div>
      <div class="sheet"><div class="sec"><h3>這一班的現金</h3>${d.secret && !can('cost') && html`<p class="fine">這一班從錢櫃付過貨款。金額只有老闆看得到，數完照樣交班，差多少由老闆對。</p>`}${d.rows.map((e, i) => html`<${MoneyRow} key=${i} e=${e} day=${ymd(e.t) === ymd()} setDlg=${setDlg} />`)}${!d.rows.length && html`<p class="fine">還沒有現金進出。</p>`}</div></div>
      ${past.length > 0 && html`<div class="sheet"><${CloseList} rows=${past} setDlg=${setDlg} /></div>`}
    </div><${DrawerDialogs} dlg=${dlg} onClose=${() => setDlg('')} /></section>`;
}
