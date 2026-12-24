// costs.js：把成本跟其他資料分開放。
// 料件、手機、維修單、銷售、NG 都是大家讀得到的資料，所以裡面不寫成本；
// 成本另外寫到 costs/{表}_{編號}，資料庫規則只讓有「看成本」權限的人讀。

const FIELDS = { parts: ['cost'], phones: ['cost', 'costBy'], returns: ['cost', 'refund'], tickets: ['extraCost', 'extraBy', 'extraAt', 'extraMore'], moves: ['cost'] };
const LISTS = { tickets: ['parts', 'id'], sales: ['items', 'partId'] };
const pushed = (v) => (v && typeof v === 'object' && '$push' in v ? v.$push : null); // 往清單加幾筆（用料、退料）
export const HIDDEN = [...new Set([...Object.keys(FIELDS), ...Object.keys(LISTS)])];
// 從錢櫃付過貨款的那一班，交班紀錄裡的這幾個數字會洩漏付了多少，也放在 costs
const LATER = { closes: ['cashIn', 'cashOut', 'added', 'due', 'off', 'bankIn', 'bankBy'] };
export const JOINED = [...HIDDEN, ...Object.keys(LATER)];
const known = (v) => v != null && v !== '';

// 一筆資料拆成兩半：open 大家看得到，secret 只給看得到成本的人
export function cut(col, data) {
  const open = { ...data }, secret = {}, list = LISTS[col];
  for (const k of FIELDS[col] || []) if (k in open) { secret[k] = open[k]; delete open[k]; }
  const one = list && pushed(open[list[0]]);
  if (list && (one || Array.isArray(open[list[0]]))) {
    const costs = {}, bare = ({ cost, ...x }) => { if (known(cost) && x[list[1]]) costs[x[list[1]]] = cost; return x; };
    open[list[0]] = one ? { $push: one.map(bare) } : open[list[0]].map(bare);
    if (Object.keys(costs).length) secret[list[0]] = costs;
  }
  return { open, secret };
}

// 送出前把每一個修改拆開。may：這個人能不能寫成本，不能的話成本那一半就不送
export function hideCosts(ops, may) {
  const out = [];
  for (const o of ops) {
    const [col, id] = o.path;
    if (!HIDDEN.includes(col) || !o.data) { out.push(o); continue; }
    const { open, secret } = cut(col, o.data);
    if (Object.keys(open).length) out.push({ ...o, data: open });
    // 新建的資料沒填成本就不用寫；修改成空白要寫，才清得掉。進出紀錄的單價看進貨單就有，不另外存
    if (o.op === 'set') for (const k of Object.keys(secret)) if (!known(secret[k])) delete secret[k];
    if (may && col !== 'moves' && Object.keys(secret).length) out.push({ op: 'merge', path: ['costs', `${col}_${id}`], data: secret });
  }
  return out;
}

// 看得到成本的人：把兩半接回來，畫面照樣讀 x.cost。那筆沒記到成本的（店員用掉、賣掉的），先用料件現在的進價
export function joinCosts(col, rows, costs, costOf) {
  const list = LISTS[col];
  return rows.map((r) => {
    const c = costs.get(`${col}_${r.id}`), x = { ...r };
    if (c) for (const k of [...(FIELDS[col] || []), ...(LATER[col] || [])]) if (k in c) x[k] = c[k];
    if (list) x[list[0]] = (r[list[0]] || []).map((i) => ({ ...i, cost: c?.[list[0]]?.[i[list[1]]] ?? i.cost ?? costOf(i[list[1]]) ?? 0 }));
    if (col === 'returns') x.cost ??= costOf(x.partId) ?? 0;
    return x;
  });
}

// 看不到成本的人：就算資料裡還有舊版留下來的成本，也不放進畫面
export const dropCosts = (col, rows) => rows.map((r) => cut(col, r).open);

// 舊版寫在外面、還沒搬走的成本
export const leaked = (col, r) => {
  const { secret } = cut(col, r);
  return Object.values(secret).some(known);
};
