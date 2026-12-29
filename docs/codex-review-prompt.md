# Codex レビュー依頼文

レビューのたびに、「共通の指示」と、その回の節を渡す。読み出し専用で動かす。

```sh
cd ~/Projects/array-lens
codex exec -s read-only -o /tmp/array-lens-（回）.md "docs/codex-review-prompt.md の「共通の指示」と「（その回の節の名前）」に従って、レビューしてください。"
```

| 回 | 対象 | 結果 |
|---|---|---|
| 0A・0B | Phase 0 の要件・設計・実装（`5d8a9a0`） | 2026-12-27。どちらも「直せば進んでよい」。0A は Critical 3・Major 1・Minor 2、0B は Critical 2・Major 5・Minor 3（1 組は重なり）。反映済み（設計書の付録 C.1） |
| 0C | 0A・0B を反映した差分（`3043244..e1192e3`） | 2026-12-27。「直せば進んでよい」。Major 1・Minor 2。反映済み（付録 C.2） |
| 1A・1B | Phase 1 の設計（`33b77cd`。設計書 0.11 の 4 章と付録 D、要件 0.8） | 2026-12-28。どちらも「直せば進んでよい」。1A は Critical 3・Major 4・Minor 2、1B は Critical 1・Major 10・Minor 4。反映済み（付録 C.3） |
| 1R | 1A・1B を反映した差分（`33b77cd..a5926c5`） | 2026-12-28。「直せば進んでよい」。Critical 1・Major 4・Minor 1。反映済み（付録 C.4） |
| 1C・1D・1E | Phase 1 の実装の 1〜4（`16420bf..86c4fec`。設計書 0.17、要件 0.10） | 2026-12-28。どれも「直せば進んでよい」。1C は Major 3・Minor 1、1D は Critical 1・Major 2・Minor 1、1E は Major 4・Minor 3（1 組は重なり）。反映済み（付録 C.5） |
| 1F | 1C・1D・1E を反映した差分（`86c4fec..ec29b76`。設計書 0.18） | 2026-12-29。「直せば進んでよい」。Critical 1・Major 2・Minor 1。反映済み（付録 C.6） |
| 1G・1H・1I | Phase 1 の実装の 5〜7 と、指で触れる所の大きさ（`3ea3f72..6c0f3b7`。設計書 0.23、要件 0.11） | 2026-12-29。どれも「直せば進んでよい」。1G は Major 3・Minor 1、1H は Major 3・Minor 3、1I は Major 4・Minor 3。反映済み（付録 C.7） |

## 共通の指示

あなたは、波動とアレイアンテナの理論・数値計算・TypeScript・テストの設計に詳しい、厳格なレビュアーです。Claude Code が書いた Array Lens の要件・設計・実装を、書いた人とは独立した目で確かめてください。

Array Lens は、並べた素子の波を少しずつ進めて・戻して、動かないアンテナが、ずらし方だけでビームの向きを変えるしくみをのぞく、ブラウザーの教材です。アンテナを知らない人に見せます。Phase 0（計算）は終わりました。Phase 1（画面）は、設計書 4.17 の 1〜7（波の図、放射パターンと矢印の足し算、切り替えと眺める、解説と 2 つの言語、共有 URL、使い方の案内と README、公開の準備）ができました。残りは、8「公開」だけです。まだ公開していません。

- ファイルを書き換えないでください。読むことと、コマンドで確かめることだけをしてください。一時ファイルも作れないので、自分の計算は `node --input-type=module -e '…'` で動かしてください。
- 主張は、文書の文だけで判断せず、式の導き直し・計算・コードの実行で確かめてください。確かめられなかったことは「未確認」と書いてください。
- 推測で指摘を水増ししないでください。無ければ「指摘なし」と書いてください。好みの改善は書かないでください。
- 日本語で書いてください。

読むもの:

