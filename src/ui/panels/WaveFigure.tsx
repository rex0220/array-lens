import { type ComponentProps, type ReactNode, useId, useLayoutEffect, useRef } from 'react';
import { ratioOf, type State, strengthsOf } from '../../engine';
import type { Show } from '../../share/view';
import type { Text } from '../../text';
import { type PlayerHandle, useShown } from '../hooks/use-player';
import type { Size } from '../hooks/use-size';
import { createPainter } from '../model/paint';
import { dialsOf, focusMarkOf, type FocusMark, type Frame, frameOf, frontOf, lookLineOf, placesOf, type Point } from '../model/plot';
import { Stage } from './Stage';

/** 計算する画素（AD-16）。欄の大きさに合わせて、CSS で引き伸ばす */
const [COLUMNS, ROWS] = [540, 400];

/** 波の絵を、Canvas に描く */
export type Brush = (canvas: HTMLCanvasElement, state: State, show: Show) => void;

/** 計算の作業場は大きいので、画面に 1 つだけ作り、図を入れ替えても使い続ける */
export function createBrush(): Brush {
  const painter = createPainter(COLUMNS, ROWS);
  const image = new ImageData(painter.pixels, COLUMNS, ROWS);
  return (canvas, state, show) => {
    painter.paint(state, show);
    canvas.getContext('2d')?.putImageData(image, 0, 0);
  };
}

interface WaveFigureProps {
  readonly handle: PlayerHandle;
  readonly brush: Brush;
  readonly show: Show;
  /** 見る向き（度） */
  readonly angle: number;
  readonly onLook?: ((angle: number) => void) | undefined;
  readonly isSmall: boolean;
  /** 読み上げの名前 */
  readonly name: string;
  readonly text: Text;
}

/** 波の図（UI-02・05・07、4.6）。絵だけを Canvas に描き、線と文字は SVG で重ねる（AD-18） */
export function WaveFigure({ handle, brush, show, angle, onLook, isSmall, name, text }: WaveFigureProps) {
  const { state, isRunning } = useShown(handle);
  const frameIn = ({ width, height, rootText }: Size): Frame => frameOf(width, height, rootText / 16, state.setting.elements, isSmall);
  return (
    <Stage name={name} onLook={onLook} originIn={(size) => placerOf(frameIn(size))(lookLineOf(state, angle)[0])}>
      {(size) => (
        <>
          <WaveCanvas brush={brush} state={state} show={show} className="absolute" style={placeOf(frameIn(size))} />
          <Overlay state={state} isRunning={isRunning} angle={angle} isSmall={isSmall} frame={frameIn(size)} size={size} text={text} />
        </>
      )}
    </Stage>
  );
}

/** 波長での位置を、欄の中のピクセルにする */
const placerOf =
  ({ left, top, width, height, scale }: Frame) =>
  ({ x, y }: Point): Point => ({ x: left + width / 2 + x * scale, y: top + height - y * scale });

const placeOf = ({ left, top, width, height }: Frame) => ({ left, top, width, height });

interface WaveCanvasProps extends Pick<ComponentProps<'canvas'>, 'className' | 'style'> {
  readonly brush: Brush;
  readonly state: State;
  readonly show: Show;
}

/** 波の絵。状態か見せ方が替わったときに、1 回だけ描く */
export function WaveCanvas({ brush, state, show, className, style }: WaveCanvasProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    if (canvas.current !== null) brush(canvas.current, state, show);
  }, [brush, state, show]);
  return <canvas ref={canvas} width={COLUMNS} height={ROWS} className={className} style={style} />;
}

interface OverlayProps {
  readonly state: State;
  readonly isRunning: boolean;
  readonly angle: number;
  readonly isSmall: boolean;
  readonly frame: Frame;
  readonly size: Size;
  readonly text: Text;
}

