// demo.js：示範模式（admin.html?demo）。全部是假資料，只存在這個瀏覽器，不會連到真的資料庫。
import { SELL_WORDS, SHOP_NAME, TENANT, keyOf, shopKey } from './config.js?v=39';
import { mark, markOf } from './idphoto.js?v=39';
import { DEMO_NAME, DEMO_STORES } from './shop.js?v=39';
import { HIDDEN, cut, hideCosts } from './costs.js?v=39';
import { PERMS, accountOf, sees } from './pass.js?v=39';

const TWO = /[?&]stores/.test(location.search); // ?demo&stores：兩家店的樣子
const KEY = shopKey(TWO ? 'shiji-demo-8-two' : 'shiji-demo-8'), BOX = Object.fromEntries(['intakes', 'sells', 'orders', 'idpics', 'shelf', 'mallpics'].map((k) => [k, shopKey(`shiji-demo-${k}${TWO ? '-two' : ''}`)])), WHO = shopKey('shiji-demo-who');
// ?demo&staff：看員工登入後的樣子，?demo&staff=cost,void 可以指定權限。?demo&door=google、first、login：看進門的畫面
const ASK = new URLSearchParams(location.search), STAFF = ASK.has('staff'), DAY = 864e5;
const DEMO_PASS = 'demo1234';
// 商城的示範商品：編號、顏色、說明
const WARES = { h1: ['phone', '#5B4B6E', '螢幕、電池都是原裝，右下角有一點小碰傷。附充電線，保固 90 天。'], h2: ['phone', '#23303C', '功能全部測過正常，電池健康度 84%。'], h5: ['phone', '#2E3338', '福利品，幾乎沒用過，盒子配件都在。'], p15: ['glass', '#DCE8EE', '滿版 9H 玻璃貼，店裡免費幫你貼。'], p17: ['cable', '#EDEBE6', '編織線，快充 60W。'] };
// 租用的店（?demo&s=代號）：&lease=soon、late、read、shut 看快到期、過期、只能看、鎖住的樣子
const LEASE = { name: DEMO_NAME, fee: 500, pay: '轉帳後把末五碼傳 LINE 給拾機：timetide_3c', until: new Date().setHours(23, 59, 59, 0) + ({ soon: 5, late: -3, read: -12, shut: -70 }[ASK.get('lease')] ?? 38) * DAY };
const at = (days, h = 14, m = 0) => { const d = new Date(Date.now() - days * DAY); d.setHours(h, m, 0, 0); return Math.min(d.getTime(), Date.now() - 6e4); };
const ymd = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const no = (t, n) => ymd(t).slice(2).replace(/-/g, '') + '-' + String(n).padStart(2, '0');

