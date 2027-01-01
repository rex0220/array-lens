/* oxlint-disable */
// write-engine.mjs が作ったもの。手で直さない
var engine = (function(exports) {
	Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
	// src/engine/angle.ts
	/** 度の sin。0°・±30°・±90° は、丸めの誤差の無い値にする（設計書 AD-15） */
	function sinDegrees(degrees) {
		const size = Math.abs(degrees);
		if (size === 0) return 0;
		if (size === 30) return Math.sign(degrees) / 2;
		if (size === 90) return Math.sign(degrees);
		return Math.sin(degrees * Math.PI / 180);
	}
	/** sin から角度（−90〜90°）に戻す。丸めの誤差で ±1 をわずかに越えた値は、±90° にする */
	function degreesOfSine(sine) {
		if (Math.abs(sine) === .5) return sine * 60;
		return Math.asin(Math.max(-1, Math.min(1, sine))) * 180 / Math.PI;
	}
	/** 360° の倍数を引いて、−180° より大きく 180° 以下に直す（DEF-02） */
	function wrapDegrees(degrees) {
		const rest = degrees - 360 * Math.round(degrees / 360);
		return rest <= -180 ? rest + 360 : rest;
	}
	/** dB の底。強さが 0 でも、無限大を出さない（ENG-04、設計書 AD-09） */
	const LOWEST_DECIBELS = -100;
	/** 強さ（0〜1）を dB に直す */
	const decibelsOf = (strength) => Math.max(LOWEST_DECIBELS, 10 * Math.log10(strength));
	// src/engine/frozen.ts
	/** 中の配列とオブジェクトまで凍結して、同じ値を返す（ENG-05）。凍結済みの所は、中まで凍結してあるとみなして飛ばす */
	function frozen(value) {
		if (typeof value === "object" && value !== null && !Object.isFrozen(value)) {
			Object.freeze(value);
			for (const inner of Object.values(value)) frozen(inner);
		}
		return value;
	}
	// src/engine/units.ts
	/** 1 周期の目盛りの数（設計書 AD-02）。いまの周波数の周期で数える（STP-01）。この間に、波は、いまの波長で 1 つ分だけ進む */
	const TICKS_PER_PERIOD = 64;
	/**
	* 波が distance（波長）だけ進むのに要る目盛り。切り捨てた整数にする。向きの切り替えだけで使い、そのときは、もとの周波数（PHY-08）。
	* ちょうど整数になる所が、丸めの誤差で 1 つ少なくならないように、わずかに足す（設計書 AD-07）
	*/
	const ticksOver = (distance) => Math.floor(distance * 64 + 1e-9);
	/** 波の図の範囲（波長）。横は −width/2〜width/2、奥行きは 0〜depth（PHY-05） */
	const VIEW = Object.freeze({
		width: 27,
		depth: 20
	});
	// src/engine/setting.ts
	/** もとの周波数の何倍か */
	const ratioOf = ({ frequency = 0 }) => (100 + frequency) / 100;
	/** 周波数だけを、もとに戻した設定。もとの周波数なら、渡された設定をそのまま返す */
	function atOriginal(setting) {
		const { frequency, ...original } = setting;
		return frequency === void 0 ? setting : frozen(original);
	}
	/** 端の強さだけを、100% に戻した設定。100% なら、渡された設定をそのまま返す */
	function atEven(setting) {
		const { edge, ...even } = setting;
		return edge === void 0 ? setting : frozen(even);
	}
	/** 素子ごとの強さの控え。番号は、素子の数と端の強さから作る */
	const STRENGTHS = /* @__PURE__ */ new Map();
	/** 素子ごとの強さ（振れ幅。0〜1）。番号の順に、素子の数だけ。両端から真ん中へ、なだらかに強くなる（PHY-12）。出している数にはよらない */
	function strengthsOf({ elements, edge = 100 }) {
		const key = elements * 1e3 + edge;
		const kept = STRENGTHS.get(key);
		if (kept !== void 0) return kept;
		const low = edge / 100;
		const strengths = frozen(Array.from({ length: elements }, (_, n) => {
			const outward = Math.abs(2 * n - (elements - 1)) / (elements - 1);
			return low + (1 - low) * Math.cos(Math.PI / 2 * outward) ** 2;
		}));
		STRENGTHS.set(key, strengths);
		return strengths;
	}
	/** 操作できる値の範囲（DEF-01） */
	const RANGES = frozen({
		elements: {
			min: 2,
			max: 12,
			step: 1
		},
		spacing: {
			min: .25,
			max: 1.5,
			step: .01
		},
		angle: {
			min: -60,
			max: 60,
			step: 1
		},
		phase: {
			min: -180,
			max: 180,
			step: 1
		},
		frequency: {
			min: -20,
			max: 20,
			step: 1
		},
		edge: {
			min: 20,
			max: 100,
			step: 1
		}
	});
	/** 標準の状態（DEF-01） */
	const STANDARD = frozen({
		setting: {
			elements: 8,
			spacing: .5,
			steer: {
				by: "angle",
				angle: 0
			}
		},
		active: 8,
		tick: 0,
		switching: null
	});
	/** 隣の素子との位相差（PHY-02）。周波数を変えても、変わらない（PHY-10）。目標の角度が正なら、±180° に折り返す前の値は正 */
	const phaseOf = (spacing, steer) => steer.by === "angle" ? wrapDegrees(360 * spacing * sinDegrees(steer.angle)) : steer.phase;
	/** 2 つの向きの位相差が同じか。−180° と 180° も同じ */
	const isSamePhase = (spacing, a, b) => Math.abs(wrapDegrees(phaseOf(spacing, a) - phaseOf(spacing, b))) < 1e-9;
	/** 切り替えが終わる経過。図の隅まで、いちばん遠い素子の波が届く（設計書 3.5） */
	function endOfSwitch({ elements, spacing }) {
		const farthest = Math.hypot(VIEW.width / 2 + (elements - 1) * spacing / 2, VIEW.depth);
		return ticksOver(farthest) + 1;
	}
	/** 刻みは 1 か 0.01。0.29 のような数も、書いたとおりの数だけを通す */
	const within = ({ min, max, step }) => (value) => {
		if (!(value >= min && value <= max)) return "range";
		const perUnit = Math.round(1 / step);
		return Math.round(value * perUnit) / perUnit === value ? null : "step";
	};
	const CHECKS = {
		elements: within(RANGES.elements),
		spacing: within(RANGES.spacing),
		angle: within(RANGES.angle),
		phase: within(RANGES.phase),
		frequency: within(RANGES.frequency),
		edge: within(RANGES.edge),
		active: within({
			min: 1,
			max: RANGES.elements.max,
			step: 1
		}),
		tick: within({
			min: 0,
			max: 63,
			step: 1
		}),
		elapsed: within({
			min: 0,
			max: Number.MAX_SAFE_INTEGER,
			step: 1
		})
	};
	/** 知らせの並び。型に書いた項目の順 */
	const ORDER = [
		"setting",
		"setting.elements",
		"setting.spacing",
		"setting.steer",
		"setting.steer.by",
		"setting.steer.angle",
		"setting.steer.phase",
		"setting.frequency",
		"setting.edge",
		"active",
		"tick",
		"switching",
		"switching.from",
		"switching.from.by",
		"switching.from.angle",
		"switching.from.phase",
		"switching.elapsed"
	];
	const isFields = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
	/** `setting.spacing` という名前の項目と、`setting` の中の `spacing` を区別する */
	const pathOf = (parent, key) => {
		if (!/^\w+$/.test(key)) return `${parent}[${JSON.stringify(key)}]`;
		return parent === "" ? key : `${parent}.${key}`;
	};
	/** 誤りを集めながら読む。誤りのあった項目は `undefined` を返す */
	var Reader = class {
		faults = [];
		unknown = [];
		fail(where, kind) {
			this.faults.push({
				where,
				kind
			});
		}
		/** 項目を 1 つ取り出す。受け継いだ項目は、読まずに、無いものとして扱う */
		take(fields, parent, key) {
			const where = pathOf(parent, key);
			return Object.hasOwn(fields, key) ? {
				where,
				value: fields[key]
			} : this.fail(where, "missing");
		}
		known(fields, parent, keys) {
			for (const key of Object.keys(fields)) if (!keys.includes(key)) this.unknown.push({
				where: pathOf(parent, key),
				kind: "unknown"
			});
		}
		number(fields, parent, key) {
			const taken = this.take(fields, parent, key);
			if (taken === void 0) return void 0;
			const { where, value } = taken;
			if (typeof value !== "number") return this.fail(where, "type");
			const kind = CHECKS[key](value);
			return kind === null ? value + 0 : this.fail(where, kind);
		}
		/** `null` も書ける項目。値は 1 度だけ読む */
		objectOrNull(fields, parent, key) {
			const taken = this.take(fields, parent, key);
			if (taken === void 0) return void 0;
			return taken.value === null || isFields(taken.value) ? taken.value : this.fail(taken.where, "type");
		}
		object(fields, parent, key) {
			const value = this.objectOrNull(fields, parent, key);
			return value === null ? this.fail(pathOf(parent, key), "type") : value;
		}
		steer(fields, parent, key) {
			const inner = this.object(fields, parent, key);
			if (inner === void 0) return void 0;
			const where = pathOf(parent, key);
			const by = this.take(inner, where, "by");
			if (by === void 0) return void 0;
			if (by.value !== "angle" && by.value !== "phase") return this.fail(by.where, "type");
			this.known(inner, where, ["by", by.value]);
			const amount = this.number(inner, where, by.value);
			if (amount === void 0) return void 0;
			return by.value === "angle" ? {
				by: "angle",
				angle: amount
			} : {
				by: "phase",
				phase: amount
			};
		}
		conflict(where) {
			this.fail(where, "conflict");
		}
	};
	/** 信用しない値を検査する（DEF-01）。誤りは、まとめて返す。返す状態は写しで、渡した値を後で書き換えても変わらない */
	function parseState(value) {
		if (!isFields(value)) return frozen({
			ok: false,
			diagnostics: [{
				where: "",
				kind: "type"
			}]
		});
		const read = new Reader();
		read.known(value, "", [
			"setting",
			"active",
			"tick",
			"switching"
		]);
		const outer = read.object(value, "", "setting");
		if (outer !== void 0) read.known(outer, "setting", [
			"elements",
			"spacing",
			"steer",
			"frequency",
			"edge"
		]);
		const elements = outer && read.number(outer, "setting", "elements");
		const spacing = outer && read.number(outer, "setting", "spacing");
		const steer = outer && read.steer(outer, "setting", "steer");
		const frequency = outer && Object.hasOwn(outer, "frequency") ? read.number(outer, "setting", "frequency") : 0;
		const edge = outer && Object.hasOwn(outer, "edge") ? read.number(outer, "setting", "edge") : 100;
		const active = read.number(value, "", "active");
		const tick = read.number(value, "", "tick");
		const inner = read.objectOrNull(value, "", "switching") ?? void 0;
		if (inner !== void 0) read.known(inner, "switching", ["from", "elapsed"]);
		const from = inner && read.steer(inner, "switching", "from");
		const elapsed = inner && read.number(inner, "switching", "elapsed");
		if (active !== void 0 && elements !== void 0 && (active > elements || inner !== void 0 && active < elements)) read.conflict("active");
		if (inner !== void 0 && frequency !== void 0 && frequency !== 0) read.conflict("switching");
		if (from !== void 0 && steer !== void 0 && spacing !== void 0 && isSamePhase(spacing, from, steer)) read.conflict("switching.from");
		if (elapsed !== void 0 && elements !== void 0 && spacing !== void 0 && elapsed >= endOfSwitch({
			elements,
			spacing
		})) read.conflict("switching.elapsed");
		if (read.faults.length + read.unknown.length > 0) return frozen({
			ok: false,
			diagnostics: read.faults.sort((a, b) => ORDER.indexOf(a.where) - ORDER.indexOf(b.where)).concat(read.unknown)
		});
		return frozen({
			ok: true,
			state: {
				setting: {
					elements,
					spacing,
					steer,
					...frequency === 0 ? {} : { frequency },
					...edge === 100 ? {} : { edge }
				},
				active,
				tick,
				switching: inner === void 0 ? null : {
					from,
					elapsed
				}
			}
		});
	}
	// src/engine/wave.ts
	/** 素子の真上で、振れ幅を有限にする値（波長）。図の見た目のための仮の値（設計書 AD-14） */
	const SOFTENING = .05;
	/** `fieldAt` が受け付ける、原点からの横と奥行き（波長）。これより遠いと、波の山の位置を数で表しきれなくなっていく（設計書 3.9） */
	const FARTHEST$1 = 1e6;
	/** 素子 n の位置。出している素子が少なくても、動かさない（DEF-04） */
	const positionOf = (n, { elements, spacing }) => (n - (elements - 1) / 2) * spacing;
	const distanceTo = (dx, y) => Math.sqrt(dx * dx + y * y);
	/** 距離の平方根に反比例して弱まる（PHY-01）。周波数によらない（PHY-10） */
	const amplitudeAt = (distance) => 1 / Math.sqrt(distance + SOFTENING);
	/** 切り替えてから elapsed の間に、波が distance より先まで進んだか。ちょうどの所は、まだとみなす（設計書 AD-07） */
	const hasArrived = (distance, elapsed) => ticksOver(distance) < elapsed;
	function sumAt(setting, active, x, y, phaseAt) {
		const ratio = ratioOf(setting);
		const strengths = strengthsOf(setting);
		let [cos, sin, aligned] = [
			0,
			0,
			0
		];
		for (let n = 0; n < active; n += 1) {
			const distance = distanceTo(x - positionOf(n, setting), y);
			const amplitude = strengths[n] * amplitudeAt(distance);
			const angle = 2 * Math.PI * ratio * distance + n * phaseAt(distance) * Math.PI / 180;
			cos += amplitude * Math.cos(angle);
			sin += amplitude * Math.sin(angle);
			aligned += amplitude;
		}
		return {
			cos,
			sin,
			aligned
		};
	}
	/** 時刻の値を求めるための重み（設計書 3.7） */
	function waveWeights(tick) {
		const angle = 2 * Math.PI * tick / 64;
		return {
			cos: Math.cos(angle),
			sin: Math.sin(angle)
		};
	}
	/** 点 (x, y) の波（PHY-01・08） */
	function fieldAt({ setting, active, tick, switching }, x, y) {
		if (!(Math.abs(x) <= FARTHEST$1 && Math.abs(y) <= FARTHEST$1)) throw new RangeError(`点は、横も奥行きも ${FARTHEST$1} 波長まで: (${x}, ${y})`);
		const now = phaseOf(setting.spacing, setting.steer);
		const before = switching === null ? now : phaseOf(setting.spacing, switching.from);
		const { cos, sin } = sumAt(setting, active, x, y, (distance) => switching === null || hasArrived(distance, switching.elapsed) ? now : before);
		const weights = waveWeights(tick);
		return frozen({
			value: cos * weights.cos + sin * weights.sin,
			mean: (cos * cos + sin * sin) / 2
		});
	}
	/**
	* 波の図の範囲の中で、angle の向きのビームにまとまるか（PHY-05、設計書 3.6）。
	* 出している素子の中心から、その向きへ引いた線が、図の端に出る所で判断する。
	* そこでの強さが、波がすべてそろったときの半分以上なら、まとまるとする。
	*/
	function gathersInView(setting, active, angle) {
		const phase = phaseOf(setting.spacing, setting.steer);
		const root = positionOf((active - 1) / 2, setting);
		const [across, along] = [sinDegrees(angle), sinDegrees(90 - Math.abs(angle))];
		const toSide = VIEW.width / 2 - Math.sign(across) * root;
		const length = Math.min(toSide / Math.abs(across), VIEW.depth / along);
		const { cos, sin, aligned } = sumAt(setting, active, root + length * across, length * along, () => phase);
		return cos * cos + sin * sin >= aligned * aligned / 2;
	}
	// src/engine/grid.ts
	/** 距離の表。もとの周波数の 1 波長を分ける数。素子のすぐ近くは振れ幅の曲がりが大きいので、細かくする（設計書 AD-10） */
	const PER_WAVE = 1024;
	/** いちばん遠い点までの距離 */
	const FARTHEST = distanceTo(VIEW.width / 2 + (RANGES.elements.max - 1) * RANGES.spacing.max / 2, VIEW.depth);
	/** 表に入れる数。cos と sin を交互に並べる。間を補うので、いちばん遠い点の 1 つ先まで持つ */
	const TABLE_SIZE = 2 * (Math.ceil(FARTHEST * PER_WAVE) + 2);
	/** 素子 1 つの波の、距離ごとの cos と sin を書き込む。周波数は、もとの ratio 倍 */
	function fillTable(table, ratio) {
		for (let step = 0; 2 * step < table.length; step += 1) {
			const distance = step / PER_WAVE;
			const angle = 2 * Math.PI * ratio * distance;
			const amplitude = amplitudeAt(distance);
			table[2 * step] = amplitude * Math.cos(angle);
			table[2 * step + 1] = amplitude * Math.sin(angle);
		}
	}
	/** 位相を phase 度だけ、番号ごとに積み重ねてずらし、素子の強さを掛ける重み */
	function turnOf(n, phase, strength) {
		const angle = n * phase * Math.PI / 180;
		return [strength * Math.cos(angle), strength * Math.sin(angle)];
	}
	function createFieldGrid(columns, rows) {
		if (![columns, rows].every((count) => Number.isSafeInteger(count) && count > 0)) throw new RangeError(`格子の数は 1 以上の整数: ${columns} × ${rows}`);
		const size = columns * rows;
		const cos = new Float32Array(size);
		const sin = new Float32Array(size);
		const first = new Uint16Array(size);
		const last = new Uint16Array(size);
		const waves = [];
		const table = new Float32Array(TABLE_SIZE);
		let tableRatio = 0;
		let waveKey = "";
		let arrivalKey = "";
		let sumKey = "";
		function fillWave(wave, position) {
			let index = 0;
			for (let row = 0; row < rows; row += 1) {
				const y = (rows - row - .5) * VIEW.depth / rows;
				for (let column = 0; column < columns; column += 1) {
					const distance = distanceTo((column + .5) * VIEW.width / columns - VIEW.width / 2 - position, y);
					const place = distance * PER_WAVE;
					const step = Math.floor(place);
					const rest = place - step;
					const cosHere = table[2 * step];
					const sinHere = table[2 * step + 1];
					wave.cos[index] = cosHere + rest * (table[2 * step + 2] - cosHere);
					wave.sin[index] = sinHere + rest * (table[2 * step + 3] - sinHere);
					wave.delay[index] = ticksOver(distance);
					index += 1;
				}
			}
		}
		function findArrivals(elements) {
			const [head, ...others] = waves.slice(0, elements).map(({ delay }) => delay);
			first.set(head);
			last.set(head);
			for (const delay of others) for (let index = 0; index < size; index += 1) {
				const ticks = delay[index];
				if (ticks < first[index]) first[index] = ticks;
				if (ticks > last[index]) last[index] = ticks;
			}
		}
		/** 落ち着いた波を足す */
		function addSteady(wave, n, strength, phase) {
			const [turnCos, turnSin] = turnOf(n, phase, strength);
			for (let index = 0; index < size; index += 1) {
				const a = wave.cos[index];
				const b = wave.sin[index];
				cos[index] = cos[index] + a * turnCos - b * turnSin;
				sin[index] = sin[index] + b * turnCos + a * turnSin;
			}
		}
		/** 切り替えの途中の波を足す。届いた所だけが、新しい位相差になる（PHY-08） */
		function addSwitching(wave, n, strength, before, now, elapsed) {
			const [oldCos, oldSin] = turnOf(n, before, strength);
			const [newCos, newSin] = turnOf(n, now, strength);
			for (let index = 0; index < size; index += 1) {
				const isNew = wave.delay[index] < elapsed;
				const a = wave.cos[index];
				const b = wave.sin[index];
				const turnCos = isNew ? newCos : oldCos;
				const turnSin = isNew ? newSin : oldSin;
				cos[index] = cos[index] + a * turnCos - b * turnSin;
				sin[index] = sin[index] + b * turnCos + a * turnSin;
			}
		}
		return {
			columns,
			rows,
			cos,
			sin,
			first,
			last,
			update({ setting, active, switching }) {
				const { elements, spacing, steer } = setting;
				const ratio = ratioOf(setting);
				const nextWaveKey = `${elements} ${spacing} ${ratio}`;
				if (nextWaveKey !== waveKey) {
					if (ratio !== tableRatio) fillTable(table, ratio);
					tableRatio = ratio;
					while (waves.length < elements) waves.push({
						cos: new Float32Array(size),
						sin: new Float32Array(size),
						delay: new Uint16Array(size)
					});
					waves.slice(0, elements).forEach((wave, n) => fillWave(wave, positionOf(n, setting)));
					waveKey = nextWaveKey;
				}
				if (switching !== null && arrivalKey !== waveKey) {
					findArrivals(elements);
					arrivalKey = waveKey;
				}
				const now = phaseOf(spacing, steer);
				const before = switching === null ? null : phaseOf(spacing, switching.from);
				const nextSumKey = [
					waveKey,
					active,
					setting.edge,
					now,
					before,
					switching?.elapsed
				].join(" ");
				if (nextSumKey === sumKey) return;
				cos.fill(0);
				sin.fill(0);
				const strengths = strengthsOf(setting);
				waves.slice(0, active).forEach((wave, n) => {
					const strength = strengths[n];
					if (switching === null || before === null) addSteady(wave, n, strength, now);
					else addSwitching(wave, n, strength, before, now, switching.elapsed);
				});
				sumKey = nextSumKey;
			}
		};
	}
	// src/engine/shape.ts
	const radiansOf = (turn) => turn * Math.PI / 180;
	/** low で真、high で偽になる条件の、変わり目 */
	function turningPoint(low, high, holds) {
		let [inside, outside] = [low, high];
		for (let count = 0; count < 60; count += 1) {
			const middle = (inside + outside) / 2;
			if (holds(middle)) inside = middle;
			else outside = middle;
		}
		return (inside + outside) / 2;
	}
	/** どの素子も 100% の形。0 になる所が式で決まる。v1.2.0 までと、ビットまで同じ値にする（AD-36） */
	function evenShapeOf(active) {
		/** 矢印の和の長さの 2 乗を展開したもの。k 個離れた素子の組は active − k 組ある */
		const sumOver = (term) => Array.from({ length: active - 1 }, (_, index) => (active - index - 1) * term(index + 1)).reduce((sum, value) => sum + value, 0);
		const strength = (turn) => (active + 2 * sumOver((k) => Math.cos(k * radiansOf(turn)))) / (active * active);
		const isRising = (turn) => sumOver((k) => k * Math.sin(k * radiansOf(turn))) < 0;
		const zero = (k) => 360 * k / active;
		const peaks = Array.from({ length: Math.max(0, active - 2) }, (_, index) => turningPoint(zero(index + 1), zero(index + 2), isRising));
		return {
			half: turningPoint(0, zero(1), (turn) => strength(turn) > .5),
			valley: zero(1),
			peaks: peaks.map((turn) => ({
				turn,
				strength: strength(turn)
			})),
			zeros: null
		};
	}
	/** 傾きの向きを調べる刻み（度）。起こりうる形の全部で、隣り合う山と谷は 0.17° 以上離れている（付録 G.3） */
	const SCAN = .1;
	/** 谷に残る長さ（頂上との比）が、これより短ければ 0 とみなす（AD-37） */
	const ZERO = 1e-9;
	/** 端を弱めた形。0 になる所が式で決まらないので、傾きの向きが変わる所を、頂上から順に探す */
	function taperedShapeOf(strengths) {
		const total = strengths.reduce((sum, value) => sum + value, 0);
		/** k 個離れた素子の組の、強さの積の合計。番号は k − 1 */
		const pairs = Array.from({ length: strengths.length - 1 }, (_, index) => strengths.slice(index + 1).reduce((sum, value, n) => sum + value * strengths[n], 0));
		const isRising = (turn) => pairs.reduce((sum, pair, index) => sum + (index + 1) * pair * Math.sin((index + 1) * radiansOf(turn)), 0) < 0;
		/** 矢印の和の長さ（頂上との比）。展開した式では、0 の所に 10⁻⁸ ほど残るので、矢印を 1 本ずつ足す */
		const lengthAt = (turn) => {
			let [x, y] = [0, 0];
			for (const [n, strength] of strengths.entries()) {
				x += strength * Math.cos(n * radiansOf(turn));
				y += strength * Math.sin(n * radiansOf(turn));
			}
			return Math.hypot(x, y) / total;
		};
		const [tops, valleys] = [[], []];
		let wasRising = false;
		for (let index = 1; (index + 1) * SCAN < 180; index += 1) {
			const [from, to] = [index * SCAN, (index + 1) * SCAN];
			if (isRising(to) === wasRising) continue;
			const before = wasRising;
			(before ? tops : valleys).push(turningPoint(from, to, (turn) => isRising(turn) === before));
			wasRising = !before;
		}
		(wasRising ? tops : valleys).push(180);
		/** 180° から先は、手前を写す */
		const mirrored = (turns) => [...turns, ...turns.filter((turn) => turn < 180).map((turn) => 360 - turn).reverse()];
		const valley = valleys[0];
		return {
			half: turningPoint(0, valley, (turn) => lengthAt(turn) ** 2 > .5),
			valley,
			peaks: mirrored(tops).map((turn) => ({
				turn,
				strength: lengthAt(turn) ** 2
			})),
			zeros: mirrored(valleys.filter((turn) => lengthAt(turn) < ZERO))
		};
	}
	/** どの素子も 100% の形。番号は、出している素子の数。1 個では、どの向きにも同じ強さなので、形が無い */
	const EVEN = Array.from({ length: RANGES.elements.max + 1 }, (_, active) => active < 2 ? null : evenShapeOf(active));
	/** 端を弱めた形の控え。使ったものだけを持つ。起こりうるものは、全部で 5,280 個 */
	const TAPERED = /* @__PURE__ */ new Map();
	/** 番号 0 から active 個の素子が出す波の、山の形。1 個だけなら `null` */
	function shapeOf(setting, active) {
		const { elements, edge = 100 } = setting;
		if (edge === 100 || active < 2) return EVEN[active] ?? null;
		const key = `${elements} ${active} ${edge}`;
		const shape = TAPERED.get(key) ?? taperedShapeOf(strengthsOf(setting).slice(0, active));
		TAPERED.set(key, shape);
		return shape;
	}
	// src/engine/pattern.ts
	/** sin と強さの比べで、丸めの誤差を同じとみなす幅（設計書 AD-05） */
	const NEAR = 1e-9;
	/** 端を弱めた形から取った向きを、±90° ちょうどとみなす幅（sin）。0 になる所が半端な値なので、NEAR では、境目とは違う向きが入る（設計書 AD-41） */
	const NEARER = 1e-12;
	const marginOf = ({ zeros }) => zeros === null ? NEAR : NEARER;
	/** 切り替えの前と後に分ける（PHY-08） */
	function emissionsOf({ setting, active, switching }) {
		return frozen({
			before: switching === null ? null : {
				setting: {
					...setting,
					steer: switching.from
				},
				active
			},
			now: {
				setting,
				active
			}
		});
	}
	/** 素子の間隔を、いまの周波数の波長で数えたもの。向きの式は、すべてこれを使う（PHY-11、設計書 AD-30） */
	const pitchOf = (setting) => setting.spacing * ratioOf(setting);
	/** sin θ の向きでの矢印。素子 n は、θ が正なら、素子 0 より近い */
	function arrowsToward({ setting, active }, sine) {
		const phase = phaseOf(setting.spacing, setting.steer);
		const pitch = pitchOf(setting);
		const strengths = strengthsOf(setting);
		const arrows = [];
		let x = 0;
		let y = 0;
		for (let n = 0; n < active; n += 1) {
			const path = 0 - 360 * pitch * n * sine;
			const shift = n * phase + 0;
			const direction = (path + shift) * Math.PI / 180;
			x += strengths[n] * Math.cos(direction);
			y += strengths[n] * Math.sin(direction);
			arrows.push({
				path,
				shift,
				x,
				y
			});
		}
		return arrows;
	}
	/** 和の長さの 2 乗。素子の数の全部がそろったときを 1 とする（PHY-03） */
	function strengthOf(arrows, elements) {
		const { x, y } = arrows.at(-1) ?? {
			x: 0,
			y: 0
		};
		return (x * x + y * y) / (elements * elements);
	}
	const strengthToward = (emission, sine) => strengthOf(arrowsToward(emission, sine), emission.setting.elements);
	/** −90〜90° のうちの 1 つの向きでの、矢印の足し算（PHY-09） */
	function arrowsAt(emission, angle) {
		if (!(Math.abs(angle) <= 90)) throw new RangeError(`向きは −90〜90° の数: ${angle}`);
		const arrows = arrowsToward(emission, sinDegrees(angle));
		return frozen({
			arrows,
			strength: strengthOf(arrows, emission.setting.elements)
		});
	}
	/** 波がすべてそろった向きの強さ。どの素子も 100% で、全部を出していれば 1（PHY-13） */
	const topOf = ({ setting, active }) => (strengthsOf(setting).slice(0, active).reduce((sum, strength) => sum + strength, 0) / setting.elements) ** 2;
	/** そろう向きの頂上から、初めの谷までの、隣どうしのずれ（度）。1 個だけなら、山も谷も無いので `null` */
	const valleyOf = ({ setting, active }) => shapeOf(setting, active)?.valley ?? null;
	/** 放射パターンの、1° あたりの点の数 */
	const POINTS_PER_DEGREE = 4;
	/** 放射パターン。−90〜90° を 0.25° ごとの、721 個の強さ（PHY-03） */
	const patternOf = (emission) => Float64Array.from({ length: 721 }, (_, index) => strengthToward(emission, sinDegrees(index / POINTS_PER_DEGREE - 90)));
	/** sine と同じずれになる向きの sin。間隔（いまの波長で数えたもの）で決まる刻みで並ぶ。±1 の外の 1 つずつまで返す */
	function repeatsOf(sine, pitch) {
		const first = Math.floor((-1 - sine) * pitch);
		const last = Math.ceil((1 - sine) * pitch);
		return Array.from({ length: last - first + 1 }, (_, index) => first + index === 0 ? sine : sine + (first + index) / pitch);
	}
	/** ビームの両側の、半分になる所の間。どちらかが ±90° の外なら、決まらない */
	function widthOf(center, shape, pitch) {
		const half = shape.half / (360 * pitch);
		const [low, high] = [center - half, center + half];
		const margin = marginOf(shape);
		return low < -1 - margin || high > 1 + margin ? null : degreesOfSine(high) - degreesOfSine(low);
	}
	/** 強さが 0 になる向き。小さい順（設計書 4.3・7.4）。1 個だけなら、どの向きにも同じ強さなので、無い */
	function nullsOf({ setting, active }) {
		const shape = shapeOf(setting, active);
		if (shape === null) return frozen([]);
		const { zeros } = shape;
		const turn = phaseOf(setting.spacing, setting.steer) / 360;
		const pitch = pitchOf(setting);
		const [low, high] = [-pitch - turn, pitch - turn];
		const between = (from, to) => Array.from({ length: to - from + 1 }, (_, index) => from + index);
		/** 0 になる所の、ずらした分から先の回り（360° を 1 とする）。見える範囲より、少し広く並べる */
		const places = zeros === null ? between(Math.floor(low * active), Math.ceil(high * active)).filter((k) => k % active !== 0).map((k) => k / active) : between(Math.floor(low) - 1, Math.ceil(high)).flatMap((lap) => zeros.map((zero) => lap + zero / 360));
		const margin = marginOf(shape);
		return frozen(places.map((place) => (turn + place) / pitch).filter((sine) => Math.abs(sine) <= 1 + margin).map((sine) => degreesOfSine(Math.abs(sine) >= 1 - margin ? Math.sign(sine) : sine) + 0));
	}
	/** 山のうち、いちばん強いもの。±90° の端は、山に数えない（PHY-03） */
	function sideOf(emission, shape, center) {
		const pitch = pitchOf(emission.setting);
		const all = shape.peaks.flatMap(({ turn, strength }) => repeatsOf(center - turn / (360 * pitch), pitch).filter((sine) => Math.abs(sine) < 1 - marginOf(shape)).map((sine) => ({
			sine,
			strength
		})));
		if (all.length === 0) return null;
		const top = Math.max(...all.map(({ strength }) => strength));
		return {
			angles: all.filter(({ strength }) => strength > top - NEAR).map(({ sine }) => degreesOfSine(sine)).sort((a, b) => a - b),
			strength: top * topOf(emission)
		};
	}
	/**
	* ±90° の外にある山のうち、すそが内側に入っているもの。両側なら強いほうで、同じなら両方。
	* 端の強さだけで選ぶと、メインローブ自身のすそを拾うことがあるので、山のある側を見る。
	*/
	function spillOf(setting, repeats) {
		const shape = shapeOf(setting, setting.elements);
		if (shape === null) return null;
		const reach = shape.valley / (360 * pitchOf(setting));
		const edges = repeats.filter((sine) => Math.abs(sine) > 1.000000001 && Math.abs(sine) - 1 < reach - marginOf(shape)).map(Math.sign).map((side) => ({
			angle: side * 90,
			strength: strengthToward({
				setting,
				active: setting.elements
			}, side)
		}));
		if (edges.length === 0) return null;
		const strength = Math.max(...edges.map((edge) => edge.strength));
		return {
			angles: edges.filter((edge) => edge.strength > strength - NEAR).map(({ angle }) => angle),
			strength
		};
	}
	/** 放射パターンから読み取る値（PHY-03・04、DEF-02） */
	function readingOf(emission) {
		const { setting, active } = emission;
		const { spacing, steer } = setting;
		const phase = phaseOf(spacing, steer);
		const [ratio, pitch] = [ratioOf(setting), pitchOf(setting)];
		const center = steer.by === "angle" ? sinDegrees(steer.angle) / ratio : phase / (360 * pitch);
		const repeats = repeatsOf(center, pitch);
		const aligned = repeats.filter((sine) => Math.abs(sine) <= 1.000000001);
		const nearest = Math.min(...aligned.map(Math.abs));
		const candidates = steer.by === "angle" ? aligned.filter((sine) => sine === center) : aligned.filter((sine) => Math.abs(sine) - nearest < NEAR);
		const shape = shapeOf(setting, active);
		const main = shape === null ? [] : candidates;
		const [only] = main;
		/** もとのビームとは別の向きに出るか。もとのビームが無くなっても、別の向きは残ることがある。出している数によらないように、main でなく candidates で見る（PHY-04） */
		const hasOthers = aligned.length > 1 || aligned.length === 1 && candidates.length === 0;
		const spill = hasOthers ? null : spillOf(setting, repeats);
		/** もとの周波数なら、目標の角度を、sin から戻さずに、そのまま示す */
		const angleOf = (sine) => steer.by === "angle" && sine === center && ratio === 1 ? steer.angle : degreesOfSine(sine);
		return frozen({
			phase,
			aligned: aligned.map(angleOf),
			main: main.map(angleOf),
			width: shape === null || only === void 0 || main.length > 1 ? null : widthOf(only, shape, pitch),
			side: shape === null ? null : sideOf(emission, shape, center),
			grating: hasOthers ? "appears" : spill === null ? "none" : "spilling",
			spill,
			gathers: main.length === 0 ? null : main.every((sine) => gathersInView(setting, active, angleOf(sine)))
		});
	}
	// src/engine/state.ts
	/** 検査した写しを返す。範囲の外や、刻みに合わない値を渡すのは、呼ぶ側の誤りなので例外にする（DEF-01） */
	function checked(state) {
		const result = parseState(state);
		if (!result.ok) throw new RangeError(`使えない値: ${result.diagnostics.map(({ where, kind }) => `${where} ${kind}`).join("、")}`);
		return result.state;
	}
	/** 時刻を進める。切り替えの間は、新しい波が図の全部に届いたら、切り替えを終える（PHY-08） */
	function advance(state, ticks) {
		if (!Number.isSafeInteger(ticks) || ticks < 0) throw new RangeError(`進める目盛りは 0 以上の整数: ${ticks}`);
		if (ticks === 0) return state;
		const { setting, switching } = state;
		const elapsed = (switching?.elapsed ?? 0) + ticks;
		return frozen({
			...state,
			tick: (state.tick + ticks % 64) % 64,
			switching: switching === null || elapsed >= endOfSwitch(setting) ? null : {
				from: switching.from,
				elapsed
			}
		});
	}
	const isSameSteer = (a, b) => a.by === "angle" ? b.by === "angle" && a.angle === b.angle : b.by === "phase" && a.phase === b.phase;
	const isSameSetting = (a, b) => a.elements === b.elements && a.spacing === b.spacing && ratioOf(a) === ratioOf(b) && (a.edge ?? 100) === (b.edge ?? 100) && isSameSteer(a.steer, b.steer);
	function isSameState(a, b) {
		return (a.switching === null || b.switching === null ? a.switching === b.switching : a.switching.elapsed === b.switching.elapsed && isSameSteer(a.switching.from, b.switching.from)) && a.active === b.active && a.tick === b.tick && isSameSetting(a.setting, b.setting);
	}
	/** 設定を変える。切り替えの途中なら、終える（PHY-08）。素子の全部を出していたら、新しい数の全部を出す */
	function withSetting(state, setting) {
		const { elements } = state.setting;
		const active = state.active === elements ? setting.elements : Math.min(state.active, setting.elements);
		const next = checked({
			...state,
			setting,
			active,
			switching: null
		});
		return isSameSetting(state.setting, next.setting) ? state : next;
	}
	/** 出している素子の数を変える（DEF-04）。切り替えの途中なら、終える */
	const withActive = (state, active) => active === state.active ? state : checked({
		...state,
		active,
		switching: null
	});
	/** いまの向きから steer へ、切り替えを始める。素子を全部出しているときだけ、位相差の違う向きへ始められる（PHY-08） */
	function switchTo(state, steer) {
		const { setting } = state;
		return checked({
			...state,
			setting: {
				...setting,
				steer
			},
			switching: {
				from: setting.steer,
				elapsed: 0
			}
		});
	}
	// src/engine/session.ts
	const refused = (reason) => frozen({
		ok: false,
		reason
	});
	const moved = (session) => frozen({
		ok: true,
		session
	});
	const movedTo = (session, position) => frozen({
		...session,
		position,
		gesture: null
	});
	/**
	* state から始める。start は `reset` で戻る所で、共有 URL から途中の状態を開くときだけ、別に渡す（設計書 AD-22）。
	* 渡した値は、検査して写す。後で書き換えても、記録は変わらない（ENG-05）
	*/
	function openSession(state, start = state) {
		return frozen({
			start: checked(start),
			states: [checked(state)],
			position: 0,
			gesture: null
		});
	}
	/** いまの状態 */
	const currentOf = ({ states, position }) => states[position];
	/** ドラッグや再生を始めたときの記録。同じ番号の操作が続いているのでなければ、いまの記録 */
	const baseOf = ({ gesture, states, position }, id) => gesture !== null && gesture.id === id ? gesture.from : {
		states,
		position
	};
	/** 記録を足す。いまより後の記録は捨てる（STP-03）。同じ番号の操作が続いていれば、いまの記録を置き換える（STP-02） */
	function recorded(session, next, id) {
		if (isSameState(currentOf(session), next)) return session;
		const from = baseOf(session, id);
		const gesture = id === null ? null : {
			id,
			from
		};
		if (isSameState(currentOf(from), next)) return frozen({
			start: session.start,
			...from,
			gesture
		});
		const states = [...from.states.slice(0, from.position + 1), next].slice(-500);
		return frozen({
			start: session.start,
			states,
			position: states.length - 1,
			gesture
		});
	}
	/** 1 区間進む（STP-01）。過去の位置で前と同じ `Step` をしたら、後の記録を残す（STP-03） */
	function step(session, unit) {
		const state = currentOf(session);
		if (unit === "element" && state.active === state.setting.elements) return refused("all-active");
		if (unit === "period" && state.switching === null) return refused("not-switching");
		const next = unit === "element" ? withActive(state, state.active + 1) : advance(state, unit === "period" ? 64 : 4);
		const after = session.states[session.position + 1];
		return moved(after !== void 0 && isSameState(after, next) ? movedTo(session, session.position + 1) : recorded(session, next, null));
	}
	/**
	* 再生で、ticks 目盛り進める。止めるまでを 1 件とし、切り替えの間は、経過が 1 周期の倍数になる所で分ける（STP-02）。
	* ドラッグしながらの再生では、ドラッグと同じ番号を渡す。
	*/
	function play(session, ticks, gesture) {
		const state = currentOf(session);
		const next = advance(state, ticks);
		const { switching } = state;
		const toCut = 64 - (switching?.elapsed ?? 0) % 64;
		if (switching === null || ticks < toCut) return recorded(session, next, gesture);
		const cut = recorded(session, advance(state, toCut), gesture);
		return play(currentOf(cut).switching === null ? cut : movedTo(cut, cut.position), ticks - toCut, gesture);
	}
	/** 1 つ前の記録へ戻る（STP-02） */
	const stepBack = (session) => session.position === 0 ? refused("at-start") : moved(movedTo(session, session.position - 1));
	/** 記録の中の位置へ移る */
	function seek(session, position) {
		if (!Number.isInteger(position) || position < 0 || position >= session.states.length) throw new RangeError(`無い記録: ${position}`);
		return movedTo(session, position + 0);
	}
	/** 設定を変える。ドラッグの間は、出している素子の数を、始めた所から決め、途中で通った値によらないようにする */
	function changeSetting(session, setting, gesture = null) {
		const base = currentOf(baseOf(session, gesture));
		return recorded(session, withSetting({
			...currentOf(session),
			setting: base.setting,
			active: base.active
		}, setting), gesture);
	}
	/** 出している素子の数を変える（DEF-04） */
	const changeActive = (session, active, gesture = null) => recorded(session, withActive(currentOf(session), active), gesture);
	/** 向きの切り替えを始める（PHY-08）。続けては始められず、素子を全部出していなければ始められない */
	function startSwitch(session, steer) {
		const state = currentOf(session);
		const { setting } = withSetting(state, {
			...state.setting,
			steer
		});
		if (state.switching !== null) return refused("switching");
		if (ratioOf(setting) !== 1) return refused("frequency");
		if (state.active < setting.elements) return refused("not-all-active");
		if (isSamePhase(setting.spacing, state.setting.steer, steer)) return refused("same-phase");
		return moved(recorded(session, switchTo(state, steer), null));
	}
	/** 実験の初めの状態に戻る。これも 1 件の記録なので、`stepBack` で取り消せる（STP-04） */
	const reset = (session) => recorded(session, session.start, null);
	// src/samples/index.ts
	/** 書き換えて次の結果を変えられないように、中まで凍結する（ENG-05）。engine からは型だけを使うので、engine の `frozen` は読み込まない */
	function fixed(experiment) {
		const { state } = experiment;
		for (const part of [
			state.setting.steer,
			state.setting,
			state.switching?.from,
			state.switching,
			state
		]) Object.freeze(part);
		return Object.freeze(experiment);
	}
	exports.EXPERIMENTS = Object.freeze([
		{
			id: "front-1",
			state: {
				setting: {
					elements: 8,
					spacing: .5,
					steer: {
						by: "angle",
						angle: 0
					}
				},
				active: 8,
				tick: 0,
				switching: null
			}
		},
		{
			id: "steer-30-1",
			state: {
				setting: {
					elements: 8,
					spacing: .5,
					steer: {
						by: "angle",
						angle: 30
					}
				},
				active: 8,
				tick: 0,
				switching: null
			}
		},
		{
			id: "wide-1",
			state: {
				setting: {
					elements: 4,
					spacing: 1.2,
					steer: {
						by: "angle",
						angle: 0
					}
				},
				active: 4,
				tick: 0,
				switching: null
			}
		},
		{
			id: "cancel-1",
			state: {
				setting: {
					elements: 2,
					spacing: .5,
					steer: {
						by: "phase",
						phase: 180
					}
				},
				active: 2,
				tick: 0,
				switching: null
			}
		},
		{
			id: "switch-1",
			state: {
				setting: {
					elements: 8,
					spacing: .5,
					steer: {
						by: "angle",
						angle: 30
					}
				},
				active: 8,
				tick: 0,
				switching: {
					from: {
						by: "angle",
						angle: 0
					},
					elapsed: 0
				}
			}
		},
		{
			id: "squint-1",
			state: {
				setting: {
					elements: 12,
					spacing: .45,
					steer: {
						by: "angle",
						angle: 45
					}
				},
				active: 12,
				tick: 0,
				switching: null
			}
		},
		{
			id: "taper-1",
			state: {
				setting: {
					elements: 8,
					spacing: .5,
					steer: {
						by: "angle",
						angle: 0
					}
				},
				active: 8,
				tick: 0,
				switching: null
			}
		}
	].map(fixed));
	exports.RANGES = RANGES;
	exports.STANDARD = STANDARD;
	exports.TICKS_PER_PERIOD = TICKS_PER_PERIOD;
	exports.VIEW = VIEW;
	exports.arrowsAt = arrowsAt;
	exports.atEven = atEven;
	exports.atOriginal = atOriginal;
	exports.changeActive = changeActive;
	exports.changeSetting = changeSetting;
	exports.createFieldGrid = createFieldGrid;
	exports.currentOf = currentOf;
	exports.decibelsOf = decibelsOf;
	exports.emissionsOf = emissionsOf;
	exports.endOfSwitch = endOfSwitch;
	exports.fieldAt = fieldAt;
	exports.isSamePhase = isSamePhase;
	exports.nullsOf = nullsOf;
	exports.openSession = openSession;
	exports.parseState = parseState;
	exports.patternOf = patternOf;
	exports.phaseOf = phaseOf;
	exports.play = play;
	exports.ratioOf = ratioOf;
	exports.readingOf = readingOf;
	exports.reset = reset;
	exports.seek = seek;
	exports.startSwitch = startSwitch;
	exports.step = step;
	exports.stepBack = stepBack;
	exports.strengthsOf = strengthsOf;
	exports.topOf = topOf;
	exports.valleyOf = valleyOf;
	exports.waveWeights = waveWeights;
	return exports;
})({});
