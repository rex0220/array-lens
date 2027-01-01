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
| 1J | 1G・1H・1I を反映した差分（`6c0f3b7..353c5e7`。設計書 0.24） | 2026-12-29。「直せば進んでよい」。Major 3・Minor 2。反映済み（付録 C.8） |
| 1bA | Phase 1b の設計（`2896a49`。設計書 0.29 の 5 章と付録 E、要件 0.13） | 2026-12-31。「直せば進んでよい」。Critical 1・Major 5・Minor 3。反映済み（付録 C.9） |
| 1bB | Phase 1b の実装の 1・2（`9b01cb5..952857a`。設計書 0.33、要件 0.15） | 2026-12-31。「直せば進んでよい」。Major 2・Minor 1。反映済み（付録 C.10） |
| 2A | Phase 2 の設計（`5988b6b`。設計書 0.38 の 6 章・AD-29〜34・付録 F、要件 0.17） | 2027-01-01。「直せば進んでよい」。Critical 2・Major 6・Minor 3。反映済み（付録 C.11） |

## 共通の指示

あなたは、波動とアレイアンテナの理論・数値計算・TypeScript・テストの設計に詳しい、厳格なレビュアーです。Claude Code が書いた Array Lens の要件・設計・実装を、書いた人とは独立した目で確かめてください。

Array Lens は、並べた素子の波を少しずつ進めて・戻して、動かないアンテナが、ずらし方だけでビームの向きを変えるしくみをのぞく、ブラウザーの教材です。アンテナを知らない人に見せます。Phase 0（計算）は終わりました。Phase 1（画面）も終わり、2026-12-29 に v1.0.0 を公開しました（<https://rex0220.github.io/array-lens/>）。2026-12-31 に、小さい版 v1.1.0（Phase 1b「見どころ」）も公開しました。いまは、v1.2.0（Phase 2「周波数のずれ」）の段階です。

- ファイルを書き換えないでください。読むことと、コマンドで確かめることだけをしてください。一時ファイルも作れないので、自分の計算は `node --input-type=module -e '…'` で動かしてください。
- 主張は、文書の文だけで判断せず、式の導き直し・計算・コードの実行で確かめてください。確かめられなかったことは「未確認」と書いてください。
- 推測で指摘を水増ししないでください。無ければ「指摘なし」と書いてください。好みの改善は書かないでください。
- 日本語で書いてください。

読むもの:

| 文書 | 中身 |
|---|---|
| `docs/requirements.md` | **要件の正本** |
| `docs/architecture.md` | 設計と判断（`AD-`）、試作の記録（付録 A・D・E・F）、実装の記録（付録 B）、レビューの記録（付録 C） |
| `docs/array-lens-plan.md` | 企画書。出発点の文書で、書き換えない |
| `CLAUDE.md` | 作業の決まり |
| `src/`・`tests/` | 製品のコードとテスト。計算は `src/engine/`、実験は `src/samples/`、見る向きと解説の中身は `src/explain/`、見え方の値は `src/share/`、言葉は `src/text/`、画面は `src/ui/`（`model/` は React も DOM も使わない部分） |
| `prototypes/phase0/`・`prototypes/phase1/`・`prototypes/phase2/` | 使い捨ての試作と、測る道具。`phase1/layout.html`・`layout.js` は、画面の見本 |
| `../acoustic-lens/docs/architecture.md` | 姉妹作の設計書。4 章が「Acoustic Lens の 5.x と同じ」と書いた所と、Phase 1b の先例の 6 章だけを読む。`../acoustic-lens/scripts/check-dist.mjs` は、5.6 で写すもと |

食い違いは、要件 → 設計書 → 企画書の順に優先する。

Phase 0 の設計と実装は、0A・0B・0C で、Phase 1 の設計は 1A・1B・1R で、実装の 1〜4 は 1C・1D・1E・1F でレビューを受け、指摘を反映した（設計書の付録 C）。実装の 5〜7 は 1G・1H・1I・1J で、Phase 1b の設計は 1bA で、実装の 1・2 は 1bB で、Phase 2 の設計は 2A でレビューを受け、指摘を反映した。文書どうしが合うかだけでなく、**要件と設計そのものの誤り**も探してください。

### 必ず見る 4 点

1. **左右の符号**。素子の番号が増える側・位相差の正・目標の角度の正・図の右が、すべて同じ側か。矢印の「道のりの分」と「ずらした分」の符号と、ビームの向きが、説明として正しいか。2 か所で逆にして、打ち消し合っている所が無いか。
2. **波の進む向きと、広がる速さ**。時刻が進むと、波は外へ進むか。切り替えの変化は、素子から外へ、1 周期に 1 波長の速さで広がるか。
3. **同じ物理から出ているか**。波の図・放射パターン・矢印・読み出した数値が、互いに合うか。強さの基準（素子の全部がそろったときが 0 dB）が、どこでも同じか。
4. **境目**。ちょうど ±90°・±180°、間隔が境目ちょうどの値、出している素子が 1 個のとき、範囲の端。`NaN`・無限大・`-0`・丸めの誤差で、区分や「無し」が入れ替わる所が無いか。

