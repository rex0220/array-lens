// 読み出し（PHY-03・04・09）。7.1 の結末と、範囲の全部の値を、総当たりの走査と比べる
import { summary, strength, phaseOf, steerSin, halfPsi, asinDeg, dB, arrows } from './model.mjs';
const A = (angle) => ({ by: 'angle', angle }), P = (phase) => ({ by: 'phase', phase });
const f = (a) => a.map((x) => x.toFixed(1)).join(', ') || '無し';
for (const [name, N, d, st, M] of [['正面', 8, .5, A(0)], ['30°', 8, .5, A(30)], ['広すぎる', 4, 1.2, A(0)], ['正面を消す', 2, .5, P(180)], ['そろう向き無し', 8, .25, P(180)], ['60° 標準', 8, .5, A(60)], ['2 素子 d.25', 2, .25, A(0)], ['30° d.66', 8, .66, A(30)], ['30° 3 個だけ', 8, .5, A(30), 3], ['1 個だけ', 8, .5, A(30), 1]]) {
  const r = summary(N, d, st, M ?? N);
  console.log(`${name}: 位相差 ${phaseOf(d, st).toFixed(2)}° | そろう向き ${f(r.aligned)} | メイン ${f(r.main)} | 幅 ${r.width?.toFixed(1) ?? '決まらない'} | サイド ${r.side ? `${f(r.side.angles)}° ${dB(r.side.strength).toFixed(1)} dB` : '無し'} | ${r.kind} ${f(r.grating)} | 端 ${dB(r.edge).toFixed(1)} dB`);
}
console.log('−3 dB のずれ ψ（度）:', [2, 3, 4, 8, 12].map((M) => `${M}:${halfPsi(M).toFixed(3)}`).join(' '));
// 総当たり: 素子の数 × 間隔 × 角度・位相差。sin の軸を細かく走査した結果と比べる
let settings = 0, minGap = 9, worstW = 0, worstS = 0, bad = 0, kinds = {};
const steers = []; for (let a = -60; a <= 60; a += 5) steers.push(A(a)); for (let p = -180; p <= 180; p += 15) steers.push(P(p));
for (let N = 2; N <= 12; N++) for (let c = 25; c <= 150; c += 5) for (const st of steers) {
  const d = c / 100, r = summary(N, d, st), ph = phaseOf(d, st); settings++; kinds[r.kind] = (kinds[r.kind] ?? 0) + 1;
  const K = 2000, v = new Float64Array(K + 1); for (let i = 0; i <= K; i++) v[i] = strength(N, N, d, ph, -1 + 2 * i / K);
  const near = (s) => r.aligned.some((a) => Math.abs(Math.sin(a * Math.PI / 180) - s) < 0.3 / (N * d));
  let top = 0; for (let i = 1; i < K; i++) if (v[i] >= v[i - 1] && v[i] > v[i + 1] && !near(-1 + 2 * i / K)) top = Math.max(top, v[i]);
  const mine = r.side?.strength ?? 0; if ((top === 0) !== (mine === 0)) { const s = r.side && Math.max(...r.side.angles.map((a) => 1 - Math.abs(Math.sin(a * Math.PI / 180)))); if (!(s < 0.001)) { bad++; if (bad < 6) console.log('食い違い', N, d, st, top, mine); } } else worstS = Math.max(worstS, Math.abs(top - mine));
  for (const a of r.aligned) if (Math.abs(strength(N, N, d, ph, Math.sin(a * Math.PI / 180)) - 1) > 1e-9) bad++;
  if (r.width !== null) { const s0 = Math.sin(r.main[0] * Math.PI / 180), g = (x) => strength(N, N, d, ph, x) - 0.5;
    // 粗く外へ進んで 0.5 を切る所を見つけ、二分法で詰める
    const edgeOf = (dir) => { let a = s0, b = s0; while (Math.abs(b) < 1 && g(b) > 0) { a = b; b = Math.max(-1, Math.min(1, b + dir * 0.02 / (N * d))); } if (g(b) > 0) return b; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (g(m) > 0) a = m; else b = m; } return b; };
    worstW = Math.max(worstW, Math.abs(asinDeg(edgeOf(1)) - asinDeg(edgeOf(-1)) - r.width)); }
}
console.log(`総当たり ${settings} 通り: 食い違い ${bad}、サイドローブの強さの差 最大 ${worstS.toExponential(1)}、幅の差 最大 ${worstW.toExponential(1)}°`, kinds);
// 境目のあそび 1e-9 で、別の区分に落ちる設定が無いか（全部の刻み）
for (let c = 25; c <= 150; c++) for (let a = -60; a <= 60; a++) for (let m = -4; m <= 4; m++) { const o = Math.abs(Math.abs(steerSin(c / 100, A(a)) + m * 100 / c) - 1); if (o > 1e-12) minGap = Math.min(minGap, o); }
for (let c = 25; c <= 150; c++) for (let p = -180; p <= 180; p++) for (let m = -4; m <= 4; m++) { const o = Math.abs(Math.abs(steerSin(c / 100, P(p)) + m * 100 / c) - 1); if (o > 1e-12) minGap = Math.min(minGap, o); }
console.log('そろう向きが ±90° にいちばん近い（ちょうどを除く）差:', minGap.toExponential(2));
let minSpill = 9; for (let N = 2; N <= 12; N++) for (let c = 25; c <= 150; c++) for (const st of [...Array(121)].map((_, i) => A(i - 60)).concat([...Array(361)].map((_, i) => P(i - 180)))) for (let m = -4; m <= 4; m++) { const o = Math.abs(Math.abs(steerSin(c / 100, st) + m * 100 / c) - 1 - 100 / (N * c)); if (o > 1e-12) minSpill = Math.min(minSpill, o); }
console.log('「出かかっている」の境目にいちばん近い差:', minSpill.toExponential(2));
// 矢印
const z = arrows(8, .5, 90, 0); console.log('矢印 8 素子 30° 設定で正面を見る: 和', Math.hypot(z.x, z.y).toExponential(1), '／ 30° を見る: 和', arrows(8, .5, 90, .5).x);
