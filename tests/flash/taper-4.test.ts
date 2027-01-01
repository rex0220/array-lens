import { it } from 'vitest';
import { CHANGES, expectCalm, statesOf } from './switch';

it('点滅は 3 回まで（UI-05、付録 G.7）: 8 個・間隔 0.5・0° → 30°（switch-1）・端の強さ 20%', () => expectCalm(statesOf({ ...CHANGES.experiment, edge: 20 })));
