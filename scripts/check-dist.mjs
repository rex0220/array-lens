// @ts-check
// 公開するもの（dist/）の確かめ（docs/architecture.md 4.17・5.6、REL-01〜REL-03）。ワークフローが、ビルドの後に走らせる。
//
// 使い方: node scripts/check-dist.mjs [フォルダー。省くと dist] [--base /array-lens/]
// 問題が無ければ 0、あれば書き出して 1 で終わる。
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { parseArgs } from 'node:util';
import { crc32, inflateSync } from 'node:zlib';

/** 置いてよいもの。試作・ソースマップ・実験の元のファイルなどが混ざったら気づく */
const ALLOWED = [/^index\.html$/, /^favicon\.svg$/, /^card\.png$/, /^license\.txt$/, /^third-party-licenses\.md$/, /^tailwindcss-license\.txt$/, /^assets\/[\w-]+\.(?:js|css)$/];
/** ライセンスの原文と、その表示を置くところ（4.14） */
const LICENSES = [
  ['Array Lens', 'LICENSE', 'license.txt'],
  ['react', 'node_modules/react/LICENSE', 'third-party-licenses.md'],
  ['react-dom', 'node_modules/react-dom/LICENSE', 'third-party-licenses.md'],
  ['scheduler', 'node_modules/scheduler/LICENSE', 'third-party-licenses.md'],
  ['tailwindcss', 'node_modules/tailwindcss/LICENSE', 'tailwindcss-license.txt'],
];
/** index.html に書いてよいタグと属性 @type {Readonly<Record<string, readonly string[]>>} */
const ATTRIBUTES = {
  html: ['lang'],
  head: [],
  meta: ['charset', 'name', 'property', 'content'],
  link: ['rel', 'type', 'href', 'crossorigin'],
  script: ['type', 'src', 'crossorigin'],
  body: [],
  div: ['id'],
};
/** リンクを貼った先に出す画像。大きさは、製品の画面を撮った窓（5.6） */
const CARD = { file: 'card.png', width: 1200, height: 630 };
/** 公開する場所。リンクの見出しには、`https://` から書く */
const SITE = 'https://rex0220.github.io/array-lens/';
/** ページの説明と、リンクの見出し（REL-03）。値を決めていないもの（null）は、空でなければよい @type {ReadonlyMap<string, string | null>} */
const PREVIEW = new Map([
  ['description', null],
  ['og:type', 'website'],
  ['og:site_name', 'Array Lens'],
  ['og:title', 'Array Lens'],
  ['og:description', null],
  ['og:url', SITE],
  ['og:image', `${SITE}${CARD.file}`],
  ['og:image:width', String(CARD.width)],
  ['og:image:height', String(CARD.height)],
  ['og:image:alt', null],
  ['og:locale', 'ja_JP'],
  ['twitter:card', 'summary_large_image'],
]);
/** 読んでよいファイル */
const SCRIPT = /^assets\/[\w-]+\.js$/;
/** `type` は、省くか、この種類。違うと、ブラウザーが読まない @type {Readonly<Record<string, { readonly form: RegExp; readonly type: string }>>} */
const LINKS = { icon: { form: /^favicon\.svg$/, type: 'image/svg+xml' }, stylesheet: { form: /^assets\/[\w-]+\.css$/, type: 'text/css' } };
/** `index.html` が読むものの、種類ごとの名前。画面は、スクリプト 1 つとスタイル 1 つにまとめる。分かれて、後から読むファイルができたら気づく */
const USES = /** @type {const} */ ([['script', 'スクリプト'], ['stylesheet', 'スタイル'], ['icon', 'アイコン']]);
/**
 * スタイルが、ほかのファイルを読む書き方。同じ文書の中を指すもの（`#`）は、よい。中に埋めたもの（`data:`）は、先に除く。
 * うっかり混ざったものに気づくためで、わざと隠したものまでは見つけない。本当に通信しないことは、ブラウザーで見る（4.16）
 */
