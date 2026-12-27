// 「波の図の中ではビームにまとまらない」の境目（PHY-05）。
// 向きの線が図の端に出る点で、そろうはずの波がどれだけそろっているか = |Σ a e^{iφ}|² / (Σ a)²
import { summary, phaseOf, components, VIEW, EPS, sinDeg } from './model.mjs';
export function gathered(N, d, steer) {
  const m = summary(N, d, steer).main; if (!m.length) return null;
  return Math.min(...m.map((t) => { const s = sinDeg(t), c = Math.sqrt(1 - s * s), R = Math.min(c > 0 ? VIEW.depth / c : Infinity, s ? VIEW.width / 2 / Math.abs(s) : Infinity), x = R * s, y = R * c, ph = phaseOf(d, steer), { C, S } = components(N, d, () => ph, x, y); let sum = 0; for (let n = 0; n < N; n++) sum += 1 / Math.sqrt(Math.hypot(x - (n - (N - 1) / 2) * d, y) + EPS); return (C * C + S * S) / (sum * sum); }));
}
const A = (angle) => ({ by: 'angle', angle });
console.log('図の端での、そろい具合（1 = 完全）。列は間隔');
for (const a of [0, 30, 60]) { console.log(`目標 ${a}°\n   N ` + [.25, .5, .6, .7, .8, 1, 1.2, 1.5].map((d) => String(d).padStart(5)).join('')); for (const N of [2, 4, 6, 8, 10, 12]) console.log(String(N).padStart(4), ...[.25, .5, .6, .7, .8, 1, 1.2, 1.5].map((d) => gathered(N, d, A(a)).toFixed(2).padStart(4))); }
console.log('正面で 0.5 を切る間隔:', [4, 6, 8, 10, 12].map((N) => { for (let c = 25; c <= 150; c++) if (gathered(N, c / 100, A(0)) < .5) return `${N} 素子 ${c / 100}`; return `${N} 素子 なし`; }).join('、'));
// 数だけでなく、正面の弧の上で、いちばん強い所がその向きにあるか
let mism = 0, tot = 0, ex = []; const ang = (N, d, steer, R) => { const ph = phaseOf(d, steer); let b = [0, 0]; for (let t = -89; t <= 89; t += .25) { const q = t * Math.PI / 180, { C, S } = components(N, d, () => ph, R * Math.sin(q), R * Math.cos(q)); if (C * C + S * S > b[1]) b = [t, C * C + S * S]; } return b[0]; };
for (const N of [2, 4, 6, 8, 10, 12]) for (const d of [.25, .4, .5]) for (const a of [0, 15, 30, 45, 60]) { if (gathered(N, d, A(a)) < .5) continue; tot++; const s = Math.sin(a * Math.PI / 180), R = Math.min(20 / Math.cos(a * Math.PI / 180), 13.5 / (s || 1e-9)); const w = summary(N, d, A(a)).width ?? 90, g = ang(N, d, A(a), R); if (Math.abs(g - a) > w / 4) { mism++; ex.push(`N${N} d${d} ${a}°→${g}`); } }
console.log(`0.5 以上で間隔 0.5 以下の ${tot} 通りのうち、図の端の弧でいちばん強い向きが、幅の 1/4 より大きくずれるもの: ${mism}`, ex.slice(0, 8).join(' / '));
