import os from 'node:os'; import { measure } from './draw/bench.mjs';
console.log(os.cpus()[0].model, process.version, '負荷', os.loadavg().map((x) => x.toFixed(1)).join(' ')); for (const r of measure()) console.log(`${r.size} ${r.job}: 中央値 ${r.median} ms、95% ${r.p95} ms`);
