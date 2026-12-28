import { it } from 'vitest';
import { CHANGES, expectCalm, statesOf } from './switch';

it('点滅は 3 回まで（UI-05）: 12 個・間隔 0.5・0° → −45°（1A-01）', () => expectCalm(statesOf(CHANGES.steep)));