/** 重ねるもの: 見る向きの破線、切り替えの点線、目盛り、素子の点とダイヤル。小さい図では、破線と点線だけ */
function Overlay({ state, isRunning, angle, isSmall, frame, size, text }: OverlayProps) {
  const clip = useId();
  const zoom = size.rootText / 16;
  const { scale, left, top, width, height } = frame;
  const placed = placerOf(frame);
  const place = (point: Point): string => {
    const { x, y } = placed(point);
    return `${x.toFixed(1)} ${y.toFixed(1)}`;
  };
  const [root, far] = lookLineOf(state, angle);
  const front = isRunning ? [] : frontOf(state); // 動いている間は出さない（AD-19）
  const reach = front[0]?.radius ?? 0;
  const mark = focusMarkOf(state);
  return (
    <svg width={size.width} height={size.height} fontSize={11.5 * zoom} className="absolute top-0 left-0">
      <clipPath id={clip}>
        <rect x={left} y={top} width={width} height={height} />
      </clipPath>
      <path data-part="look" d={`M${place(root)}L${place(far)}`} className="stroke-here" strokeWidth={isSmall ? 1.5 : 2} strokeDasharray="6 5" />
      {mark === null ? null : (
        <g clipPath={`url(#${clip})`}>
          <path data-part="circle" d={`M${place({ x: -mark.radius, y: 0 })}A${mark.radius * scale} ${mark.radius * scale} 0 0 1 ${place({ x: mark.radius, y: 0 })}`} fill="none" className="stroke-ink" strokeOpacity={0.55} strokeWidth={isSmall ? 1 : 1.25} />
        </g>
      )}
      {mark === null || mark.spot === null ? null : <Spot at={placed(mark.spot)} isSmall={isSmall} />}
      {front.length === 0 ? null : (
        <g clipPath={`url(#${clip})`}>
          <path data-part="front" d={front.map(({ radius, from, to }) => `M${place(from)}A${radius * scale} ${radius * scale} 0 0 1 ${place(to)}`).join('')} fill="none" className="stroke-ink" strokeWidth={1.5} strokeDasharray="2 4" />
        </g>
      )}
      {isSmall ? null : (
        <>
          {/* 図の中に、字が入るときだけ */}
          {reach === 0 || reach > 18.5 || width < 300 * zoom ? null : (
            <Note at={placed({ x: 0, y: reach })} anchor="middle">
              {text.wave.front}
            </Note>
          )}
          {mark === null ? null : <MarkNote mark={mark} placed={placed} zoom={zoom} text={text} />}
          <Dials state={state} frame={frame} across={(x) => placed({ x, y: 0 }).x} />
          <path d={`M${place({ x: 8, y: 0.7 })}L${place({ x: 13, y: 0.7 })}M${place({ x: 8, y: 0.4 })}L${place({ x: 8, y: 1 })}M${place({ x: 13, y: 0.4 })}L${place({ x: 13, y: 1 })}`} className="stroke-ink" strokeWidth={1.5} />
          {width < 230 * zoom ? null : (
            <Note at={placed({ x: 13.2, y: 0.9 })} anchor="end">
              {ratioOf(state.setting) === 1 ? text.wavelengths('5') : text.wave.scale}
            </Note>
          )}
        </>
      )}
    </svg>
  );
}

/** 集める点の輪。どの色の上でも見えるように、縁を付ける */
function Spot({ at: { x, y }, isSmall }: { readonly at: Point; readonly isSmall: boolean }) {
  const [radius, line] = isSmall ? [4, 1.75] : [7, 2.25];
  return (
    <g data-part="spot" fill="none">
      <circle cx={x} cy={y} r={radius} className="stroke-canvas" strokeWidth={line * 2} />
      <circle cx={x} cy={y} r={radius} className="stroke-ink" strokeWidth={line} />
    </g>
  );
}

/** 集める点の横の字。点が図の外なら、ビームの線が図から出る所に、この先だと書く（UI-24） */
function MarkNote({ mark: { spot, exit }, placed, zoom, text }: { readonly mark: FocusMark; readonly placed: (point: Point) => Point; readonly zoom: number; readonly text: Text }) {
  if (spot === null) {
    return (
      <Note at={placed(exit)} anchor={exit.x > 0 ? 'end' : 'start'}>
        {text.wave.beyond}
      </Note>
    );
  }
  const { x, y } = placed(spot);
  const isRight = spot.x > 5; // 右に書くと、図からはみ出す
  return (
    <Note at={{ x: x + (isRight ? -12 : 12) * zoom, y: y + 9 * zoom }} anchor={isRight ? 'end' : 'start'}>
      {text.wave.spot}
    </Note>
  );
}

/** 絵の上に書く字。点の少し上に置く。どの色の上でも読めるように縁を付ける */
function Note({ at: { x, y }, anchor, children }: { readonly at: Point; readonly anchor: 'start' | 'middle' | 'end'; readonly children: ReactNode }) {
  return (
    <text x={x} y={y - 5} textAnchor={anchor} className="fill-ink stroke-canvas" strokeWidth={3} paintOrder="stroke">
      {children}
    </text>
  );
}

/** 素子の点と、ダイヤル。隣との針の差が、位相差になる */
function Dials({ state, frame, across }: { readonly state: State; readonly frame: Frame; readonly across: (x: number) => number }) {
  const { left, top, width, height, gap, dial, dialTop } = frame;
  const places = placesOf(state.setting);
  const strengths = strengthsOf(state.setting);
  const base = top + height;
  return dialsOf(state).map((turn, n) => {
    const x = across(places[n]!);
    const center = left + width / 2 + (n - (places.length - 1) / 2) * gap;
    const angle = ((turn ?? 0) * Math.PI) / 180;
    const hand = dial * 0.95 * strengths[n]!;
    const line = turn === null ? 'stroke-line' : 'stroke-ink';
    return (
      <g key={n} data-part="dial" data-on={turn !== null}>
        <path d={`M${x} ${base}L${center} ${dialTop - dial}`} className="stroke-line" />
        <circle cx={x} cy={base} r={2.5} className={turn === null ? 'fill-line' : 'fill-ink'} />
        <circle cx={center} cy={dialTop} r={dial} fill={turn === null ? 'none' : heightColor(Math.cos(angle))} className={line} />
        {turn === null ? null : <path data-part="needle" d={`M${center} ${dialTop}L${center + hand * Math.sin(angle)} ${dialTop - hand * Math.cos(angle)}`} className="stroke-ink" strokeWidth={2} />}
      </g>
    );
  });
}
/** ダイヤルの地。山に近いほど橙、谷に近いほど青 */
const heightColor = (height: number): string => `color-mix(in srgb, var(--color-${height > 0 ? 'crest' : 'trough'}) ${(Math.abs(height) * 60).toFixed(0)}%, var(--color-raised))`;
