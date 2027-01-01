import { it } from 'vitest';
import { CHANGES, expectCalm, statesOf } from './switch';

it('点滅は 3 回まで（UI-05、付録 G.7）: 6 個・間隔 0.72・位相差 −22° → −45°・端の強さ 40%', () => expectCalm(statesOf({ ...CHANGES.sparse, edge: 40 })));