| 文書 | 中身 |
|---|---|
| `docs/requirements.md` | **要件の正本** |
| `docs/architecture.md` | 設計と判断（`AD-`）、試作の記録（付録 A・D）、実装の記録（付録 B）、レビューの記録（付録 C） |
| `docs/array-lens-plan.md` | 企画書。出発点の文書で、書き換えない |
| `CLAUDE.md` | 作業の決まり |
| `src/`・`tests/` | 製品のコードとテスト。計算は `src/engine/`、実験は `src/samples/`、見る向きと解説の中身は `src/explain/`、見え方の値は `src/share/`、言葉は `src/text/`、画面は `src/ui/`（`model/` は React も DOM も使わない部分） |
| `prototypes/phase0/`・`prototypes/phase1/` | 使い捨ての試作と、測る道具。`phase1/layout.html`・`layout.js` は、画面の見本 |
| `../acoustic-lens/docs/architecture.md` | 姉妹作の設計書。4 章が「Acoustic Lens の 5.x と同じ」と書いた所だけを読む |

食い違いは、要件 → 設計書 → 企画書の順に優先する。

Phase 0 の設計と実装は、0A・0B・0C で、Phase 1 の設計は 1A・1B・1R で、実装の 1〜4 は 1C・1D・1E・1F でレビューを受け、指摘を反映した（設計書の付録 C）。実装の 5〜7 は、これが初めてのレビュー。文書どうしが合うかだけでなく、**要件と設計そのものの誤り**も探してください。

### 必ず見る 4 点

1. **左右の符号**。素子の番号が増える側・位相差の正・目標の角度の正・図の右が、すべて同じ側か。矢印の「道のりの分」と「ずらした分」の符号と、ビームの向きが、説明として正しいか。2 か所で逆にして、打ち消し合っている所が無いか。
2. **波の進む向きと、広がる速さ**。時刻が進むと、波は外へ進むか。切り替えの変化は、素子から外へ、1 周期に 1 波長の速さで広がるか。
3. **同じ物理から出ているか**。波の図・放射パターン・矢印・読み出した数値が、互いに合うか。強さの基準（素子の全部がそろったときが 0 dB）が、どこでも同じか。
4. **境目**。ちょうど ±90°・±180°、間隔が境目ちょうどの値、出している素子が 1 個のとき、範囲の端。`NaN`・無限大・`-0`・丸めの誤差で、区分や「無し」が入れ替わる所が無いか。

### 前提

- 要件の付録 A の Q1〜Q8・K1〜K6・P1〜P24 と、設計書の付録 C.1〜C.6 の裁定は、オーナーが合意したか、決めた点。別の案の提案は要らない。ただし、理由に書いた事実や計算が誤っていれば指摘する。
- 要件 2.2 の対象外（素子どうしの影響、偏波、反射、受信など）と、単純にした点（PHY-01 の平面の波、PHY-05 の図の範囲、PHY-06 の裏側、PHY-07 の一瞬の切り替わり、PHY-08 の位相の一瞬の変化）は、承知のうえで省いている。省いたせいで、因果の説明が逆になる・誤解を招くものがあれば指摘する。
- 公開（4.17 の 8）は、これから行う。次のことは指摘しない: `package.json` の版が 0.0.0 であること、公開するまで開けないリンク、GitHub でまだ動かしていないこと、共有 URL の一覧（`tests/urls/v1.0.0.txt`）をタグまでは作り直してよいこと（P22）。設計書の付録 A.7 と B.6〜B.12 に「確かめていないこと」と書いたことも同じ。
- 1 コマの時間（PRF-01）は、画面を出さない Chrome と Firefox で測った。前に出した窓と Safari は、まだ測っていない（付録 B.12）。測っていないことは指摘しない。
- `prototypes/` の書き方の指摘は要らない。試作の誤りで、設計の判断や、付録 A・B・D の数値が変わるものを指摘する。画面の見本と設計書が違う所は、設計書が正しい。

### 製品のコードの動かし方

読み出し専用でも、次のコマンドは動く。テストは全部で 20 秒ほど。いくつかのレビューを同時に動かすときは、要るファイルだけを名指しする。

