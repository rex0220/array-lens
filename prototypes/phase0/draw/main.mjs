import { JOBS, SIZES, maker, measure } from './bench.mjs';
const canvas = document.getElementById('c'), g = canvas.getContext('2d'), small = document.createElement('canvas');
canvas.width = 1080 * devicePixelRatio; canvas.height = 800 * devicePixelRatio;
const show = (m) => { if (small.width !== m.W || small.height !== m.H) { small.width = m.W; small.height = m.H; } small.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(m.out.buffer), m.W, m.H), 0, 0); g.imageSmoothingQuality = 'high'; g.drawImage(small, 0, 0, canvas.width, canvas.height); };
const frames = (m, job) => new Promise((done) => { const at = []; let i = 0; const tick = (t) => { at.push(t); if (at.length > 121) { const gaps = at.slice(1).map((v, k) => v - at[k]).slice(1).sort((a, b) => a - b); done({ medianGap: +gaps[60].toFixed(1), over20ms: gaps.filter((v) => v > 20).length }); return; } job(m, i++); show(m); requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
await new Promise((r) => setTimeout(r, 500));
const result = { agent: navigator.userAgent, dpr: devicePixelRatio, visible: document.visibilityState, rows: measure(show), frames: [] };
for (const [W, H] of SIZES) { const m = maker(W, H); m.build(.5); for (const [name, job] of Object.entries(JOBS)) result.frames.push({ size: `${W}x${H}`, job: name, ...await frames(m, job) }); }
document.getElementById('o').textContent = JSON.stringify(result, null, 1); document.getElementById('s').textContent = '終わりました。閉じてかまいません。';
await fetch('/result', { method: 'POST', body: JSON.stringify(result) }).catch(() => {});
