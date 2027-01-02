import { memo, useMemo } from 'react';
import { atEven, atFar, atOriginal, type Emissions } from '../../engine';
import { fixed, signed } from '../../text/format';
import type { Size } from '../hooks/use-size';
import type { Point } from '../model/plot';
import { patternLineOf, pointToward, polarFrameOf, reachOf, RINGS, SPOKES } from '../model/polar';
import { Stage } from './Stage';

interface PatternFigureProps {
  readonly emissions: Emissions;
  /** 見る向き（度） */
  readonly angle: number;
  readonly onLook?: ((angle: number) => void) | undefined;
  readonly isSmall: boolean;
  /** 読み上げの名前 */
  readonly name: string;
}

/** 放射パターン（PHY-03・08、4.7）。いまを塗りと実線で、切り替えの前を破線で描く */
export function PatternFigure({ emissions, angle, onLook, isSmall, name }: PatternFigureProps) {
  return (
    <Stage name={name} onLook={onLook} originIn={({ width, height, rootText }) => polarFrameOf(width, height, rootText / 16, isSmall).center}>
      {(size) => <Picture emissions={emissions} angle={angle} isSmall={isSmall} size={size} />}
    </Stage>
  );
}

interface PictureProps extends Pick<PatternFigureProps, 'emissions' | 'angle' | 'isSmall'> {
  readonly size: Size;
}

/** 時刻だけが進む間は、描き直さない */
const Picture = memo(function Picture({ emissions: { before, now }, angle, isSmall, size }: PictureProps) {
  const old = useMemo(() => {
    const usual = atOriginal(atEven(now.setting));
    if (before !== null) return patternLineOf(before);
    const { focus } = now.setting;
    if (focus !== undefined) return patternLineOf({ setting: atFar(now.setting), active: now.active, distance: focus }); // 集めないときの、同じ距離での強さ（9.5）
    return usual === now.setting ? null : patternLineOf({ ...now, setting: usual });
  }, [before, now]);
  const line = useMemo(() => patternLineOf(now), [now]);
  const { center, radius, letter, rings, spokes } = polarFrameOf(size.width, size.height, size.rootText / 16, isSmall);
  const place = ({ x, y }: Point): string => `${(center.x + x * radius).toFixed(1)} ${(center.y - y * radius).toFixed(1)}`;
  const pathOf = (points: readonly Point[]): string => `M${points.map(place).join('L')}`;
  return (
    <svg width={size.width} height={size.height} fontSize={letter} className="absolute top-0 left-0">
      {RINGS.map((ring) => {
        const reach = reachOf(ring);
        return <path key={ring} d={`M${place({ x: -reach, y: 0 })}A${reach * radius} ${reach * radius} 0 0 1 ${place({ x: reach, y: 0 })}`} fill="none" className="stroke-line" />;
      })}
      {SPOKES.map((spoke) => (
        <path key={spoke} d={`M${place({ x: 0, y: 0 })}L${place(pointToward(spoke, 1))}`} className="stroke-line" />
      ))}
      {old === null ? null : <path data-part="before" d={pathOf(old)} fill="none" className="stroke-muted" strokeWidth={1.5} strokeDasharray="4 3" />}
      <path data-part="pattern" d={`${pathOf(line)}Z`} fillOpacity={0.3} className="fill-arrow stroke-arrow" strokeWidth={isSmall ? 1.5 : 2} strokeLinejoin="round" />
      <path data-part="look" d={`M${place({ x: 0, y: 0 })}L${place(pointToward(angle, 1))}`} className="stroke-here" strokeWidth={isSmall ? 1.5 : 2} strokeDasharray="6 5" />
      {rings.map((ring) => (
        <text key={ring} x={center.x + reachOf(ring) * radius - 3} y={center.y - 3} textAnchor="end" fontSize={letter * 0.85} className="fill-muted stroke-panel" strokeWidth={3} paintOrder="stroke">
          {ring === 0 ? '0 dB' : fixed(ring)}
        </text>
      ))}
      {spokes.map((spoke) => {
        const { x, y } = pointToward(spoke, 1);
        return (
          <text key={spoke} x={center.x + x * (radius + letter * 0.95)} y={center.y - y * (radius + letter * 0.7) + (Math.abs(spoke) === 90 ? 0 : letter * 0.2)} textAnchor={spoke === 0 ? 'middle' : spoke < 0 ? 'end' : 'start'} className="fill-muted">
            {signed(spoke)}°
          </text>
        );
      })}
    </svg>
  );
});
