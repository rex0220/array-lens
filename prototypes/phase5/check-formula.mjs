// 近くの 1 点に集めたときの値を、別に書いた計算と、0.01° ごとの走査で確かめる（要件 TST-08、設計書 9.11、付録 I.2・I.10・B.32）
// 使い方: node prototypes/phase5/check-formula.mjs [通りの数] [並びの番号]（標準の 4,000 通りで 20 秒ほど）。でたらめに選ぶが、番号が同じなら、毎回同じ並びになる
// 別の計算は、点から素子までの道のりを足すだけで、エンジンの関数や式（先に出す分、傾き、走査）は使わない
import '../phase1/hooks.mjs';
const { arrowsAt, atFar, depthOf, fieldAt, leadsOf, nullsOf, patternOf, readingOf, shiftsOf, topOf } = await import('../../src/engine/index.ts');
const { aroundOf } = await import('../../src/engine/around.ts');
const TURN = 2 * Math.PI;
const times = Number(process.argv[2] ?? 4000);
let seed = Number(process.argv[3] ?? 1);
const pick = (count) => (seed = (seed * 48271) % 2147483647) % count;

const faults = {};
const fault = (name, about) => {
  faults[name] = (faults[name] ?? 0) + 1;
  if (faults[name] <= 4) console.log('違う', name, JSON.stringify(about));
};
const worst = {};
const near = (name, difference, limit, about) => {
  worst[name] = Math.max(worst[name] ?? 0, difference);
  if (!(difference <= limit)) fault(name, about);
};
const sine = (degrees) => (Math.abs(degrees) === 90 ? Math.sign(degrees) : Math.sin((degrees * Math.PI) / 180));
const cosine = (degrees) => (Math.abs(degrees) === 90 ? 0 : Math.cos((degrees * Math.PI) / 180));

/** 付録 I.10 の、見落としやすい設定。[素子の数, 間隔, 集める距離, 角度, 端の強さ, 出している数] */
const NAMED = [
  [3, 1, 7, 0, 53, 3], [4, 1.39, 18, -48, 44, 4], [5, 1.33, 9, 0, 30, 5], [6, 1.42, 9, 32, 99, 6], [9, 1.35, 10, -36, 45, 9], [12, 1.08, 11, -37, 100, 12],
  [11, 1.25, 5, 60, 51, 11], [5, 1.47, 8, 42, 100, 5], [9, 1, 4, 0, 100, 9], [9, 1, 4, 30, 100, 9], [11, 0.8, 4, -20, 60, 11], [2, 1, 4, 0, 100, 2], [2, 0.5, 4, 0, 100, 2], [2, 0.25, 5, 0, 100, 2], [3, 1.34, 14, 22, 100, 3], [12, 1.5, 4, 60, 100, 12],
  [12, 0.84, 4, -22, 69, 2], [11, 1.13, 5, -49, 37, 2], [12, 1.46, 6, -8, 42, 2], [9, 1.36, 4, -59, 29, 2],
];
const counts = { 設定: 0, 山: 0, 谷: 0, 消える向き: 0, そろう別の向き: 0, 奥がずっと: 0 };

