import {
  Award
} from 'lucide-react';
import { useState } from 'react';
import type { DashboardViewProps } from './dashboardTypes';

interface ServiceMixChartProps {
  topServices: NonNullable<DashboardViewProps['topServices']>;
  successTransactionsCount: number;
}

export default function ServiceMixChart({ topServices, successTransactionsCount }: ServiceMixChartProps) {
  const [hoveredSlice, setHoveredSlice] = useState<number | null>(null);

  // SVG Chart Dimensions & Computations
  const size = 160;
  const strokeWidth = 16;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  // Compute offset for donut slices
  let accumulatedPercentage = 0;

  return (
    <div className="bg-surface rounded-2xl p-4 sm:p-6 min-w-0 border border-border shadow-premium-sm flex flex-col justify-between">
      <div>
        <div className="flex justify-between items-center mb-4 border-b border-border pb-3">
          <h3 className="text-sm font-bold text-primary flex items-center gap-1.5">
            <Award className="w-4 h-4 text-secondary" />
            Layanan Terfavorit
          </h3>
        </div>

        <div className="flex flex-col items-center justify-center">
          <div className="relative w-36 h-36 mb-4">
            <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="transform -rotate-90 w-full h-full">
              <circle
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="transparent"
                stroke="var(--color-surface-container)"
                strokeWidth={strokeWidth}
              />
              {/* Reset accumulated percentage */}
              {((): null => {
                accumulatedPercentage = 0;

                return null;
              })()}
              {topServices.map((item, idx) => {
                const dashArray = (item.percentage / 100) * circumference;
                const dashOffset = circumference - (accumulatedPercentage / 100) * circumference;

                accumulatedPercentage += item.percentage;

                const isHovered = hoveredSlice === idx;

                return (
                  <circle
                    key={idx}
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    fill="transparent"
                    stroke={item.color}
                    strokeWidth={isHovered ? strokeWidth + 3 : strokeWidth}
                    strokeDasharray={`${dashArray} ${circumference}`}
                    strokeDashoffset={dashOffset}
                    strokeLinecap="round"
                    className="transition-all duration-200 cursor-pointer"
                    onMouseEnter={() => setHoveredSlice(idx)}
                    onMouseLeave={() => setHoveredSlice(null)}
                    style={{
                      transformOrigin: 'center',
                      transform: isHovered ? 'scale(1.01)' : 'scale(1)',
                    }}
                  />
                );
              })}
            </svg>

            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-[9px] font-bold text-muted-light uppercase tracking-widest leading-none">Total</span>
              <span className="text-2xl font-bold text-on-surface mt-0.5 font-mono">{successTransactionsCount}</span>
            </div>
          </div>

          <div className="w-full space-y-1.5">
            {topServices.slice(0, 3).map((item, idx) => (
              <div
                key={idx}
                className={`flex items-center justify-between p-1.5 rounded-xl transition-all duration-200 cursor-pointer ${hoveredSlice === idx ? 'bg-surface-container' : 'hover:bg-surface-container/50'
                  }`}
                onMouseEnter={() => setHoveredSlice(idx)}
                onMouseLeave={() => setHoveredSlice(null)}
              >
                <div className="flex items-center gap-2">
                  <div
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="text-xs font-semibold text-muted truncate max-w-30">{item.name}</span>
                </div>
                <div className="text-right text-xs">
                  <span className="font-bold text-on-surface font-mono">{item.percentage}%</span>
                  <span className="text-[10px] text-muted-light ml-1 font-normal">({item.count} Sesi)</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
