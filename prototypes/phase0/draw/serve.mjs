// 使い方: node prototypes/phase0/draw/serve.mjs [待つ数] → 出てくる URL をブラウザーで開く。この Mac の中だけで開ける。
// 結果はここに出る。待つ数を書くと、その数の種類のブラウザーから正しい結果が届いたら終わる
import { readFile } from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import { bundledEngine } from './engine.mjs';

const read = (name) => readFile(new URL(name, import.meta.url));
const FILES = {
  '/': ['text/html', await read('index.html')],
  '/main.mjs': ['text/javascript', await read('main.mjs')],
  '/bench.mjs': ['text/javascript', await read('bench.mjs')],
  '/engine.mjs': ['text/javascript', await bundledEngine()],
};
const wanted = Number(process.argv[2] ?? Number.POSITIVE_INFINITY);
const arrived = new Set();

const nameOf = (agent) => /Firefox\/[\d.]+/.exec(agent)?.[0] ?? /Chrome\/[\d.]+/.exec(agent)?.[0] ?? `Safari/${/Version\/([\d.]+)/.exec(agent)?.[1]}`;

function report({ agent, dpr, usual, wasHidden, rows }) {
  const load = os.loadavg().map((value) => value.toFixed(1)).join(' ');
  console.log(`\n${nameOf(agent)}${/Headless/.test(agent) ? '（画面なし）' : ''} DPR ${dpr}、何も描かないときの間隔 ${usual} ms、負荷 ${load}${wasHidden ? '、**途中で隠れた**' : ''}\n${agent}`);
  for (const row of rows) console.log(`${row.size} ${row.job}: 計算と描く命令 中央値 ${row.median} ms、最大 ${row.worst} ms ／ コマの間隔 ${row.gap} ms、遅れ ${row.late}/${row.count}`);
  if (!wasHidden) arrived.add(nameOf(agent).split('/')[0]);
}

const server = http.createServer(async (request, response) => {
  if (request.method === 'POST' && request.url === '/result') {
    let body = '';
    for await (const part of request) body += part;
    report(JSON.parse(body));
    response.end();
    if (arrived.size >= wanted) setTimeout(() => process.exit(0), 500);
    return;
  }
  const [type, content] = FILES[request.url] ?? [];
  if (type === undefined) response.writeHead(404).end();
  else response.writeHead(200, { 'content-type': `${type}; charset=utf-8`, 'cache-control': 'no-store' }).end(content);
});
server.listen(Number(process.env.PORT ?? 4185), '127.0.0.1', () => console.log(`http://127.0.0.1:${server.address().port}/`));