function seed() {
  const customers = [
    ['c1', '陳志豪', '0900000678', 'howard_c', ''], ['c2', '林雅婷', '0900000105', '', '習慣用 LINE 聯絡'],
    ['c3', '張先生', '0900000520', '', ''], ['c4', '王小姐', '0900000309', 'mimi.w', ''],
    ['c5', '李建宏', '0900000841', '', '隔壁麵店老闆'], ['c6', '黃太太', '0900000236', '', ''],
    ['c7', '吳同學', '0900000417', 'wu_0417', ''], ['c8', '周先生', '0900000963', '', ''],
    ['c9', '許先生', '0900000214', '', ''], ['c10', '鄭小姐', '0900000377', '', ''], ['c11', '謝先生', '0900000592', '', ''],
    ['c12', '郭太太', '0900000638', '', ''], ['c13', '洪同學', '0900000745', '', ''], ['c14', '曾先生', '0900000886', '', ''],
  ].map(([id, name, phone, line, note], i) => ({ id, name, phone, line, note, createdAt: at(200 - i * 12), updatedAt: at(i) }));

  const parts = [
    ['p1', 'iPhone 13 螢幕（原廠拆機）', '螢幕', 'iPhone 13', 3, 5, 2100, 3600, 'A1'],
    ['p2', 'iPhone 13 Pro 螢幕（原廠拆機）', '螢幕', 'iPhone 13 Pro', 1, 2, 4200, 6500, 'A1'],
    ['p3', 'iPhone 14 螢幕（副廠 OLED）', '螢幕', 'iPhone 14', 4, null, 1500, 3200, 'A2'],
    ['p4', 'iPhone 15 Pro 螢幕（原廠拆機）', '螢幕', 'iPhone 15 Pro', 0, 1, 6800, 9800, 'A2'],
    ['p5', 'iPhone 12／12 Pro 螢幕（副廠 OLED）', '螢幕', 'iPhone 12、iPhone 12 Pro', 5, null, 1100, 2600, 'A2'],
    ['p6', 'iPhone 11 電池', '電池', 'iPhone 11', 6, null, 280, 990, 'B1'],
    ['p7', 'iPhone 12 電池', '電池', 'iPhone 12', 4, null, 320, 1190, 'B1'],
    ['p8', 'iPhone 13 電池', '電池', 'iPhone 13', 2, 4, 360, 1290, 'B1'],
    ['p9', 'iPhone 14 Pro 電池', '電池', 'iPhone 14 Pro', 5, 0, 480, 1590, 'B1'],
    ['p10', 'iPhone 12 充電孔排線', '充電孔', 'iPhone 12', 3, null, 260, 1200, 'C1'],
    ['p11', 'Samsung S23 Type-C 充電小板', '充電孔', 'Galaxy S23', 2, null, 350, 1400, 'C1'],
    ['p12', 'iPhone 13 Pro 後鏡頭玻璃', '鏡頭', 'iPhone 13 Pro、iPhone 13 Pro Max', 8, null, 60, 600, 'C2'],
    ['p13', 'iPhone 14 背蓋玻璃（黑）', '背蓋', 'iPhone 14', 2, null, 420, 1800, 'D1'],
    ['p14', '螢幕防水膠（通用）', '耗材', '', 24, 10, 15, null, '工作桌'],
    ['p15', 'iPhone 13／14 滿版玻璃貼', '配件', '', 18, null, 45, 390, '櫃台'],
    ['p16', 'iPhone 15 滿版玻璃貼', '配件', '', 9, null, 45, 390, '櫃台'],
    ['p17', 'Type-C 快充線 1 米', '配件', '', 12, null, 60, 290, '櫃台'],
    ['p18', '20W 充電頭', '配件', '', 3, 5, 150, 490, '櫃台'],
    ['p19', '防摔手機殼（透明）iPhone 13', '配件', '', 6, null, 80, 450, '牆面'],
  ].map(([id, name, cat, fit, qty, keep, cost, price, place], i) => ({ id, name, cat, fit, qty, min: 0, ...(keep != null && { keep }), ...(id === 'p8' && { ordered: { qty: 2, at: at(2, 15), by: '店長' } }), cost, price, place, vendorId: cat === '配件' ? 'v2' : 'v1', vendor: '', note: '', createdAt: at(120), updatedAt: at(i) }));

  const T = (id, d, n, status, customerId, brand, model, issues, desc, more = {}) => {
    const c = customers.find((x) => x.id === customerId);
    const createdAt = at(d, 11 + (n * 2) % 8, (n * 17) % 60);
    return { id, no: no(createdAt, n), status, customerId, name: c.name, phone: c.phone, brand, model, color: '', imei: '', issues, desc, parts: [], price: null, deposit: null, extraCost: null, warrantyDays: 180, passcode: '', note: '', log: [{ s: 'check', t: createdAt, by: '店長' }], createdAt, updatedAt: createdAt, from: 'shop', ...more };
  };
  const use = (pid, qty = 1) => { const p = parts.find((x) => x.id === pid); return { id: pid, name: p.name, cost: p.cost, qty }; };
  const tickets = [
    T('t1', 0, 1, 'fix', 'c1', 'iPhone', 'iPhone 13 Pro', ['螢幕破裂', '觸控失靈'], '摔到右上角，觸控偶爾會自己跳', { color: '天峰藍', price: 6500, deposit: 1000, parts: [use('p2')], passcode: '112233', check: { t: 0, by: '店長', on: true, ok: ['臉部或指紋', '前鏡頭', '後鏡頭', '聽筒', '喇叭', '麥克風', '充電', '按鍵', '震動'], bad: ['螢幕顯示', '觸控'], skip: ['訊號和 Wi-Fi'], look: ['螢幕裂', '邊框碰傷'], left: ['SIM 卡', '手機殼'], note: '', sign: 'demo-1', signT: 0 } }),
    T('t2', 0, 2, 'check', 'c7', 'Samsung', 'Galaxy S23', ['充不進電'], '要喬角度才充得進去'),
    T('t3', 1, 1, 'ready', 'c2', 'iPhone', 'iPhone 11', ['電池不耐用'], '', { price: 990, parts: [use('p6')], readyAt: at(0, 10, 20) }),
    T('t4', 2, 1, 'wait', 'c4', 'iPhone', 'iPhone 15 Pro', ['螢幕沒畫面'], '有震動但沒畫面', { price: 9800, deposit: 3000, note: '螢幕已訂，週四到' }),
    T('t5', 4, 1, 'ready', 'c5', 'iPhone', 'iPhone 12', ['充不進電'], '', { price: 1200, parts: [use('p10')], readyAt: at(3, 16, 0) }),
    T('t6', 0, 3, 'check', 'c3', 'OPPO', 'Reno 11', ['進水'], '掉進洗手台，已經關機'),
    T('t7', 24, 1, 'closed', 'c1', 'iPhone', 'iPhone 13 Pro', ['電池不耐用'], '', { price: 1290, paid: 1290, parts: [], closedAt: at(23) }),
    T('t8', 40, 2, 'closed', 'c2', 'iPhone', 'iPhone 11', ['螢幕破裂'], '', { price: 1980, paid: 1980, closedAt: at(39) }),
    T('t9', 210, 1, 'closed', 'c5', 'iPhone', 'iPhone 12', ['背蓋破裂'], '', { price: 1800, paid: 1800, closedAt: at(208) }),
    T('t10', 12, 1, 'returned', 'c6', 'realme', 'realme 9 Pro', ['不開機', '進水'], '主機板鏽蝕嚴重，客人不修', { price: 0, warrantyDays: 0, closedAt: at(10) }),
    T('t11', 60, 1, 'closed', 'c8', 'iPhone', 'iPhone 14', ['背蓋破裂'], '', { price: 1800, paid: 1800, closedAt: at(59) }),
  ];
  Object.assign(tickets[0].check, { t: tickets[0].createdAt + 12e4, signT: tickets[0].createdAt + 24e4 });
  // 前一個月每天修完一兩支，報表才看得出樣子
  const jobs = [['iPhone', 'iPhone 13', '螢幕破裂', 3600, 'p1'], ['iPhone', 'iPhone 12', '電池不耐用', 1190, 'p7'], ['Samsung', 'Galaxy A54', '螢幕破裂', 3200, ''], ['iPhone', 'iPhone 14 Pro', '電池不耐用', 1590, 'p9'], ['iPhone', 'iPhone 12', '充不進電', 1200, 'p10'], ['iPhone', 'iPhone 14', '背蓋破裂', 1800, 'p13'], ['OPPO', 'Reno 8', '螢幕破裂', 2900, ''], ['iPhone', 'iPhone 11', '電池不耐用', 990, 'p6'], ['iPhone', 'iPhone 14', '螢幕破裂', 3200, 'p3'], ['iPhone', 'iPhone 12 Pro', '螢幕破裂', 2600, 'p5']];
  for (let i = 0; i < 38; i++) {
    const d = 1 + Math.floor(i * 0.85), [brand, model, issue, price, pid] = jobs[(i * 7) % jobs.length];
    tickets.push(T('x' + i, d + 1, 4 + (i % 5), 'closed', 'c' + (9 + ((i * 5) % 6)), brand, model, [issue], '', { price, paid: price, payBy: i % 4 === 1 ? 'bank' : 'cash', parts: pid ? [use(pid)] : [], extraCost: pid ? null : Math.round(price * 0.045) * 10, closedAt: at(d, 12 + (i % 8), (i * 13) % 60) }));
  }

  const P = (id, brand, model, storage, color, kind, battery, imei, cost, price, days, more = {}) =>
    ({ id, brand, model, storage, color, kind, battery, imei, cost, price, note: '', source: '', inAt: ymd(at(days)), costBy: 'bank', status: 'stock', createdAt: at(days), updatedAt: at(days), ...more });
  const phones = [
    P('h1', 'iPhone', 'iPhone 14 Pro', '256GB', '深紫色', '二手', 88, '356938035643809', 15500, 19800, 12, { ver: '台版', os: '26.2', look: '漂亮', note: '右下角小碰傷', source: '跟客人收，黃○○', deed: { t: at(12), by: '店長', who: '黃○○', signed: true } }),
    P('h2', 'iPhone', 'iPhone 13', '128GB', '午夜色', '二手', 84, '490154203237518', 8200, 11500, 33),
    P('h3', 'iPhone', 'iPhone 17', '256GB', '薰衣草紫', '全新', 100, '', 27200, 28900, 41),
    P('h4', 'iPhone', 'iPhone 12', '128GB', '白色', '二手', 79, '', 5200, 7500, 48, { status: 'hold', note: '林小姐訂，付 1000' }),
    P('h5', 'Samsung', 'Galaxy S24', '256GB', '鈷藍黑', '福利品', 97, '', 13800, 16900, 36),
    P('h6', 'iPhone', 'iPhone 11', '64GB', '黑色', '二手', 76, '', 2800, 4500, 90, { status: 'sold', soldAt: at(20), soldPrice: 4300, customerId: 'c6', warrantyDays: 90 }),
    P('h10', 'iPhone', 'iPhone 11 Pro', '64GB', '夜幕綠', '二手', 71, '', 2200, 5500, 45, { status: 'fix', todo: '換螢幕、換電池' }),
    P('h7', 'iPhone', 'iPhone X', '64GB', '太空灰', '零件機', null, '', 600, 1000, 60, { note: '螢幕好、主機板壞' }),
    P('h8', 'iPhone', 'iPhone 13 Pro', '256GB', '石墨色', '二手', 86, '', 12000, 15800, 52, { status: 'sold', soldAt: at(6, 17), soldPrice: 15800, payBy: 'bank', customerId: 'c10', warrantyDays: 90 }),
    P('h9', 'Samsung', 'Galaxy A55', '128GB', '冰藍', '福利品', 95, '', 7000, 9800, 47, { status: 'sold', soldAt: at(15, 19), soldPrice: 9500, customerId: 'c12', warrantyDays: 90 }),
  ];
  const vendors = [['v1', '示範電子零件行', '02-0000-0000', 'demo_parts', 'NG 七天內換'], ['v2', '示範配件批發', '', '', '月底結帳']].map(([id, name, phone, line, note]) => ({ id, name, phone, line, note, createdAt: at(120), updatedAt: at(120) }));
  const Buy = (id, d, vendorId, no, items, paid) => { const t = at(d, 12); return { id, vendorId, vendor: '', no, date: ymd(t), at: t, items: items.map(([pid, qty]) => { const x = parts.find((y) => y.id === pid); return { partId: pid, name: x.name, qty, cost: x.cost }; }), total: items.reduce((a, [pid, qty]) => a + qty * parts.find((y) => y.id === pid).cost, 0), paidAt: paid ? t : null, payBy: 'bank', photo: false, note: '', by: '店長', createdAt: t, updatedAt: t }; };
  const purchases = [Buy('b1', 1, 'v1', 'DM43333', [['p2', 1], ['p8', 2], ['p12', 5]], false), Buy('b2', 6, 'v1', 'DM43190', [['p3', 2], ['p13', 1]], true), Buy('b3', 15, 'v2', 'A-1208', [['p15', 20], ['p17', 10], ['p18', 5]], true), Buy('b4', 11, 'v1', 'DM43044', [['p1', 2], ['p7', 4]], true), Buy('b5', 22, 'v1', 'DM42817', [['p5', 3], ['p9', 3], ['p6', 5]], true)];
  const Sell = (id, d, h, customerId, items) => { const t = at(d, h, 20); const list = items.map(([pid, qty]) => { const x = parts.find((y) => y.id === pid); return { partId: pid, name: x.name, qty, price: x.price, cost: x.cost }; }); return { id, customerId, items: list, total: list.reduce((a, i) => a + i.qty * i.price, 0), by: '店長', createdAt: t, updatedAt: t }; };
  const sales = [Sell('s1', 0, 11, 'c1', [['p15', 1]]), Sell('s2', 1, 15, '', [['p17', 1], ['p18', 1]]), Sell('s3', 3, 18, 'c2', [['p19', 1]]), Sell('s4', 9, 13, '', [['p15', 2]]), Sell('s5', 23, 16, 'c1', [['p17', 1]])];
  const returns = [
    { id: 'n1', partId: 'p3', name: 'iPhone 14 螢幕（副廠 OLED）', qty: 1, cost: 1500, vendorId: 'v1', vendor: '', reason: '觸控失靈', status: 'wait', ticketId: '', ticketNo: '', by: '店長', createdAt: at(5), updatedAt: at(5) },
    { id: 'n2', partId: 'p8', name: 'iPhone 13 電池', qty: 2, cost: 360, vendorId: 'v1', vendor: '', reason: '電量異常', status: 'wait', ticketId: '', ticketNo: '', by: '店長', createdAt: at(1), updatedAt: at(1) },
    { id: 'n3', partId: 'p6', name: 'iPhone 11 電池', qty: 1, cost: 280, vendorId: 'v1', vendor: '', reason: '裝不上', status: 'swap', doneAt: at(8), sentAt: at(12), sentBy: '店長', ticketId: '', ticketNo: '', by: '店長', createdAt: at(14), updatedAt: at(8) },
    { id: 'n4', partId: 'p1', name: 'iPhone 13 螢幕（原廠拆機）', qty: 1, cost: 2100, vendorId: 'v1', vendor: '', reason: '顯示異常', status: 'wait', sentAt: at(4), sentBy: '店長', ticketId: '', ticketNo: '', by: '店長', createdAt: at(6), updatedAt: at(4) }];
  const moves = [];
  const log = (partId, t, x) => moves.push({ id: 'm' + moves.length, partId, name: parts.find((y) => y.id === partId).name, by: '店長', at: t, updatedAt: t, ...x });
  for (const b of purchases) for (const i of b.items) log(i.partId, b.at, { kind: 'in', delta: i.qty, cost: i.cost, vendor: vendors.find((v) => v.id === b.vendorId).name, purchaseId: b.id });
  for (const t of tickets) for (const x of t.parts) log(x.id, t.createdAt + 36e5, { kind: 'use', delta: -x.qty, ticketId: t.id, ticketNo: t.no });
  for (const x of sales) for (const i of x.items) log(i.partId, x.createdAt, { kind: 'sale', delta: -i.qty, saleId: x.id });
  for (const r of returns) log(r.partId, r.createdAt, { kind: 'ng', delta: -r.qty, vendor: '示範電子零件行', reason: r.reason, returnId: r.id });
  const Pay = (id, d, cat, amount, note, more = { pay: 'bank' }) => ({ id, date: ymd(at(d)), cat, amount, note, by: '店長', madeAt: at(d), createdAt: at(d), updatedAt: at(d), ...more });
  const expenses = [Pay('e3', 18, '房租', 18000, `${new Date(at(18)).getMonth() + 1} 月店租`), Pay('e4', 12, '水電', 2350, '電費')];
  const drawer = [Pay('d1', 0, '餐飲', 180, '便當飲料', { kind: 'out' }), Pay('d2', 2, '運費', 240, '寄件', { kind: 'out' }), Pay('d3', 6, '工具', 350, '螺絲起子', { kind: 'out' })];
  // 早班四點交、晚班九點半交。錢櫃固定留 3000，晚班交班時多的收走
  const cash = [...tickets.flatMap((t) => [t.status === 'closed' && t.payBy !== 'bank' && [t.closedAt, t.paid], t.deposit && [t.createdAt, t.deposit], t.closedAt && t.extraCost && [t.closedAt, -t.extraCost]]),
    ...sales.map((x) => [x.createdAt, x.total]), ...phones.map((h) => h.soldAt && h.payBy !== 'bank' && [h.soldAt, h.soldPrice]), ...drawer.map((x) => [x.madeAt, -x.amount])].filter(Boolean);
  const bank = [...tickets.map((t) => t.status === 'closed' && t.payBy === 'bank' && [t.closedAt, t.paid]), ...phones.map((h) => h.soldAt && h.payBy === 'bank' && [h.soldAt, h.soldPrice])].filter(Boolean);
  const closes = [];
  let keep = 3000, from = at(15, 21, 30);
  for (let d = 14; d >= 1; d--) for (const [shift, h, m, who] of [['早班', 16, 0, '小幫手'], ['晚班', 21, 30, '阿華']]) {
    if (d === 9) continue; // 有一天忘了交班
    const t = at(d, h, m), mine = cash.filter((x) => x[0] > from && x[0] <= t), add = (list) => list.reduce((a, x) => a + x[1], 0);
    const cashIn = add(mine.filter((x) => x[1] > 0)), cashOut = -add(mine.filter((x) => x[1] < 0)), off = { '3早班': -50, '7晚班': 20, '11晚班': -100 }[d + shift] || 0;
    const due = keep + cashIn - cashOut, count = due + off, take = shift === '晚班' ? Math.max(0, count - 3000) : 0;
    closes.push({ id: `z${d}${h}`, kind: 'close', shift, date: ymd(t), at: t, start: keep, cashIn, cashOut, added: 0, taken: 0, bankIn: add(bank.filter((x) => x[0] > from && x[0] <= t)), due, count, off, take, keep: count - take, who, by: '店長', mail: 'demo@example.com', note: off === -100 ? '找錯錢' : '', createdAt: t, updatedAt: t });
    keep = count - take; from = t;
  }
  const db = { customers, parts, tickets, phones, vendors, purchases, sales, returns, moves, expenses, drawer, closes, staff: [{ id: '店長', name: '店長', role: 'owner', addedAt: at(300), savedAt: at(6) }, { id: '小幫手', name: '小幫手', role: 'staff', cost: false, report: false, stock: true, void: false, off: false, addedAt: at(90) }, { id: 'n-demo', name: '阿華' }], shop: { tel: '', line: '', ig: TENANT ? '' : 'timetide_3c', addr: '', hours: '' } };
  for (const [id, [, , text]] of Object.entries(WARES)) Object.assign([...db.phones, ...db.parts].find((x) => x.id === id), { mall: { on: true, text, pics: [`demo-${id}`], thumb: demoWare(id, 320), t: at(id[0] === 'h' ? 3 : 8), by: '店長' } });
  db.shop.mall = true;
  if (TWO) split(db);
  // 跟正式版一樣，成本拆出來另外放
  db.costs = [];
  for (const t of HIDDEN) db[t] = db[t].map((r) => { const { open, secret } = cut(t, r); if (t !== 'moves' && Object.values(secret).some((v) => v != null)) db.costs.push({ id: `${t}_${r.id}`, ...secret, updatedAt: r.updatedAt }); return open; });
  Object.assign(db, { cash: [], gates: [{ id: 'shop@example.com', at: at(80) }], secrets: [{ id: '店長', hash: DEMO_PASS }, { id: '小幫手', hash: DEMO_PASS }],
    devices: [{ id: 'demo', label: '櫃檯電腦', gate: 'shop@example.com', at: at(80) }, { id: 'demo-2', label: '小幫手的手機', gate: 'helper@example.com', at: at(30) }], sessions: [{ id: 'demo', by: 'demo', who: '店長', at: at(0, 9) }, { id: 'demo-2', by: 'demo-2', who: '小幫手', at: at(1, 18) }] });
  return db;
}