for (let count = 0; count < times + NAMED.length; count += 1) {
  const elements = pick(2) ? 2 + pick(11) : 2 + pick(5);
  // 6 つに 1 つは、長いアレイの端の 2〜3 個だけを、近くに集める。波のそろう線が円とほぼ接して、ビームのすぐ隣に山や谷ができることがある
  const isSlanted = pick(6) === 0;
  const [N, d, F, angle, edge, M] =
    NAMED[count] ?? (isSlanted ? [9 + pick(4), (80 + pick(71)) / 100, 4 + pick(3), pick(121) - 60, pick(2) ? 100 : 20 + pick(80), 2 + pick(2)] : [elements, (25 + pick(126)) / 100, pick(2) ? 4 + pick(4) : 4 + pick(17), pick(4) === 0 ? 0 : pick(121) - 60, pick(2) ? 100 : 20 + pick(80), pick(3) === 0 ? 1 + pick(elements) : elements]);
  const setting = { elements: N, spacing: d, steer: { by: 'angle', angle }, ...(edge === 100 ? {} : { edge }), focus: F };
  const emission = { setting, active: M };
  const about = [N, d, F, angle, edge, M];
  counts.設定 += 1;

  const places = Array.from({ length: N }, (_, n) => (n - (N - 1) / 2) * d);
  const weights = places.map((_, n) => edge / 100 + (1 - edge / 100) * Math.cos((Math.PI * (n - (N - 1) / 2)) / (N - 1)) ** 2);
  const spot = [F * sine(angle), F * cosine(angle)];
  const reaches = places.map((place) => Math.hypot(spot[0] - place, spot[1]));
  /** PHY-14 の式。どの素子にも同じ分も入る（度） */
  const shifts = reaches.map((reach) => 360 * (F - reach) + 180 * (N - 1) * d * sine(angle));
  const full = weights.slice(0, M).reduce((sum, weight) => sum + weight, 0);
  const top = (full / N) ** 2;
  /** 点 (x, y) に届く波の、強さ（弱まり方は入れない。頂上を 1 とする） */
  const at = (x, y) => {
    let [a, b] = [0, 0];
    for (let n = 0; n < M; n += 1) {
      const turn = TURN * (Math.sqrt((x - places[n]) ** 2 + y * y) - reaches[n]);
      a += weights[n] * Math.cos(turn);
      b += weights[n] * Math.sin(turn);
    }
    return (a * a + b * b) / (full * full);
  };
  const around = (degrees) => at(F * sine(degrees), F * cosine(degrees));

  // ずらした分・先に出す分・波の場（弱まり方も入れる）
  near('ずらした分', Math.max(...shiftsOf(setting).map((shift, n) => Math.abs(shift - shifts[n]))), 1e-9, about);
  if (leadsOf(setting).some((lead) => !(lead >= 0))) fault('先に出す分が負', about);
  near('先に出す分', Math.max(...leadsOf(setting).map((lead, n) => Math.abs(lead - 360 * (reaches[n] - F + places[n] * sine(angle))))), 1e-9, about);
  const tick = pick(64);
  for (const [x, y] of [spot, [3.3, 7], [-9, 2.5]]) {
    let [value, size] = [0, 0];
    for (let n = 0; n < M; n += 1) {
      const reach = Math.hypot(x - places[n], y);
      const loss = weights[n] / Math.sqrt(reach + 0.05);
      value += loss * Math.cos(TURN * (reach - tick / 64) + (shifts[n] * Math.PI) / 180);
      size += loss;
    }
    near('波の場', Math.abs(fieldAt({ ...emission, tick, switching: null }, x, y).value - value) / size, 1e-11, [...about, x, y, tick]);
  }

  // 矢印・円の上の強さ・集めないときの同じ距離での強さ・ずっと遠くでの強さ
  near('頂上', Math.abs(topOf(emission) - top), 1e-12, about);
  for (const degrees of [-90, -33, angle, 71, 90]) near('矢印', Math.abs(arrowsAt(emission, degrees).strength - around(degrees) * top), 1e-12, [...about, degrees]);
  const pattern = patternOf(emission);
  for (const index of [0, 100, 333, 720]) near('円の上の強さ', Math.abs(pattern[index] - around(index / 4 - 90) * top), 1e-12, [...about, index]);
  const sum = (turnOf) => {
    let [a, b] = [0, 0];
    for (let n = 0; n < M; n += 1) [a, b] = [a + weights[n] * Math.cos(turnOf(n)), b + weights[n] * Math.sin(turnOf(n))];
    return (a * a + b * b) / (N * N);
  };
  const plain = { setting: atFar(setting), active: M, distance: F };
  near('集めないとき', Math.abs(arrowsAt(plain, angle).strength - sum((n) => TURN * (reaches[n] + places[n] * sine(angle)))), 1e-12, about);
  near('ずっと遠く', Math.abs(arrowsAt(plain, angle).strength - sum((n) => TURN * (-places[n] * sine(angle) - reaches[n]))), 1e-12, about);

  const reading = readingOf(emission);
  const depth = depthOf(setting, M);
  if (M === 1) {
    if (reading.main.length > 0 || reading.side !== null || reading.width !== null || depth !== null || nullsOf(emission).length > 0) fault('1 個だけ', about);
    continue;
  }

  // 円の上を、0.01° ごとに見て、山と谷を、3 等分ずつ詰める
  const STEPS = 18000;
  const levels = new Float64Array(STEPS + 1);
  for (let step = 0; step <= STEPS; step += 1) levels[step] = around(step / 100 - 90);
  const refine = (low, high, sign) => {
    let [a, b] = [low, high];
    for (let turn = 0; turn < 60; turn += 1) {
      const third = (b - a) / 3;
      if (sign * around(a + third) < sign * around(b - third)) a += third;
      else b -= third;
    }
    return (a + b) / 2;
  };
  const [peaks, valleys] = [[], []];
  for (let step = 1; step < STEPS; step += 1) {
    const [before, here, after] = [levels[step - 1], levels[step], levels[step + 1]];
    if (here >= before && here > after) peaks.push(refine((step - 1) / 100 - 90, (step + 1) / 100 - 90, 1));
    if (here <= before && here < after) valleys.push(refine((step - 1) / 100 - 90, (step + 1) / 100 - 90, -1));
  }
  const isInside = (each) => Math.abs(each) < 89.97; // 端のすぐ内側は、この走査では分けられない（名指しのテストで見る）
  const engine = aroundOf(setting, M, F);
  for (const [name, mine, theirs] of [['山', peaks, engine.peaks], ['谷', valleys, engine.valleys]]) {
    const [a, b] = [mine.filter(isInside), theirs.map((each) => each.angle).filter(isInside)];
    counts[name] += a.length;
    if (a.length !== b.length) fault(`${name}の数`, [...about, a.length, b.length]);
    else a.forEach((each, index) => near(`${name}の場所での強さ`, Math.abs(around(each) - around(b[index])), 1e-10, [...about, each, b[index]])); // 場所は、平らな所では決まりにくいので、強さでくらべる
  }

  // そろう向き・サイドローブ・幅・消える向き
  const others = peaks.filter((each) => Math.abs(each - angle) > 0.02);
  const side = Math.max(0, ...others.map(around));
  near('サイドローブ', Math.abs((reading.side?.strength ?? 0) / top - side), 1e-9, [...about, reading.side, side]);
  if (reading.side !== null) for (const each of reading.side.angles) near('サイドローブの向き', side - around(each), 3e-9, [...about, each]);
  if (JSON.stringify(reading.main) !== JSON.stringify([angle]) || !reading.aligned.includes(angle)) fault('ビームの向き', about);
  const whole = (degrees) => {
    let [a, b, size] = [0, 0, 0];
    for (let n = 0; n < N; n += 1) {
      const turn = TURN * (Math.hypot(F * sine(degrees) - places[n], F * cosine(degrees)) - reaches[n]);
      [a, b, size] = [a + weights[n] * Math.cos(turn), b + weights[n] * Math.sin(turn), size + weights[n]];
    }
    return (a * a + b * b) / (size * size);
  };
  counts.そろう別の向き += reading.aligned.length - 1;
  for (const each of reading.aligned) near('そろう向き', 1 - whole(each), 2e-9, [...about, each]);
  for (const end of [-90, 90]) if (whole(end) > 1 - 1e-10 && !reading.aligned.some((each) => Math.abs(each - end) < 0.3)) fault('そろう端の見落とし', [...about, end]);
  const halfway = (side) => {
    let step = Math.round((angle + 90) * 100);
    while (levels[step] > 0.5) {
      step += side;
      if (step < 0 || step > STEPS) return Math.abs(around(side * 90) - 0.5) < 1e-12 ? side * 90 : null;
    }
    let [a, b] = [(step - side) / 100 - 90, step / 100 - 90];
    for (let turn = 0; turn < 60; turn += 1) {
      const middle = (a + b) / 2;
      if (around(middle) > 0.5) a = middle;
      else b = middle;
    }
    return a;
  };
  const [low, high] = [halfway(-1), halfway(1)];
  const width = low === null || high === null ? null : high - low;
  if ((width === null) !== (reading.width === null)) fault('幅の有る無し', [...about, width, reading.width]);
  else if (width !== null && Math.abs(Math.max(-low, high) - 90) > 0.01) near('幅', Math.abs(width - reading.width), 1e-9, [...about, width, reading.width]);
  const zeros = nullsOf(emission);
  counts.消える向き += zeros.length;
  for (const each of zeros) if (Math.sqrt(around(each)) > 1e-9) fault('消えない', [...about, each]);
  for (const each of [...valleys, -90, 90]) if (Math.sqrt(around(each)) < 1e-9 && !zeros.some((zero) => Math.abs(zero - each) < 1e-3)) fault('消える向きの見落とし', [...about, each]);

  // 奥行き。手前と奥へ、細かくたどる。奥は、遠いほど変わり方がゆるいので、逆数で進む
  const along = (distance) => at(distance * sine(angle), distance * cosine(angle));
  const ends = { near: 0, far: null };
  for (let step = 1; step <= F * 200; step += 1) {
    if (along(F - step / 200) > 0.5) continue;
    ends.near = F - step / 200;
    break;
  }
  for (let step = 1; step < 8000; step += 1) {
    const distance = F / (1 - step / 8000);
    if (along(distance) > 0.5) continue;
    ends.far = distance;
    break;
  }
  if ((ends.near === 0) !== (depth.near === 0) && Math.abs(ends.near - depth.near) > 0.006) fault('手前の有る無し', [...about, ends, depth]);
  near('手前の端', Math.abs(ends.near - depth.near), 0.0051, [...about, ends, depth]);
  if (depth.far === null) counts.奥がずっと += 1;
  if ((ends.far === null) !== (depth.far === null)) {
    if (ends.far !== null || depth.far < F * 7000) fault('奥の有る無し', [...about, ends, depth]);
  } else if (ends.far !== null) near('奥の端（逆数で）', Math.abs(1 / ends.far - 1 / depth.far) * F, 1.01 / 8000, [...about, ends, depth]);
}
console.log(JSON.stringify(counts));
console.log(Object.entries(worst).map(([name, value]) => `${name} ${value.toExponential(1)}`).join('、'));
console.log(Object.keys(faults).length === 0 ? '違いは無い' : `違い ${JSON.stringify(faults)}`);
process.exitCode = Object.keys(faults).length === 0 ? 0 : 1;
