import { phaseOf, type Range, RANGES, TICKS_PER_PERIOD } from '../../engine';
import { type Look, LOOK_RANGE, seenOf, stepOf, targetOf } from '../../explain';
import type { Text } from '../../text';
import { degrees, fixed } from '../../text/format';
import type { PlayerHandle } from '../hooks/use-player';
import { SLIDERS, SPEEDS, UNITS } from '../model/player';
import { Button, Segments } from './Button';
import { Slider } from './Slider';

interface ControlPanelProps extends Pick<PlayerHandle, 'player' | 'act'> {
  readonly look: Look;
  readonly onLook: (look: Look) => void;
  /** 狭い窓で、「ほかの操作」を開いているか */
  readonly isOpen: boolean;
  readonly onOpen: (isOpen: boolean) => void;
  readonly text: Text;
}

const GROUP = 'flex max-w-full flex-wrap items-center gap-1.5 text-xs whitespace-nowrap text-muted';

interface Row {
  readonly range: Range;
  readonly value: number;
  readonly written: string;
  readonly spoken?: string;
  readonly isDerived?: boolean;
  readonly isBlocked?: boolean;
}

/** 操作の欄の、設定を変える 5 本のスライダーに出すもの（DEF-01・02・04・05） */
function rowsOf({ player: { state }, text }: Pick<ControlPanelProps, 'player' | 'text'>): Readonly<Record<(typeof SLIDERS)[number], Row>> {
  const { setting, active } = state;
  const { elements, spacing, steer } = setting;
  const step = stepOf(setting); // 集めている間は、素子ごとに違う
  const phase = step ?? phaseOf(spacing, steer);
  const angle = targetOf(setting);
  const { min, max } = RANGES.angle;
  const isByAngle = steer.by === 'angle';
  return {
    angle: {
      range: RANGES.angle,
      value: Math.round(Math.max(min, Math.min(max, angle ?? 0))),
      written: angle === null ? text.none : degrees(angle),
      isDerived: !isByAngle,
    },
    phase: { range: RANGES.phase, value: Math.round(phase), ...(step === null ? { written: text.variesShort, spoken: text.varies } : { written: degrees(phase) }), isDerived: isByAngle, isBlocked: setting.focus !== undefined },
    spacing: { range: RANGES.spacing, value: spacing, written: fixed(spacing, 2), spoken: text.wavelengths(fixed(spacing, 2)) },
    elements: { range: RANGES.elements, value: elements, written: String(elements) },
    active: { range: { min: 1, max: elements, step: 1 }, value: active, written: text.outOf(active, elements) },
  };
}

/** 操作（UI-06）。狭い窓では、いつも要るもののほかを畳む（4.5） */
export function ControlPanel({ player, act, look, onLook, isOpen, onOpen, text }: ControlPanelProps) {
  const t = text.controls;
  const { state, session, isRunning, isAtStart, speed, unit } = player;
  const { tick, switching, active, setting } = state;
  const rows = rowsOf({ player, text });
  const { angle } = seenOf({ setting, active }, look);
  const inWide = isOpen ? '' : 'max-md:hidden';
  const periods = fixed((switching?.elapsed ?? tick) / TICKS_PER_PERIOD, 2);

  return (
    <section aria-label={t.title} className="controls relative flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-md border border-line bg-panel px-2.5 py-1.5">
      <div className="flex flex-wrap gap-1.5">
        {/* 字が替わっても、隣がずれない幅 */}
        <Button tone="run" className="min-w-22" onClick={() => act((p) => (isRunning ? p.pause() : p.run()))}>
          {isRunning ? t.pause : t.run}
        </Button>
        {/* 動いている間は、押せば止まるので、いつでも押せる */}
        <Button why={!isRunning && session.position === 0 ? t.why.atStart : undefined} onClick={() => act((p) => p.stepBack())}>
          {t.stepBack}
        </Button>
        <Button why={unit === 'element' && active === setting.elements ? t.why.allActive : undefined} onClick={() => act((p) => p.step())}>
          {t.step}
        </Button>
      </div>
      <div className={GROUP} title={t.unitNote}>
        <span aria-hidden="true">{t.unit}</span>
        <Segments label={t.unit} current={unit} choices={UNITS.map((key) => ({ key, label: t.units[key], why: key === 'period' && switching === null ? t.why.notSwitching : undefined }))} onChoose={(key) => act((p) => p.setUnit(key))} />
        {unit === 'element' ? (
          <Button why={active === 1 ? t.why.onlyOne : undefined} note={t.oneNote} onClick={() => act((p) => p.startAtOne())}>
            {t.one}
          </Button>
        ) : null}
      </div>
      <button type="button" aria-expanded={isOpen} onClick={() => onOpen(!isOpen)} className="rounded border border-line px-2 py-1 text-sm font-semibold hover:bg-raised md:hidden">
        {t.more}
      </button>
      <div className={`${GROUP} ${inWide}`}>
        <span aria-hidden="true">{t.speed}</span>
        <Segments label={`${t.speed} ${t.periods}`} current={speed} choices={SPEEDS.map((key) => ({ key, label: t.speeds[key] }))} onChoose={(key) => act((p) => p.setSpeed(key))} />
        <span aria-hidden="true">{t.periods}</span>
      </div>
      <Button className={inWide} why={isAtStart ? t.why.isFirst : undefined} note={t.resetNote} onClick={() => act((p) => p.reset())}>
        {t.reset}
      </Button>
      <p className="ml-auto max-w-full font-mono text-[0.8125rem] font-semibold text-here tabular-nums">{switching === null ? t.time(periods) : t.sinceSwitch(periods)}</p>
      <div className="sliders">
        {SLIDERS.map((key) => (
          <Slider key={key} label={text.sliders[key]} {...rows[key]} className={key === 'angle' || key === 'phase' ? '' : inWide} onHold={() => act((p) => p.hold(key))} onSlide={(value) => act((p) => p.slide(key, value))} onRelease={() => act((p) => p.release(key))} />
        ))}
        {/* 見え方なので、記録に残らず、ほかのスライダーを動かしている間も動く */}
        <Slider label={text.sliders.look} range={LOOK_RANGE} value={Math.round(angle)} written={degrees(angle)} className={inWide} onSlide={onLook} />
      </div>
    </section>
  );
}
