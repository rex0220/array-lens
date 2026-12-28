// 共有 URL の案（設計書 4.13）で、いちばん長くなる書き方と、5 つの実験の長さを数える。「眺める」の切り替えの間隔も出す
import { readFileSync } from 'node:fs'; import vm from 'node:vm';
const E = vm.runInNewContext(readFileSync(new URL('./engine.js', import.meta.url), 'utf8') + ';engine', {});
const steer = (s, from = '') => (s.by === 'angle' ? `${from}a=${s.angle}` : `${from}p=${s.phase}`);
const urlOf = (id, { setting, active, tick, switching }, more = '') => `#v=1&e=${id}&n=${setting.elements}&d=${setting.spacing}&${steer(setting.steer)}&on=${active}&t=${tick}${switching ? `&${steer(switching.from, 'f')}&k=${switching.elapsed}` : ''}${more}`;
for (const { id, state } of E.EXPERIMENTS) console.log(urlOf(id, state).length, urlOf(id, state));
const long = urlOf('steer-30-1', { setting: { elements: 12, spacing: 1.25, steer: { by: 'phase', phase: -179 } }, active: 12, tick: 63, switching: { from: { by: 'phase', phase: -178 }, elapsed: 1800 } }, '&look=zero&fig=pattern&show=mean&tab=change&unit=sixteenth');
console.log('最長', long.length, long, E.parseState({ setting: { elements: 12, spacing: 1.25, steer: { by: 'phase', phase: -179 } }, active: 12, tick: 63, switching: { from: { by: 'phase', phase: -178 }, elapsed: 1800 } }).ok);
const end = E.endOfSwitch({ elements: 12, spacing: 0.5 }); console.log('眺める: 切り替え', end, '目盛り =', (end / 64).toFixed(1), '周期。次まで', (end / 64 + 5).toFixed(1), '周期');
