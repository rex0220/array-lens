// 消える向きの式（ψ = 360° × k/M、k は M の倍数でない整数）で出した角度の強さが、エンジンでも 0 になるかを確かめる。設定を総当たり
import { readFileSync } from 'node:fs'; import vm from 'node:vm';
const E = vm.runInNewContext(readFileSync(new URL('./engine.js', import.meta.url), 'utf8') + ';engine', {});
let checked = 0, worst = 0, most = 0, none = 0;
for (let elements = 2; elements <= 12; elements += 1) for (let active = 1; active <= elements; active += 1) for (const spacing of [0.25, 0.3, 0.5, 0.75, 1, 1.2, 1.5]) for (const phase of [-180, -179, -90, -33, 0, 1, 45, 90, 171, 180]) {
  const e = { setting: { elements, spacing, steer: { by: 'phase', phase } }, active }; const all = [];
  for (let k = -40; k <= 40; k += 1) { if (k % active === 0) continue; const x = (phase / 360 + k / active) / spacing; if (Math.abs(x) <= 1) all.push((Math.asin(x) * 180) / Math.PI); }
  if (!all.length) none += 1; most = Math.max(most, all.length);
  for (const a of all) { worst = Math.max(worst, E.arrowsAt(e, a).strength); checked += 1; }
}
console.log(`${checked} の向き。強さの最大 ${worst.toExponential(2)}。1 つの設定での最大の数 ${most}。1 つも無い設定 ${none}`);