// 兩家店：一部分的單、手機、料件算中和店的，小幫手只在中和店上班
function split(db) {
  const b = (x) => Object.assign(x, { store: 'b' }), some = (list, ids) => list.filter((x) => ids.includes(x.id)).forEach(b);
  some(db.tickets, ['t2', 't5', 't9']);
  db.tickets.filter((x) => x.id[0] === 'x' && x.id.slice(1) % 3 === 1).forEach(b);
  for (const t of db.tickets) if (t.store) t.no = 'B' + t.no;
  some(db.phones, ['h2', 'h4']);
  db.sales.filter((_, i) => i % 3 === 1).forEach(b);
  for (const p of db.parts.filter((_, i) => i % 3 === 0)) db.parts.push(b({ ...p, id: p.id + 'b', qty: Math.max(1, p.qty - 1), place: '' }));
  db.shop.stores = DEMO_STORES;
  db.staff.find((x) => x.id === '小幫手').stores = ['b'];
}

const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

const INK = { path: 'M60 119l17 7l11 -4l1 -12l-6 -17l-7 -15l-3 -10l6 1l14 9l18 16l15 17l6 12l-3 5l-7 -5l-6 -14l1 -19l11 -17l17 -12l17 -4l11 6l1 13l-6 14l-7 12l-3 6l6 -3l14 -10l18 -14l15 -14l6 -8l-2 -1l-8 8l-6 13l1 17l11 14l17 8l17 1l11 -7l1 -12l-6 -12l-7 -9l-3 -3l6 5l14 9l18 12l15 10l6 5l-2 -2M250 70l8 20l7 9l8 -6l8 -16l8 -17l7 -8l8 8l8 18l8 20l7 11l8 -3l8 -16l7 -17l8 -10l8 6l8 18l7 20l8 13l8 -2l8 -14l7 -18l8 -11M80 150l29 1l29 0l30 -1l29 -2l29 -4l29 -4l29 -5l29 -4l29 -3l30 -2l29 0l29 0', box: '54 46 382 111' };

