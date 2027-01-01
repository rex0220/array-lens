// 端を弱めたとき（周波数も変える）の読み出しを、別に書いた式と、角度の走査、遠くの波の場で確かめる（要件 TST-06、設計書 7.11、付録 G.2・B.24）
// 使い方: node prototypes/phase3/check-formula.mjs [通りの数] [並びの番号]（標準の 4,000 通りで 3 秒ほど）。でたらめに選ぶが、番号が同じなら、毎回同じ並びになる
import '../phase1/hooks.mjs';
const { arrowsAt, fieldAt, nullsOf, readingOf, topOf } = await import('../../src/engine/index.ts');
const DEGREES = 180 / Math.PI;
const times = Number(process.argv[2] ?? 4000);

let seed = Number(process.argv[3] ?? 1);
const pick = (count) => (seed = (seed * 48271) % 2147483647) % count;
let [nullCount, spillCount] = [0, 0];
const faults = {};
const kinds = {};
const fault = (name, about) => {
  faults[name] = (faults[name] ?? 0) + 1;
  if (faults[name] <= 4) console.log('違う', name, JSON.stringify(about));
};

for (let count = 0; count < times; count += 1) {
  const [elements, spacing, change] = [2 + pick(11), (25 + pick(126)) / 100, pick(41) - 20];
  const edge = 20 + pick(80);
  const steer = count % 3 === 0 ? { by: 'phase', phase: pick(361) - 180 } : { by: 'angle', angle: pick(121) - 60 };
  const active = pick(3) === 0 ? 2 + pick(elements - 1) : elements;
  const emission = { setting: { elements, spacing, steer, ...(change === 0 ? {} : { frequency: change }), edge }, active };
  const reading = readingOf(emission);
  const ratio = 1 + change / 100;
  // 位相差は、もとの間隔と、もとの向きだけで決まる
  const raw = steer.by === 'angle' ? 360 * spacing * Math.sin(steer.angle / DEGREES) : steer.phase;
  const step = steer.by === 'angle' ? raw - 360 * Math.round(raw / 360) : raw;
  if (Math.abs(((reading.phase - step + 540) % 360) - 180) > 1e-9) fault('位相差', emission);

  // 教科書の式 6.18（m = 2）: h + (1 − h) cos²(π x / ((K − 1) d))
  const weights = Array.from({ length: elements }, (_, n) => edge / 100 + (1 - edge / 100) * Math.cos((Math.PI * (n - (elements - 1) / 2)) / (elements - 1)) ** 2);
  /** 向きごとの強さ。1 個ずつ足す */
  const strength = (degrees) => {
    let [x, y] = [0, 0];
    for (let n = 0; n < active; n += 1) {
      const turn = n * (step / DEGREES - 2 * Math.PI * spacing * ratio * Math.sin(degrees / DEGREES));
      x += weights[n] * Math.cos(turn);
      y += weights[n] * Math.sin(turn);
    }
    return (x * x + y * y) / elements ** 2;
  };
  const top = (weights.slice(0, active).reduce((sum, value) => sum + value, 0) / elements) ** 2;
  if (Math.abs(topOf(emission) - top) > 1e-12) fault('ビームの強さ', emission);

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

  const nulls = nullsOf(emission);
  for (const angle of nulls) if (strength(angle) > 1e-24 * top) fault('消える向き', { emission, angle });
  nullCount += nulls.length;
  // 見落としが無いか: 0.05° ごとの谷を細かくたどり、0 まで下がるものが、すべて入っている
  {
    const at = (i) => strength(-90 + i * 0.05);
    let [before, here] = [Infinity, at(0)];
    for (let i = 0; i <= 3600; i += 1) {
      const after = i === 3600 ? Infinity : at(i + 1);
      if (here <= before && here < after && here < 1e-3 * top) {
        let [low, high] = [-90 + Math.max(0, i - 1) * 0.05, -90 + Math.min(3600, i + 1) * 0.05];
        for (let k = 0; k < 100; k += 1) {
          const third = (high - low) / 3;
          if (strength(low + third) > strength(high - third)) low += third;
          else high -= third;
        }
        const middle = (low + high) / 2;
        if (strength(middle) < 1e-13 * top && !nulls.some((angle) => Math.abs(angle - middle) < 1e-3)) fault('消える向きの見落とし', { emission, middle, level: strength(middle) / top });
      }
      [before, here] = [here, after];
    }
  }

  if (reading.grating !== 'appears') {
    const all = (sine) => {
      let [x, y] = [0, 0];
      weights.forEach((weight, n) => {
        const turn = n * (step / DEGREES - 2 * Math.PI * spacing * ratio * sine);
        x += weight * Math.cos(turn);
        y += weight * Math.sin(turn);
      });
      return (x * x + y * y) / elements ** 2;
    };
    const whole = (weights.reduce((sum, value) => sum + value, 0) / elements) ** 2;
    // ±90° から外へ、下がらずに、波がそろう所まで上がれるか。端のすぐ外に頂上や谷があっても飛び越えないように、初めは細かく進む
    const spills = [-1, 1].filter((side) => {
      if (aligned.some((angle) => Math.abs(angle - side * 90) < 1e-9)) return false; // ちょうど端にそろう向きは、「出る」のほう
      let last = all(side);
      if (all(side * (1 - 1e-6)) > last) return false; // 端へ向かって下がっているなら、端がちょうど谷か、頂上は内側
      for (let [away, pace] = [1e-7, 1e-7]; ; pace = Math.min(pace * 1.5, 1e-4), away += pace) {
        const next = all(side * (1 + away));
        if (next < last) return last > whole * (1 - 1e-4);
        last = next;
      }
    });
    const strong = Math.max(0, ...spills.map(all));
    if ((spills.length > 0) !== (reading.grating === 'spilling')) fault('端に出かかっている', { emission, spills, engine: reading.spill });
    else if (spills.length > 0 && Math.abs(reading.spill.strength - strong) > 1e-9) fault('端の強さ', { emission, strong, engine: reading.spill });
    spillCount += spills.length > 0 ? 1 : 0;
  }

  // 0.05° ごとに、端でない山を探す
  const values = Array.from({ length: 3601 }, (_, i) => strength(-90 + i * 0.05));
  const sides = values.filter((value, i) => i > 0 && i < 3600 && value > values[i - 1] && value >= values[i + 1] && !aligned.some((angle) => Math.abs(angle - (-90 + i * 0.05)) < 0.2));
  const side = Math.max(0, ...sides);
  // 山と谷が近すぎて、0.05° ごとでは見えない山がある（11 素子のうち 5 個・20% など）。エンジンのほうが強いときは、その向きが本当に山かを、細かく見る
  const isSummit = (angle) => [-2e-3, 2e-3].every((step) => strength(angle + step) < strength(angle));
  const found = reading.side?.strength ?? 0;
  // 返した向きの強さと同じか。走査とくらべるだけでは、強すぎる値を見逃す（3B-02）
  if (reading.side?.angles.some((angle) => Math.abs(strength(angle) - found) > 1e-9)) fault('サイドローブの強さ', { emission, engine: reading.side });
  if (side > found + 2e-3 * top || (found > side + 2e-3 * top && !reading.side.angles.every(isSummit))) fault('サイドローブ', { emission, side, engine: reading.side });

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
console.log(`試した数 ${times}。違い ${bad} ${bad === 0 ? '' : JSON.stringify(faults)}。消える向き ${nullCount}、端に出かかっている ${spillCount}。ビームのゆくえ: ${Object.entries(kinds).map(([kind, count]) => `${kind} ${count}`).join('、')}`);
process.exitCode = bad === 0 ? 0 : 1;
