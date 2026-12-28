import { it } from 'vitest';
import { CHANGES, expectCalm, statesOf } from './switch';

it('点滅は 3 回まで（UI-05）: 6 個・間隔 0.72・位相差 −22° → −45°（1A-01）', () => expectCalm(statesOf(CHANGES.sparse)));
