// 1 コマの時間（PRF-01）。製品の計算を使い、Node.js とブラウザーの両方で動く。素子は 12。
// 色と、弱まった分の戻し方は仮のもの。手間が本物に近くなるように入れてある
export const SIZES = [[405, 300], [540, 400], [675, 500], [810, 600]];
const ELEMENTS = 12;

/** 青 → 白 → 橙の 1,024 段 */
const COLORS = Uint32Array.from({ length: 1024 }, (_, index) => {
  const at = index / 511.5 - 1;
  const fade = 1 - Math.abs(at);
  const [r, g, b] = at < 0 ? [40, 110, 200] : [225, 120, 30];
  const mix = (part) => Math.round(part + (250 - part) * fade);
  return ((255 << 24) | (mix(b) << 16) | (mix(g) << 8) | mix(r)) >>> 0;
});

/** 1 つの大きさの作業場。`paint` は、いまの状態の絵を `pixels` に書く */
export function workshop(engine, columns, rows) {
  const { createFieldGrid, currentOf, VIEW, waveWeights } = engine;
  const grid = createFieldGrid(columns, rows);
  const pixels = new Uint32Array(columns * rows);
  const gain = new Float32Array(columns * rows); // 距離で弱まる分を戻し、素子の数で割る
  for (let index = 0; index < gain.length; index += 1) {
    const x = (((index % columns) + 0.5) / columns - 0.5) * VIEW.width;
    const y = (1 - (Math.floor(index / columns) + 0.5) / rows) * VIEW.depth;
    gain[index] = (Math.sqrt(Math.hypot(x, y)) * 511) / ELEMENTS;
  }
  const paint = (session) => {
    const state = currentOf(session);
    grid.update(state);
    const weights = waveWeights(state.tick);
    const { cos, sin } = grid;
    for (let index = 0; index < pixels.length; index += 1) {
      const place = (cos[index] * weights.cos + sin[index] * weights.sin) * gain[index] + 512;
      pixels[index] = COLORS[place < 0 ? 0 : place > 1023 ? 1023 : place | 0];
    }
  };
  return { columns, rows, pixels, paint };
}

/** 測る動き。`start` が初めの記録で、`next` が 1 コマ分の操作。どれも、時刻は 1 コマに 1 目盛り進む */
export function jobsOf(engine) {
  const { changeSetting, currentOf, openSession, patternOf, play, readingOf, startSwitch } = engine;
  const setting = { elements: ELEMENTS, spacing: 0.5, steer: { by: 'phase', phase: 0 } };
  const opened = (changes) => openSession({ setting: { ...setting, ...changes }, active: ELEMENTS, tick: 0, switching: null });
  const swing = (frame, low, count) => low + Math.abs(((frame + count) % (2 * count)) - count); // 行ったり来たり
  /** 設定が変わったので、放射パターンと数値も求め直す */
  const read = (session) => {
    const { setting: now, active } = currentOf(session);
    patternOf({ setting: now, active });
    readingOf({ setting: now, active });
    return session;
  };
  const drag = (changes) => (session, frame) => read(play(changeSetting(session, { ...setting, ...changes(frame) }, 1), 1, 1));
  return [
    { name: '時刻だけ', start: opened(), next: (session) => play(session, 1, 1) },
    { name: '位相差のドラッグ', start: opened(), next: drag((frame) => ({ steer: { by: 'phase', phase: swing(frame, -180, 360) } })) },
    { name: '切り替えの途中', start: play(startSwitch(opened(), { by: 'phase', phase: 90 }).session, 600, 1), next: (session) => play(session, 1, 1) },
    { name: '間隔のドラッグ', start: opened({ spacing: 0.25 }), next: drag((frame) => ({ spacing: swing(frame, 25, 125) / 100 })) },
  ];
}

const BLOCK = 6; // ブラウザーの時計は 1 ms 刻みのことがあるので、まとめて測って割る

/** 計算して描く命令を出すまでの、1 コマの時間（ms）。`count` 組の中央値と最大 */
export function timeOf(shop, job, show = () => {}, count = 10) {
  let session = job.start;
  let frame = 0;
  const run = () => {
    frame += 1;
    session = job.next(session, frame);
    shop.paint(session);
    show(shop);
  };
  for (let index = 0; index < 10; index += 1) run(); // 準備
  const times = Array.from({ length: count }, () => {
    const begin = performance.now();
    for (let index = 0; index < BLOCK; index += 1) run();
    return (performance.now() - begin) / BLOCK;
  }).sort((a, b) => a - b);
  const rounded = (value) => Math.round(value * 10) / 10;
  return { median: rounded((times[(count >> 1) - 1] + times[count >> 1]) / 2), worst: rounded(times[count - 1]) };
}
