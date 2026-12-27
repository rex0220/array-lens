// 速い計算（ENG-03）の誤差。Float32 の控え + 距離の表の補間 と、1 点ずつの Float64 の差
import { VIEW, EPS, components, phaseOf } from './model.mjs';
const TAU = 2 * Math.PI, W = 540, H = 400, P = W * H;
export const makeTable = (res) => { const n = 32 * res + 2, t = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const r = i / res, a = 1 / Math.sqrt(r + EPS); t[2 * i] = a * Math.cos(TAU * r); t[2 * i + 1] = a * Math.sin(TAU * r); } return t; };
const A = (angle) => ({ by: 'angle', angle });
const cases = [[8, .5, A(0)], [8, .5, A(30)], [4, 1.2, A(0)], [2, .5, { by: 'phase', phase: 180 }], [12, 1.5, A(60)], [12, .25, A(-60)]];
for (const [label, res, lerp] of [['直接 cos/sin', 0], ['表 256・近い点', 256, false], ['表 1024・近い点', 1024, false], ['表 256・補間', 256, true], ['表 512・補間', 512, true]]) {
  const T = res ? makeTable(res) : null; let worst = 0, worstFar = 0;
  for (const [N, d, st] of cases) { const ph = phaseOf(d, st), C = new Float32Array(P), S = new Float32Array(P);
    for (let n = 0; n < N; n++) { const cp = Math.fround(Math.cos(n * ph * Math.PI / 180)), sp = Math.fround(Math.sin(n * ph * Math.PI / 180)), xn = (n - (N - 1) / 2) * d; let i = 0;
      for (let j = 0; j < H; j++) { const y = (H - j - .5) * VIEW.depth / H; for (let k = 0; k < W; k++, i++) { const x = (k + .5) * VIEW.width / W - VIEW.width / 2 - xn, r = Math.sqrt(x * x + y * y); let c, s;
        if (!res) { const a = 1 / Math.sqrt(r + EPS); c = Math.fround(a * Math.cos(TAU * r)); s = Math.fround(a * Math.sin(TAU * r)); } else { const q = r * res, m = lerp ? q | 0 : (q + .5) | 0, u = lerp ? q - m : 0; c = Math.fround(T[2 * m] + u * (T[2 * m + 2] - T[2 * m])); s = Math.fround(T[2 * m + 1] + u * (T[2 * m + 3] - T[2 * m + 1])); }
        C[i] += c * cp - s * sp; S[i] += s * cp + c * sp; } } }
    for (let i = 0; i < P; i += 7) { const k = i % W, j = (i / W) | 0, y = (H - j - .5) * VIEW.depth / H, x = (k + .5) * VIEW.width / W - VIEW.width / 2, e = components(N, d, () => ph, x, y); let sum = 0, near = 99; for (let n = 0; n < N; n++) { const r = Math.hypot(x - (n - (N - 1) / 2) * d, y); near = Math.min(near, r); sum += 1 / Math.sqrt(r + EPS); } const err = Math.max(Math.abs(e.C - C[i]), Math.abs(e.S - S[i])) / sum; worst = Math.max(worst, err); if (near > .5) worstFar = Math.max(worstFar, err); } }
  console.log(`${label}: 全部そろった振れ幅との比で、最大 ${worst.toExponential(1)}（素子から 0.5 波長より遠い所 ${worstFar.toExponential(1)}）`);
}
