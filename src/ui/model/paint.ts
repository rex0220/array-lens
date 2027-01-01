// 波の図の色付け（UI-05・UI-07、docs/architecture.md 4.6、AD-17・19）。格子の値を、画素の色にする。React と DOM は使わない。
import { createFieldGrid, ratioOf, type State, VIEW, waveWeights } from '../../engine';
import type { Show } from '../../share/view';

export interface Painter {
  readonly columns: number;
  readonly rows: number;
  /** 画素の並び（赤・緑・青・不透明度）。奥の行から、左から右への順。`paint` のたびに書き換わる */
  readonly pixels: Uint8ClampedArray<ArrayBuffer>;
  paint(state: State, show: Show): void;
}

/** 色の表の段の数 */
const LEVELS = 1024;

type Stop = readonly [place: number, color: string];

/** 色の並びを、間を補った表にする。1 つの数に、下の桁から赤・緑・青・不透明度の順で入れる（画素の配列と同じ並びになる） */
function paletteOf(stops: readonly Stop[]): Uint32Array {
  const parts = stops.map(([place, color]) => ({ place, color: [1, 3, 5].map((start) => Number.parseInt(color.slice(start, start + 2), 16)) }));
  return Uint32Array.from({ length: LEVELS }, (_, level) => {
    const place = level / (LEVELS - 1);
    const next = Math.max(1, parts.findIndex((part) => part.place >= place));
    const [low, high] = [parts[next - 1]!, parts[next]!];
    const share = (place - low.place) / (high.place - low.place);
    const [red, green, blue] = low.color.map((value, index) => Math.round(value + (high.color[index]! - value) * share)) as [number, number, number];
    return pack(red, green, blue);
  });
}
const pack = (red: number, green: number, blue: number): number => ((255 << 24) | (blue << 16) | (green << 8) | red) >>> 0;

/**
 * 「波」は、谷 → 0 → 山の順に明るくなる。0 より明るければ山、暗ければ谷なので、色が分からなくても区別できる（UI-05）。
 * 谷と 0 の明るさの差は 0.1 より小さい。1 周期に光るのは、山の 1 回だけになる（AD-19）。
 */
const PALETTES: Readonly<Record<Show, Uint32Array>> = {
  wave: paletteOf([[0, '#001a5c'], [0.5, '#3c4152'], [0.75, '#a8641c'], [1, '#ffc27a']]),
  mean: paletteOf([[0, '#1b1c26'], [0.5, '#5b4a96'], [1, '#d9c8ff']]),
};
/** 山の頂上の線の色 */
const TOP = [255, 250, 240] as const;

/** 弱まる分を戻すとき、距離に足す値。エンジンが、素子の真上で振れ幅を止める値（AD-14）と同じ */
const SOFTENING = 0.05;

export function createPainter(columns: number, rows: number): Painter {
  const size = columns * rows;
  const grid = createFieldGrid(columns, rows);
  const colors = new Uint32Array(size);
  /** 中心からの距離で弱まる分を戻す倍率 */
  const gains = Float32Array.from({ length: size }, (_, index) => {
    const x = (((index % columns) + 0.5) / columns - 0.5) * VIEW.width;
    const y = (1 - (Math.floor(index / columns) + 0.5) / rows) * VIEW.depth;
    return Math.sqrt(Math.hypot(x, y) + SOFTENING);
  });
  /** 山の線の太さの半分。0.8 画素を、もとの周波数での位相に直したもの */
  const thickness = (2 * Math.PI * VIEW.width * 0.8) / columns;

  function paintMean(elements: number): void {
    const { cos, sin } = grid;
    const palette = PALETTES.mean;
    for (let index = 0; index < size; index += 1) {
      const amplitude = (Math.sqrt((cos[index] as number) ** 2 + (sin[index] as number) ** 2) * (gains[index] as number)) / elements;
      colors[index] = palette[amplitude >= 1 ? LEVELS - 1 : Math.floor(amplitude * (LEVELS - 1))] as number;
    }
  }

  function paintWave({ setting, tick, switching }: State): void {
    const { elements } = setting;
    const half = thickness * ratioOf(setting); // 波長が変わっても、画面では同じ太さにする（UI-18）
    const { cos, sin, first, last } = grid;
    const palette = PALETTES.wave;
    const weights = waveWeights(tick);
    const elapsed = switching?.elapsed ?? 0; // 落ち着いているときの 0 は、どこも「前の波だけ」になる
    for (let index = 0; index < size; index += 1) {
      const c = cos[index] as number;
      const s = sin[index] as number;
      const gain = (gains[index] as number) / elements;
      const value = c * weights.cos + s * weights.sin;
      const place = Math.floor(value * gain * (LEVELS / 2 - 1) + LEVELS / 2);
      const color = palette[place < 0 ? 0 : place >= LEVELS ? LEVELS - 1 : place] as number;
      colors[index] = color;
      // 山の頂上の線。4 分の 1 周期ずれた値が 0 に近い所（AD-17）。前の波と新しい波が混ざる所には、引かない（AD-19）
      if (value <= 0 || (elapsed > (first[index] as number) && elapsed <= (last[index] as number))) continue;
      const distance = Math.abs(s * weights.cos - c * weights.sin) / value / half;
      if (distance >= 1.5) continue;
      const share = Math.min(1, 1.5 - distance) * Math.min(1, value * gain * 1.6); // 波の強い所ほど濃い
      const mix = (from: number, to: number): number => Math.floor(from + (to - from) * share);
      colors[index] = pack(mix(color & 255, TOP[0]), mix((color >> 8) & 255, TOP[1]), mix((color >> 16) & 255, TOP[2]));
    }
  }

  return {
    columns,
    rows,
    pixels: new Uint8ClampedArray(colors.buffer),
    paint(state, show) {
      grid.update(state);
      if (show === 'mean') paintMean(state.setting.elements);
      else paintWave(state);
    },
  };
}
