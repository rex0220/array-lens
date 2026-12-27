// 切り替え（PHY-08）。0° → 30°、8 素子、間隔 0.5。経過は 1/64 周期の目盛り。r·64 < 経過 なら新しい位相差
import { TICKS, VIEW, components, phaseOf } from './model.mjs';
const N = 8, d = .5, p0 = 0, p1 = phaseOf(d, { by: 'angle', angle: 30 });
const mid = (e) => (r) => (r * TICKS < e ? p1 : p0), pow = (v) => v.C * v.C + v.S * v.S;
const arc = (R, at) => { let b = [0, -1]; for (let t = -90; t <= 90; t += .1) { const q = t * Math.PI / 180, v = pow(components(N, d, at, R * Math.sin(q), R * Math.cos(q))); if (v > b[1]) b = [t, v]; } return b[0]; };
for (const T of [0, 1, 4, 5, 6, 8, 14, 15, 16, 17, 18, 20]) console.log(`${String(T).padStart(2)} 周期の後: 弧の上でいちばん強い向き 5λ ${arc(5, mid(T * TICKS)).toFixed(1)}°  16λ ${arc(16, mid(T * TICKS)).toFixed(1)}°`);
let same = [0, 0, 0]; const e = 8 * TICKS;
for (let y = .05; y < VIEW.depth; y += .1) for (let x = -13.45; x < 13.5; x += .1) { const rs = Array.from({ length: N }, (_, n) => Math.hypot(x - (n - 3.5) * d, y) * TICKS), v = components(N, d, mid(e), x, y), a = components(N, d, () => p0, x, y), b = components(N, d, () => p1, x, y); const all = rs.every((r) => r < e), none = rs.every((r) => r >= e); if (all && !(v.C === b.C && v.S === b.S) || none && !(v.C === a.C && v.S === a.S)) same[2]++; if (all) same[0]++; if (none) same[1]++; }
console.log(`8 周期の後の図: 全部が新しい点 ${same[0]}、全部が元の点 ${same[1]}、値の食い違い ${same[2]}`);
const end = (N, d) => Math.floor(Math.hypot(VIEW.width / 2 + (N - 1) * d / 2, VIEW.depth) * TICKS) + 1;
console.log('届き終わるまでの目盛り:', [[2, .25], [8, .5], [12, 1.5]].map(([n, q]) => `${n} 素子・${q}: ${end(n, q)}（${(end(n, q) / TICKS).toFixed(1)} 周期、1/16 周期で ${Math.ceil(end(n, q) / 4)} 回）`).join('、'));
