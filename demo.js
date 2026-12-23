// demo.js：示範模式（admin.html?demo）。全部是假資料，只存在這個瀏覽器，不會連到真的資料庫。
const KEY = 'shiji-demo', INTAKE_KEY = 'shiji-demo-intakes';
const DAY = 864e5;
const at = (days, h = 14, m = 0) => { const d = new Date(Date.now() - days * DAY); d.setHours(h, m, 0, 0); return Math.min(d.getTime(), Date.now() - 6e4); };
const ymd = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const no = (t, n) => ymd(t).slice(2).replace(/-/g, '') + '-' + String(n).padStart(2, '0');

function seed() {
  const customers = [
    ['c1', '陳志豪', '0900000678', 'howard_c', ''], ['c2', '林雅婷', '0900000105', '', '習慣用 LINE 聯絡'],
    ['c3', '張先生', '0900000520', '', ''], ['c4', '王小姐', '0900000309', 'mimi.w', ''],
    ['c5', '李建宏', '0900000841', '', '隔壁麵店老闆'], ['c6', '黃太太', '0900000236', '', ''],
    ['c7', '吳同學', '0900000417', 'wu_0417', ''], ['c8', '周先生', '0900000963', '', ''],
  ].map(([id, name, phone, line, note], i) => ({ id, name, phone, line, note, createdAt: at(200 - i * 20), updatedAt: at(i) }));

  const parts = [
    ['p1', 'iPhone 13 螢幕（原廠拆機）', '螢幕', 'iPhone 13', 3, 2, 2100, 3600, 'A1'],
    ['p2', 'iPhone 13 Pro 螢幕（原廠拆機）', '螢幕', 'iPhone 13 Pro', 1, 2, 4200, 6500, 'A1'],
    ['p3', 'iPhone 14 螢幕（副廠 OLED）', '螢幕', 'iPhone 14', 4, 2, 1500, 3200, 'A2'],
    ['p4', 'iPhone 15 Pro 螢幕（原廠拆機）', '螢幕', 'iPhone 15 Pro', 0, 1, 6800, 9800, 'A2'],
    ['p5', 'iPhone 12／12 Pro 螢幕（副廠 OLED）', '螢幕', 'iPhone 12、iPhone 12 Pro', 5, 2, 1100, 2600, 'A2'],
    ['p6', 'iPhone 11 電池', '電池', 'iPhone 11', 6, 3, 280, 990, 'B1'],
    ['p7', 'iPhone 12 電池', '電池', 'iPhone 12', 4, 3, 320, 1190, 'B1'],
    ['p8', 'iPhone 13 電池', '電池', 'iPhone 13', 2, 3, 360, 1290, 'B1'],
    ['p9', 'iPhone 14 Pro 電池', '電池', 'iPhone 14 Pro', 5, 2, 480, 1590, 'B1'],
    ['p10', 'iPhone 12 充電孔排線', '充電孔', 'iPhone 12', 3, 1, 260, 1200, 'C1'],
    ['p11', 'Samsung S23 Type-C 充電小板', '充電孔', 'Galaxy S23', 2, 1, 350, 1400, 'C1'],
    ['p12', 'iPhone 13 Pro 後鏡頭玻璃', '鏡頭', 'iPhone 13 Pro、iPhone 13 Pro Max', 8, 3, 60, 600, 'C2'],
    ['p13', 'iPhone 14 背蓋玻璃（黑）', '背蓋', 'iPhone 14', 2, 1, 420, 1800, 'D1'],
    ['p14', '螢幕防水膠（通用）', '耗材', '', 24, 10, 15, 0, '工作桌'],
  ].map(([id, name, cat, fit, qty, min, cost, price, place], i) => ({ id, name, cat, fit, qty, min, cost, price, place, vendor: '', note: '', createdAt: at(120), updatedAt: at(i) }));

  const T = (id, d, n, status, customerId, brand, model, issues, desc, more = {}) => {
    const c = customers.find((x) => x.id === customerId);
    const createdAt = at(d, 11 + (n * 2) % 8, (n * 17) % 60);
    return { id, no: no(createdAt, n), status, customerId, name: c.name, phone: c.phone, brand, model, color: '', imei: '', issues, desc, parts: [], price: null, deposit: null, extraCost: null, warrantyDays: 180, passcode: '', note: '', log: [{ s: 'check', t: createdAt, by: '阿昭' }], createdAt, updatedAt: createdAt, from: 'shop', ...more };
  };
  const use = (pid, qty = 1) => { const p = parts.find((x) => x.id === pid); return { id: pid, name: p.name, cost: p.cost, qty }; };
  const tickets = [
    T('t1', 0, 1, 'fix', 'c1', 'iPhone', 'iPhone 13 Pro', ['螢幕破裂', '觸控失靈'], '摔到右上角，觸控偶爾會自己跳', { color: '天峰藍', price: 6500, deposit: 1000, parts: [use('p2')], passcode: '112233' }),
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

  const P = (id, brand, model, storage, color, kind, battery, imei, cost, price, days, more = {}) =>
    ({ id, brand, model, storage, color, kind, battery, imei, cost, price, note: '', source: '', inAt: ymd(at(days)), status: 'stock', createdAt: at(days), updatedAt: at(days), ...more });
  const phones = [
    P('h1', 'iPhone', 'iPhone 14 Pro', '256GB', '深紫色', '二手', 88, '356938035643809', 15500, 19800, 12, { note: '右下角小碰傷' }),
    P('h2', 'iPhone', 'iPhone 13', '128GB', '午夜色', '二手', 84, '490154203237518', 8200, 11500, 33),
    P('h3', 'iPhone', 'iPhone 17', '256GB', '薰衣草紫', '全新', 100, '', 27200, 28900, 3),
    P('h4', 'iPhone', 'iPhone 12', '128GB', '白色', '二手', 79, '', 5200, 7500, 48, { status: 'hold', note: '林小姐訂，付 1000' }),
    P('h5', 'Samsung', 'Galaxy S24', '256GB', '鈷藍黑', '福利品', 97, '', 13800, 16900, 8),
    P('h6', 'iPhone', 'iPhone 11', '64GB', '黑色', '二手', 76, '', 2800, 4500, 90, { status: 'sold', soldAt: at(20), soldPrice: 4300, customerId: 'c6', warrantyDays: 90 }),
    P('h7', 'iPhone', 'iPhone X', '64GB', '太空灰', '零件機', null, '', 600, 1000, 60, { note: '螢幕好、主機板壞' }),
  ];
  const moves = {
    p2: [{ id: 'm1', kind: 'use', delta: -1, ticketId: 't1', ticketNo: tickets[0].no, by: '阿昭', at: tickets[0].createdAt }, { id: 'm0', kind: 'in', delta: 2, cost: 4200, by: '阿昭', at: at(20) }],
  };
  return { customers, parts, tickets, phones, moves, staff: [{ id: 'staff@example.com', name: '小幫手' }], shop: { tel: '', line: '', ig: 'timetide_3c', addr: '', hours: '' }, seedIntakes: true };
}

const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

export function createBackend() {
  let db = read(KEY) || seed();
  let mem = read(INTAKE_KEY);
  if (!mem) {
    mem = [{ id: 'i1', name: '蔡小姐', phone: '0900000752', line: '', brand: 'iPhone', model: 'iPhone 14', issues: '螢幕破裂、背蓋破裂', desc: '從機車上掉下去', createdAt: Date.now() - 4 * 6e4 }];
    write(INTAKE_KEY, mem);
  }
  write(KEY, db);
  const subs = {};
  const fire = (name) => (subs[name] || []).forEach((f) => f());
  const on = (name, f) => { (subs[name] ||= []).push(f); f(); return () => { subs[name] = subs[name].filter((x) => x !== f); }; };
  const intakes = () => { const v = read(INTAKE_KEY); if (v) mem = v; return mem; };
  addEventListener('storage', (e) => { if (e.key === INTAKE_KEY) fire('intakes'); });
  // 示範版的客人頁和後台可能在同一個畫面裡切換，storage 事件不會通知自己，所以回到畫面時再看一次
  addEventListener('focus', () => fire('intakes'));
  addEventListener('hashchange', () => fire('intakes'));

  return {
    demo: true,
    onUser(cb) { setTimeout(() => cb({ uid: 'demo', email: 'demo@example.com', displayName: '阿昭' }), 0); return () => {}; },
    signIn: async () => {},
    async signOut() { try { localStorage.removeItem(KEY); localStorage.removeItem(INTAKE_KEY); } catch {} location.reload(); },
    cachedRole: () => 'owner',
    access: async () => 'owner',
    watchAll: (name, cb) => on(name, () => cb(db[name].filter((r) => !r.deleted).map((r) => ({ ...r })))),
    watchIntakes: (cb) => on('intakes', () => cb([...intakes()])),
    watchStaff: (cb) => on('staff', () => cb([...db.staff])),
    watchShop: (cb) => on('shop', () => cb({ ...db.shop })),
    moves: async (id) => [...(db.moves[id] || [])].sort((a, b) => b.at - a.at),
    newId: () => Math.random().toString(36).slice(2, 12),
    async commit(ops) {
      const touched = new Set();
      const apply = (row, data) => {
        for (const [k, v] of Object.entries(data)) {
          if (v && typeof v === 'object' && '$inc' in v) row[k] = (row[k] || 0) + v.$inc;
          else if (v && typeof v === 'object' && '$now' in v) row[k] = Date.now();
          else if (v && typeof v === 'object' && '$push' in v) row[k] = [...(row[k] || []), v.$push];
          else if (v && typeof v === 'object' && '$del' in v) delete row[k];
          else row[k] = v;
        }
        return row;
      };
      for (const { op, path, data } of ops) {
        const [col, id, sub, subId] = path;
        if (sub === 'moves') { (db.moves[id] ||= []).push(apply({ id: subId }, data)); continue; }
        if (col === 'config') { db.shop = apply({}, data); touched.add('shop'); continue; }
        if (col === 'intakes') { mem = intakes().filter((x) => x.id !== id); write(INTAKE_KEY, mem); touched.add('intakes'); continue; }
        const list = db[col]; const i = list.findIndex((r) => r.id === id);
        if (op === 'delete') { if (i >= 0) list.splice(i, 1); } else if (op === 'set') {
          const row = apply({ id, updatedAt: Date.now() }, data);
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

// 客人填單頁在示範模式下送出的單，存在這裡給示範後台看
export function demoIntake(data) {
  const list = read(INTAKE_KEY) || [];
  list.push({ ...data, createdAt: Date.now() });
  write(INTAKE_KEY, list);
}