### 前提

- 要件の付録 A の Q1〜Q8・K1〜K6・P1〜P55 と、設計書の付録 C.1〜C.11 の裁定は、オーナーが合意したか、決めた点。別の案の提案は要らない。ただし、理由に書いた事実や計算が誤っていれば指摘する。
- 要件 2.2 の対象外（素子どうしの影響、偏波、反射、受信など）と、単純にした点（PHY-01 の平面の波、PHY-05 の図の範囲、PHY-06 の裏側、PHY-07 の一瞬の切り替わり、PHY-08 の位相の一瞬の変化）は、承知のうえで省いている。省いたせいで、因果の説明が逆になる・誤解を招くものがあれば指摘する。
- v1.0.0 は公開済みで、共有 URL の約束（SHR-01）は始まっている。周波数 0% の計算、共有 URL の版 1 の書き方と読み方、公開した 5 つの実験の定義、`tests/urls/v1.0.0.txt` は、もう変えない。v1.2.0 では、周波数と URL の版 2 を足した。いままでのものが変わってしまう所があれば、指摘する。付録 B.20・B.21 に「設計から足した点」と書いたことは、オーナーが見て認めた。設計書の付録 A.7 と B.6〜B.21 に「確かめていないこと」と書いたことは、指摘しない。
- 1 コマの時間（PRF-01）は、画面を出さない Chrome と Firefox で測った。前に出した窓と Safari は、まだ測っていない（付録 B.12）。測っていないことは指摘しない。Firefox は、間隔のドラッグが目標を越えた。オーナーが、負荷のせいと判断し、この後の Firefox での確かめは要らないと決めた。
- `prototypes/` の書き方の指摘は要らない。試作の誤りで、設計の判断や、付録 A・B・D の数値が変わるものを指摘する。画面の見本と設計書が違う所は、設計書が正しい。

### 製品のコードの動かし方

読み出し専用でも、次のコマンドは動く。テストは全部で 45 秒ほど。いくつかのレビューを同時に動かすときは、要るファイルだけを名指しする。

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
const player = createPlayer("front-1");      // 6 つの実験: front-1, steer-30-1, wide-1, cancel-1, switch-1, squint-1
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

## Phase 2 の実装レビュー B（2B。計算と共有 URL）

対象は `git diff 7fcc448..c8e73e6` のうち、`src/engine/`・`src/share/url.ts`・`src/samples/`・`src/explain/drift.ts`・`src/ui/model/player.ts`・`src/ui/model/paint.ts` と、そのテスト、`prototypes/phase2/`（設計書 0.42 の 6.3〜6.5・6.9・6.11、付録 B.19・B.20、要件 0.18 の DEF-01・03・05、PHY-08・10・11、STP-01・02、UI-18、SHR-01・04、TST-05）。指摘の ID は `2B-01` から。同じ時に、画面・解説・案内のレビュー（2C）が別に動いているので、そちらの中身は見なくてよい。公開する前の、最後のレビューです。

新しいテストだけを動かすなら（重い `sweep`・`flash` は、要るときだけ）:

```sh
npx vitest run --configLoader native --project node tests/frequency.test.ts tests/url.test.ts tests/urls.test.ts tests/player.test.ts tests/paint.test.ts
node prototypes/phase2/check-formula.mjs 4000  # 別に書いた式とくらべる
```

`prototypes/phase2/check-same.mjs`（0% が v1.1.0 と同じか）は、一時ファイルを作るので、読み出し専用では動かない。読んで、測り方を見る。前のコードは `git show v1.1.0:src/engine/…` で読める。

次の 8 点を見てください。

