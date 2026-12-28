import { it } from 'vitest';
import { expectCalm, gazedStates } from './switch';

it('点滅は 3 回まで（UI-05・11）: 「眺める」の 6 つめ、−45° → 15°', () => expectCalm(gazedStates(5)));
