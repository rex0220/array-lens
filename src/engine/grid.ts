// 波の図の全部の点を、速く計算する（設計書 3.7、ENG-03）。1 点ずつの `fieldAt` との差は、波がすべてそろった振れ幅の 10⁻⁴ 倍まで。
import { RANGES, ratioOf, type State, strengthsOf } from './setting';
import { distanceTo, positionOf, shiftsOf } from './shift';
import { ticksOver, VIEW } from './units';
import { amplitudeAt } from './wave';

/**
 * 図の範囲の、格子の点の波。書き換わる作業場で、`State` には入れない（設計書 AD-12）。
 * cos と sin は、奥の行から、左から右への順。次の `update` まで有効。時刻の値は `waveWeights` を掛けて足す。
 */
export interface FieldGrid {
  readonly columns: number;
  readonly rows: number;
  readonly cos: Float32Array;
  readonly sin: Float32Array;
  /**
   * 初めと終わりの素子の波が着く目盛り。切り替えの経過が first 以下なら前の波だけ、last を越えたら新しい波だけで、間では混ざっている。
   * 切り替えの間の状態で `update` したときだけ、その設定に合う。いつも求めると、間隔のドラッグが遅くなる（設計書 4.3）
   */
  readonly first: Uint16Array;
  readonly last: Uint16Array;
  /** state の波にする。変わった所だけを計算し直す */
  update(state: State): void;
}

/** 距離の表。もとの周波数の 1 波長を分ける数。素子のすぐ近くは振れ幅の曲がりが大きいので、細かくする（設計書 AD-10） */
const PER_WAVE = 1024;

/** いちばん遠い点までの距離 */
const FARTHEST = distanceTo(VIEW.width / 2 + ((RANGES.elements.max - 1) * RANGES.spacing.max) / 2, VIEW.depth);

/** 表に入れる数。cos と sin を交互に並べる。間を補うので、いちばん遠い点の 1 つ先まで持つ */
const TABLE_SIZE = 2 * (Math.ceil(FARTHEST * PER_WAVE) + 2);

/** 素子 1 つの波の、距離ごとの cos と sin を書き込む。周波数は、もとの ratio 倍 */
function fillTable(table: Float32Array, ratio: number): void {
  for (let step = 0; 2 * step < table.length; step += 1) {
    const distance = step / PER_WAVE;
    const angle = 2 * Math.PI * ratio * distance;
    const amplitude = amplitudeAt(distance);
    table[2 * step] = amplitude * Math.cos(angle);
    table[2 * step + 1] = amplitude * Math.sin(angle);
  }
}

/** 素子 1 つの、位相をずらす前の波 */
interface ElementWave {
  readonly cos: Float32Array;
  readonly sin: Float32Array;
  /** 波が届くまでの目盛り。`hasArrived` と同じ `ticksOver` で求める（設計書 AD-07） */
  readonly delay: Uint16Array;
}

/** 位相を shift 度だけずらし、素子の強さを掛ける重み */
function turnOf(shift: number, strength: number): readonly [cos: number, sin: number] {
  const angle = (shift * Math.PI) / 180;
  return [strength * Math.cos(angle), strength * Math.sin(angle)];
}

