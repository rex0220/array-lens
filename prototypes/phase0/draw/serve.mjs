// 使い方: node draw/serve.mjs → 出てくる URL をブラウザーで開く。この Mac の中だけで開ける。結果はここに出る
import http from 'node:http'; import { readFile } from 'node:fs/promises';
const files = { '/': ['index.html', 'text/html'], '/main.mjs': ['main.mjs', 'text/javascript'], '/bench.mjs': ['bench.mjs', 'text/javascript'] };
const server = http.createServer(async (q, s) => {
  if (q.method === 'POST' && q.url === '/result') { let b = ''; for await (const c of q) b += c; s.end(); const r = JSON.parse(b); console.log(`\n${r.agent}\nDPR ${r.dpr} ${r.visible}`); for (const [i, x] of r.rows.entries()) { const f = r.frames[i]; console.log(`${x.size} ${x.job}: 計算と描画 中央値 ${x.median} ms、95% ${x.p95} ms ／ コマの間隔 中央値 ${f.medianGap} ms、20 ms 超え ${f.over20ms}/120`); } if (process.argv.includes('--once')) process.exit(0); return; }
  const f = files[q.url]; if (!f) { s.writeHead(404).end(); return; } s.writeHead(200, { 'content-type': `${f[1]}; charset=utf-8`, 'cache-control': 'no-store' }).end(await readFile(new URL(f[0], import.meta.url)));
});
server.listen(Number(process.env.PORT ?? 4185), '127.0.0.1', () => console.log(`http://127.0.0.1:${server.address().port}/`));
