import React from 'react';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import type { FuelKind, PriceDirection } from '../types/fuel';
import { formatPhp } from '../utils/fuelCalculations';

interface FuelCardItem {
  kind: FuelKind;
  label: string;
  price: number;
  rangeText: string;
  delta: number;
  trendValues: number[];
}

interface FuelPriceStripProps {
  items: FuelCardItem[];
  selectedFuel: FuelKind;
  onSelectFuel: (kind: FuelKind) => void;
  isLoading: boolean;
  locationHeading: string;
  sourceBadge?: string;
  latestLabel?: string;
  isHistoricalDate?: boolean;
}

function getDeltaDirection(delta: number): PriceDirection {
  if (delta >= 0.15) return 'up';
  if (delta <= -0.15) return 'down';
  return 'hold';
}

const FUEL_THEMES: Record<
  FuelKind,
  {
    surface: string;
    selectedBorder: string;
    idleBorder: string;
    gradeLabel: string;
  }
> = {
  diesel: {
    surface: 'bg-amber-950/30',
    selectedBorder: 'border-amber-400 ring-1 ring-amber-400',
    idleBorder: 'border-amber-500/30 hover:border-amber-400/75',
    gradeLabel: 'text-amber-300',
  },
  unleaded: {
    surface: 'bg-emerald-950/30',
    selectedBorder: 'border-emerald-400 ring-1 ring-emerald-400',
    idleBorder: 'border-emerald-500/30 hover:border-emerald-400/75',
    gradeLabel: 'text-emerald-300',
  },
  premium: {
    surface: 'bg-sky-950/30',
    selectedBorder: 'border-sky-400 ring-1 ring-sky-400',
    idleBorder: 'border-sky-500/30 hover:border-sky-400/75',
    gradeLabel: 'text-sky-300',
  },
};

const MiniSparkline: React.FC<{ values: number[]; direction: PriceDirection }> = ({
  values,
  direction,
}) => {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const width = 76;
  const height = 24;
  const pad = 2;

  const points = values
    .map((val, idx) => {
      const x = pad + (idx / (values.length - 1)) * (width - pad * 2);
      const y = height - pad - ((val - min) / span) * (height - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const strokeColor =
    direction === 'up' ? '#F87171' : direction === 'down' ? '#34D399' : '#FBBF24';

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
      className="shrink-0"
    >
      <polyline
        fill="none"
        stroke={strokeColor}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  );
};

export const FuelPriceStrip: React.FC<FuelPriceStripProps> = ({
  items,
  selectedFuel,
  onSelectFuel,
  isLoading,
  locationHeading,
  sourceBadge,
  latestLabel,
  isHistoricalDate = false,
}) => {
  return (
    <section aria-labelledby="pump-prices-heading" className="shrink-0">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2.5">
        <div className="flex flex-wrap items-baseline gap-2">
          <h1
            id="pump-prices-heading"
            className="font-display text-base sm:text-lg font-bold text-white"
          >
            Fuel prices in <span className="text-sky-300">{locationHeading}</span>
          </h1>
          {sourceBadge && (() => {
            // DOE doesn't list every city every week; flag when this city's newest report is older.
            const stale = Boolean(latestLabel) && sourceBadge !== latestLabel;
            return (
              <span
                title={stale ? `DOE's newest report (${latestLabel}) has no data for this city yet` : undefined}
                className={`text-[11px] font-medium px-2 py-0.5 rounded-md border ${
                  stale
                    ? 'text-amber-300 bg-amber-950/60 border-amber-500/35'
                    : 'text-emerald-300 bg-emerald-950/60 border-emerald-500/35'
                }`}
              >
                {sourceBadge}
                {stale && ' · newest DOE report for this city'}
              </span>
            );
          })()}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
        {items.map((item) => {
          const dir = getDeltaDirection(item.delta);
          const isSelected = selectedFuel === item.kind;
          const theme = FUEL_THEMES[item.kind];
          const deltaLabel = isHistoricalDate
            ? dir === 'up'
              ? 'went up'
              : dir === 'down'
                ? 'went down'
                : 'no change'
            : dir === 'up'
              ? 'likely up next week'
              : dir === 'down'
                ? 'likely down next week'
                : 'no change expected';

          const deltaColor =
            dir === 'up'
              ? 'text-red-400'
              : dir === 'down'
                ? 'text-emerald-400'
                : 'text-amber-400';

          return (
            <button
              key={item.kind}
              type="button"
              onClick={() => onSelectFuel(item.kind)}
              aria-pressed={isSelected}
              className={`text-left rounded-xl px-3.5 py-3 sm:py-2.5 border transition-colors cursor-pointer ${
                theme.surface
              } ${isSelected ? theme.selectedBorder : theme.idleBorder}`}
            >
              <div className="flex items-start justify-between gap-2 mb-1">
                <div>
                  <h2 className={`font-display text-base font-bold leading-tight ${theme.gradeLabel}`}>
                    {item.label}
                  </h2>
                </div>
                <MiniSparkline values={item.trendValues} direction={dir} />
              </div>

              {isLoading ? (
                <div className="h-7 w-28 bg-slate-800 rounded animate-pulse mb-1" />
              ) : (
                <div className="flex items-baseline gap-1 mb-0.5">
                  <span className="font-mono tabular-nums text-2xl font-bold tracking-tight text-white">
                    {formatPhp(item.price)}
                  </span>
                  <span className="text-xs font-medium text-slate-400">/ L</span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs mb-2">
                <span className={`inline-flex items-center gap-0.5 font-mono tabular-nums font-semibold ${deltaColor}`}>
                  {dir === 'up' && <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />}
                  {dir === 'down' && <ArrowDownRight className="w-3.5 h-3.5" aria-hidden="true" />}
                  {dir === 'hold' && <Minus className="w-3.5 h-3.5" aria-hidden="true" />}
                  {formatPhp(item.delta, true)}/L
                </span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span className={`font-medium ${deltaColor}`}>{deltaLabel}</span>
              </div>

              <div className="pt-1.5 border-t border-white/10 flex items-center justify-between gap-2 text-[11px] text-slate-400">
                <span className="whitespace-nowrap shrink-0">Stations: <span className="font-mono tabular-nums">{item.rangeText}</span></span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
};
