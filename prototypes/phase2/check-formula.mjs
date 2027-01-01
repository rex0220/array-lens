// 周波数を変えたときの読み出しを、別に書いた式と、角度の走査、遠くの波の場で確かめる（要件 TST-05、設計書 6.11、付録 F.2・B.19）
// 使い方: node prototypes/phase2/check-formula.mjs [通りの数]（標準の 4,000 通りで 2 秒ほど）。でたらめに選ぶが、毎回同じ並びになる
import '../phase1/hooks.mjs';
const { arrowsAt, fieldAt, nullsOf, readingOf } = await import('../../src/engine/index.ts');
const DEGREES = 180 / Math.PI;
const times = Number(process.argv[2] ?? 4000);

let seed = 1;
const pick = (count) => (seed = (seed * 48271) % 2147483647) % count;
const faults = {};
const kinds = {};
const fault = (name, about) => {
  faults[name] = (faults[name] ?? 0) + 1;
  if (faults[name] <= 4) console.log('違う', name, JSON.stringify(about));
};

for (let count = 0; count < times; count += 1) {
  const [elements, spacing, change] = [2 + pick(11), (25 + pick(126)) / 100, pick(41) - 20];
  const steer = count % 3 === 0 ? { by: 'phase', phase: pick(361) - 180 } : { by: 'angle', angle: pick(121) - 60 };
  const active = pick(3) === 0 ? 2 + pick(elements - 1) : elements;
  const emission = { setting: { elements, spacing, steer, ...(change === 0 ? {} : { frequency: change }) }, active };
  const reading = readingOf(emission);
  const ratio = 1 + change / 100;
  // 位相差は、もとの間隔と、もとの向きだけで決まる
  const raw = steer.by === 'angle' ? 360 * spacing * Math.sin(steer.angle / DEGREES) : steer.phase;
  const step = steer.by === 'angle' ? raw - 360 * Math.round(raw / 360) : raw;
  if (Math.abs(((reading.phase - step + 540) % 360) - 180) > 1e-9) fault('位相差', emission);

  /** 向きごとの強さ。1 個ずつ足す */
  const strength = (degrees) => {
    let [x, y] = [0, 0];
    for (let n = 0; n < active; n += 1) {
      const turn = n * (step / DEGREES - 2 * Math.PI * spacing * ratio * Math.sin(degrees / DEGREES));
      x += Math.cos(turn);
      y += Math.sin(turn);
    }
    return (x * x + y * y) / elements ** 2;
  };
  const top = (active / elements) ** 2;

  // そろう向き: 位相差 + 360 k = 360 d r sin θ を、全部並べる
  const aligned = [];
  for (let k = -4; k <= 4; k += 1) {
    const sine = (step + 360 * k) / 360 / spacing / ratio;
    if (Math.abs(sine) <= 1 + 1e-9) aligned.push(Math.asin(Math.max(-1, Math.min(1, sine))) * DEGREES);
  }
  aligned.sort((a, b) => a - b);
  if (aligned.length !== reading.aligned.length || aligned.some((angle, i) => Math.abs(angle - reading.aligned[i]) > 1e-5)) fault('そろう向き', { emission, aligned, engine: reading.aligned });
  for (const angle of [...reading.main, ...reading.aligned]) if (Math.abs(strength(angle) - top) > 1e-9) fault('そろう向きの強さ', emission);

  // ビーム: 目標の角度なら sin θ0 / r。位相差なら、正面にいちばん近いもの
  const moved = Math.sin((steer.angle ?? 0) / DEGREES) / ratio;
  const nearest = Math.min(...aligned.map(Math.abs));
  const beam = steer.by === 'phase' ? aligned.filter((angle) => Math.abs(angle) - nearest < 1e-6) : Math.abs(moved) <= 1 ? [Math.asin(moved) * DEGREES] : [];
  if (beam.length !== reading.main.length || beam.some((angle, i) => Math.abs(angle - reading.main[i]) > 1e-5)) fault('ビーム', { emission, beam, engine: reading.main });
  if ((aligned.length > 1 || (aligned.length === 1 && beam.length === 0)) !== (reading.grating === 'appears')) fault('グレーティングローブの区分', { emission, engine: reading.grating });

  for (const angle of nullsOf(emission)) if (strength(angle) > 1e-18) fault('消える向き', { emission, angle });

  // 0.05° ごとに、端でない山を探す
  const values = Array.from({ length: 3601 }, (_, i) => strength(-90 + i * 0.05));
  const sides = values.filter((value, i) => i > 0 && i < 3600 && value > values[i - 1] && value >= values[i + 1] && !aligned.some((angle) => Math.abs(angle - (-90 + i * 0.05)) < 0.2));
  const side = Math.max(0, ...sides);
  if (reading.side === null ? side > 0 : Math.abs(side - reading.side.strength) > 2e-3 * top) fault('サイドローブ', { emission, side, engine: reading.side });

  // 幅: ビームから両側へ進み、半分になる所
  const half = (direction) => {
    let far = 0;
    while (strength(beam[0] + direction * far) > top / 2) if (Math.abs(beam[0] + direction * (far += 0.05)) > 90) return null;
    let near = far - 0.05;
    for (let i = 0; i < 40; i += 1) {
      const middle = (near + far) / 2;
      if (strength(beam[0] + direction * middle) > top / 2) near = middle;
      else far = middle;
    }
    return near;
  };
  if (beam.length === 1) {
    const [left, right] = [half(-1), half(1)];
    // 走査は 0.05° ずつなので、半分になる所が ±90° のすぐ内側だと見落とす。見つけたときだけ、くらべる
    if (left !== null && right !== null && (reading.width === null || Math.abs(left + right - reading.width) > 1e-6)) fault('幅', { emission, width: left + right, engine: reading.width });
    if ((left === null || right === null) && reading.width !== null && [-1, 1].every((side) => Math.abs(strength(side * 90) - top / 2) > 0.01 * top)) fault('幅が決まらない', { emission, engine: reading.width });
  } else if (reading.width !== null) fault('幅が決まらない', { emission, engine: reading.width });

  // 矢印の和と、遠くの波の場。左右の符号も、ここで合う
  const look = pick(181) - 90;
  if (Math.abs(arrowsAt(emission, look).strength - strength(look)) > 1e-10) fault('矢印', { emission, look });
  const far = 20_000;
  const root = ((active - elements) / 2) * spacing;
  const { mean } = fieldAt({ ...emission, tick: 0, switching: null }, root + far * Math.sin(look / DEGREES), far * Math.cos(look / DEGREES));
  if (Math.abs((mean * 2 * far) / elements ** 2 - strength(look)) > 2e-2) fault('遠くの波', { emission, look });

  const kind = beam.length === 1 ? '1 本' : beam.length === 2 ? '左右に 2 つ' : aligned.length > 0 ? '無くなって、別の向きが残る' : '無し';
  kinds[kind] = (kinds[kind] ?? 0) + 1;
}
const bad = Object.values(faults).reduce((sum, count) => sum + count, 0);
console.log(`試した数 ${times}。違い ${bad} ${bad === 0 ? '' : JSON.stringify(faults)}。ビームのゆくえ: ${Object.entries(kinds).map(([kind, count]) => `${kind} ${count}`).join('、')}`);
process.exitCode = bad === 0 ? 0 : 1;
