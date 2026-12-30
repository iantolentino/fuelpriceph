import React from 'react';
import { ArrowDownRight, ArrowUpRight, ExternalLink } from 'lucide-react';
import type { CityFuelEntry, FuelKind, NationalBenchmark, PriceAnnouncement } from '../types/fuel';
import { changeSinceReport } from '../utils/doeAnnouncement';
import { formatPhp } from '../utils/fuelCalculations';

interface FuelPriceStripProps {
  city: CityFuelEntry;
  announcements: PriceAnnouncement[];
  /** Other cities in the same province. */
  nearby: CityFuelEntry[];
  onSelectCity: (city: CityFuelEntry) => void;
  benchmark: NationalBenchmark | null;
  selectedFuel: FuelKind;
  onSelectFuel: (kind: FuelKind) => void;
}

const FUELS: Array<{ kind: FuelKind; label: string; surface: string; selected: string; idle: string; text: string }> = [
  {
    kind: 'diesel',
    label: 'Diesel',
    surface: 'bg-amber-950/30',
    selected: 'border-amber-400 ring-1 ring-amber-400',
    idle: 'border-amber-500/30 hover:border-amber-400/75',
    text: 'text-amber-300',
  },
  {
    kind: 'unleaded',
    label: 'Unleaded 91',
    surface: 'bg-emerald-950/30',
    selected: 'border-emerald-400 ring-1 ring-emerald-400',
    idle: 'border-emerald-500/30 hover:border-emerald-400/75',
    text: 'text-emerald-300',
  },
  {
    kind: 'premium',
    label: 'Premium 95',
    surface: 'bg-sky-950/30',
    selected: 'border-sky-400 ring-1 ring-sky-400',
    idle: 'border-sky-500/30 hover:border-sky-400/75',
    text: 'text-sky-300',
  },
];

function shortDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

const SourceLink: React.FC<{ href: string; children: React.ReactNode }> = ({ href, children }) => (
  <a
    href={href}
    target="_blank"
    rel="noopener noreferrer"
    className="inline-flex items-center gap-1 py-1 text-sky-300 hover:underline underline-offset-2"
  >
    {children}
    <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
  </a>
);

export const FuelPriceStrip: React.FC<FuelPriceStripProps> = ({
  city,
  announcements,
  nearby,
  onSelectCity,
  benchmark,
  selectedFuel,
  onSelectFuel,
}) => {
  const { prices } = city;
  // Once DOE's report covers the week of the change, the price already includes it.
  const change = changeSinceReport(announcements, prices.weekEndIso);

  return (
    <section aria-labelledby="pump-prices-heading" className="shrink-0">
      <div className="flex flex-wrap items-baseline gap-x-2 mb-2">
        <h1 id="pump-prices-heading" className="font-display text-base sm:text-lg font-bold text-white">
          {city.city}
        </h1>
        <span className="text-xs text-slate-400">₱ per liter</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
        {FUELS.map(({ kind, label, surface, selected, idle, text }) => {
          const [min, max] = prices[`${kind}Range`];
          const range = min === max ? formatPhp(min) : `${formatPhp(min)}–${max.toFixed(2)}`;
          const reported = prices.commonReported[kind];
          const delta = change ? (kind === 'diesel' ? change.diesel : change.gasoline) : 0;
          const Arrow = delta > 0 ? ArrowUpRight : ArrowDownRight;
          return (
            <button
              key={kind}
              type="button"
              onClick={() => onSelectFuel(kind)}
              aria-pressed={selectedFuel === kind}
              className={`text-left rounded-xl px-3.5 py-3 border transition-colors cursor-pointer ${surface} ${
                selectedFuel === kind ? selected : idle
              }`}
            >
              <span className={`block font-display text-sm font-bold ${text}`}>{label}</span>
              <span
                className={`block font-mono tabular-nums font-bold tracking-tight text-white leading-9 ${
                  reported ? 'text-2xl' : 'text-xl'
                }`}
              >
                {reported ? formatPhp(prices[kind]) : range}
              </span>
              <span className="block text-xs text-slate-400">
                {min === max ? (
                  'Only price listed'
                ) : reported ? (
                  <>
                    Range <span className="font-mono tabular-nums">{range}</span>
                  </>
                ) : (
                  'Lowest to highest station'
                )}
              </span>
              {change && delta !== 0 && (
                <span
                  className={`mt-1.5 flex items-center gap-0.5 text-xs font-semibold ${
                    delta > 0 ? 'text-red-300' : 'text-emerald-300'
                  }`}
                >
                  <Arrow className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="font-mono tabular-nums">{formatPhp(delta, true)}</span>
                  <span className="font-medium">{change.announcements.length > 1 ? 'since' : 'from'} {shortDate(change.fromIso)}</span>
                </span>
              )}
            </button>
          );
        })}
      </div>

      {nearby.length > 0 && (
        <ul aria-label={`Other cities in ${city.province}`} className="mt-2.5 space-y-1.5">
          {nearby.map((other) => (
            <li key={other.id}>
              <button
                type="button"
                onClick={() => onSelectCity(other)}
                className="w-full min-h-[44px] flex flex-wrap items-center justify-between gap-x-4 gap-y-0.5 px-3.5 py-2 text-left text-xs bg-slate-900 border border-slate-800 hover:border-slate-600 rounded-xl cursor-pointer"
              >
                <span>
                  <span className="text-sm font-semibold text-white">{other.city}</span>{' '}
                  <span className="text-slate-400">{other.prices.lastUpdated}</span>
                </span>
                <span className="flex flex-wrap gap-x-4">
                  {FUELS.map(({ kind, label, text }) => {
                    const [low, high] = other.prices[`${kind}Range`];
                    return (
                      <span key={kind}>
                        <span className={text}>{label.split(' ')[0]}</span>{' '}
                        <span className="font-mono tabular-nums font-semibold text-white">
                          {other.prices.commonReported[kind]
                            ? formatPhp(other.prices[kind])
                            : `${formatPhp(low)}–${high.toFixed(2)}`}
                        </span>
                      </span>
                    );
                  })}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 text-xs text-slate-400">
        <span>
          Prices: <SourceLink href={prices.sourceUrl}>{prices.lastUpdated}</SourceLink>
        </span>
        {change && (
          <span>
            Change:{' '}
            {change.announcements.map((a) => (
              <span key={a.url} className="mr-2">
                <SourceLink href={a.url}>DOE, {shortDate(a.startIso)}</SourceLink>
              </span>
            ))}
          </span>
        )}
        {benchmark?.gasoline && benchmark.diesel && (
          <span>
            National: gas {formatPhp(benchmark.gasoline)}, diesel {formatPhp(benchmark.diesel)}{' '}
            <SourceLink href="https://www.globalpetrolprices.com/Philippines/">GlobalPetrolPrices</SourceLink>
          </span>
        )}
      </div>
    </section>
  );
};