1. **式**（PHY-10・11、6.4）。自分で導き直した式と、`pattern.ts`・`wave.ts`・`grid.ts` を、多くの設定でくらべる。`pitchOf`（間隔 × r）を使う所と、もとの間隔のままにする所（位相差、素子の位置、振れ幅）に、取り違えや抜けが無いか。符号（目標の角度の正負、上げたとき・下げたとき）。波の図・放射パターン・矢印・読み出しが、周波数を変えても互いに合うか。
2. **もとのビームを追うこと**（6.4、AD-31、P48・P51）。`main`・`aligned`・`grating`・`spill`・`width`・`side`・`gathers` が食い違う設定。真横の境目、±180°、折り返す位相差、出している素子が 1 個のとき、左右に 2 つのとき。`NaN`・無限大・`-0`。
3. **0% が v1.1.0 と同じこと**（TST-05、SHR-01）。`git show v1.1.0:src/engine/…` とくらべ、`frequency` を書かないときに、値・返す形・凍結・断る順・理由の並びが変わった所が無いか。`frequency: 0` と書いた状態の扱い。
4. **状態と記録**（6.3、STP-02、P55）。切り替えの間の周波数、始める・断る順、ドラッグして 0% に戻したとき、`Step Back`・`Reset`、周波数だけの違い。設定を作り直す所で、`frequency` が落ちたり残ったりしないか。
5. **再生**（UI-18、AD-32、`player.ts`・`clock.ts`）。1 秒に進む目盛りが r 倍か。動いている間に周波数を変えたとき、端数と時刻がおかしくならないか。`Step` と再生で同じ状態に着くか。線の太さ（`paint.ts`）。点滅のテスト（`tests/flash/frequency.test.ts`・`counter.ts`）の数え方と、窓の長さ。
6. **共有 URL**（6.9、AD-33、SHR-04）。版 1 と版 2 の読み書きが、どちらも 1 通りか。すべての状態で往復するか。足したものを使わない状態が、v1.1.0 と同じ文字になるか。v1.1.0 の `decodeShare`（`git show v1.1.0:src/share/url.ts`）が版 2 をどう断るか。断る理由の順。長さ（120 文字）。他人が作った、おかしな文字で、例外や、検査を通らない状態ができないか。
7. **テストの強さ**（TST-05、6.11）。確かめると書いたことを、本当に確かめているか。どんな誤りを入れると見逃すか（`node` で、誤った式を書いて、同じ確かめを通るかを見る）。直したいままでのテスト（`git diff 7fcc448..c8e73e6 -- tests`）で、確かめる中身が減っていないか。`check-same.mjs`・`check-formula.mjs` が、名前のとおりのことを確かめているか。
8. **文書**。6.3〜6.5・6.9・付録 B.19・B.20 の数と、コードの食い違い。

終わりに、計算と共有 URL を、**v1.2.0 として公開してよいか**を書いてください。

## Phase 2 の実装レビュー C（2C。画面・解説・案内）

対象は `git diff 7fcc448..c8e73e6` のうち、`src/explain/`・`src/share/experiments.ts`・`src/share/view.ts`・`src/text/`・`src/ui/`・README 2 つ・`docs/images/`・`public/card.png` と、そのテスト、`prototypes/phase1/` の道具（設計書 0.42 の 6.5〜6.8・6.10・6.11、付録 B.20・B.21、要件 0.18 の UI-14〜19、7.3、HLP-04・05、REL-05、GEN-04）。指摘の ID は `2C-01` から。同じ時に、計算と共有 URL のレビュー（2B）が別に動いているので、エンジンの式そのものと URL は見なくてよい。公開する前の、最後のレビューです。

画面の部品を happy-dom の上で動かすには、「製品のコードの動かし方」の `stage.mjs` を使う。欄の鍵は `see()` に出る。新しいテストだけを動かすなら:

```sh
npx vitest run --configLoader native --project node tests/drift.test.ts tests/guide.test.ts tests/look.test.ts tests/text.test.ts tests/help.test.ts tests/readme.test.ts
npx vitest run --configLoader native --project dom tests/ui/frequency.test.tsx tests/ui/guide.test.tsx tests/ui/help.test.tsx
```

次の 9 点を見てください。

