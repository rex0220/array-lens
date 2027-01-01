// 点滅を数える道具（UI-05、設計書 AD-19・4.16）。製品のコードは使わない。

/** 色の成分（0〜255）を、光の強さに直す（WCAG の相対輝度の定義） */
const LINEAR = Float64Array.from({ length: 256 }, (_, value) => (value / 255 <= 0.04045 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4));
export const luminanceOf = ([red = 0, green = 0, blue = 0]: readonly number[]): number => 0.2126 * LINEAR[Math.round(red)]! + 0.7152 * LINEAR[Math.round(green)]! + 0.0722 * LINEAR[Math.round(blue)]!;

/** 1 秒の中で数えられる、上がり下がりの数の上限 */
const KEPT = 8;

/**
 * 画素ごとに、どの 1 秒をとってもいちばん多い、光る回数を数える。
 * second は、1 秒の目盛り。いちばん速い動き（もとの周波数なら、1 秒に 1 周期）で数える。
 * 1 回は、相対輝度が 0.1 以上、上がって下がるか、下がって上がる 1 組で、暗いほうが 0.8 より暗いとき（WCAG 2.3.1）。0.5 回は、上がるだけか、下がるだけ。
 */
export function createFlashCounter(size: number, second = 64) {
  const [low, high] = [new Float32Array(size).fill(9), new Float32Array(size).fill(-9)];
  /** いまの向き。1 は明るくなっている、−1 は暗くなっている、0 はまだ分からない */
  const way = new Int8Array(size);
  const times = new Int32Array(size * KEPT).fill(-second);
  const next = new Uint8Array(size);
  const most = new Uint8Array(size);
  /** 前の絵。色が同じなら、数えるものは変わらないので飛ばす */
  const before = new Uint32Array(size);
  let tick = 0;

  return {
    /** 1 目盛り進んだ絵を見せる。画素は、赤・緑・青・不透明度（255）の順 */
    see(pixels: Uint8ClampedArray<ArrayBuffer>): void {
      const colors = new Uint32Array(pixels.buffer);
      for (let index = 0; index < size; index += 1) {
        const color = colors[index] as number;
        if (color === before[index]) continue;
        before[index] = color;
        const light = 0.2126 * (LINEAR[color & 255] as number) + 0.7152 * (LINEAR[(color >> 8) & 255] as number) + 0.0722 * (LINEAR[(color >> 16) & 255] as number);
        const now = way[index] as number;
        let turned = 0;
        if (now >= 0) {
          if (light > (high[index] as number)) high[index] = light;
          if ((high[index] as number) - light >= 0.1 && light < 0.8) turned = -1;
        }
        if (turned === 0 && now <= 0) {
          if (light < (low[index] as number)) low[index] = light;
          if (light - (low[index] as number) >= 0.1 && (low[index] as number) < 0.8) turned = 1;
        }
        if (turned === 0) continue;
        way[index] = turned;
        if (turned < 0) low[index] = light;
        else high[index] = light;
        times[index * KEPT + next[index]!] = tick;
        next[index] = (next[index]! + 1) % KEPT;
        let count = 0;
        for (let kept = 0; kept < KEPT; kept += 1) if (tick - times[index * KEPT + kept]! < second) count += 1;
        if (count > most[index]!) most[index] = count;
      }
      tick += 1;
    },
    /** いちばん多い画素の回数と、4 回以上光った画素の数 */
    result: () => ({ most: most.reduce((a, b) => Math.max(a, b), 0) / 2, over: most.reduce((sum, count) => sum + Number(count >= 8), 0) }),
  };
}
