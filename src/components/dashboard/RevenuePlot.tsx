import { useEffect, useId, useRef, useState } from 'react';

interface RevenuePlotProps {
  rows: { label: string; value: number }[];
}

const compact = new Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 1 });
const rupiah = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 2, minimumFractionDigits: 0 });

export default function RevenuePlot({ rows }: RevenuePlotProps) {
  const plotRef = useRef<HTMLDivElement>(null);
  const gradientId = useId();
  const [{ width, height }, setSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const plot = plotRef.current;

    if (!plot) return;

    const observer = new ResizeObserver(([{ contentRect }]) => {
      setSize({ width: contentRect.width, height: contentRect.height });
    });

    observer.observe(plot);

    return () => observer.disconnect();
  }, []);

  const left = 65;
  const right = width - 26;
  const top = 14;
  const bottom = height - 27;
  const values = rows.map(row => row.value);
  const high = Math.max(0, ...values);
  const low = Math.min(0, ...values);
  const plotWidth = right - left;
  const valueY = (value: number) => top + (high - value) / (high - low) * (bottom - top);
  const points = rows.map((row, index) => ({
    ...row,
    x: left + plotWidth * (rows.length > 1 ? index / (rows.length - 1) : 0.5),
    y: valueY(row.value),
  }));
  const line = points.map(({ x, y }, index) => `${index === 0 ? 'M' : 'L'} ${x} ${y}`).join(' ');
  const baseline = valueY(0);
  const labelStep = Math.max(1, Math.ceil(48 * (points.length - 1) / Math.max(1, plotWidth)));
  const labelIntervals = Math.max(1, Math.floor((points.length - 1) / labelStep));
  const axisLabels = points.length < 2 ? points : Array.from({ length: labelIntervals + 1 }, (_, index) =>
    points[Math.round(index * (points.length - 1) / labelIntervals)]);

  return (
    <div ref={plotRef} className="h-52 min-w-0 @min-[34rem]:h-60">
      {plotWidth > 0 && (
        <svg viewBox={`0 0 ${width} ${height}`} className="block size-full" role="group" aria-label="Grafik pendapatan dalam rupiah">
          <defs>
            <linearGradient id={gradientId} x2="0%" y2="100%">
              <stop offset="0%" stopColor="var(--color-secondary)" stopOpacity="0.2" />
              <stop offset="100%" stopColor="var(--color-secondary)" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {[high, (high + low) / 2, low].map((value, index) => {
            const y = valueY(value);

            return (
              <g key={index} aria-hidden="true">
                <line x1={left} x2={right} y1={y} y2={y} stroke="var(--color-border)" strokeDasharray="4 4" />
                <text x={left - 8} y={y} dy="0.32em" textAnchor="end" className="fill-muted-light text-xs">
                  {`Rp ${compact.format(value)}`}
                </text>
              </g>
            );
          })}

          <path d={`${line} L ${points[points.length - 1].x} ${baseline} H ${points[0].x} Z`} fill={`url(#${gradientId})`} />
          <path d={line} fill="none" stroke="var(--color-secondary)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />

          {axisLabels.map(({ x, label }) => (
            <text key={label} x={x} y={height - 7} textAnchor="middle" aria-hidden="true" className="fill-muted-light text-xs">
              {label}
            </text>
          ))}

          {points.map(({ x, y, label, value }) => {
            const amount = rupiah.format(value);
            const tooltipWidth = 142;

            return (
              <g key={label} tabIndex={0} role="img" aria-label={`${label}, ${amount}`} className="group/dot outline-none">
                <circle cx={x} cy={y} r="9" fill="transparent" />
                <circle cx={x} cy={y} r="4" strokeWidth="2" className="fill-surface stroke-secondary group-hover/dot:fill-secondary group-focus/dot:fill-secondary" />
                <foreignObject
                  x={Math.max(0, Math.min(width - tooltipWidth, x - tooltipWidth / 2))}
                  y={y < 52 ? y + 9 : y - 49}
                  width={tooltipWidth}
                  height="40"
                  aria-hidden="true"
                  className="pointer-events-none opacity-0 group-hover/dot:opacity-100 group-focus/dot:opacity-100"
                >
                  <div className="mx-auto w-fit rounded-md bg-primary px-2 py-1 text-center text-xs leading-tight text-on-solid">
                    <div>{label}</div>
                    <div className="font-semibold">{amount}</div>
                  </div>
                </foreignObject>
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
}
