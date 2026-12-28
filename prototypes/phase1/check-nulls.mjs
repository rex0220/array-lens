// 消える向きの式（ψ = 360° × k/M、k は M の倍数でない整数）で出した角度の強さが、エンジンでも 0 になるかを確かめる。設定を総当たり（設計書 4.3、付録 D.5）
// ±1 の境目には、そろう向き（AD-05）と同じ 10⁻⁹ のあそびを置き、±90° にそろえる
import { readFileSync } from 'node:fs'; import vm from 'node:vm';
const NEAR = 1e-9;
const E = vm.runInNewContext(readFileSync(new URL('./engine.js', import.meta.url), 'utf8') + ';engine', {});
let checked = 0, worst = 0, most = 0, none = 0;
for (let elements = 2; elements <= 12; elements += 1) for (let active = 1; active <= elements; active += 1) for (const spacing of [0.25, 0.3, 0.5, 0.75, 1, 1.2, 1.5]) for (const phase of [-180, -179, -90, -33, 0, 1, 45, 90, 171, 180]) {
  const e = { setting: { elements, spacing, steer: { by: 'phase', phase } }, active }; const all = [];
  for (let k = -40; k <= 40; k += 1) { if (k % active === 0) continue; const x = (phase / 360 + k / active) / spacing; if (Math.abs(x) <= 1 + NEAR) all.push(Math.abs(x) >= 1 - NEAR ? Math.sign(x) * 90 : (Math.asin(x) * 180) / Math.PI); }
  if (!all.length) none += 1; most = Math.max(most, all.length);
  for (const a of all) { worst = Math.max(worst, E.arrowsAt(e, a).strength); checked += 1; }
}
console.log(`${checked} の向き。強さの最大 ${worst.toExponential(2)}。1 つの設定での最大の数 ${most}。1 つも無い設定 ${none}`);
// DEF-01 の刻みの全部の組（出している数 2〜12、間隔 126 通り、位相差 361 通りと目標の角度 121 通り）で、±1 の境目を数える
let every = 0, lost = 0, exact = 0, inside = 0, gap = 1; const phases = [...Array.from({ length: 361 }, (_, i) => ({ by: 'phase', phase: i - 180 })), ...Array.from({ length: 121 }, (_, i) => ({ by: 'angle', angle: i - 60 }))];
for (let d = 25; d <= 150; d += 1) for (const steer of new Map(phases.map((steer) => [`${steer.by}${steer.phase ?? steer.angle}`, E.phaseOf(d / 100, steer)])).values()) for (let active = 2; active <= 12; active += 1) for (let k = -Math.ceil(active * 2.1); k <= active * 2.1; k += 1) {
  if (k % active === 0) continue; const size = Math.abs((steer / 360 + k / active) / (d / 100));
  if (size > 1 + NEAR) gap = Math.min(gap, size - 1); else { every += 1; if (size > 1) lost += 1; else if (size === 1) exact += 1; else if (size > 1 - NEAR) inside += 1; else gap = Math.min(gap, 1 - size); }
}
console.log(`全部の刻みで ${every} の向き。あそびが無いと落ちるもの ${lost}、ちょうど ±1 のもの ${exact}、±1 のすぐ内側に丸められたもの ${inside}。ほかは、±1 から ${gap.toExponential(2)} 以上離れている`);
