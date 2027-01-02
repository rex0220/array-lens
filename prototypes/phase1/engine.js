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
	/** 集める距離だけを、「遠く」に戻した設定。「遠く」なら、渡された設定をそのまま返す */
	function atFar(setting) {
		const { focus, ...far } = setting;
		return focus === void 0 ? setting : frozen(far);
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
	/** 番号 0 から active 個の波が、すべてそろったときの強さ。どの素子も 100% で、全部を出していれば 1（PHY-13） */
	const topOf = ({ setting, active }) => (strengthsOf(setting).slice(0, active).reduce((sum, strength) => sum + strength, 0) / setting.elements) ** 2;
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
		},
		focus: {
			min: 4,
			max: 20,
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
		focus: within(RANGES.focus),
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
		"setting.focus",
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
			"edge",
			"focus"
		]);
		const elements = outer && read.number(outer, "setting", "elements");
		const spacing = outer && read.number(outer, "setting", "spacing");
		const steer = outer && read.steer(outer, "setting", "steer");
		const frequency = outer && Object.hasOwn(outer, "frequency") ? read.number(outer, "setting", "frequency") : 0;
		const edge = outer && Object.hasOwn(outer, "edge") ? read.number(outer, "setting", "edge") : 100;
		const isFocused = outer !== void 0 && Object.hasOwn(outer, "focus");
		const focus = isFocused ? read.number(outer, "setting", "focus") : void 0;
		const active = read.number(value, "", "active");
		const tick = read.number(value, "", "tick");
		const inner = read.objectOrNull(value, "", "switching") ?? void 0;
		if (inner !== void 0) read.known(inner, "switching", ["from", "elapsed"]);
		const from = inner && read.steer(inner, "switching", "from");
		const elapsed = inner && read.number(inner, "switching", "elapsed");
		if (active !== void 0 && elements !== void 0 && (active > elements || inner !== void 0 && active < elements)) read.conflict("active");
		if (focus !== void 0 && (steer?.by === "phase" || frequency !== void 0 && frequency !== 0)) read.conflict("setting.focus");
		if (inner !== void 0 && (frequency !== void 0 && frequency !== 0 || focus !== void 0)) read.conflict("switching");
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
					...edge === 100 ? {} : { edge },
					...isFocused ? { focus } : {}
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
	// src/engine/shift.ts
	/** 素子 n の位置。出している素子が少なくても、動かさない（DEF-04） */
	const positionOf = (n, { elements, spacing }) => (n - (elements - 1) / 2) * spacing;
	const distanceTo = (dx, y) => Math.sqrt(dx * dx + y * y);
	/** アレイの真ん中から、angle の向きへ、distance だけ離れた点 */
	const spotAt = (distance, angle) => ({
		x: distance * sinDegrees(angle),
		y: distance * sinDegrees(90 - Math.abs(angle))
	});
	/** 集めるために、素子ごとに先に出す分。番号の順に、素子の数だけで、どれも 0 以上（PHY-14）。「遠く」なら、どれも 0 */
	function leadsOf(setting) {
		const { elements, focus, steer } = setting;
		if (focus === void 0 || steer.by === "phase") return frozen(Array.from({ length: elements }, () => 0));
		const { x, y } = spotAt(focus, steer.angle);
		const across = sinDegrees(steer.angle);
		return frozen(Array.from({ length: elements }, (_, n) => {
			const place = positionOf(n, setting);
			const extra = distanceTo(x - place, y) - (focus - place * across);
			return Math.max(0, 360 * extra);
		}));
	}
	/**
	* steer へ向けるために、素子ごとにずらす分。正なら遅らせる。「遠く」なら、隣との位相差を、番号の数だけ重ねたもの（PHY-02）。
	* 波の場・格子・矢印・ダイヤルは、すべてこれを使う（設計書 AD-45）
	*/
	function shiftsOf(setting, steer = setting.steer) {
		const { elements, spacing, focus } = setting;
		if (focus === void 0 || steer.by === "phase") {
			const phase = phaseOf(spacing, steer);
			return frozen(Array.from({ length: elements }, (_, n) => n * phase));
		}
		const step = 360 * spacing * sinDegrees(steer.angle);
		return frozen(leadsOf(setting).map((lead, n) => n * step - lead));
	}
	const LAST = 720;
	const angleAt = (index) => index / 4 - 90;
	/** 谷に残る長さ（頂上との比）が、これより短ければ 0 とみなす。解説の「消えます」の境目と同じ（設計書 4.9） */
	const ZERO$1 = 1e-10;
	/** ±90° の端の傾きが、これより小さければ、端がちょうど山か谷。ちょうどのものは 10⁻¹⁴ より小さく、ほかは 7 × 10⁻¹³ より大きい（付録 I.10） */
	const FLAT = 1e-13;
	/** ±90° の端の強さが、頂上の半分とこれより近ければ、ちょうど半分。ちょうどのものは 10⁻¹⁴ より小さく、ほかは 9 × 10⁻¹⁰ より大きい（付録 I.10） */
	const EVEN$1 = 1e-12;
	/** 1 つの刻みを、半分に割る回数の上限 */
	const MOST_SPLITS = 5;
	/** low で真、high で偽になる条件の、変わり目 */
	function turningPoint$1(low, high, holds) {
		let [inside, outside] = [low, high];
		for (let count = 0; count < 50; count += 1) {
			const middle = (inside + outside) / 2;
			if (holds(middle)) inside = middle;
			else outside = middle;
		}
		return (inside + outside) / 2;
	}
	/** 0 に近い傾きの代わりに使う、上りか下りかだけを表す値 */
	const facing = (isRising) => isRising ? Number.MIN_VALUE : -Number.MIN_VALUE;
	/** 円の上の、ある向きの点を調べる関数を作る */
	function probeOf(setting, active, distance) {
		const shifts = shiftsOf(setting).map((shift) => shift * Math.PI / 180);
		const strengths = strengthsOf(setting);
		const places = Array.from({ length: active }, (_, n) => positionOf(n, setting));
		return (angle) => {
			const spot = spotAt(distance, angle);
			let [x, y, dx, dy] = [
				0,
				0,
				0,
				0
			];
			let touching = null;
			const wave = (n, reach) => {
				const turn = 2 * Math.PI * reach + shifts[n];
				return [strengths[n] * Math.cos(turn), strengths[n] * Math.sin(turn)];
			};
			for (const [n, place] of places.entries()) {
				const reach = distanceTo(spot.x - place, spot.y);
				const [across, along] = wave(n, reach);
				x += across;
				y += along;
				if (reach === 0) {
					touching = n;
					continue;
				}
				const rate = -2 * Math.PI * distance * place / reach;
				dx -= along * rate;
				dy += across * rate;
			}
			const total = setting.elements ** 2;
			let slope = 2 * (x * dx + y * dy) / total;
			if (touching !== null) {
				const [across, along] = wave(touching, 0);
				slope = -Math.sign(places[touching]) * (y * across - x * along) * 1e400;
			}
			return {
				angle,
				strength: (x * x + y * y) / total,
				slope
			};
		};
	}
	/** 2 つの点の間で、傾きの符号が変わる所を、順に返す。間に山と谷が一緒に入っていそうなら、半分に割って見る */
	function turnsBetween(probe, low, high, splits = MOST_SPLITS) {
		const isRising = low.slope > 0;
		const mean = (high.strength - low.strength) / (sinDegrees(high.angle) - sinDegrees(low.angle));
		const [first, second] = [6 * mean - 4 * low.slope - 2 * high.slope, 3 * (low.slope + high.slope) - 6 * mean];
		const bend = -first / (2 * second);
		const slopeThere = low.slope + first * bend + second * bend * bend;
		const isDoubtful = bend > 0 && bend < 1 && (isRising === high.slope > 0 && slopeThere > 0 !== isRising || Math.abs(slopeThere) < .2 * Math.min(Math.abs(low.slope), Math.abs(high.slope)));
		if (splits > 0 && isDoubtful) {
			const middle = probe((low.angle + high.angle) / 2);
			return [...turnsBetween(probe, low, middle, splits - 1), ...turnsBetween(probe, middle, high, splits - 1)];
		}
		if (isRising === high.slope > 0) return [];
		const angle = turningPoint$1(low.angle, high.angle, (each) => probe(each).slope > 0 === isRising) + 0;
		return [{
			angle,
			strength: probe(angle).strength,
			isPeak: isRising
		}];
	}
	/** 円の上を端から端まで走査し、傾きの向きが変わった所を、二分法で詰める */
	function scan(setting, active, distance) {
		const top = topOf({
			setting,
			active
		});
		const strengths = (/* @__PURE__ */ new Float64Array(721)).fill(top);
		if (active === 1) return {
			strengths,
			peaks: frozen([]),
			valleys: frozen([]),
			zeros: frozen([])
		};
		const probe = probeOf(setting, active, distance);
		const isZero = ({ strength }) => strength < top * ZERO$1 ** 2;
		const isFlat = ({ slope }) => Math.abs(slope) <= FLAT * 4 * Math.PI * distance * top;
		const peaks = [];
		const valleys = [];
		const facingLike = (end, next) => isFlat(end) ? {
			...end,
			slope: facing(next.slope > 0)
		} : end;
		let before = facingLike(probe(-90), probe(angleAt(1)));
		for (let index = 0; index <= LAST; index += 1) {
			const point = index === 0 ? before : probe(angleAt(index));
			const here = index === LAST ? facingLike(point, before) : point;
			strengths[index] = here.strength;
			const isHere = isZero(here);
			if (index > 0) for (const { isPeak, angle, strength } of turnsBetween(probe, before, isHere ? {
				...here,
				slope: facing(false)
			} : here)) (isPeak ? peaks : valleys).push({
				angle,
				strength
			});
			if (isHere) valleys.push({
				angle: here.angle,
				strength: here.strength
			});
			before = isHere ? {
				...here,
				slope: facing(true)
			} : here;
		}
		return {
			strengths,
			peaks: frozen(peaks),
			valleys: frozen(valleys),
			zeros: frozen(valleys.filter(isZero).map(({ angle }) => angle))
		};
	}
	/** 最近の読み取り。1 コマの中で、読み出し・放射パターン・解説・欄が、同じものを使う */
	const KEPT = /* @__PURE__ */ new Map();
	const MOST_KEPT = 8;
	/** distance の円の上の読み取り */
	function aroundOf(setting, active, distance) {
		const { elements, spacing, steer, edge, focus } = setting;
		const key = [
			elements,
			spacing,
			steer.by,
			steer.by === "angle" ? steer.angle : steer.phase,
			edge,
			focus,
			active,
			distance
		].join(" ");
		const kept = KEPT.get(key);
		if (kept !== void 0) return kept;
		const around = scan(setting, active, distance);
		if (KEPT.size >= MOST_KEPT) KEPT.delete(KEPT.keys().next().value);
		KEPT.set(key, around);
		return around;
	}
	/** 円の上の、beam の向きの頂上の両側で、強さが半分になる所の間。±90° までに下がらなければ `null`（PHY-03） */
	function widthAround(setting, active, distance, beam) {
		if (active === 1) return null;
		const { strengths, valleys } = aroundOf(setting, active, distance);
		const probe = probeOf(setting, active, distance);
		const half = topOf({
			setting,
			active
		}) / 2;
		const isStrong = (angle) => probe(angle).strength > half;
		const edgeOf = (side) => {
			const end = side === 1 ? LAST : 0;
			let index = (beam + 90) * 4;
			while (index !== end && strengths[index] > half) index += side;
			/** 走査の点の間で、半分より低くなる谷があれば、そこまでで下がっている */
			const dips = valleys.filter(({ angle, strength }) => strength <= half && side * (angle - beam) > 0 && side * (angleAt(index) - angle) > 0).map(({ angle }) => angle);
			const [dip] = side === 1 ? dips : dips.reverse();
			if (dip !== void 0) return turningPoint$1(side === 1 ? angleAt(Math.ceil((dip + 90) * 4) - 1) : angleAt(Math.floor((dip + 90) * 4) + 1), dip, isStrong);
			const reached = strengths[index];
			if (index === end && Math.abs(reached - half) <= EVEN$1 * half) return side * 90;
			return reached > half ? null : turningPoint$1(angleAt(index - side), angleAt(index), isStrong);
		};
		const [low, high] = [edgeOf(-1), edgeOf(1)];
		return low === null || high === null ? null : high - low;
	}
	/** 奥の端を探すときに、集める点からずっと遠くまで（距離の逆数）を分ける数と、手前の端を探す刻み（波長） */
	const FAR_STEPS = 400;
	const NEAR_STEP = .02;
	/**
	* from から to までを count に分けた点を順に見て、強さが初めに半分より下がる所。無ければ `null`。強さは、頂上との比。
	* 両隣より低い点が、半分よりわずかに高いなら、間に半分より低い所が隠れていないかを、詰めて見る
	*/
	function firstDrop(from, to, count, strengthAt) {
		const placeAt = (step) => from + (to - from) * step / count;
		const isStrong = (place) => strengthAt(place) > .5;
		let [before, here] = [1e400, strengthAt(from)];
		for (let step = 0; step <= count; step += 1) {
			if (here <= .5) return turningPoint$1(placeAt(step - 1), placeAt(step), isStrong);
			const next = step === count ? 1e400 : strengthAt(placeAt(step + 1));
			if (here <= before && here <= next && here < .55) {
				let [low, high] = [placeAt(step - 1), placeAt(Math.min(step + 1, count))];
				for (let turn = 0; turn < 50; turn += 1) {
					const third = (high - low) / 3;
					if (strengthAt(low + third) < strengthAt(high - third)) high -= third;
					else low += third;
				}
				const lowest = (low + high) / 2;
				if (!isStrong(lowest)) return turningPoint$1(placeAt(step - 1), lowest, isStrong);
			}
			[before, here] = [here, next];
		}
		return null;
	}
	/** ビームの線の上で、集める点をはさんで、−3 dB より下がらない範囲（PHY-15）。集めていないか、素子が 1 個なら `null` */
	function depthOf(setting, active) {
		const { focus, steer } = setting;
		if (focus === void 0 || steer.by === "phase" || active === 1) return null;
		const shifts = shiftsOf(setting).map((shift) => shift * Math.PI / 180);
		const strengths = strengthsOf(setting);
		const places = Array.from({ length: active }, (_, n) => positionOf(n, setting));
		const full = topOf({
			setting,
			active
		}) * setting.elements ** 2;
		const [across, along] = [sinDegrees(steer.angle), sinDegrees(90 - Math.abs(steer.angle))];
		/** 素子からの道のりを決めて、頂上とくらべた強さを求める。道のりは、どの素子にも同じ分だけ違っていてよい */
		const strengthFor = (reachOf) => {
			let [x, y] = [0, 0];
			for (const [n, place] of places.entries()) {
				const turn = 2 * Math.PI * reachOf(place) + shifts[n];
				x += strengths[n] * Math.cos(turn);
				y += strengths[n] * Math.sin(turn);
			}
			return (x * x + y * y) / full;
		};
		const near = firstDrop(focus, 0, Math.round(focus / NEAR_STEP), (distance) => strengthFor((place) => distanceTo(distance * across - place, distance * along)));
		const far = firstDrop(1 / focus, 0, FAR_STEPS, (inverse) => strengthFor((place) => inverse === 0 ? -place * across : distanceTo(across / inverse - place, along / inverse) - 1 / inverse));
		return frozen({
			near: near ?? 0,
			far: far === null ? null : 1 / far
		});
	}
	// src/engine/wave.ts
	/** 素子の真上で、振れ幅を有限にする値（波長）。図の見た目のための仮の値（設計書 AD-14） */
	const SOFTENING = .05;
	/** `fieldAt` が受け付ける、原点からの横と奥行き（波長）。これより遠いと、波の山の位置を数で表しきれなくなっていく（設計書 3.9） */
	const FARTHEST$1 = 1e6;
	/** 距離の平方根に反比例して弱まる（PHY-01）。周波数によらない（PHY-10） */
	const amplitudeAt = (distance) => 1 / Math.sqrt(distance + SOFTENING);
	/** 切り替えてから elapsed の間に、波が distance より先まで進んだか。ちょうどの所は、まだとみなす（設計書 AD-07） */
	const hasArrived = (distance, elapsed) => ticksOver(distance) < elapsed;
	/** shiftsAt は、ある距離に届いている波の、素子ごとにずらした分 */
	function sumAt(setting, active, x, y, shiftsAt) {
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
			const angle = 2 * Math.PI * ratio * distance + shiftsAt(distance)[n] * Math.PI / 180;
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
		const now = shiftsOf(setting);
		const before = switching === null ? now : shiftsOf(setting, switching.from);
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
		const shifts = shiftsOf(setting);
		const root = positionOf((active - 1) / 2, setting);
		const [across, along] = [sinDegrees(angle), sinDegrees(90 - Math.abs(angle))];
		const toSide = VIEW.width / 2 - Math.sign(across) * root;
		const length = Math.min(toSide / Math.abs(across), VIEW.depth / along);
		const { cos, sin, aligned } = sumAt(setting, active, root + length * across, length * along, () => shifts);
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
	/** 位相を shift 度だけずらし、素子の強さを掛ける重み */
	function turnOf(shift, strength) {
		const angle = shift * Math.PI / 180;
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
		function addSteady(wave, strength, shift) {
			const [turnCos, turnSin] = turnOf(shift, strength);
			for (let index = 0; index < size; index += 1) {
				const a = wave.cos[index];
				const b = wave.sin[index];
				cos[index] = cos[index] + a * turnCos - b * turnSin;
				sin[index] = sin[index] + b * turnCos + a * turnSin;
			}
		}
		/** 切り替えの途中の波を足す。届いた所だけが、新しいずらし方になる（PHY-08） */
		function addSwitching(wave, strength, before, now, elapsed) {
			const [oldCos, oldSin] = turnOf(before, strength);
			const [newCos, newSin] = turnOf(now, strength);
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
				const { elements, spacing } = setting;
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
				const now = shiftsOf(setting);
				const before = switching === null ? null : shiftsOf(setting, switching.from);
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
					if (switching === null || before === null) addSteady(wave, strength, now[n]);
					else addSwitching(wave, strength, before[n], now[n], switching.elapsed);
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
	/** 強さを見る円の半径。十分に遠い所なら `null`。円の上の読み取りを確かめた範囲の外は、断る（設計書 9.4） */
	function distanceOf({ setting, distance = setting.focus }) {
		if (distance === void 0) return null;
		const { min, max } = RANGES.focus;
		if (!(distance >= min && distance <= max)) throw new RangeError(`強さを見る距離は ${min}〜${max} の数: ${distance}`);
		if (ratioOf(setting) !== 1) throw new RangeError("強さを見る距離を選べるのは、もとの周波数のときだけ");
		return distance;
	}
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
		const shifts = shiftsOf(setting);
		const pitch = pitchOf(setting);
		const strengths = strengthsOf(setting);
		const arrows = [];
		let x = 0;
		let y = 0;
		for (let n = 0; n < active; n += 1) {
			const path = 0 - 360 * pitch * n * sine;
			const shift = shifts[n] + 0;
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
	/** distance の円の上の、angle の向きの点での矢印。道のりも、ずらした分も、素子 0 とくらべる（PHY-15） */
	function arrowsAround({ setting, active }, distance, angle) {
		const spot = spotAt(distance, angle);
		const [shifts, strengths] = [shiftsOf(setting), strengthsOf(setting)];
		const reachOf = (n) => distanceTo(spot.x - positionOf(n, setting), spot.y);
		const nearest = reachOf(0);
		const arrows = [];
		let [x, y] = [0, 0];
		for (let n = 0; n < active; n += 1) {
			const path = 360 * (reachOf(n) - nearest) + 0;
			const shift = shifts[n] - shifts[0] + 0;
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
		const distance = distanceOf(emission);
		const arrows = distance === null ? arrowsToward(emission, sinDegrees(angle)) : arrowsAround(emission, distance, angle);
		return frozen({
			arrows,
			strength: strengthOf(arrows, emission.setting.elements)
		});
	}
	/** そろう向きの頂上から、初めの谷までの、隣どうしのずれ（度）。1 個だけなら、山も谷も無いので `null` */
	const valleyOf = ({ setting, active }) => shapeOf(setting, active)?.valley ?? null;
	/** 放射パターン。−90〜90° を 0.25° ごとの、721 個の強さ（PHY-03）。集めている間は、集めた距離での強さ（PHY-15） */
	function patternOf(emission) {
		const distance = distanceOf(emission);
		if (distance !== null) return aroundOf(emission.setting, emission.active, distance).strengths.slice();
		return Float64Array.from({ length: 721 }, (_, index) => strengthToward(emission, sinDegrees(index / 4 - 90)));
	}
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
	/** 強さが 0 になる向き。小さい順（設計書 4.3・7.4・9.4）。1 個だけなら、どの向きにも同じ強さなので、無い */
	function nullsOf(emission) {
		const { setting, active } = emission;
		const distance = distanceOf(emission);
		if (distance !== null) return aroundOf(setting, active, distance).zeros;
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
	/** ビームのほかの山は、いちばん近いものでも、頂上から 0.005° 離れている（付録 I.10）。これより近ければ、ビームの頂上そのもの */
	const SAME_PEAK = .001;
	/** 集めた距離の円の上で、集める点のほかに、素子の全部がそろう向き。素子が少ないと、あることがある。±90° の端も入れる（PHY-15、P107） */
	function alsoAligned(setting, focus, beam) {
		const { elements } = setting;
		const { peaks, strengths } = aroundOf(setting, elements, focus);
		const least = topOf({
			setting,
			active: elements
		}) * .999999999;
		const isNearEnd = (end) => peaks.some(({ angle }) => Math.abs(angle - end) < .25);
		const ends = [{
			angle: -90,
			strength: strengths[0]
		}, {
			angle: 90,
			strength: strengths.at(-1)
		}].filter(({ angle }) => !isNearEnd(angle));
		return [...peaks.filter(({ angle }) => Math.abs(angle - beam) > SAME_PEAK), ...ends].filter(({ strength }) => strength > least).map(({ angle }) => angle);
	}
	/** 集めた距離の円の上の、ビームのほかの山。小さい順。±90° の端は入れない（PHY-03） */
	const sidesAround = (setting, active, focus, beam) => aroundOf(setting, active, focus).peaks.filter(({ angle }) => Math.abs(angle - beam) > SAME_PEAK);
	/** 集めている間の、ビームのほかの山をすべて。いちばん強いものだけなら、`readingOf` の `side`。集めていなければ `null` */
	function sidesOf(setting, active) {
		const { focus, steer } = setting;
		return focus === void 0 || steer.by === "phase" ? null : frozen(sidesAround(setting, active, focus, steer.angle));
	}
	/** 集めた距離の円の上で読み取る値（PHY-15）。グレーティングローブの区分と、端に出かかっている強さだけは、遠くに向けたときのもの（P94） */
	function readingAround(setting, active, focus, beam) {
		const { phase, grating, spill } = readingOf({
			setting: atFar(setting),
			active
		});
		const others = sidesAround(setting, active, focus, beam);
		const strength = Math.max(...others.map((peak) => peak.strength));
		const top = topOf({
			setting,
			active
		});
		return frozen({
			phase,
			aligned: [beam, ...alsoAligned(setting, focus, beam)].sort((a, b) => a - b),
			main: active === 1 ? [] : [beam],
			width: widthAround(setting, active, focus, beam),
			side: others.length === 0 ? null : {
				angles: others.filter((peak) => peak.strength > strength - NEAR * top).map(({ angle }) => angle),
				strength
			},
			grating,
			spill,
			gathers: active === 1 ? null : true
		});
	}
	/** 放射パターンから読み取る値（PHY-03・04・15、DEF-02）。十分に遠い所か、集めた距離でのもの。ほかの距離では読み取らない */
	function readingOf(emission) {
		const { setting, active } = emission;
		const { spacing, steer } = setting;
		if (setting.focus !== void 0 && steer.by === "angle") return readingAround(setting, active, setting.focus, steer.angle);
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
	const isSameSetting = (a, b) => a.elements === b.elements && a.spacing === b.spacing && ratioOf(a) === ratioOf(b) && (a.edge ?? 100) === (b.edge ?? 100) && a.focus === b.focus && isSameSteer(a.steer, b.steer);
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
			...atFar(state.setting),
			steer
		});
		if (state.switching !== null) return refused("switching");
		if (ratioOf(setting) !== 1) return refused("frequency");
		if (state.setting.focus !== void 0) return refused("focus");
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
		},
		{
			id: "focus-1",
			state: {
				setting: {
					elements: 12,
					spacing: .6,
					steer: {
						by: "angle",
						angle: 0
					}
				},
				active: 12,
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
	exports.atFar = atFar;
	exports.atOriginal = atOriginal;
	exports.changeActive = changeActive;
	exports.changeSetting = changeSetting;
	exports.createFieldGrid = createFieldGrid;
	exports.currentOf = currentOf;
	exports.decibelsOf = decibelsOf;
	exports.depthOf = depthOf;
	exports.emissionsOf = emissionsOf;
	exports.endOfSwitch = endOfSwitch;
	exports.fieldAt = fieldAt;
	exports.isSamePhase = isSamePhase;
	exports.leadsOf = leadsOf;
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
	exports.shiftsOf = shiftsOf;
	exports.sidesOf = sidesOf;
	exports.spotAt = spotAt;
	exports.startSwitch = startSwitch;
	exports.step = step;
	exports.stepBack = stepBack;
	exports.strengthsOf = strengthsOf;
	exports.topOf = topOf;
	exports.valleyOf = valleyOf;
	exports.waveWeights = waveWeights;
	exports.wrapDegrees = wrapDegrees;
	return exports;
})({});
