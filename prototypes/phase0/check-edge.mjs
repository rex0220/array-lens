// 「端に出かかっている」ときに示す強さ（PHY-04）。±90° の強いほうが、出かかっている側と違う設定を数える
import { phaseOf, steerSin, strength, dB } from './model.mjs';
let spilling = 0, wrong = 0; const examples = [];
for (let N = 2; N <= 12; N++) for (let c = 25; c <= 150; c++) for (let a = 0; a <= 60; a++) {
  const d = c / 100, steer = { by: 'angle', angle: a }, s0 = steerSin(d, steer), reach = 1 / (N * d);
  if (d * (1 + s0) >= 1 - 1e-9) continue; // 出る
  const left = 1 / d - s0 - 1 < reach - 1e-9; if (!left) continue; // 目標が 0° 以上なので、先に出かかるのは −90° の側
  spilling++;
  const right = 1 / d + s0 - 1 < reach - 1e-9, ph = phaseOf(d, steer), L = strength(N, N, d, ph, -1), R = strength(N, N, d, ph, 1);
  if (R > L + 1e-9 && !right) { wrong++; if ([[8, 48, 60], [4, 45, 60], [6, 49, 60]].some(([n, k, t]) => n === N && k === c && t === a)) examples.push(`${N} 素子・${d}・${a}°: −90° ${dB(L).toFixed(1)} dB、+90° ${dB(R).toFixed(1)} dB`); }
}
console.log(`目標 0〜60° で「出かかっている」 ${spilling} 通りのうち、強いほうの端が、出かかっていない側（+90°。メインローブ自身のすそ）になるもの: ${wrong}`); console.log(examples.join('\n'));