export function createBackend() {
  let db = read(KEY) || seed();
  const inbox = {};
  const photos = {}, kept = { idpics: {}, shots: {}, signs: { 'demo-1': { id: 'demo-1', ...INK } }, buys: { h1: { id: 'h1', name: '黃小龍', idNo: 'A123456789', phone: '0900000555', addr: '新北市板橋區示範路 1 號', ticks: '看過證件，是本人、滿 18 歲、他自己解得開螢幕鎖、已經登出 Apple ID、Google 帳號', proof: '盒子', price: 15500, payBy: 'bank', title: 'iPhone 14 Pro 256GB　深紫色', imei: '356938035643809', words: '', t: Date.now() - 12 * 864e5, by: '店長', ...INK } } }; // 照片、簽名、賣家資料只放在記憶體，重新整理就回到示範的
  const first = {
    intakes: () => [{ id: 'i1', name: '蔡小姐', phone: '0900000752', line: '', brand: 'iPhone', model: 'iPhone 14', issues: '螢幕破裂、背蓋破裂', desc: '從機車上掉下去', createdAt: Date.now() - 4 * 6e4 }],
    sells: () => [{ id: 'demo-sell', name: '劉大同', phone: '0900000246', addr: '新北市板橋區示範路 8 號 3 樓', model: 'iPhone 12 128GB 白色', price: 3500, words: SELL_WORDS, ...INK, createdAt: Date.now() - 9 * 6e4 }],
    orders: () => [],
  };
  const box = (k) => { const v = read(BOX[k]); if (v) inbox[k] = v; else if (!inbox[k]) write(BOX[k], (inbox[k] = first[k]())); return inbox[k]; };
  write(KEY, db);
  const subs = {};
  const fire = (name) => (subs[name] || []).forEach((f) => f());
  const on = (name, f) => { (subs[name] ||= []).push(f); f(); return () => { subs[name] = subs[name].filter((x) => x !== f); }; };
  const INS = ['intakes', 'sells', 'orders'];
  addEventListener('storage', (e) => { for (const k of INS) if (e.key === BOX[k]) fire(k); });
  // 示範版的客人頁和後台可能在同一個畫面裡切換，storage 事件不會通知自己，所以回到畫面時再看一次
  for (const ev of ['focus', 'hashchange']) addEventListener(ev, () => INS.forEach(fire));

  let tell = () => {}, me = null;
  const wait = () => new Promise((ok) => setTimeout(ok, 120));
  // 示範版記在這個分頁：null 還沒動過，'' 按過換人，其他是現在的帳號
  const keep = { get: () => { try { return sessionStorage.getItem(WHO); } catch { return null; } }, set: (v) => { try { sessionStorage.setItem(WHO, v); } catch {} } };
  const come = (id) => {
    const s = db.staff.find((x) => x.id === id) || db.staff.find((x) => x.role === 'owner'), only = ASK.get('staff');
    const may = s.role !== 'owner' && STAFF && only ? { ...s, ...Object.fromEntries(PERMS.map(([k]) => [k, only.split(',').includes(k)])) } : s;
    me = { uid: 'demo', dev: 'demo', id: s.id, name: s.name, role: s.role, ...Object.fromEntries(PERMS.map(([k]) => [k, sees(may, k)])), ...(s.stores?.length && { stores: s.stores }) };
    if (keep.get() != null || ASK.has('door')) keep.set(s.id);
    tell({ step: 'in', me });
  };

  return {
    demo: true,
    hint: `示範版：帳號「店長」或「小幫手」，密碼都是 ${DEMO_PASS}`,
    start(cb) {
      tell = cb;
      const who = keep.get(), door = ASK.get('door');
      if (who === '' || (door && who == null)) return Promise.resolve(tell({ step: who === '' ? 'login' : door, name: '店長' }));
      return Promise.resolve(come(who ?? (STAFF ? '小幫手' : '店長')));
    },
    again: () => tell({ step: 'login' }),
    prepare() {},
    async google(reset) { await wait(); if (reset) { const owner = db.staff.find((x) => x.role === 'owner'); return tell({ step: 'first', owner, name: owner.name, taken: [] }); } return tell({ step: ASK.get('door') === 'google' ? 'login' : 'first', name: '店長', taken: ['小幫手'] }); },
    async setOwner({ account, name, password }) {
      await wait();
      db.staff = [...db.staff.filter((x) => x.role !== 'owner'), { id: account, name, role: 'owner', addedAt: Date.now() }];
      db.secrets = [...db.secrets.filter((x) => x.id !== account), { id: account, hash: password }];
      write(KEY, db);
      come(account);
    },
    async login(account, password) {
      await wait();
      const id = accountOf(account), s = db.staff.find((x) => x.id === id && x.role && !x.off);
      if (!s || db.secrets.find((x) => x.id === id)?.hash !== password) throw Object.assign(new Error('wrong'), { code: 'shiji/wrong', n: 1 });
      come(id);
    },
    unsent: async () => 0,
    reach: async () => true,
    async leave(all, why) { keep.set(''); try { if (why) sessionStorage.setItem(keyOf('shiji-why'), why); } catch {} location.reload(); },
    reset() { try { for (const k of [KEY, ...Object.values(BOX)]) localStorage.removeItem(k); sessionStorage.clear(); } catch {} location.reload(); },
    async hire(id, data, password) {
      await wait();
      if (db.staff.some((x) => x.id === id)) throw Object.assign(new Error('taken'), { code: 'already-exists' });
      db.staff = [...db.staff, { id, ...data, addedAt: Date.now() }]; db.secrets = [...db.secrets, { id, hash: password }];
      write(KEY, db); fire('staff');
    },
    async newPassword(id, password, uids = []) { await wait(); db.secrets = [...db.secrets.filter((x) => x.id !== id), { id, hash: password }]; db.sessions = db.sessions.filter((x) => !uids.includes(x.id)); write(KEY, db); fire('sessions'); },
    watchList: (name, cb) => on(name, () => cb([...db[name]])),
    tidy: async () => {},
    watchAll: (name, cb) => on(name, () => { const all = db[name].map((r) => ({ ...r })); cb(all.filter((r) => !r.deleted), { all, live: true }); }),
    watchInbox: (k, cb) => on(k, () => cb([...box(k)])),
    watchShop: (cb) => on('shop', () => cb({ ...db.shop, ...(TENANT && !db.shop.name && { name: DEMO_NAME }) })),
    watchLease: (cb) => on('lease', () => cb(LEASE)),
    photo: async (id) => photos[id] || '',
    shot: async (id) => kept.shots[id]?.img || '',
    mallPic: async (id) => demoWarePic(id),
    shelfNow: async () => read(BOX.shelf)?.find((x) => x.id === '99') || null,
    signature: async (id) => kept.signs[id] || null,
    joined: async (phone) => (phone === '0900000678' ? Date.now() - 2 * DAY : null),
    visitors: async () => [],
    async saveSeller(id, data, pics = {}) { await wait(); kept.buys[id] = { id, ...data }; for (const [k, img] of Object.entries(pics)) kept.idpics[`${id}-${k}`] = { img }; },
    idPic: async (id) => { await wait(); return kept.idpics[id]?.img || read(BOX.idpics)?.[id] || (id.startsWith('demo-sell') ? demoCard(id.endsWith('-b')) : ''); },
    async seller(id) { await wait(); return kept.buys[id] || null; },
    whole: async (name) => (kept[name] ? Object.values(kept[name]) : db[name] || []).map((r) => ({ ...r })),
    // 示範版不會把照片送出去，固定回這一張
    readPhone: () => new Promise((ok) => setTimeout(() => ok({ brand: 'iPhone', model: 'iPhone 15 Pro', code: 'MTUX3ZP/A', storage: '256 GB', color: null, os: '27.2', battery: 88, cycles: 402, imei: null, serial: 'DEMO12345X', parts: [{ name: '螢幕', state: '未知零件' }] }), 900)),
    readSlip: () => new Promise((ok) => setTimeout(() => ok({ vendor: '示範電子零件行', no: 'DM43518', date: ymd(Date.now() - 3 * 864e5), total: 1450, items: [
      { name: '三星 A55 5G 總成', spec: 'OLED 帶框 黑色', qty: 1, price: 1150 }, { name: '三星 S22 Ultra 開機音量側鍵', spec: '紅色', qty: 1, price: 50 }, { name: 'iPhone 13 電池', spec: null, qty: 1, price: 200 }, { name: '三星 T380 開機音量側鍵', spec: '黑色', qty: 1, price: 50 }] }), 1300)),
    newId: () => Math.random().toString(36).slice(2, 12),
    async commit(ops) {
      const touched = new Set();
      const apply = (row, data) => {
        for (const [k, v] of Object.entries(data)) {
          if (v && typeof v === 'object' && '$inc' in v) row[k] = (row[k] || 0) + v.$inc;
          else if (v && typeof v === 'object' && '$now' in v) row[k] = Date.now();
          else if (v && typeof v === 'object' && '$push' in v) row[k] = [...(row[k] || []), ...v.$push];
          else if (v && typeof v === 'object' && '$del' in v) delete row[k];
          else if (v && typeof v === 'object' && '$t' in v) row[k] = v.$t;
          else row[k] = v;
        }
        return row;
      };
      for (const { op, path, data } of hideCosts(ops, sees(me, 'cost'))) {
        const [col, id] = path;
        if (col === 'photos') { photos[id] = data.img; continue; }
        if (col === 'shelf') { const list = (read(BOX.shelf) || []).filter((x) => x.id !== id); if (op !== 'delete') list.push(apply({ id }, data)); write(BOX.shelf, list); continue; }
        if (col === 'mallpics') { const list = Object.entries(read(BOX.mallpics) || {}).filter(([k]) => k !== id); if (op !== 'delete') list.push([id, data.img]); write(BOX.mallpics, Object.fromEntries(list.slice(-8))); continue; }
        if (kept[col]) { if (op === 'delete') delete kept[col][id]; else kept[col][id] = apply({ id }, data); continue; }
        if (['keys', 'knocks', 'cards', 'buyers'].includes(col)) continue;
        if (col === 'config') { db.shop = apply(op === 'merge' ? { ...db.shop } : {}, data); touched.add('shop'); continue; }
        if (INS.includes(col)) { inbox[col] = op === 'delete' ? box(col).filter((x) => x.id !== id) : box(col).map((x) => (x.id === id ? apply({ ...x }, data) : x)); write(BOX[col], inbox[col]); touched.add(col); continue; }
        const list = db[col]; const i = list.findIndex((r) => r.id === id);
        if (op === 'delete') { if (i >= 0) list.splice(i, 1); } else if (op === 'set') {
          const row = apply({ id, updatedAt: Date.now() }, data);
          if (i >= 0) list[i] = row; else list.push(row);
        } else if (op === 'merge') {
          const old = i >= 0 ? list[i] : { id }, row = { ...old, updatedAt: Date.now() };
          for (const [k, v] of Object.entries(data)) { const o = v && typeof v === 'object' && !Array.isArray(v); if (o && Object.keys(v)[0]?.startsWith('$')) apply(row, { [k]: v }); else row[k] = o ? { ...old[k], ...v } : v; }
          if (i >= 0) list[i] = row; else list.push(row);
        } else if (i >= 0) list[i] = apply({ ...list[i], updatedAt: Date.now() }, data);
        else throw new Error('找不到這筆資料');
        touched.add(col);
      }
      write(KEY, db);
      touched.forEach(fire);
    },
  };
}