export function createFieldGrid(columns: number, rows: number): FieldGrid {
  if (![columns, rows].every((count) => Number.isSafeInteger(count) && count > 0)) throw new RangeError(`格子の数は 1 以上の整数: ${columns} × ${rows}`);
  const size = columns * rows;
  const cos = new Float32Array(size);
  const sin = new Float32Array(size);
  const first = new Uint16Array(size);
  const last = new Uint16Array(size);
  const waves: ElementWave[] = [];
  const table = new Float32Array(TABLE_SIZE);
  let tableRatio = 0; // まだ書いていない
  let waveKey = '';
  let arrivalKey = '';
  let sumKey = '';

  function fillWave(wave: ElementWave, position: number): void {
    let index = 0;
    for (let row = 0; row < rows; row += 1) {
      const y = ((rows - row - 0.5) * VIEW.depth) / rows;
      for (let column = 0; column < columns; column += 1) {
        const distance = distanceTo(((column + 0.5) * VIEW.width) / columns - VIEW.width / 2 - position, y);
        const place = distance * PER_WAVE;
        const step = Math.floor(place);
        const rest = place - step;
        const cosHere = table[2 * step] as number;
        const sinHere = table[2 * step + 1] as number;
        wave.cos[index] = cosHere + rest * ((table[2 * step + 2] as number) - cosHere);
        wave.sin[index] = sinHere + rest * ((table[2 * step + 3] as number) - sinHere);
        wave.delay[index] = ticksOver(distance);
        index += 1;
      }
    }
  }

  function findArrivals(elements: number): void {
    const [head, ...others] = waves.slice(0, elements).map(({ delay }) => delay) as [Uint16Array, ...Uint16Array[]];
    first.set(head);
    last.set(head);
    for (const delay of others) {
      for (let index = 0; index < size; index += 1) {
        const ticks = delay[index] as number;
        if (ticks < (first[index] as number)) first[index] = ticks;
        if (ticks > (last[index] as number)) last[index] = ticks;
      }
    }
  }

  /** 落ち着いた波を足す */
  function addSteady(wave: ElementWave, strength: number, shift: number): void {
    const [turnCos, turnSin] = turnOf(shift, strength);
    for (let index = 0; index < size; index += 1) {
      const a = wave.cos[index] as number;
      const b = wave.sin[index] as number;
      cos[index] = (cos[index] as number) + a * turnCos - b * turnSin;
      sin[index] = (sin[index] as number) + b * turnCos + a * turnSin;
    }
  }

  /** 切り替えの途中の波を足す。届いた所だけが、新しいずらし方になる（PHY-08） */
  function addSwitching(wave: ElementWave, strength: number, before: number, now: number, elapsed: number): void {
    const [oldCos, oldSin] = turnOf(before, strength);
    const [newCos, newSin] = turnOf(now, strength);
    for (let index = 0; index < size; index += 1) {
      const isNew = (wave.delay[index] as number) < elapsed;
      const a = wave.cos[index] as number;
      const b = wave.sin[index] as number;
      const turnCos = isNew ? newCos : oldCos;
      const turnSin = isNew ? newSin : oldSin;
      cos[index] = (cos[index] as number) + a * turnCos - b * turnSin;
      sin[index] = (sin[index] as number) + b * turnCos + a * turnSin;
    }
  }

  return {
    columns,
    rows,
    cos,
    sin,
    first,
    last,
    update({ setting, active, switching }) {
      const { elements, spacing } = setting;
      const ratio = ratioOf(setting);
      const nextWaveKey = `${elements} ${spacing} ${ratio}`;
      if (nextWaveKey !== waveKey) {
        if (ratio !== tableRatio) fillTable(table, ratio);
        tableRatio = ratio;
        while (waves.length < elements) waves.push({ cos: new Float32Array(size), sin: new Float32Array(size), delay: new Uint16Array(size) });
        waves.slice(0, elements).forEach((wave, n) => fillWave(wave, positionOf(n, setting)));
        waveKey = nextWaveKey;
      }
      if (switching !== null && arrivalKey !== waveKey) {
        findArrivals(elements);
        arrivalKey = waveKey;
      }

      const now = shiftsOf(setting);
      const before = switching === null ? null : shiftsOf(setting, switching.from);
      const nextSumKey = [waveKey, active, setting.edge, now, before, switching?.elapsed].join(' '); // ずらした分を、素子ごとに全部入れるので、集める距離と角度の違いも分かる
      if (nextSumKey === sumKey) return; // 時刻だけが変わった
      cos.fill(0);
      sin.fill(0);
      const strengths = strengthsOf(setting);
      waves.slice(0, active).forEach((wave, n) => {
        const strength = strengths[n] as number;
        if (switching === null || before === null) addSteady(wave, strength, now[n] as number);
        else addSwitching(wave, strength, before[n] as number, now[n] as number, switching.elapsed);
      });
      sumKey = nextSumKey;
    },
  };
}
