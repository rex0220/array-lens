import { it } from 'vitest';
import { CHANGES, expectCalm, statesOf } from './switch';

it('点滅は 3 回まで（UI-05）: 8 個・間隔 0.5・0° → 30°（switch-1）', () => expectCalm(statesOf(CHANGES.experiment)));
