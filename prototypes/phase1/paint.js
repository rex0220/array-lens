// 波の図の色付けの試作（設計書 付録 D）。engine.js の後に読む。
const mixed = (stops) => Uint32Array.from({ length: 1024 }, (_, index) => {
  const at = index / 1023; let k = 0; while (k < stops.length - 2 && at > stops[k + 1][0]) k += 1;
  const [[a, from], [b, to]] = [stops[k], stops[k + 1]]; const t = Math.min(1, Math.max(0, (at - a) / (b - a)));
  const [r, g, bl] = from.map((value, i) => Math.round(value + (to[i] - value) * t)); return ((255 << 24) | (bl << 16) | (g << 8) | r) >>> 0;
});
const hex = (text) => [1, 3, 5].map((i) => parseInt(text.slice(i, i + 2), 16));
const PALETTES = {
  // 谷 → 0 → 山。明るさ（相対輝度）が、値の順に増えるようにする。色が分からなくても、0 より暗ければ谷、明るければ山と分かる（UI-05）。
  // 谷と 0 の明るさの差は 0.1 より小さいので、1 周期に光るのは、山の 1 回だけになる（付録 D.4）
  wave: mixed([[0, hex('#001a5c')], [0.5, hex('#3c4152')], [0.75, hex('#a8641c')], [1, hex('#ffc27a')]]),
  mean: mixed([[0, hex('#1b1c26')], [0.5, hex('#5b4a96')], [1, hex('#d9c8ff')]]),
};
/** look: { show: 'wave' | 'mean', crest: 山の線を引くか, scale: 'amplitude' | 'strength' } */
globalThis.painterOf = function painterOf(columns, rows, line = columns) {
  const grid = engine.createFieldGrid(columns, rows), pixels = new Uint32Array(columns * rows), gain = new Float32Array(columns * rows), { width, depth } = engine.VIEW;
  for (let index = 0; index < gain.length; index += 1) gain[index] = Math.sqrt(Math.hypot((((index % columns) + 0.5) / columns - 0.5) * width, (1 - (Math.floor(index / columns) + 0.5) / rows) * depth) + 0.05);
  const half = (2 * Math.PI * width * 0.8) / line; // 山の線の太さの半分（0.8 画素ぶんの位相）
  // 画素ごとの、初めの素子と終わりの素子の新しい波が着く目盛り。この間は、新旧の波が混ざる
  const first = new Int32Array(columns * rows), last = new Int32Array(columns * rows); let key = '';
  const arrivals = ({ elements, spacing }) => { if (key === `${elements},${spacing}`) return; key = `${elements},${spacing}`; for (let i = 0; i < first.length; i += 1) { const x = (((i % columns) + 0.5) / columns - 0.5) * width, y = (1 - (Math.floor(i / columns) + 0.5) / rows) * depth; const end = ((elements - 1) / 2) * spacing, near = Math.min(elements - 1, Math.max(0, Math.round((x + end) / spacing))) * spacing - end; first[i] = Math.floor(Math.hypot(x - near, y) * 64 + 1e-9); last[i] = Math.floor(Math.hypot(Math.abs(x) + end, y) * 64 + 1e-9); } };
  return { grid, pixels, columns, rows, paint(state, { show = 'wave', crest = false, scale = 'amplitude' } = {}) {
    grid.update(state); const w = engine.waveWeights(state.tick), { cos, sin } = grid, n = state.setting.elements, colors = PALETTES[show], since = state.switching?.elapsed ?? null; if (since !== null) arrivals(state.setting);
    for (let i = 0; i < pixels.length; i += 1) {
      const C = cos[i], S = sin[i], g = gain[i] / n;
      if (show === 'mean') { let v = Math.sqrt(C * C + S * S) * g; if (scale === 'strength') v *= v; pixels[i] = colors[v >= 1 ? 1023 : (v * 1023) | 0]; continue; }
      const v = C * w.cos + S * w.sin, q = S * w.cos - C * w.sin; let at = v * g * 511 + 512; at = at < 0 ? 0 : at > 1023 ? 1023 : at | 0;
      let color = colors[at];
      if (crest && v > 0 && (since === null || since <= first[i] || since > last[i])) { const off = Math.abs(q) / v / half; if (off < 1.5) { const k = Math.min(1, 1.5 - off) * Math.min(1, v * g * 1.6); const r = color & 255, gr = (color >> 8) & 255, b = (color >> 16) & 255; color = ((255 << 24) | ((b + (240 - b) * k) << 16) | ((gr + (250 - gr) * k) << 8) | (r + (255 - r) * k)) >>> 0; } }
      pixels[i] = color;
    }
    return new ImageData(new Uint8ClampedArray(pixels.buffer), columns, rows);
  } };
};