// 客人的頁面在示範模式下送出的，存在這裡給示範後台看
const drop = (k, data) => { const list = read(BOX[k]) || []; list.push({ ...data, createdAt: Date.now() }); write(BOX[k], list); };
export const demoIntake = (data) => drop('intakes', data);
export function demoSell(data, shots) {
  write(BOX.idpics, Object.fromEntries(Object.entries(shots).map(([k, img]) => [`${data.id}-${k}`, img]))); // 只留最近一份的照片，瀏覽器放不下太多
  drop('sells', data);
}
// 商城：後台整理過就用後台的，沒開過後台就用示範的
export function demoShelf() {
  const kept = (read(BOX.shelf) || []).filter((x) => x.id !== '99').sort((a, b) => a.id - b.id);
  if (kept.length) return kept.flatMap((x) => JSON.parse(x.json));
  const { phones, parts } = seed();
  return Object.entries(WARES).map(([id]) => { const h = phones.find((x) => x.id === id), x = h || parts.find((y) => y.id === id); return { id: `${h ? 'h' : 'p'}-${id}`, k: h ? '手機' : x.cat, name: h ? [x.model, x.storage].join(' ') : x.name, sub: h ? [x.color, x.kind, x.battery && `電池 ${x.battery}%`].filter(Boolean).join('，') : x.fit || '', price: x.price, text: x.mall.text, pics: x.mall.pics, thumb: x.mall.thumb, left: h ? 1 : 4 }; });
}
export const demoWarePic = async (id) => read(BOX.mallpics)?.[id] || (WARES[id.slice(5)] ? demoWare(id.slice(5), 900) : '');
export const demoOrder = (data) => drop('orders', data);
// 示範的商品圖：畫一支手機、一片玻璃貼、一條線
function demoWare(id, N) {
  const [kind, color] = WARES[id], cv = document.createElement('canvas'), c = cv.getContext('2d'), u = N / 100, box = (x, y, w, h, r, fill) => { c.fillStyle = fill; c.beginPath(); c.roundRect(x * u, y * u, w * u, h * u, r * u); c.fill(); };
  cv.width = cv.height = N;
  c.fillStyle = '#F1F0EC'; c.fillRect(0, 0, N, N); box(0, 78, 100, 22, 0, '#E2DFD8');
  if (kind === 'phone') { box(30, 12, 40, 76, 7, color); box(33, 15, 17, 17, 5, 'rgba(255,255,255,.16)'); for (const [x, y] of [[37.5, 19.5], [45.5, 27.5]]) { c.fillStyle = '#0E1216'; c.beginPath(); c.arc(x * u, y * u, 3.3 * u, 0, 7); c.fill(); } }
  if (kind === 'glass') { box(30, 12, 40, 76, 7, '#9FB6C2'); box(32, 14, 36, 72, 5, color); c.strokeStyle = '#fff'; c.lineWidth = 1.6 * u; c.beginPath(); c.moveTo(38 * u, 40 * u); c.lineTo(54 * u, 20 * u); c.moveTo(40 * u, 56 * u); c.lineTo(62 * u, 28 * u); c.stroke(); }
  if (kind === 'cable') { c.strokeStyle = '#33383D'; c.lineWidth = 4 * u; c.beginPath(); c.arc(50 * u, 48 * u, 24 * u, 0.6, 6.6); c.stroke(); box(66, 66, 9, 16, 2, '#33383D'); box(68, 80, 5, 7, 1, '#A9B0B6'); }
  return cv.toDataURL('image/jpeg', 0.7);
}
// 示範的證件：一看就知道是假的
function demoCard(back) {
  const cv = document.createElement('canvas'), c = cv.getContext('2d'), text = (t, x, y, size, color = '#2B2430') => { c.font = `700 ${size}px sans-serif`; c.fillStyle = color; c.fillText(t, x, y); };
  cv.width = 856; cv.height = 540;
  c.fillStyle = '#EEE6EE'; c.fillRect(0, 0, 856, 540); c.fillStyle = '#D9CADC'; c.fillRect(0, 0, 856, 96);
  text('示範用的假證件', 36, 64, 40);
  if (back) { text('反面', 720, 64, 34); text('住址', 36, 220, 30, '#6A5C70'); text('新北市板橋區示範路 8 號 3 樓', 130, 220, 34); } else {
    [['姓名', '劉大同'], ['出生', '民國 80 年 1 月 1 日'], ['號碼', 'A123456789']].forEach(([a, b], i) => { text(a, 36, 190 + i * 100, 30, '#6A5C70'); text(b, 130, 190 + i * 100, 40); });
    c.fillStyle = '#B9C2CC'; c.fillRect(600, 140, 210, 270); c.fillStyle = '#7D8894'; c.beginPath(); c.arc(705, 235, 52, 0, 7); c.fill(); c.fillRect(635, 310, 140, 100);
  }
  mark(c, 856, 540, markOf(TENANT ? DEMO_NAME : SHOP_NAME));
  return cv.toDataURL('image/jpeg', 0.7);
}

