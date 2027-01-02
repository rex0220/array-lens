// エンジンの公開 API（docs/architecture.md 3.9）。
//
// 純粋な TypeScript だけを置く。React・DOM・ブラウザーの API・外部の部品・現在時刻・乱数を使わない（要件 ENG-01）。
export { decibelsOf, wrapDegrees } from './angle';
export { type Depth, depthOf } from './around';
export { createFieldGrid, type FieldGrid } from './grid';
export {
  type Arrow,
  type ArrowSum,
  arrowsAt,
  type Emission,
  type Emissions,
  emissionsOf,
  type Grating,
  nullsOf,
  patternOf,
  type Peak,
  type Reading,
  readingOf,
  sidesOf,
  valleyOf,
} from './pattern';
export {
  changeActive,
  changeSetting,
  currentOf,
  type Move,
  openSession,
  play,
  reset,
  seek,
  type Session,
  startSwitch,
  step,
  stepBack,
  type StepUnit,
  type SwitchRefusal,
} from './session';
export {
  atEven,
  atFar,
  atOriginal,
  type Diagnostic,
  type DiagnosticKind,
  endOfSwitch,
  isSamePhase,
  parseState,
  phaseOf,
  type Range,
  RANGES,
  ratioOf,
  type Setting,
  STANDARD,
  type State,
  type StateResult,
  type Steer,
  strengthsOf,
  type Switching,
  topOf,
} from './setting';
export { leadsOf, shiftsOf, type Spot, spotAt } from './shift';
export { TICKS_PER_PERIOD, VIEW } from './units';
export { fieldAt, type FieldPoint, waveWeights } from './wave';
