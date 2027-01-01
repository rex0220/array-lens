// 見る向きと、解説の場面を決める所（docs/architecture.md 1 章・4.2）。文字は含まない。
export { type Drift, driftOf } from './drift';
export { beamAngleOf, type BeamLack, type Follow, FOLLOWS, lackOf, type Look, LOOK_RANGE, type Seen, seenOf, targetOf } from './look';
export { explain, type Scene, type Story, type Toward } from './story';
export { type Gap, gapOf, isAlmostZero, type Shape, shapeOf, unwrappedPhaseOf } from './sum';