```sh
npx tsc --noEmit && npx tsc --noEmit -p src/ui && npx tsc --noEmit -p tests && npx oxlint
npx vitest run --configLoader native --project node tests/player.test.ts tests/story.test.ts   # 画面の無いもの
npx vitest run --configLoader native --project dom tests/ui/switch.test.tsx                     # 画面の部品（happy-dom）
node --input-type=module -e '
import { registerHooks } from "node:module";
registerHooks({ resolve(s, c, n) { for (const end of s.startsWith(".") ? ["", ".ts", "/index.ts"] : []) try { return n(s + end, c); } catch {} return n(s, c); } });
const { parseState, STANDARD, emissionsOf, readingOf, patternOf, arrowsAt, fieldAt, createFieldGrid, waveWeights, openSession, startSwitch, play, currentOf } = await import("./src/engine/index.ts");
const { advance, switchTo } = await import("./src/engine/state.ts");      // 状態の動き（公開していない）
const { EXPERIMENTS } = await import("./src/samples/index.ts");
const naive = await import("./tests/naive.ts");                            // エンジンを使わずに書いた計算
const [front, steered] = EXPERIMENTS.map(({ state }) => state);
const reading = readingOf(emissionsOf(steered).now);
console.log(reading.main, reading.width.toFixed(1), reading.side, reading.grating);
const later = currentOf(play(startSwitch(openSession(front), steered.setting.steer).session, 512, 1));   // 切り替えて 8 周期
const grid = createFieldGrid(54, 40); grid.update(later); const { cos, sin } = waveWeights(later.tick);
console.log(later.switching, fieldAt(later, 0.25, 19.75), grid.cos[27] * cos + grid.sin[27] * sin, Object.keys(naive));'
```

終わりの 2 行は、上から、30° に曲げた 8 素子の読み出し（向き 30、幅 14.8、サイドローブ 8.08° と 59.26° に強さ 0.0525、`none`）と、切り替えて 8 周期の後の、図の奥の 1 点の波（1 点ずつの計算で 0.378883、速い計算で 0.378882）を書き出す。

画面の側は、次のように動かす。`hooks.mjs` は、拡張子の無い読み込みと TSX を Node.js だけで読むための決まり、`stage.mjs` は、製品の画面を happy-dom の上で動かし、時刻を手で進める道具。並びと見た目、フォーカスの本当の動きは、これでは分からない。

```sh
node --import ./prototypes/phase1/hooks.mjs --input-type=module -e '
const { createPlayer } = await import("./src/ui/model/player.ts");
const { explain, seenOf } = await import("./src/explain/index.ts");
const { TEXTS, tellStory } = await import("./src/text/index.ts");
const player = createPlayer("front-1");      // 5 つの実験: front-1, steer-30-1, wide-1, cancel-1, switch-1
player.run(); player.advance(1000 / 64); player.pause(); player.hold("angle"); player.slide("angle", -20); player.release("angle");
console.log(player.state, player.session.position, tellStory(explain(player.state, "zero"), TEXTS.ja));'
node --import ./prototypes/phase1/hooks.mjs --input-type=module -e '
const { press, slide, choose, frame, see, pictures } = await import("./prototypes/phase1/stage.mjs");
await choose("switch-1"); await press("▶ Run"); await frame(); await frame(1000 / 64, 64); await press("⏸ Pause");
console.log(see(), pictures.length);         // 欄ごとの文字と、描いた波の絵の数
await slide("目標の角度", -20); await frame(); await press("English"); console.log(see()["What is happening"]);'
```

ファイルは書けないので、わざと誤らせたコードでテストを動かすことはできない。テストの強さは、同じ確かめを `node` で書き、誤った式を入れて比べる。

### 試作の動かし方

次の 3 つは、読み出し専用でも動く。ほか（並び・時間）は Chrome を起動するので、道具を読んで、測り方が正しいかを見る。

```sh
node prototypes/phase1/check-nulls.mjs      # 消える向きの式（設計書 4.3、付録 D.5）
node prototypes/phase1/check-url.mjs        # 共有 URL の長さ（4.13、付録 D.5）
node prototypes/phase1/check-flash.mjs 8 166   # 点滅（4.6、付録 D.4）。166 通りのうちの、8 番め（0 から数える）だけ。1 通りは数秒
```

`prototypes/phase1/engine.js` は、製品の `src/engine` と `src/samples` をまとめただけのもの。

### 指摘の書き方

指摘ごとに、ID（`0A-01` のように、回の名前と通し番号）・重要度・場所（`ファイル:行`）・問題・根拠（確かめた方法と結果）・直し方の案を書いてください。重要度の高い順に並べ、最後に「確かめたが問題が無かった主な点」と、全体の判定（進んでよい、直せば進んでよい、設計からやり直す）を書いてください。

| 重要度 | 意味 |
|---|---|
| Critical | 誤った計算・状態の破壊・要件の違反になる |
| Major | 設計の穴、文書どうしの矛盾、前提の誤り、テストできない要件、誤りを見逃すテスト |
| Minor | あいまいな書き方、用語の揺れ、小さな抜け |