// 客人登入的示範：隨便填電話和密碼。「我的紀錄」看到的都是示範客人陳志豪；從商城登入的當成新客人，只有自己的預訂
export function demoMember() {
  const W = shopKey('shiji-demo-me'), t = Date.now(), d = 864e5, seen = new Set(), wait = () => new Promise((ok) => setTimeout(ok, 400));
  const who = () => { try { return JSON.parse(sessionStorage.getItem(W)); } catch { return null; } }, be = (w) => { try { sessionStorage.setItem(W, JSON.stringify(w)); } catch {} return w; };
  const sample = { name: '陳志豪', spent: 1970, rows: [
    { k: 'fix', at: t - 36e5, title: 'iPhone 13 Pro', text: '螢幕破裂、觸控失靈', st: '維修中', open: true, amount: 6500, due: 5500, until: null },
    { k: 'buy', at: t - 72e5, title: 'iPhone 13／14 滿版玻璃貼', text: '', st: '', open: false, amount: 390, until: null },
    { k: 'buy', at: t - 23 * d, title: 'Type-C 快充線 1 米', text: '', st: '', open: false, amount: 290, until: null },
    { k: 'fix', at: t - 24 * d, title: 'iPhone 13 Pro', text: '電池不耐用', st: '已取件', open: false, amount: 1290, until: t + 157 * d }] };
  return {
    who: async () => who(),
    async enter(phone, password, { open } = {}) { await wait(); return be({ phone, self: !!open }); },
    async leave() { be(null); },
    card(phone, cb) { setTimeout(() => cb({ ...sample, phone }), 0); return () => {}; },
    orders({ phone }, cb) { const go = () => cb((read(BOX.orders) || []).filter((o) => o.phone === phone).sort((a, b) => b.createdAt - a.createdAt)); setTimeout(go, 0); seen.add(go); addEventListener('storage', go); return () => { seen.delete(go); removeEventListener('storage', go); }; },
    async cancel(id) { await wait(); write(BOX.orders, (read(BOX.orders) || []).filter((o) => o.id !== id)); seen.forEach((f) => f()); },
    list: async ({ phone }) => (read(BOX.orders) || []).filter((o) => o.phone === phone),
    token: async () => '',
  };
}
