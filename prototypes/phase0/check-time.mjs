// 使い方: node prototypes/phase0/check-time.mjs → 製品の計算の、1 コマの時間（Node.js、描く分は入らない）
import os from 'node:os';
import { jobsOf, SIZES, timeOf, workshop } from './draw/bench.mjs';
import { bundledEngine } from './draw/engine.mjs';

const engine = await import(`data:text/javascript,${encodeURIComponent(await bundledEngine())}`);
console.log(os.cpus()[0].model, process.version, '負荷', os.loadavg().map((value) => value.toFixed(1)).join(' '));
for (const [columns, rows] of SIZES) {
  const shop = workshop(engine, columns, rows);
  for (const job of jobsOf(engine)) {
    const { median, worst } = timeOf(shop, job);
    console.log(`${columns}×${rows} ${job.name}: 中央値 ${median} ms、最大 ${worst} ms`);
  }
}
