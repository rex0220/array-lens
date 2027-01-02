import type { Grating, StepUnit, SwitchRefusal } from '../engine';
import type { BeamLack, Follow } from '../explain';
import type { ExperimentId } from '../samples';
import type { Lack } from '../share/experiments';
import type { ShareProblem } from '../share/url';
import type { FigureKey, Show, Tab } from '../share/view';

// 画面の文（docs/architecture.md 4.2）。数は、書き方をそろえるため、文字にしてから渡す。

export const ja = {
  title: 'Array Lens',
  language: '言語',
  experiment: '実験',
  experiments: {
    'front-1': '正面',
    'steer-30-1': '30° に曲げる',
    'wide-1': '間隔が広すぎる',
    'cancel-1': '正面を消す',
    'switch-1': '向きを切り替えた瞬間',
    'squint-1': '周波数を変える',
    'taper-1': 'サイドローブを弱める',
    'focus-1': '近くの 1 点に集める',
  } satisfies Record<ExperimentId, string>,
  none: '無し',
  unsure: '決まらない',
  /** とても弱い強さ */
  zero: 'ほぼ 0',
  /** 2 つの値を並べる */
  both: (values: readonly string[]) => values.join(' と '),
  /** 素子を一部だけ出している間に、全部を出したときの値を書く（PHY-04） */
  whenAll: (value: string) => `全部出すと、${value}`,
  /** 近くに集めている間に、遠くに向けたときの値を書く（PHY-15） */
  whenFar: (value: string) => `遠くに向けると、${value}`,
  whenAllFar: (value: string) => `全部を遠くに向けると、${value}`,
  /** 隣との位相差が、1 つの値でないとき */
  varies: '素子ごとに違う',
  /** 「位相差」のつまみの値。狭いので、短く書く */
  variesShort: '素子ごと',
  /** 集めていないとき */
  far: '遠く',
  /** 切り替えの前と後（PHY-08） */
  change: '→',
  /** 文と文の間 */
  gap: '',
  /** 共有 URL（4.13・4.15） */
  share: {
    copy: 'URL をコピー',
    copyNote: 'いまの設定と時刻を、図の見え方ごと開ける URL をコピーします。',
    copied: 'コピーしました',
    manual: '自動でコピーできませんでした。この URL を、選んでコピーしてください。',
    address: 'コピーする URL',
    problems: {
      unreadable: '共有 URL を読めませんでした。途中で切れているか、書き換わっています。',
      newer: 'この共有 URL は、新しい版の Array Lens で作られています。ページを読み直すと、開けることがあります。',
      'unknown-experiment': 'この共有 URL の実験は、この版の Array Lens にはありません。',
      'out-of-range': 'この共有 URL は、値が範囲の外なので、開けません。',
      conflict: 'この共有 URL は、値の組み合わせが正しくないので、開けません。',
    } satisfies Record<ShareProblem, string>,
    /** 開けなかったときに、代わりに出しているもの */
    start: (experiment: string) => `実験「${experiment}」を出しています。`,
    same: '画面は、そのままです。',
    close: '閉じる',
  },
  controls: {
    title: '操作',
    run: '▶ Run',
    pause: '⏸ Pause',
    stepBack: '◀ Step Back',
    step: 'Step ▶',
    reset: 'Reset',
    resetNote: '実験の初めの状態に戻します。Step Back で取り消せます。',
    more: 'ほかの操作',
    unit: '1 区間',
    unitNote: 'Step で進む長さ',
    units: { element: '素子を足す', sixteenth: '1/16 周期', period: '1 周期' } satisfies Record<StepUnit, string>,
    one: '1 個から',
    oneNote: '波を出す素子を 1 個に戻します。Step で 1 つずつ足せます。',
    speed: '1 秒に',
    speeds: { 0.25: '1/4', 0.5: '1/2', 1: '1' },
    periods: '周期',
    time: (periods: string) => `時刻 ${periods} 周期`,
    sinceSwitch: (periods: string) => `切り替えから ${periods} 周期`,
    /** 押せないわけ（UI-12） */
    why: {
      atStart: '記録の先頭なので、これより前には戻れません。',
      allActive: '素子を全部出しているので、もう足せません。「1 個から」で始められます。',
      onlyOne: 'もう、1 個だけです。',
      isFirst: 'もう、実験の初めの状態です。',
      notSwitching: '向きを切り替えている間だけ選べます。落ち着いた波は、1 周期で元に戻るためです。',
    },
  },
  sliders: { angle: '目標の角度', phase: '位相差', spacing: '間隔', elements: '素子の数', active: '出す素子', look: '見る向き' },
  /** 間隔の読み上げ */
  wavelengths: (count: string) => `${count} 波長`,
  /** 出している数と、全部の数 */
  outOf: (active: number, elements: number) => `${active}/${elements}`,
  /** 実験の見どころ（UI-14、5.4）。画面の名前は「」で囲む */
  guide: {
    head: '見どころ: ',
    front: {
      stopped: '「▶ Run」で、波の山が正面へ進みます。',
      running: '波の山が、正面へ進んでいます。',
      turn: '「目標の角度」を動かすと、アンテナは動かないまま、ビームの向きが変わります。',
    },
    steer: (presses: number, angle: string) => `「1 個から」を押してから、「Step ▶」を ${presses} 回押すと、丸く広がる波が、${angle} へ進む細いビームにまとまっていきます。`,
    wide: (angle: string, spacing: string) => `左右の ${angle} にも、正面と同じ強さのビームが出ています。「間隔」を ${spacing} まで狭くすると、正面の 1 本だけになります。`,
    cancel: '正面では、2 つの波の山と谷が重なって消えます。「位相差」を 0° に戻すと、正面がいちばん強くなります。',
    switched: (presses: number, angle: string) => `「Step ▶」を ${presses} 回押すと、手前の波は ${angle} へ、奥の波は、まだ正面へ進んでいます。すでに出た波は、曲げられません。`,
    squint: (percent: string, before: string, now: string) => `「周波数」を ${percent} まで上げると、位相差はそのままなのに、ビームが ${before} から ${now} へ、正面の側に寄ります。`,
    /** 欄が閉じているときは、書かない */
    squintWhy: '波長が短くなり、同じ道のりの差でも、波のずれが大きくなるからです。',
    taper: (edge: string, before: string, now: string) => `「端の強さ」を ${edge} まで下げると、いちばん大きいサイドローブが、${before} から ${now} に弱まります。`,
    /** 欄が閉じているときは、書かない */
    taperCost: (before: string, now: string, loss: string) => `その代わり、ビームは ${before} から ${now} に太くなり、${loss} 弱くなります。`,
    focus: (distance: string) => `「集める距離」を ${distance} 波長にすると、${distance} 波長先の 1 点で、波の山がそろいます。`,
    /** 欄が閉じているときは、書かない */
    focusGain: (before: string, now: string, times: string) => `その点の強さは、${before} から ${now} へ、約 ${times} 倍になります。`,
    /** 見どころのとおりに押せないか、見えないときだけ足す（P29・P37） */
    lacks: {
      element: '「1 個から」は、「1 区間」を「素子を足す」にすると出ます。',
      period: '「1 区間」は「1 周期」にします。',
      figure: '「波の図」を選ぶと見えます。',
      waves: '「波」を選ぶと、山が見えます。',
      both: '「波の図」の「波」で見えます。',
      tab: '「切り替え」の隣の「周波数」を選ぶと、つまみが出ます。',
      strength: '「周波数」の隣の「強さ」を選ぶと、つまみが出ます。',
      gather: '「強さ」の隣の「集める」を選ぶと、つまみが出ます。',
      folded: '「間隔」は、「ほかの操作」の中にあります。',
      below: 'つまみは、図の下にあります。',
    } satisfies Record<Lack, string>,
  },
  /** 解説（4.11）。`place` は、`story.place` で作った「どの向きか」。いつも、文の頭か、「、」の後に置く */
  story: {
    title: '解説',
    /** 向き。front は正面だけのとき */
    place: { front: '正面（0°）', toward: (angles: readonly string[]) => `${angles.join(' と ')} ` },
    /** 場面 1・2 */
    switched: {
      title: 'いま、ビームの向きを切り替えました',
      body: (before: string, now: string) => `${before}から、${now}に切り替えたところです。波の図は、まだどこも変わっていません。すでに出た波は、曲げられないからです。変化は、それぞれの素子の所から、波の速さで広がります。`,
      beam: (place: string) => `${place}に向かうビーム`,
      beams: (place: string) => `${place}に向かうビーム`,
      noBeam: 'ビームの無い状態',
    },
    spreading: {
      title: (periods: string) => `${periods} 周期の間に、新しい波が ${periods} 波長まで進みました`,
      old: (place: string) => `新しい波の先より外にあるのは、切り替える前に出た波だけです。まだ、${place}へ進んでいます。すでに出た波は、曲げられません。`,
      oldPlain: '新しい波の先より外にあるのは、切り替える前に出た波だけです。すでに出た波は、曲げられません。',
    },
    switching: {
      grows: (beam: string) => `新しい波が、アンテナの側から、${beam}を作っていきます。`,
      growsNone: '新しい波は、ビームになりません。',
      still: '変えたのは、波を出すずらし方だけです。動かす物が無いので、この計算で待つのは、波が進む時間だけです。',
      scale: '画面は、見えるように、とても遅くしています。たとえば周波数が 10 GHz なら、1 周期は 0.1 ナノ秒、1 波長は約 3 cm です。',
    },
    single: {
      title: '波を出しているのは、素子 1 個だけです',
      body: (level: string, elements: number) => `素子 1 個の波は、丸く広がり、どの向きにも同じ強さで進みます。1 個だけでは、向きを選べません。強さは、${elements} 個の全部がそろったときとくらべて ${level} です。`,
    },
    adding: {
      title: (active: number) => `${active} 個の波がそろって、振れ幅は ${active} 倍です`,
      body: (place: string, active: number, level: string, elements: number) => `${place}では、${active} 個の波がそろい、振れ幅は、素子 1 個のときの ${active} 倍です。強さは、${elements} 個の全部がそろったときとくらべて ${level} です。`,
      width: (width: string) => `ビームの幅は ${width} です。`,
      noWidth: 'ビームの端が ±90° の外に出るので、幅は決まりません。',
      fewer: (width: string) => `1 個少ないと、${width} に広がります。`,
      fewerUnsure: '1 個少ないと、ビームの端が ±90° の外に出て、幅が決まりません。',
      fewerNone: '1 個少ないと、ビームはできません。',
    },
    pair: {
      title: '同じ強さのビームが、左右に 1 つずつ出ています',
      titleMany: '同じ強さのビームが、左右に 2 つずつ出ています',
      front: '隣どうしが 180° ずれているので、正面では、山と谷が重なって消し合います。',
      odd: '素子の数が奇数なので、1 個ぶんの波は残ります。',
      body: (place: string) => `${place}では、道のりの差が、ずらした分と打ち消し合って、波がそろいます。この位相差のまま、間隔を 0.5 波長より狭くすると、どちらの側のビームも無くなります。片方だけを残すことはできません。`,
    },
    none: {
      title: '波がそろう向きは、ありません',
      body: (phase: string, most: string) => `隣の素子とは、波が ${phase} ずれています。道のりの差で打ち消せるのは、${most} までです。どの向きでも打ち消しきれないので、出している波の全部がそろうことはありません。`,
    },
    grating: {
      title: (count: number) => `同じ強さのビームが、${count} つ出ています`,
      body: (spacing: string, place: string, main: string, turns: string) => `間隔が ${spacing} 波長あるので、${place}でも波がそろいます。隣との道のりの差が、${main} とくらべて、ちょうど ${turns}だけ違うからです。`,
      once: '1 波長',
      more: '1 波長か、その整数倍',
      name: '山は 1 波長ごとに並ぶので、また山と山が重なります。意図しない向きに出る、同じ強さのビームを、グレーティングローブと呼びます。',
      angle: (spacing: string) => `いまの角度のまま、間隔を ${spacing} 波長まで狭くすると、ビームは 1 本になります。`,
      phase: (spacing: string) => `いまの位相差のまま、間隔を ${spacing} 波長まで狭くすると、ビームは 1 本になります。`,
    },
    spilling: {
      title: (edges: string) => `${edges} の端に、別のビームが出かかっています`,
      titleBoth: (edges: string) => `${edges} の両方の端に、別のビームが出かかっています`,
      body: (place: string, edges: string, level: string) => `ビームは、${place}に出ています。${edges} の強さは ${level} です。`,
      wider: '間隔を広げていくと、この端の側にも、同じ強さのビームが出ます。',
      widerBoth: '間隔を広げていくと、どちらの端の側にも、同じ強さのビームが出ます。',
    },
    steered: {
      title: (phase: string, place: string) => `隣を ${phase} ずつずらすと、${place}でそろいます`,
      later: (place: string, path: string, phase: string) => `${place}への道のりは、右の素子ほど、1 つにつき ${path} 波長（${phase}）短くなります。波を ${phase} ずつ遅らせて出すと、ちょうど打ち消し合って、山がそろいます。`,
      earlier: (place: string, path: string, phase: string) => `${place}への道のりは、右の素子ほど、1 つにつき ${path} 波長（${phase}）長くなります。波を ${phase} ずつ早めて出すと、ちょうど打ち消し合って、山がそろいます。`,
      still: 'アンテナは動いていません。変えたのは、波を出すずらし方だけです。',
    },
    front: {
      title: '山が、正面でそろっています',
      body: (elements: number) => `${elements} 個の素子が、そろって波を出しています。正面では、どの素子からの道のりも同じなので、山と山が重なり、振れ幅は、素子 1 個のときの ${elements} 倍になります。`,
    },
    /** 周波数がもとと違うとき（UI-19） */
    drifted: {
      moved: {
        title: (percent: string, from: readonly string[], to: readonly string[]) => `周波数 ${percent} で、ビームが ${from.join(' と ')} から ${to.join(' と ')} へ動きました`,
        same: (shift: string) => `隣を ${shift}ことは、変えていません。`,
        path: (times: string, place: string, before: string, now: string) => `波長が ${times} 倍になったので、${place}では、道のりの分が ${before} から ${now} に変わり、ずらした分と打ち消し合わなくなりました。`,
        now: (place: string) => `いま打ち消し合って、山がそろうのは、${place}です。`,
      },
      /** 動いた角度が、画面の数では分からないほど小さいとき */
      still: {
        title: (percent: string) => `周波数 ${percent} では、ビームはほとんど動きません`,
        body: (times: string, angle: string) => `波長は ${times} 倍になりましたが、ビームは正面に近いので、${angle} から動いた角度は、0.1° より小さいです。`,
      },
      front: {
        title: (percent: string) => `周波数 ${percent} でも、ビームは正面のままです`,
        body: (ratio: string) => `正面では、どの素子からの道のりも同じなので、波長が変わっても、山がそろいます。ほかの向きでは、道のりの分が ${ratio} 倍になります。`,
        width: (before: string, now: string) => `ビームの幅は、${before} から ${now} に変わりました。`,
      },
      gone: {
        title: (percent: string, place: string, _isPair: boolean) => `周波数 ${percent} で、${place}のビームが無くなりました`,
        body: (phase: string, times: string, most: string) => `波長が ${times} 倍になり、道のりの差で作れるずれは、${most} までになりました。ずらした分の ${phase} に足りないので、もとのビームは、真横を越えて無くなりました。`,
      },
      appears: {
        title: (percent: string, place: string) => `周波数 ${percent} で、${place}にビームができました`,
        body: (phase: string, before: string, times: string, now: string) => `もとの周波数では、道のりの差で作れるずれが ${before} までなので、ずらした分の ${phase} を打ち消せませんでした。波長が ${times} 倍になり、${now} まで作れるようになったので、打ち消し合う向きができました。`,
      },
      none: {
        title: (percent: string) => `周波数 ${percent} でも、波がそろう向きはありません`,
        body: (phase: string, most: string) => `道のりの差で作れるずれは、いまの波長では ${most} までです。ずらした分の ${phase} は、もとの周波数でも、いまの周波数でも、打ち消せません。`,
      },
      others: (place: string) => `${place}でも波がそろい、同じ強さの、別の向きのビームになっています。`,
      single: (percent: string) => `周波数を ${percent} に変えても、これは同じです。`,
    },
    /** 端を弱めているとき（UI-22） */
    tapered: {
      lower: (edge: string, before: string, now: string) => `端の強さ ${edge} で、サイドローブが ${before} から ${now} に弱まりました`,
      gone: (edge: string) => `端の強さ ${edge} で、サイドローブが無くなりました`,
      plain: (edge: string) => `両端の素子を、${edge} の強さに下げています`,
      why: 'サイドローブは、回った矢印が、元の所に戻りきらずに余った分です。その山の向きでは、両端に近い矢印が、余りと同じ側を向いています。そこを短くすると、余りが小さくなります。',
      weaker: (loss: string) => `矢印の長さの合計が減るので、ビームは ${loss} 弱くなりました。`,
      tiny: '矢印の長さの合計が減るので、ビームは、わずかに弱くなりました。',
      wider: (before: string, now: string) => `両端の働きが減り、アレイが短くなったのに近いので、幅は ${before} から ${now} に広がりました。`,
      unsure: '両端の働きが減り、アレイが短くなったのに近いので、ビームは広がり、端が ±90° の外に出ました。幅は決まりません。',
      others: (place: string, main: string) => `${place}のビームも、${main}のビームと同じ強さで残ります。波がそろう向きは、強さを変えても、変わらないからです。`,
      pair: {
        title: '2 個では、強さを下げても、形は変わりません',
        /** `loss` は、書くと 0.0 dB になるなら `null` */
        body: (edge: string, loss: string | null) => `どちらも端の素子なので、2 つとも ${edge} の強さになります。矢印は 2 本とも同じだけ短くなるので、放射パターンは、同じ形のまま、${loss === null ? 'わずかに' : `${loss} `}弱くなります。`,
      },
      part: {
        title: (edge: string, active: number, elements: number) => `端の強さ ${edge} で、${elements} 個のうち ${active} 個を出しています`,
        same: '素子ごとの強さは、全部を出すときと同じです。',
        body: (place: string, active: number, times: string, level: string, elements: number) => `${place}では、${active} 個の波がそろい、振れ幅は、100% の素子 1 個の ${times} 倍です。強さは、どの素子も 100% で、${elements} 個の全部がそろったときとくらべて ${level} です。`,
      },
      none: { title: (edge: string) => `端の強さを ${edge} にしても、波がそろう向きはありません`, body: '波がそろうかは、波のずれだけで決まります。強さを変えても、そろう向きはできません。' },
      /** ほかの場面に足す文 */
      single: (edge: string) => `この素子は端にあるので、強さは ${edge} です。くらべているのは、どの素子も 100% のときです。`,
      switching: (edge: string) => `端の強さは、切り替えの前も後も ${edge} です。`,
      drifted: (edge: string, loss: string) => `端の強さが ${edge} なので、どの素子も 100% のときより、ビームは ${loss} 弱くなっています。`,
      driftedPlain: (edge: string) => `端の強さは ${edge} です。`,
    },
    /** 近くの 1 点に集めているとき（UI-25） */
    focused: {
      title: (distance: string) => `${distance} 波長先の 1 点で、波の山がそろっています`,
      why: 'そこまでの道のりは、素子によって違います。遠い素子ほど、その分だけ先に波を出しているので、山が同時に着きます。',
      effect: (now: string, before: string) => `強さは ${now} です。集めないと、遠い素子の波が遅れて着き、${before} です。`,
      cost: (now: string, before: string) => `その先では、波はまた広がります。ずっと遠くでは ${before} で、集めないとき（${now}）より弱くなります。`,
      size: (across: string, near: string, far: string | null, isBeyond: boolean) => `集まる所は、横に ${across} 波長、奥は ${far === null ? `${near} 波長先から、ずっと先まで` : isBeyond ? `${near} 波長先から、${far} 波長以上先まで` : `${near}〜${far} 波長先まで`}です。近くに集めるほど、横に細くなります。`,
      tiny: {
        title: (distance: string) => `${distance} 波長先に集めても、ほとんど変わりません`,
        body: (now: string, before: string, most: string) => `その点の強さは ${now} で、集めないときも ${before} です。集めるために先に出す分は、いちばん多い素子でも ${most} だけです。集めなくても、波は、その点でほとんどそろっています。`,
      },
      part: {
        title: (distance: string, active: number, elements: number) => `${distance} 波長先に集めて、${elements} 個のうち ${active} 個を出しています`,
        same: '素子ごとのずらし方は、全部を出すときと同じです。',
        body: (active: number, now: string, before: string) => `集める点では、${active} 個の波がそろい、強さは ${now} です。集めないときは ${before} です。`,
      },
      others: (spacing: string, place: string, level: string) => `間隔が ${spacing} 波長あるので、${place}にも、${level} の強い波が出ています。隣どうしのずれが、ちょうど 1 周期か、その整数倍に近くなり、山がまた近くそろうからです。`,
      single: (distance: string) => `${distance} 波長先に集めるようにずらしていますが、1 個だけでは、集められません。`,
    },
    /** どの場面にも足すことがある文（PHY-05、DEF-02） */
    loose: 'ただし、波の図の範囲は近すぎて、まだビームにまとまっていません。',
    wrapped: { same: (one: string, other: string) => `波を ${one}のと、${other}のは、同じことです。`, later: (phase: string) => `${phase} ずつ遅らせる`, earlier: (phase: string) => `${phase} ずつ早める`, none: 'ずらさない' },
    /** 2 段落め。見る向きの、矢印の足し算 */
    toward: {
      lacks: { beam: 'ビームはありません。', original: 'もとのビームはありません。', zero: '強さが 0 になる向きはありません。', side: 'サイドローブはありません。' } satisfies Record<Follow | BeamLack, string>,
      seeing: (place: string) => `いま見ているのは、${place}です。`,
      here: 'ここでは、',
      at: (place: string) => `${place}では、`,
      alone: '矢印は 1 本なので、見る向きを変えても、強さは変わりません。',
      level: '道のりの差も、ずらした分も無いので、矢印がまっすぐ並びます。',
      cancels: (path: string, shift: string) => `道のりの分（${path}）と、ずらした分（${shift}）が打ち消し合い、矢印がまっすぐ並びます。`,
      turns: (path: string, shift: string, total: string) => `道のりの分（${path}）と、ずらした分（${shift}）を足すと、${total} です。360° 回ると同じ向きになるので、矢印がまっすぐ並びます。`,
      almost: (gap: string) => `隣の矢印との差が ${gap} だけなので、ほぼまっすぐ並びます。`,
      loop: (gap: string) => `矢印が ${gap} ずつ回って、`,
      focused: {
        spot: '道のりの分と、ずらした分が、どの素子でも打ち消し合い、矢印がまっすぐ並びます。',
        before: (share: string) => `集めないと、ここでは矢印が曲がり、足した長さは、まっすぐ並んだときの ${share}です。`,
        /** 離れた向きでも、ほぼまっすぐ並ぶことがある（P107） */
        straight: '隣の矢印との差が、どれも 0° か、360° の整数倍に近いので、ほぼまっすぐ並びます。',
        gone: '波が打ち消し合って、消えます。',
        pair: (gap: string, share: string) => `2 つの矢印の差が ${gap} なので、足した長さは、まっすぐ並んだときの ${share}です。`,
        varies: (share: string) => `隣の矢印との差が、素子ごとに違います。足した長さは、まっすぐ並んだときの ${share}です。`,
      },
      zigzag: '矢印が、右と左に交互に進んで、',
      /** 本当に 0 になる向きと、わずかに残る向き */
      closes: '元の所に戻ります。波が打ち消し合って、消えます。',
      almostCloses: 'ほぼ元の所に戻ります。波がほとんど打ち消し合って、ごくわずかしか残りません。',
      bend: (gap: string, share: string) => `矢印が ${gap} ずつ曲がるので、足した長さは、まっすぐ並んだときの ${share}です。`,
      percent: (count: number) => `${count}% `,
      tiny: '1% 未満',
      /** どの素子も 100% のときとのくらべ（UI-22） */
      against: (before: string, now: string) => `強さは ${now} です。どの素子も 100% のときは、${before} でした。`,
      /** いまは消える向き。消えることは、矢印の文に書いてある */
      goneFrom: (before: string) => `どの素子も 100% のときの強さは、${before} でした。`,
      same: (now: string) => `強さは ${now} で、どの素子も 100% のときと、ほぼ同じです。`,
      why: { skirt: '強くなったのは、ここがビームのすその中で、ビームが太くなったからです。', other: '強くなったのは、矢印の長さが変わって、打ち消し合う分が減ったからです。' },
    },
  },
  figures: {
    choose: '大きく見る図',
    titles: { wave: '波の図', pattern: '放射パターン', arrows: '矢印の足し算' } satisfies Record<FigureKey, string>,
  },
  /** 見る向きの決め方（4.9） */
  looks: {
    title: '見る向き',
    names: { beam: 'ビーム', zero: '消える向き', side: 'サイドローブ' } satisfies Record<Follow, string>,
    /** 選べないわけ */
    why: { zero: 'いまの設定では、強さが 0 になる向きがありません。', side: 'いまの設定では、サイドローブがありません。' } satisfies Record<Exclude<Follow, 'beam'>, string>,
    /** 無いもの。見る向きの横に書く */
    lacks: { beam: 'ビームは無し', original: 'もとのビームは無し', zero: '消える向きは無し', side: 'サイドローブは無し' } satisfies Record<Follow | BeamLack, string>,
    /** 見ている向きと、その強さ */
    line: (angle: string, level: string, lacks: readonly string[]) => `見る向き ${angle}${lacks.length === 0 ? '' : `（${lacks.join('、')}）`}: ${level}`,
  },
  wave: {
    /** 図の読み上げの名前。ビームが無ければ、下の lacks */
    name: (beam: string) => `波の図。ビームの向き ${beam}`,
    lacks: { beam: '波の図。ビームは無し', original: '波の図。もとのビームは無し' } satisfies Record<BeamLack, string>,
    show: '見せ方',
    shows: { wave: '波', mean: '平均の強さ' } satisfies Record<Show, string>,
    crest: '山',
    trough: '谷',
    top: '山の頂上',
    dials: '下の針は、素子ごとの波のずれ。真上が山です。',
    /** 端を弱めている間は、上の代わりに出す */
    hands: '下の針は、向きが波のずれ、長さが素子の強さ。真上が山です。',
    mean: '振れ幅（強さの平方根）が大きいほど、明るい色です。切り替えの間は、いま届いている波が続くとしたときの平均です。',
    /** 単純にした点（GEN-04、UI-07、PHY-06） */
    notes: {
      wave: '遠くで弱まる分は、戻しています。素子のすぐ近くは、いちばん濃い色で止めます。裏側にも同じ波が出ますが、描いていません。',
      mean: '遠くで弱まる分は、戻しています。素子のすぐ近くは、いちばん明るい色で止めます。裏側にも同じ波が出ますが、描いていません。',
    } satisfies Record<Show, string>,
    front: '新しい波の先',
    /** 周波数がもとと違うときの、長さの目盛り（UI-18） */
    scale: 'もとの 5 波長',
    /** 集めている間（UI-24） */
    spot: '集める点',
    beyond: '集める点は、この先',
  },
  pattern: {
    name: (look: string) => `放射パターン。${look}`,
    /** 単純にした点（PHY-05・06） */
    note: '十分に遠い所での強さ（dB）。波の図の範囲は近いので、同じにはなりません。裏側にも同じ形で出ますが、描いていません。押した向きが「見る向き」になります。',
    before: '破線は、切り替えの前です。',
    original: '破線は、もとの周波数のときです。',
    even: '破線は、どの素子も 100% のときです。',
    /** 集めている間（UI-24） */
    around: (distance: string) => `${distance} 波長先での強さ`,
    far: '破線は、集めないときの、同じ距離での強さです。',
    aroundNote: 'その向きの、円の上の点での強さ（dB）。素子ごとの弱まり方の違いは、入れていません。裏側にも同じ形で出ますが、描いていません。押した向きが「見る向き」になります。',
    both: '破線は、もとの周波数で、どの素子も 100% のときです。',
  },
  arrows: {
    name: (look: string) => `矢印の足し算。${look}`,
    each: '素子 1 つの波',
    sum: '足した波',
    note: '時刻で回る分は止めて、素子 0 を右向きに固定しています。',
    /** 隣との差。道のりとずらした分が打ち消し合うと、そろう（GEN-01） */
    gap: (path: string, shift: string, total: string) => `隣との差: 道のり ${path} ＋ ずらした分 ${shift} ＝ ${total}`,
    same: (total: string, same: string) => `${total} は、${same} と同じ向き`,
    alone: '出している素子は 1 個なので、足す相手がありません',
    varies: '隣との差は、素子ごとに違います（「素子ごと」の欄）',
  },
  values: {
    title: '詳しい値',
    tabs: { values: '値', each: '素子ごと', change: '切り替え', freq: '周波数', edge: '強さ', focus: '集める' } satisfies Record<Tab, string>,
    /** 切り替えの間の断り */
    after: '切り替えた後の値です。',
    unwrapped: '折り返す前の位相差',
    aligned: 'そろう向き',
    side: 'いちばん強いサイドローブ',
    spill: '端に出かかっている強さ',
    gathers: '波の図の中で、ビームにまとまるか',
    gathering: { yes: 'まとまる', no: 'まとまらない', focused: '集める点でまとまる' },
    width: 'アレイの幅',
    target: '目標の角度',
    byPhase: '位相差で操作中',
    /** 素子ごとの表の、上に書く文 */
    eachOf: (look: string) => `${look} の向きで、素子 0 とくらべた角度です。`,
    columns: ['素子', '道のりの分', 'ずらした分', '矢印の向き'],
  },
  /** 向きの切り替え（UI-10、PHY-07・08） */
  switching: {
    target: '切り替える先の角度',
    start: '切り替えて動かす',
    all: '全部出す',
    /** 始める前の説明 */
    before: '波の図で、変化が波の速さで広がる様子を見られます。ふだんは、設定を変えると、図の全体がすぐに変わります。実物では、位相を変える部品にも、少し時間がかかります。',
    /** 始められないわけ */
    why: {
      switching: 'いまは、切り替えの途中です。終わると、次の切り替えを始められます。',
      frequency: '周波数がもとと違うので、始められません。まず、「0% に戻す」を押してください。',
      focus: '近くに集めているので、始められません。まず、「遠くに戻す」を押してください。',
      'not-all-active': '素子を一部だけ出しているので、始められません。まず、「全部出す」を押してください。',
      'same-phase': 'いまと同じ位相差になるので、切り替えても何も変わりません。ほかの角度を選んでください。',
    } satisfies Record<SwitchRefusal, string>,
    during: '止めると、新しい波の先が点線で出ます。その外は、まだ前の波だけです。白い線の無い帯では、前の波と新しい波が混ざっています。素子ごとに場所が違い、波の着く時がずれるためです。途中で設定を変えると、切り替えは終わります。',
  },
  /** 周波数（UI-16） */
  frequency: {
    slider: '周波数',
    restore: '0% に戻す',
    same: 'もとの周波数です。',
    ratio: (ratio: string, wavelength: string) => `もとの ${ratio} 倍です。波長は ${wavelength} 倍になります。`,
    from: 'もとの向き',
    to: 'いまの向き',
    moved: '動いた角度',
    /** 動いた角度が、0 ではないが、とても小さいとき */
    tiny: '0.1° より小さい',
    left: 'もとの向きの、いまの強さ',
    /** 集めている間（UI-23） */
    focused: '近くに集めているので、変えられません。まず、「遠くに戻す」を押してください。',
    note: '位相差と素子の強さは、周波数で変わらないものとしています。実物では、少し変わります。',
  },
  /** 強さ（UI-20） */
  strength: {
    slider: '端の強さ',
    restore: '100% に戻す',
    even: 'どの素子も、同じ強さです。',
    shape: (edge: string) => `両端を ${edge} にし、真ん中へ向かって、なだらかに強くしています。`,
    pair: '素子が 2 個なので、どちらも端です。',
    bars: '素子ごとの強さ',
    bar: (n: number, strength: string) => `素子 ${n}: ${strength}`,
    columns: ['どの素子も 100%', 'いま'],
    beam: 'ビームの強さ',
    width: 'ビームの幅',
    side: 'サイドローブ',
    gap: 'ビームとの差',
  },
  /** 集める（UI-23） */
  focus: {
    slider: '集める距離',
    restore: '遠くに戻す',
    far: 'いまは、遠くに向けています。集めるために先に出す分は、ありません。',
    near: '棒は、集めるために、素子ごとに先に出す分（度）です。',
    outside: '集める点は、波の図の外です。',
    bars: '集めるために先に出す分',
    bar: (n: number, lead: string) => `素子 ${n}: ${lead}`,
    columns: ['集めない', 'いま'],
    spot: '集める点の強さ',
    away: 'ずっと遠くでの強さ',
    across: '横の幅',
    depth: '奥行き',
    range: (near: string, far: string | null, isBeyond: boolean) => (far === null ? `${near} 波長〜ずっと` : `${near}〜${far} 波長${isBeyond ? '以上' : ''}`),
    why: {
      frequency: '周波数がもとと違うので、集められません。まず、「0% に戻す」を押してください。',
      phase: '位相差で向きを決めているので、集められません。まず、「目標の角度で決める」を押してください。',
      both: '周波数がもとと違い、位相差で向きを決めているので、集められません。まず、「0% に戻す」と「目標の角度で決める」を押してください。',
    },
    byAngle: '目標の角度で決める',
  },
  /** 眺める（UI-11） */
  gaze: {
    title: '眺める',
    open: '⛶ 眺める',
    note: '窓いっぱいの波の図で、ビームの向きが順に変わり続けます。',
    back: '戻る（Esc）',
    beam: (angle: string) => `ビームの向き ${angle}`,
  },
  meters: {
    title: '計測',
    beam: 'ビームの向き',
    phase: '位相差',
    width: 'ビームの幅',
    side: 'サイドローブ',
    grating: '別の向きのビーム',
    gratings: { none: '無し', spilling: '端に出かかっている', appears: 'ある' } satisfies Record<Grating, string>,
    /** 出かかっているのが、別のビームではなく、ビームそのもののとき */
    edge: '端のビーム',
    edging: '出かかっている',
    look: '見る向きの強さ',
  },
};

export type Text = typeof ja;
