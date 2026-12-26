// ink.js：簽名。存成線條，不是圖片：一個簽名大約 2KB，印出來放多大都清楚。後台和客人的同意書共用
export const W = 600; // 簽名板不管多寬，座標都換算成 600 寬
export const strokes = (lines) => lines.map(([[x, y], ...rest]) => { let px = x, py = y; return `M${x} ${y}${rest.length ? '' : 'h1'}${rest.map(([a, b]) => { const s = `l${a - px} ${b - py}`; px = a; py = b; return s; }).join('')}`; }).join('');
export function pack(lines) {
  const all = lines.flat(), xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
  const long = lines.reduce((n, l) => n + l.slice(1).reduce((m, p, i) => m + Math.hypot(p[0] - l[i][0], p[1] - l[i][1]), 0), 0);
  // 只是碰到一下，或是想捲畫面、上下劃了一條直線，不算簽名
  const one = lines.length === 1 && lines[0], dx = one ? one[one.length - 1][0] - one[0][0] : 0, dy = one ? one[one.length - 1][1] - one[0][1] : 0;
  if (long < 90 || (one && Math.abs(dy) > Math.abs(dx) && long < Math.hypot(dx, dy) * 1.12)) return null;
  const x = Math.min(...xs) - 6, y = Math.min(...ys) - 6;
  return { path: strokes(lines), box: `${x} ${y} ${Math.max(...xs) - x + 6} ${Math.max(...ys) - y + 6}` };
}
