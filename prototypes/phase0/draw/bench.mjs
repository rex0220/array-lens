// 1 コマの計算の時間（PRF-01）。Node とブラウザーの両方で動く。素子は 12
export const N = 12, VIEW = { width: 27, depth: 20 }, EPS = 0.05, TICKS = 64, RES = 256, TAU = 2 * Math.PI;
const table = (() => { const n = 32 * RES + 2, t = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const r = i / RES, a = 1 / Math.sqrt(r + EPS); t[2 * i] = a * Math.cos(TAU * r); t[2 * i + 1] = a * Math.sin(TAU * r); } return t; })();
export function maker(W, H) {
  const P = W * H, co = [], si = [], di = [], C = new Float32Array(P), S = new Float32Array(P), out = new Uint32Array(P);
  for (let n = 0; n < N; n++) { co.push(new Float32Array(P)); si.push(new Float32Array(P)); di.push(new Uint16Array(P)); }
  const one = (n, d, c, s, q) => { const xn = (n - (N - 1) / 2) * d; let i = 0; for (let j = 0; j < H; j++) { const y = (H - j - .5) * VIEW.depth / H, yy = y * y; for (let k = 0; k < W; k++, i++) { const x = (k + .5) * VIEW.width / W - VIEW.width / 2 - xn, r = Math.sqrt(x * x + yy), p = r * RES, m = p | 0, u = p - m, a = table[2 * m], b = table[2 * m + 1]; c[i] = a + u * (table[2 * m + 2] - a); s[i] = b + u * (table[2 * m + 3] - b); q[i] = r * TICKS; } } };
  const build = (d) => { for (let n = 0; n < N; n++) one(n, d, co[n], si[n], di[n]); };
  const sum = (phase) => { C.fill(0); S.fill(0); for (let n = 0; n < N; n++) { const cp = Math.cos(n * phase), sp = Math.sin(n * phase), c = co[n], s = si[n]; for (let i = 0; i < P; i++) { const a = c[i], b = s[i]; C[i] += a * cp - b * sp; S[i] += b * cp + a * sp; } } };
  const swap = (from, to, elapsed) => { C.fill(0); S.fill(0); for (let n = 0; n < N; n++) { const c0 = Math.cos(n * from), s0 = Math.sin(n * from), c1 = Math.cos(n * to), s1 = Math.sin(n * to), c = co[n], s = si[n], q = di[n]; for (let i = 0; i < P; i++) { const a = c[i], b = s[i], now = q[i] < elapsed, cp = now ? c1 : c0, sp = now ? s1 : s0; C[i] += a * cp - b * sp; S[i] += b * cp + a * sp; } } };
  const lut = new Uint32Array(1024).map((_, i) => (0xff000000 | (i * 4099)) >>> 0);
  const wave = (t) => { const c = Math.cos(t) * 170, s = Math.sin(t) * 170; for (let i = 0; i < P; i++) { const v = C[i] * c + S[i] * s + 512; out[i] = lut[v < 0 ? 0 : v > 1023 ? 1023 : v | 0]; } };
  const mean = () => { for (let i = 0; i < P; i++) { const v = (C[i] * C[i] + S[i] * S[i]) * 200; out[i] = lut[v > 1023 ? 1023 : v | 0]; } };
  return { W, H, out, build, sum, swap, wave, mean };
}
export const JOBS = {
  '時間だけ': (m, i) => m.wave(i * .1),
  '位相差のドラッグ': (m, i) => { m.sum(i * .05); m.wave(i * .1); },
  '切り替えの途中': (m, i) => { m.swap(0, 1.57, (i * 29) % 1600); m.wave(i * .1); },
  '間隔のドラッグ': (m, i) => { m.build(.25 + (i % 125) / 100); m.sum(1); m.wave(i * .1); },
};
export const SIZES = [[405, 300], [540, 400], [810, 600]];
export function measure(show = () => {}, count = 60) {
  const rows = [];
  for (const [W, H] of SIZES) { const m = maker(W, H); m.build(.5); for (const [name, job] of Object.entries(JOBS)) { for (let i = 0; i < 10; i++) job(m, i); const t = []; for (let i = 0; i < count; i++) { const a = performance.now(); job(m, i); show(m); t.push(performance.now() - a); } t.sort((a, b) => a - b); rows.push({ size: `${W}x${H}`, job: name, median: +t[count >> 1].toFixed(1), p95: +t[Math.floor(count * .95)].toFixed(1) }); } }
  return rows;
}
