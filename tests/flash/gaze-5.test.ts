import { it } from 'vitest';
import { expectCalm, gazedStates } from './switch';

it('点滅は 3 回まで（UI-05・11）: 「眺める」の 5 つめ、0° → −45°', () => expectCalm(gazedStates(4)));