const READS = /@import|\/\/|\b(?:image-set|image|src)\(|url\(\s*(?!\s*["']?#)/i;
/** スタイルの注釈と、中に埋めたもの。埋めた SVG は、名前に `http://www.w3.org/` を書く */
const INERT = [/\/\*[\s\S]*?\*\//g, /url\(\s*(?:"data:[^"\\]*"|'data:[^'\\]*'|data:[^\s"'()\\]*)\s*\)/gi];
/** スクリプトが通信する命令と、後から別のファイルを読む命令 */
const TALKS = /\b(?:fetch|importScripts|import)\s*(?:\?\.\s*)?\(|\b(?:XMLHttpRequest|WebSocket|WebTransport|EventSource|sendBeacon)\b/;
/** スクリプトの中の URL。`https:` を省いて、`//` から書いたものも */
const URLS = /\b(?:https?|wss?):\/\/[^\s"'`)]*|(?<=["'`])\/\/[\w[][^\s"'`)]*/gi;
/** スクリプトの中に書いてよい URL の始まり。どれも、読みに行くものではない: SVG などの名前、React の間違いの説明、案内のリンク */
const PLACES = ['http://www.w3.org/', 'https://react.dev/errors/', 'https://github.com/rex0220/array-lens/'];
/** HTML の空白。`\s` は U+00A0 なども含むが、それで区切ったタグを、ブラウザーは別の名前のタグとして読む */
const SPACE = '[ \t\n\f\r]';
const ATTRIBUTE = new RegExp(`${SPACE}+([a-z]+)(?:="([^"]*)")?`, 'g');
/** タグの名前の後ろ、`>` の手前まで */
const REST = `(?:${SPACE}+[a-z]+(?:="[^"]*")?)*${SPACE}*`;
/** Vite の書き出す形のタグ。題とスクリプトは、中に別のタグを書けるので、閉じるところまでを 1 つとみなす */
const TAG = new RegExp(`<title>[^<]*</title>|<(script)${REST}></script>|<(html|head|meta|link|body|div)${REST}/?>|</(?:html|head|body|div)>`, 'g');

const { values, positionals } = parseArgs({ allowPositionals: true, options: { base: { type: 'string', default: '/' } } });
const dir = positionals[0] ?? 'dist';
const { base } = values;
/** @type {string[]} */
const problems = [];

/** あって、空でない。 @param {string} path */
const isFilled = (path) => existsSync(join(dir, path)) && statSync(join(dir, path)).size > 0;
/** @param {string} path */
const read = (path) => (isFilled(path) ? readFileSync(join(dir, path), 'utf8') : '');

/**
 * PNG の、書いてある幅と高さと、絵が終わりまで描けるか。PNG として読めなければ null（1bA-05、1bB-02）。
 * 部分（長さ・名前・中身・検査の値）を初めから終わりまで順に読み、絵のデータを展開して、長さと、行ごとの初めの印（0〜4）を見る。
 * 通すのは、撮った画像の形（初め・絵・終わりの部分だけ、8 ビット、RGB か RGBA、インターレース無し）だけ
 * @param {string} path
 */
function pictureOf(path) {
  if (!isFilled(path)) return null;
  const bytes = readFileSync(join(dir, path));
  if (bytes.subarray(0, 8).toString('latin1') !== '\x89PNG\r\n\x1a\n') return null;
  /** @type {{ readonly name: string; readonly data: Buffer }[]} */
  const parts = [];
  for (let at = 8; at < bytes.length; ) {
    if (at + 12 > bytes.length) return null;
    const end = at + 8 + bytes.readUInt32BE(at);
    if (end + 4 > bytes.length || crc32(bytes.subarray(at + 4, end)) !== bytes.readUInt32BE(end)) return null;
    parts.push({ name: bytes.subarray(at + 4, at + 8).toString('latin1'), data: bytes.subarray(at + 8, end) });
    at = end + 4;
  }
  const header = parts[0]?.data;
  // ほかの部分は、絵の見え方を変えることがあり、知らない部分が 1 つあるだけで開けないこともある。終わりの部分は、いつも空
  if (header?.length !== 13 || !/^IHDR (?:IDAT )+IEND$/.test(parts.map(({ name }) => name).join(' ')) || parts.at(-1)?.data.length !== 0) return null;
  const [width, height, depth, color, ...rest] = [header.readUInt32BE(0), header.readUInt32BE(4), ...header.subarray(8)];
  const colors = color === 2 ? 3 : color === 6 ? 4 : 0;
  if (depth !== 8 || colors === 0 || rest.some((each) => each !== 0)) return null;
  const row = 1 + width * colors;
  const length = height * row;
  try {
    const pixels = inflateSync(Buffer.concat(parts.filter(({ name }) => name === 'IDAT').map(({ data }) => data)), { maxOutputLength: length + 1 });
    return { width, height, isWhole: pixels.length === length && pixels.every((each, at) => at % row !== 0 || each <= 4) };
  } catch {
    return { width, height, isWhole: false };
  }
}

if (!isFilled('index.html')) {
  problems.push(`${dir}/index.html が無い`);
} else {
  const files = readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => !entry.isDirectory())
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)).replaceAll('\\', '/'));
  for (const file of files) {
    if (!ALLOWED.some((form) => form.test(file))) problems.push(`公開しないはずのファイルがある: ${file}`);
    // このサイトは、自分のファイルのほかに、何も読まない（GEN-03）
    if (file.endsWith('.css') && READS.test(INERT.reduce((text, form) => text.replace(form, ''), read(file)))) problems.push(`${file} が、ほかのファイルを読んでいる`);
    if (file.endsWith('.js')) {
      const text = read(file);
      const talk = TALKS.exec(text)?.[0];
      if (talk !== undefined) problems.push(`${file} に、通信する命令がある: ${talk}`);
      for (const [url] of text.matchAll(URLS)) if (!PLACES.some((place) => url.startsWith(place))) problems.push(`${file} に、決めていない URL がある: ${url}`);
    }
  }

  // 決めたタグを取り除いて、`<` が残れば断る。知らない書き方は、読み解こうとしない
  let hasRoot = false;
  /** `index.html` が読むファイルと、その種類 @type {{ readonly use: string; readonly path: string }[]} */
  const loaded = [];
  /** `meta` の名前と中身 @type {Map<string, string>} */
  const metas = new Map();
  /** 文字コードを書いた `meta`。見出しの名前とは、分けて数える（1bB-01） @type {string[]} */
  const charsets = [];
  const rest = read('index.html')
    .replace(/^<!doctype html>/i, '')
    .replace(TAG, (tag, script, name) => {
      const kind = script ?? name;
      if (kind === undefined) return ''; // 題と、閉じるタグ
      const attributes = [...tag.matchAll(ATTRIBUTE)].map(([, key = '', value = '']) => /** @type {const} */ ([key, value]));
      const { type, src, rel, href, id, content = '' } = Object.fromEntries(attributes);
      const isKnown = attributes.every(([key]) => ATTRIBUTES[kind]?.includes(key)) && new Set(attributes.map(([key]) => key)).size === attributes.length;
      /** @type {readonly [string, string | undefined, RegExp] | undefined} */
      const file = kind === 'script' ? ['script', type === 'module' ? src : undefined, SCRIPT] : kind === 'link' ? [rel ?? '', href, LINKS[rel ?? '']?.form ?? /$^/] : undefined;
      if (file !== undefined) {
        const [use, address = '', form] = file;
        const path = address.startsWith(base) ? address.slice(base.length) : '';
        if (!form.test(path)) problems.push(`index.html が、決めた場所にないものを読んでいる: ${tag}`);
        else if (!isFilled(path)) problems.push(`index.html の読む ${address} が無い`);
        else if (kind === 'link' && type !== undefined && type !== LINKS[use]?.type) problems.push(`index.html が、種類の違うものとして読んでいる: ${tag}`);
        else loaded.push({ use, path });
      }
      if (kind === 'meta') {
        const [[key, name] = ['', ''], ...others] = attributes.filter(([each]) => each !== 'content');
        // `og:` で始まるものは `property`、ほかは `name` で書く。違うと、貼った先が読まない
        if (attributes.some(([each]) => each === 'charset')) {
          charsets.push(tag);
          return '';
        }
        if (key === '' || others.length > 0) problems.push(`index.html に、名前がちょうど 1 つでない meta がある: ${tag}`);
        else if (key !== (name.startsWith('og:') ? 'property' : 'name')) problems.push(`index.html の meta が、違う属性で名前を書いている: ${tag}`);
        if (metas.has(name)) problems.push(`index.html に、同じ名前の meta が 2 つある: ${name}`);
        metas.set(name, content.trim());
      }
      if (id === 'root') hasRoot = true;
      if (!isKnown) problems.push(`index.html に、決めていない属性がある: ${tag}`);
      return '';
    });
  const left = rest.indexOf('<');
  if (left >= 0) problems.push(`index.html に、決めていない書き方がある: ${rest.slice(left, left + 80)}`);
  for (const [use, name] of USES) {
    const paths = loaded.filter((each) => each.use === use).map(({ path }) => path);
    if (paths.length === 0 && use !== 'icon') problems.push(`index.html が${name}を読んでいない`);
    if (paths.length > 1) problems.push(`index.html が、${name}を 1 つより多く読んでいる: ${paths.join('、')}`);
  }
  for (const file of files) if (file.startsWith('assets/') && !loaded.some(({ path }) => path === file)) problems.push(`index.html の読まないファイルがある: ${file}`);
  if (!hasRoot) problems.push('index.html に、画面を描く場所（id="root"）が無い');

  if (charsets.length !== 1 || !/^<meta charset="utf-8" ?\/?>$/i.test(charsets[0] ?? '')) problems.push('index.html の文字コードの指定が、UTF-8 ちょうど 1 つでない');
  // 無いと、スマートフォンが、広い窓の画面を縮めて出す
  if (!metas.get('viewport')) problems.push('index.html に、viewport が無いか、空');

  // リンクの見出し。無くても、間違っていても、サイトを開いただけでは気づかない（REL-03）
  for (const [name, value] of PREVIEW) {
    const written = metas.get(name) ?? '';
    if (written === '') problems.push(`リンクの見出し ${name} が無いか、空`);
    else if (value !== null && written !== value) problems.push(`リンクの見出し ${name} が ${value} でない: ${written}`);
  }
  if (metas.get('og:description') !== metas.get('description')) problems.push('リンクの見出し og:description が、ページの説明と違う');
  const picture = pictureOf(CARD.file);
  if (picture === null) problems.push(`リンクの画像 ${CARD.file} が無いか、PNG として読めない`);
  else if (picture.width !== CARD.width || picture.height !== CARD.height) problems.push(`リンクの画像 ${CARD.file} が ${CARD.width}×${CARD.height} でない: ${picture.width}×${picture.height}`);
  else if (!picture.isWhole) problems.push(`リンクの画像 ${CARD.file} の絵が、終わりまで描けない`);

  // 表示は、もとの文と照らし合わせる
  for (const [name = '', from = '', place = ''] of LICENSES) {
    const original = readFileSync(new URL(`../${from}`, import.meta.url), 'utf8');
    const text = read(place);
    // third-party-licenses.md は、部品ごとに「## 名前 - 版 (種類)」の見出しがある
    const section = place.endsWith('.md') ? (text.split(/^## /m).find((each) => each.startsWith(`${name} - `)) ?? '') : text;
    if (!section.includes(original)) problems.push(`${place} に、${name} の表示が無い`);
  }
}

for (const problem of problems) console.error(problem);
if (problems.length > 0) process.exitCode = 1;
else console.log(`${dir} は公開できます（${base}）`);
