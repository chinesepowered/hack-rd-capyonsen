// A pool seen from above: stone rim (or a cedar tub for the little pool),
// water with ripples, and steam over the hot pool.

import { useMemo } from 'react';
import type { PoolId } from '../../shared/layout';
import { createRng } from '../../shared/rng';

const WATER: Record<PoolId, { fill: string; deep: string }> = {
  hot: { fill: '#4f9f98', deep: '#3d8780' },
  warm: { fill: '#64b5ab', deep: '#4f9e94' },
  yuzu: { fill: '#7ab991', deep: '#62a37a' },
  little: { fill: '#71c0c5', deep: '#58a9ae' },
};

type Stone = { x: number; y: number; rx: number; ry: number; rot: number; fill: string };

function stonesAround(id: string, w: number, h: number, rim: number): Stone[] {
  const rng = createRng(`stones:${id}:${w}x${h}`);
  const shades = ['#b3aa9b', '#a39a8b', '#c0b8aa', '#968d7f', '#aea595'];
  const stones: Stone[] = [];
  const inset = rim / 2;
  const corner = Math.min(w, h) * 0.22;
  const step = Math.max(10, rim * 0.95);
  const edge = (x1: number, y1: number, x2: number, y2: number): void => {
    const len = Math.hypot(x2 - x1, y2 - y1);
    const count = Math.max(1, Math.round(len / step));
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count;
      stones.push({
        x: x1 + (x2 - x1) * t + (rng.next() - 0.5) * 2,
        y: y1 + (y2 - y1) * t + (rng.next() - 0.5) * 2,
        rx: rim * (0.5 + rng.next() * 0.16),
        ry: rim * (0.4 + rng.next() * 0.12),
        rot: (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI + (rng.next() - 0.5) * 24,
        fill: rng.pick(shades),
      });
    }
  };
  edge(inset + corner, inset, w - inset - corner, inset);
  edge(w - inset, inset + corner, w - inset, h - inset - corner);
  edge(w - inset - corner, h - inset, inset + corner, h - inset);
  edge(inset, h - inset - corner, inset, inset + corner);
  const corners: [number, number][] = [
    [inset + corner * 0.42, inset + corner * 0.42],
    [w - inset - corner * 0.42, inset + corner * 0.42],
    [w - inset - corner * 0.42, h - inset - corner * 0.42],
    [inset + corner * 0.42, h - inset - corner * 0.42],
  ];
  for (const [x, y] of corners) {
    stones.push({ x, y, rx: rim * 0.62, ry: rim * 0.5, rot: rng.int(180), fill: rng.pick(shades) });
  }
  return stones;
}

type Props = {
  id: PoolId;
  width: number;
  height: number;
  rim: number;
  steam: boolean;
  /** Spots (in px) where floating yuzu may sit without covering seats. */
  floatSpots?: [number, number][];
};

export function PoolTub({ id, width, height, rim, steam, floatSpots = [] }: Props) {
  const stones = useMemo(() => stonesAround(id, width, height, rim), [id, width, height, rim]);
  const water = WATER[id];
  const radius = Math.min(width, height) * 0.24;
  const wooden = id === 'little';
  return (
    <svg
      className="pool-tub"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
      focusable="false"
    >
      {wooden ? (
        <g>
          <rect x="1" y="1" width={width - 2} height={height - 2} rx={radius + 4} fill="#c88f55" stroke="#8d5a2e" strokeWidth="2" />
          {Array.from({ length: Math.floor(width / 12) }, (_, i) => (
            <path
              key={i}
              d={`M${8 + i * 12} 2 v${rim - 2} M${8 + i * 12} ${height - rim} v${rim - 2}`}
              stroke="#a8713f"
              strokeWidth="1.4"
            />
          ))}
          <rect x={rim * 0.42} y={rim * 0.42} width={width - rim * 0.84} height={height - rim * 0.84} rx={radius} fill="none" stroke="#e2b07a" strokeWidth="2" />
        </g>
      ) : (
        <rect x="2" y="2" width={width - 4} height={height - 4} rx={radius + 6} fill="#9c9384" />
      )}
      <rect
        x={rim * 0.7}
        y={rim * 0.7}
        width={width - rim * 1.4}
        height={height - rim * 1.4}
        rx={radius}
        fill={water.fill}
      />
      <rect
        x={rim * 0.7}
        y={rim * 0.7}
        width={width - rim * 1.4}
        height={height - rim * 1.4}
        rx={radius}
        fill="url(#ripples)"
      />
      <rect
        x={rim * 0.7 + 3}
        y={rim * 0.7 + 3}
        width={width - rim * 1.4 - 6}
        height={height - rim * 1.4 - 6}
        rx={Math.max(4, radius - 3)}
        fill="none"
        stroke={water.deep}
        strokeWidth="3"
        opacity="0.55"
      />
      {!wooden &&
        stones.map((s, i) => (
          <ellipse
            key={i}
            cx={s.x}
            cy={s.y}
            rx={s.rx}
            ry={s.ry}
            fill={s.fill}
            stroke="#7d7568"
            strokeWidth="0.8"
            transform={`rotate(${s.rot} ${s.x} ${s.y})`}
          />
        ))}
      {id === 'yuzu' &&
        floatSpots.map(([x, y], i) => (
          <g key={i} className="float-yuzu" style={{ animationDelay: `${i * 0.9}s` }}>
            <circle cx={x} cy={y} r={Math.max(4, rim * 0.34)} fill="#f3b73a" stroke="#cf8e1f" strokeWidth="1" />
            <path d={`M${x} ${y - rim * 0.34} q2 -3 5 -1`} stroke="#5f9d5b" strokeWidth="1.6" fill="none" />
          </g>
        ))}
      {steam && (
        <g className="steam" stroke="#ffffff" strokeWidth="3" fill="none" strokeLinecap="round">
          <path d={`M${width * 0.3} ${height * 0.62} q-6 -10 0 -20 q6 -10 0 -20`} />
          <path d={`M${width * 0.55} ${height * 0.66} q-6 -10 0 -20 q6 -10 0 -20`} />
          <path d={`M${width * 0.78} ${height * 0.6} q-6 -10 0 -20 q6 -10 0 -20`} />
        </g>
      )}
    </svg>
  );
}
