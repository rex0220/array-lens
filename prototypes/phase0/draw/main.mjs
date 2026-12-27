// 測定のページ。計算と描く命令の時間と、実際のコマの間隔を測り、結果を serve.mjs に送る
import { jobsOf, SIZES, timeOf, workshop } from './bench.mjs';
import * as engine from './engine.mjs';

const canvas = document.getElementById('field');
canvas.width = 1080 * devicePixelRatio;
canvas.height = 800 * devicePixelRatio;
const context = canvas.getContext('2d');
const small = document.createElement('canvas');
const smallContext = small.getContext('2d');
const status = document.getElementById('status');

/** 小さい絵を、Canvas いっぱいに引き伸ばして描く */
function screenOf({ columns, rows, pixels }) {
  small.width = columns;
  small.height = rows;
  context.imageSmoothingQuality = 'high'; // 大きさを決めると、元に戻る
  const image = new ImageData(new Uint8ClampedArray(pixels.buffer), columns, rows);
  return () => {
    smallContext.putImageData(image, 0, 0);
    context.drawImage(small, 0, 0, canvas.width, canvas.height);
  };
}

/** 画面の描き替えに合わせて `draw` を呼び、コマの間隔（ms）を小さい順に返す */
const gapsOf = (draw, count = 90) =>
  new Promise((done) => {
    const at = [];
    const tick = (time) => {
      at.push(time);
      if (at.length > count + 2) return done(at.slice(3).map((value, index) => value - at[index + 2]).sort((a, b) => a - b));
      draw(at.length);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
const middle = (values) => values[values.length >> 1];

let wasHidden = document.visibilityState !== 'visible';
document.addEventListener('visibilitychange', () => {
  wasHidden = true;
});
const pause = (ms) => new Promise((done) => setTimeout(done, ms));

await pause(1000);
const usual = middle(await gapsOf(() => {})); // 何も描かないときの間隔
const rows = [];
for (const [columns, lines] of SIZES) {
  const shop = workshop(engine, columns, lines);
  const show = screenOf(shop);
  for (const job of jobsOf(engine)) {
    status.textContent = `測っています（${rows.length + 1} / ${SIZES.length * 4}）。この窓を前に出したままにしてください。`;
    await pause(50);
    const time = timeOf(shop, job, show);
    await pause(50);
    let session = job.start;
    const gaps = await gapsOf((frame) => {
      session = job.next(session, frame);
      shop.paint(session);
      show();
    });
    rows.push({ size: `${columns}×${lines}`, job: job.name, ...time, gap: Math.round(middle(gaps) * 10) / 10, late: gaps.filter((gap) => gap > usual * 1.5).length, count: gaps.length });
  }
}

const result = { agent: navigator.userAgent, dpr: devicePixelRatio, usual: Math.round(usual * 10) / 10, wasHidden, rows };
document.getElementById('result').innerHTML = `<tr><th>画素<th>動き<th>計算と描く命令 中央値<th>最大<th>コマの間隔<th>遅れたコマ</tr>${rows
  .map((row) => `<tr><td>${row.size}<td>${row.job}<td>${row.median} ms<td>${row.worst} ms<td>${row.gap} ms<td>${row.late} / ${row.count}</tr>`)
  .join('')}`;
const sent = await fetch('/result', { method: 'POST', body: JSON.stringify(result) }).then(({ ok }) => ok, () => false);
const problem = wasHidden ? '途中で窓が隠れたので、もう一度読み込んでください。' : '';
status.textContent = `終わりました。${problem}${sent ? '結果は送りました。閉じてかまいません。' : '結果を送れませんでした。下の表を伝えてください。'}`;