## Phase 1 の実装レビュー G（共有 URL）

指摘の ID は `1G-01` からとする。H・I とは見る範囲が違い、同時に動かしてよい。対象は `3ea3f72..6c0f3b7` の、`src/share/`、`src/ui/hooks/use-share.ts`・`use-address.ts`・`use-player.ts`、`src/ui/model/player.ts`、`CopyButton`・`NoticeBar`・`Header`・`App`、`scripts/write-urls.mjs`、`tests/url.test.ts`・`urls.test.ts`・`urls/v1.0.0.txt`・`ui/share.test.tsx`・`ui/urls.test.tsx`、`prototypes/phase1/check-share.mjs`・`check-urls.mjs`。設計は 4.13・4.15・4.16、付録 B.10、要件は SHR、STP、TST-03。

確かめてほしいこと:

1. **形と検査**（`url.ts`）: 開けるはずの文字を断る所、断るはずの文字を開く所。`decodeShare` に、数の別の書き方（`+1`・`01`・`1e2`・`-0`・全角）、同じ名前の繰り返し、抜け、余り、`%` の書き方の誤り、とても長い文字、`__proto__` のような名前、範囲の端とそのすぐ外を、実際に渡して調べる。例外を外に出す所が無いか。
2. **往復**: 画面で作れるすべての状態が、URL にして開くと、同じ状態・同じ見え方になるか。スライダーの刻みの全部、切り替えの途中（前と後の設定、経過）、素子を一部だけ出したもの、位相差を手で決めたもの、`±180°` と `±90°`。状態でなく、見え方で決まるもの（見る向き、1 区間、値の欄）も。
3. **切り替えの途中の状態**: URL から開いた途中の状態で、前へ進む・戻す・Reset・もう一度切り替えるをしたとき、記録と計算が、途中から開いていないときと合うか。
4. **開く・替わる・コピーする**（`use-share.ts`・`use-address.ts`）: 動いている間、ドラッグの間、眺めている間、案内を開いている間に `#` が替わったとき。続けて 2 回替わったとき。進めると `#` を消す決まりが、履歴（戻る・進む）を壊さないか。コピーが遅れて終わる・断られる・その間に状態が替わるとき、違う URL が渡らないか。
5. **先の版でも開けるか**: `v=1` の決まりが、これから Phase 2 で足すとき（4.13）に、古い URL を同じ見え方で開けるか。今の決まりのままでは、後で直せなくなるもの（文字の意味、既定の値、抜けの扱い）。これは、公開した後は変えられないので、特に見る。
6. **一覧とテスト**: 160 行が、実験・設定・見え方を覆うか。CPU の違いで落ちる比べ方が無いか。テストと道具が、実装と同じ関数で確かめているだけになっていないか。
7. **読み上げとフォーカス**（4.15）: コピーした・できなかった・開けなかったときの知らせ、フォーカスの行き先。

最後に、公開してよいかを判定する。

## Phase 1 の実装レビュー H（使い方の案内・README・ライセンスの表示）

指摘の ID は `1H-01` からとする。G・I とは見る範囲が違い、同時に動かしてよい。対象は `3ea3f72..6c0f3b7` の、`src/text/help.ts`・`help-ja.ts`・`help-en.ts`・`ja.ts`・`en.ts`、`HelpButton`・`HelpDialog`、`README.ja.md`・`README.md`、`docs/images/`、`vite.config.ts` のライセンスの表示、`tests/help.test.ts`・`readme.test.ts`・`readings.ts`・`ui/help.test.tsx`、`prototypes/phase1/check-help.mjs`・`check-guide.mjs`・`photos.mjs`。設計は 4.14・4.15、付録 B.11、要件は GEN-04、HLP、UI-08・12、REL-02。

確かめてほしいこと:

