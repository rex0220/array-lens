// Phase 0 の設計の試作。製品のコードではない。式と判断は docs/architecture.md の 3 章
export const TICKS = 64;                       // 1 周期の目盛り
export const VIEW = { width: 27, depth: 20 };  // 波の図の範囲（波長）
export const EPS = 0.05;                       // 素子の真上で、振れ幅を有限にするための値（波長）
const NEAR = 1e-9;
const TAU = 2 * Math.PI;

export function sinDeg(a) { return a === 0 ? 0 : Math.abs(a) === 30 ? Math.sign(a) / 2 : Math.abs(a) === 90 ? Math.sign(a) : Math.sin(a * Math.PI / 180); }
export const asinDeg = (s) => Math.asin(s) * 180 / Math.PI;
/** (−180, 180] に直す */
export function wrap(p) { const q = p - 360 * Math.round(p / 360); return q <= -180 ? q + 360 : q; }
/** そろう向きの sin（折り返しの前） */
export const steerSin = (d, steer) => steer.by === 'angle' ? sinDeg(steer.angle) : steer.phase / (360 * d);
export const phaseOf = (d, steer) => steer.by === 'angle' ? wrap(360 * d * sinDeg(steer.angle)) : steer.phase;

/** 向き（sin）での矢印。道のりの分と、ずらした分 */
export function arrows(M, d, phase, s) {
  const list = []; let x = 0, y = 0;
  for (let n = 0; n < M; n++) { const path = -360 * d * n * s, shift = n * phase, a = (path + shift) * Math.PI / 180; x += Math.cos(a); y += Math.sin(a); list.push({ path, shift, x, y }); }
  return { list, x, y };
}
export function strength(M, N, d, phase, s) { const { x, y } = arrows(M, d, phase, s); return (x * x + y * y) / (N * N); }

/** ずれ ψ（度）だけで決まる強さ（M 個のうち全部そろって 1） */
const byPsi = (M, psi) => { let x = 0, y = 0; for (let n = 0; n < M; n++) { x += Math.cos(n * psi * Math.PI / 180); y += Math.sin(n * psi * Math.PI / 180); } return (x * x + y * y) / (M * M); };
/** −3 dB になるずれ。二分法 */
export function halfPsi(M) { let lo = 0, hi = 360 / M; for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (byPsi(M, mid) > 0.5) lo = mid; else hi = mid; } return (lo + hi) / 2; }
/** 0 になるずれ 360k/M と 360(k+1)/M の間の、山のずれと強さ。黄金分割 */
export function sidePeaks(M) {
  const out = [], g = (Math.sqrt(5) - 1) / 2;
  for (let k = 1; k <= M - 2; k++) { let a = 360 * k / M, b = 360 * (k + 1) / M; for (let i = 0; i < 80; i++) { const c = b - g * (b - a), e = a + g * (b - a); if (byPsi(M, c) > byPsi(M, e)) b = e; else a = c; } const psi = (a + b) / 2; out.push({ psi, strength: byPsi(M, psi) }); }
  return out;
}

export function summary(N, d, steer, M = N) {
  const s0 = steerSin(d, steer), all = [];
  const reach = Math.ceil(2 * d + Math.abs(s0) * d) + 1;
  for (let m = -reach; m <= reach; m++) { const s = s0 + m / d; if (Math.abs(s) <= 1 + NEAR) all.push(Math.max(-1, Math.min(1, s))); }
  // メインローブ
  let main = [];
  if (all.length) { if (steer.by === 'angle') main = [s0]; else { const best = Math.min(...all.map(Math.abs)); main = all.filter((s) => Math.abs(s) - best < NEAR); } }
  // 幅
  let width = null;
  if (M >= 2 && main.length === 1) { const h = halfPsi(M) / (360 * d), a = main[0] - h, b = main[0] + h; if (a >= -1 - NEAR && b <= 1 + NEAR) width = asinDeg(Math.min(1, b)) - asinDeg(Math.max(-1, a)); }
  // サイドローブ
  const sides = [];
  for (const p of sidePeaks(M)) for (let m = -reach - 1; m <= reach + 1; m++) { const s = s0 - p.psi / (360 * d) + m / d; if (Math.abs(s) < 1 - NEAR) sides.push({ s, strength: p.strength * (M / N) ** 2 }); }
  const top = Math.max(...sides.map((x) => x.strength), 0);
  const side = sides.length ? { angles: sides.filter((x) => x.strength > top * (1 - NEAR)).map((x) => asinDeg(x.s)).sort((a, b) => a - b), strength: top } : null;
  // グレーティングローブ
  const phase = phaseOf(d, steer);
  let spill = false;
  for (let m = -reach; m <= reach; m++) { const over = Math.abs(s0 + m / d) - 1; if (over > NEAR && over < 1 / (N * d) - NEAR) spill = true; }
  const grating = all.filter((s) => !main.some((t) => Math.abs(s - t) < NEAR));
  const edge = Math.max(strength(N, N, d, phase, -1), strength(N, N, d, phase, 1));
  return { aligned: all.map(asinDeg).sort((a, b) => a - b), main: main.map(asinDeg), width, side, grating: grating.map(asinDeg).sort((a, b) => a - b), kind: grating.length || (all.length > 1 && main.length > 1) ? 'appears' : spill ? 'spilling' : 'none', edge };
}

/** 点 (x, y) の波。cos と sin の成分。C cos ωt + S sin ωt がその時刻の値 */
export function components(N, d, phaseAt, x, y, M = N) {
  let C = 0, S = 0;
  for (let n = 0; n < M; n++) { const r = Math.hypot(x - (n - (N - 1) / 2) * d, y), a = 1 / Math.sqrt(r + EPS), q = TAU * r + n * phaseAt(r) * Math.PI / 180; C += a * Math.cos(q); S += a * Math.sin(q); }
  return { C, S };
}
export const dB = (p) => 10 * Math.log10(Math.max(p, 1e-10));