1. **解説の場面と文**（UI-19、6.7、AD-34、P53、`explain/story.ts`・`explain/drift.ts`・`text/story.ts`）。多くの設定で解説を日本語と英語で書き出して読み、うそ・食い違い・読めない文を探す: 動いた・ほとんど動かない・正面のまま・無くなった・できた・もとから無い・素子 1 個・別の向きもある・折り返す・左右に 2 つ・素子を足している途中。丸めた数どうしが、互いにも、計測と欄とも合うか。因果の説明（ずらした分は同じ、道のりの分が変わった、打ち消し合う向きが動いた）が、上げたときも下げたときも正しいか。
2. **「周波数」の欄**（UI-16、6.6、`FrequencyTab.tsx`）。4 つの値、何倍か、断りの文。6.6 の表の 4 つの行。計測・解説・目標の角度のつまみと並べたときに、誤解を招かないか。切り替えの間。
3. **操作**（UI-03、STP-02、P55）。周波数のドラッグが、離した・欄を替えた・実験を選んだ・共有 URL を開いた・「眺める」に入った・`Reset`・`Step Back`・「0% に戻す」のときに、正しく終わるか。「切り替え」の欄の、わけの順と戻すボタン、フォーカス。キーボードと読み上げ。
4. **図**（UI-17・18、6.5）。破線が何の形か、いつ出るか、書いてある意味と合うか。目盛りの文字。山の線。周波数を変えても正しくない、図の下の説明の文が残っていないか。
5. **見る向きと、目標の角度**（4.9・6.6・6.7、DEF-05、`explain/look.ts`）。「ビーム」「消える向き」「サイドローブ」が、ビームと一緒に動くか。目標の角度のつまみが、いつも、もとの周波数の向きを示すか（「無し」も）。
6. **6 つめの実験と見どころ**（UI-14・15、7.3、P52、6.8）。文のとおりに操作した結果。出すとき・出さないとき。足りないものの文の条件と順。狭い窓だけの文が、隠れる境目と合うか。ほかの 5 つで、周波数を変えて戻したとき。
7. **案内と README**（HLP-04・05、6.10、2A-08）。もとの周波数で数えるものと、いまの周波数で数えるものが、コードと合うか。v1.1.0 の動きのまま残っている文が、案内・README・画面の文のどこかに無いか。実物の話（位相を変える部品、素子の強さ、通信の信号の幅、時間で遅らせる方式、大きいアンテナほど問題になる）が正しいか。出典（arXiv:1911.08484v5 の 6.5.2 節）の書き方。日本語と英語で、意味が違う所、不自然な英語。写真の説明が、写真と合うか。
8. **テストと道具**（6.11、TST-01）。確かめると書いたことを、本当に確かめているか。どんな誤りを入れると見逃すか。直したいままでのテストで、確かめる中身が減っていないか。`check-screen.mjs`・`check-guide.mjs`・`check-targets.mjs`・`time-frames.mjs` に足した所。
9. **文書**。要件・設計書・CLAUDE.md・コードの食い違い。付録 B.20・B.21 の記録。

終わりに、画面・解説・案内を、**v1.2.0 として公開してよいか**を書いてください。

## Phase 2 の設計レビュー（済み。2A）

2027-01-01 に、設計書 0.38 の 6 章と要件 0.17（`5988b6b`）を対象に行った。指摘の ID は `2A-01` から。物理、もとのビームを追うこと、0% が v1.1.0 と同じこと、図と再生、「周波数」の欄、解説、6 つめの実験、共有 URL、3〜5 章との食い違い、案内と README、テストと進め方、試作の記録、文書の 13 点を頼んだ。依頼文の全文は `5988b6b` にある。

## Phase 1b の実装レビュー（済み。1bB）

2026-12-31 に、`9b01cb5..952857a` の差分を対象に行った。指摘の ID は `1bB-01` から。見どころの文と数、出すとき、足りないもの、実験を選ぶ道、描き替え、公開したもの、案内と README、リンクの見出し、テストと道具と文書の 9 点と、v1.1.0 として公開してよいかを頼んだ。依頼文の全文は `22f2b9a` にある。

## Phase 1b の設計レビュー（済み。1bA）

2026-12-31 に、設計書 0.29 の 5 章と要件 0.13（`2896a49`）を対象に行った。指摘の ID は `1bA-01` から。見どころの文と数、出すとき、実験の初めの見え方、足りないもの、4 章との食い違い、案内と README、リンクの見出し、境界、テストと進め方、試作の記録、文書の 11 点を頼んだ。依頼文の全文は `2896a49` にある。

## Phase 1 の実装の再レビュー J（済み。1G・1H・1I を反映した差分）

2026-12-29 に、`6c0f3b7..353c5e7` の差分を対象に行った。指摘の ID は `1J-01` から。17 件の直し、共有 URL の開き方、コピーを無効にする数、`dist/` の確かめ、ワークフロー、案内・README・テスト、測る道具、新しく入った誤りの 8 点を頼んだ。依頼文の全文は `e592751` にある。

## Phase 1 の実装レビュー G（済み。共有 URL）

2026-12-29 に、`3ea3f72..6c0f3b7` を対象に行った。指摘の ID は `1G-01` から。形と検査、往復、切り替えの途中の状態、開く・替わる・コピーする、先の版でも開けるか、一覧とテスト、読み上げとフォーカスの 7 点を頼んだ。依頼文の全文は `353c5e7` にある。

## Phase 1 の実装レビュー H（済み。使い方の案内・README・ライセンスの表示）

同じ日に、同じ版を対象に行った。指摘の ID は `1H-01` から。案内の手順、物理の説明、実物の話、日本語と英語、ダイアログ、README、ライセンスの表示、テストの 8 点を頼んだ。依頼文の全文は `353c5e7` にある。

## Phase 1 の実装レビュー I（済み。公開のしくみ・触れる所の大きさ・測る道具・文書）

同じ日に、同じ版を対象に行った。指摘の ID は `1I-01` から。公開のしくみ、`dist/` の確かめ、触れる所の大きさ、測る道具、要件の全体、公開してよいか、文書の 7 点を頼んだ。依頼文の全文は `353c5e7` にある。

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
