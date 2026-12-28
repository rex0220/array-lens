import { memo } from 'react';
import { arrowsAt, type Emission } from '../../engine';
import type { Size } from '../hooks/use-size';
import { arrowBetween, chainOf, chainPlacerOf, WIDTHS } from '../model/chain';
import type { Point } from '../model/plot';
import { Stage } from './Stage';

interface ArrowsFigureProps {
  /** 切り替えの間は、後の向き */
  readonly emission: Emission;
  /** 見る向き（度） */
  readonly angle: number;
  readonly isSmall: boolean;
  /** 読み上げの名前 */
  readonly name: string;
}

/** 矢印の足し算（PHY-09、UI-04、4.8） */
export function ArrowsFigure({ emission, angle, isSmall, name }: ArrowsFigureProps) {
  return (
    <Stage name={name} originIn={() => ({ x: 0, y: 0 })}>
      {(size) => <Picture emission={emission} angle={angle} isSmall={isSmall} size={size} />}
    </Stage>
  );
}

interface PictureProps extends Omit<ArrowsFigureProps, 'name'> {
  readonly size: Size;
}

/** 時刻だけが進む間は、描き直さない */
const Picture = memo(function Picture({ emission, angle, isSmall, size: { width, height } }: PictureProps) {
  const chain = chainOf(arrowsAt(emission, angle));
  const points = chain.map(chainPlacerOf(width, height, emission.setting.elements, chain, isSmall));
  const [first, last] = [points[0]!, points.at(-1)!];
  const { each, sum } = isSmall ? WIDTHS.small : WIDTHS;
  return (
    <svg width={width} height={height} className="absolute top-0 left-0">
      {/* 和を先に描く。まっすぐ並んだときも、1 本ずつの矢印が上に見える */}
      <g opacity={0.55} className="fill-here stroke-here" data-part="sum">
        <Arrow from={first} to={last} width={sum} />
      </g>
      <g className="fill-arrow stroke-arrow">
        {points.slice(1).map((tip, n) => (
          <g key={n} data-part="arrow">
            <Arrow from={points[n]!} to={tip} width={each} />
          </g>
        ))}
      </g>
      <circle cx={first.x} cy={first.y} r={isSmall ? 2.5 : 3.5} className="fill-ink" />
    </svg>
  );
});

/** 矢印 1 本。短すぎて向きが分からなければ、点にする */
function Arrow({ from, to, width }: { readonly from: Point; readonly to: Point; readonly width: number }) {
  const shape = arrowBetween(from, to, width);
  if (shape === null) return <circle cx={to.x} cy={to.y} r={4} stroke="none" />;
  const at = ({ x, y }: Point): string => `${x.toFixed(1)} ${y.toFixed(1)}`;
  return (
    <>
      <path d={`M${at(shape.from)}L${at(shape.neck)}`} strokeWidth={width} />
      <path d={`M${shape.head.map(at).join('L')}Z`} stroke="none" />
    </>
  );
}