1. **案内の手順**: 書いたとおりに操作して、書いたとおりになるか。`stage.mjs` で、10 の手順をはじめから終わりまで動かす。ボタンと欄の名前が、画面の文字と同じか。前の手順の状態を引きずって、結果が変わる手順が無いか。
2. **物理の説明**: 実験の見どころ、実物との違い、しくみの説明が正しいか。因果が逆・言い過ぎ・条件の抜け。数は、エンジンか、手で導いた式で、1 つずつ確かめる。近い所と遠い所の違い（「曲がっている」と「30°」の書き分け）も。
3. **実物の話**: 実物のアンテナについての文（使われている所、間隔、素子の数など）に、出典があるか、または一般に知られたことか。誤り、古い話、誤解を招く言い方。
4. **日本語と英語**: アンテナを知らない人が読んで分かるか。使っているのに説明の無い言葉。2 つの言語で、意味と数が同じか。英語の文法と、アンテナの分野の言い方。画面の解説（`story.ts`）と、同じ物を違う名前で呼んでいないか。
5. **ダイアログ**: 開く・閉じる・タブの移り方・フォーカスの戻り・後ろの操作・送った位置。キーボードだけ、指、読み上げで困る所。開いている間に、状態・言語・URL が替わったとき。
6. **README**: 書いてある機能・手順・コマンド・コードの例が、本当に動くか。コードの例は実行する。写真の説明が、写真と合うか（写真を開いて見る）。書いていない大事な制限。
7. **ライセンスの表示**: 公開する物に入る部品のすべてに、表示があるか。`npx vite build` は書き込むので動かせない。`vite.config.ts` と `node_modules/` のライセンスの文を読んで確かめる。
8. **テスト**: 案内と README の数や手順を変えたとき、本当に落ちるか。落ちない書き方が残っていないか。

最後に、公開してよいかを判定する。

## Phase 1 の実装レビュー I（公開のしくみ・触れる所の大きさ・測る道具・文書）

指摘の ID は `1I-01` からとする。G・H とは見る範囲が違い、同時に動かしてよい。対象は `3ea3f72..6c0f3b7` の、`.github/workflows/ci.yml`、`scripts/check-dist.mjs`、`vite.config.ts`、`package.json`、`src/ui/layout.css`・`theme.css`、`tests/publish.test.ts`、`prototypes/phase1/` の `time-frames.mjs`・`count-flashes.mjs`・`check-touch.mjs`・`check-targets.mjs`・`check-fit.mjs`・`check-screen.mjs`・`chrome.mjs`、文書のすべて。設計は 4.2・4.5・4.16・4.17、付録 A.7・B.12、要件は GEN、UI-01・02・13、PRF、TST、REL。

確かめてほしいこと:

1. **公開のしくみ**（`ci.yml`）: 出してはいけないとき（プルリクエスト、ほかのブランチ、非公開のリポジトリ、テストが落ちたとき、古いコミット）に、出ないか。出すべきときに、出るか。3 つに分けたテストの抜け。権限が、要るより広くないか。Actions の版の指定、キャッシュ、同時に走ったときの順。非公開から公開に替えた後の、初めの 1 回が、4.17「公開の順」のとおりにいくか。
2. **`dist/` の確かめ**（`check-dist.mjs`）: 公開する場所（`/array-lens/`）で開けない `dist/` を、通してしまう所。正しい `dist/` を断る所。外への通信（CDN・フォント・計測）を見逃す書き方。
3. **触れる所の大きさ**（UI-13、`layout.css` の終わりの `pointer: coarse`）: 条件の書き方が、要件と 4.5 の「指で使う機械の、狭い窓と低い窓」に合うか。Tailwind の層と、詳しさ（specificity）で、負ける所が無いか。届かない場面（`check-targets.mjs` が見ていない場面）。大きくしたことで、UI-01 の約束や、題名の行、解説と大きい図の並びが崩れる所。
4. **測る道具**: 1 コマの時間・点滅・触れる所・指の操作の道具が、書いてあるものを本当に測っているか。何も見ていないのに合格と出る所。付録 B.12 の表の読み方と結論（PRF-01、点滅の目安）が正しいか。
5. **要件の全体**: 要件書の Phase 1 の要件を、はじめから終わりまで 1 つずつ、満たしているか、確かめるものがあるかを調べる。公開の前の最後のレビューなので、範囲を差分に限らない。「まだ」と書かれたまま忘れられているもの。
6. **公開してよいか**: 履歴とファイルに、出してはいけないもの（鍵、手元の場所、他人の文やコード、出典の無い実機の値）が無いか。`LICENSE`・`NOTICE` にあたるもの、`index.html` の題名と説明。
7. **文書**: 要件・設計書・`CLAUDE.md`・README の食い違い。版・変更履歴・章の番号・参照。付録 B.10〜B.12 の記録のうち、手元で確かめられる数。

最後に、公開（4.17 の 8）に進んでよいかを判定する。

## Phase 1 の実装の再レビュー F（済み。1C・1D・1E を反映した差分）

2026-12-29 に、`86c4fec..ec29b76` の差分を対象に行った。指摘の ID は `1F-01` から。14 件の直し、ドラッグ、押せるかどうかと書き直し、眺める、本当に 0 の向き、計測の断り、直した文、テストと検査、文書の 9 点を頼んだ。依頼文の全文は `ec29b76` にある。

## Phase 1 の実装レビュー C（済み。図・色・読み出し・矢印と、解説の物理）

2026-12-28 に、`16420bf..86c4fec` を対象に行った。指摘の ID は `1C-01` から。エンジンに足したもの、波の絵の色、重ねる線、放射パターンと矢印、見る向きと形、解説の場面と値、図・計測・値の欄・解説が合うか、本物との違いの 8 点を頼んだ。依頼文の全文は `ec29b76` にある。

## Phase 1 の実装レビュー D（済み。再生・操作・記録・切り替え・眺める・React の部品）

同じ日に、同じ版を対象に行った。指摘の ID は `1D-01` から。操作の重なり、記録、時計、描き替え、切り替え、眺める、スライダーとボタン、点滅、テストの強さの 9 点を頼んだ。依頼文の全文は `ec29b76` にある。

## Phase 1 の実装レビュー E（済み。解説の文と 2 つの言語・画面の並び・境界・テスト・文書）

同じ日に、同じ版を対象に行った。指摘の ID は `1E-01` から。日本語の文、英語の文、言語の切り替え、画面の並び、読み上げとキーボード、境界と部品、要件とテスト、文書の 8 点を頼んだ。依頼文の全文は `ec29b76` にある。

## Phase 1 の設計レビュー A（済み。図・色・読み出し・解説）

2026-12-28 に、`33b77cd` を対象に行った。指摘の ID は `1A-01` から。消える向き、見る向きの決め方、色の濃さ、山の頂上の線、素子のダイヤル、点線と混ざる帯、放射パターンと矢印、点滅、解説、眺める、本物との違い、付録 D の数値の 12 点を頼んだ。依頼文の全文は `33b77cd` にある。

## Phase 1 の設計レビュー B（済み。操作・画面・URL・テスト・進め方）

同じ日に、同じ版を対象に行った。指摘の ID は `1B-01` から。操作の重なり、記録との合い方、1 区間と速さ、`openSession` の 2 つめ、共有 URL、画面、切り替えの操作、眺める、境界、要件とテスト、進め方、文書の 12 点を頼んだ。依頼文の全文は `33b77cd` にある。

## Phase 1 の設計の再レビュー（済み。1A・1B を反映した差分）

同じ日に、`33b77cd..a5926c5` の差分を対象に行った。指摘の ID は `1R-01` から。24 件の直し、点滅、消える向き、見る向きと矢印の形、間隔の境目、点線、ドラッグと 1 区間、共有 URL、眺めると依存の表とテスト、文書の 10 点を頼んだ。依頼文の全文は `a5926c5` にある。

## Phase 0 のレビュー A（済み。波と放射パターンの計算）

2026-12-27 に、`5d8a9a0` を対象に行った。指摘の ID は `0A-01` から。式、そろう向き、幅とサイドローブ、グレーティングローブ、波の場、切り替え、まとまるか、速い計算、数値、テストの強さ、因果の説明の 11 点を頼んだ。依頼文の全文は `fa20594` にある。

## Phase 0 のレビュー B（済み。状態・記録・API・テスト・文書）

同じ日に、同じ版を対象に行った。指摘の ID は `0B-01` から。検査、状態の動き、記録、要件 6 章、変わらないこと、公開 API、実験、テスト、境界、文書の 10 点を頼んだ。依頼文の全文は `fa20594` にある。

## Phase 0 の再レビュー C（済み。0A・0B を反映した差分）

同じ日に、`3043244..e1192e3` の差分を対象に行った。指摘の ID は `0C-01` から。15 件の直し、波の先端、速い計算、記録、切り替えの始め、検査、写しと例外、テスト、文書の 9 点を頼んだ。依頼文の全文は `fa20594` にある。
