import React from 'react';
import { ChevronRight, MapPin, RefreshCw } from 'lucide-react';
import { ISLAND_GROUPS } from '../data/luzonFuelData';
import type { CityFuelEntry, FuelKind, NationalBenchmark, PriceAnnouncement } from '../types/fuel';
import { changeSinceReport } from '../utils/doeAnnouncement';
import { formatPhp } from '../utils/fuelCalculations';
import { Change, SourceLink, shortDate } from './ui';

interface PriceBoardProps {
  cities: CityFuelEntry[];
  city: CityFuelEntry;
  announcements: PriceAnnouncement[];
  benchmark: NationalBenchmark | null;
  onSelectCity: (city: CityFuelEntry) => void;
  onRefresh: () => void;
  isRefreshing: boolean;
  /** Shown while the prices are a saved copy. */
  note: string | null;
}

const FUELS: Array<{ kind: FuelKind; label: string; short: string; tag: string }> = [
  { kind: 'diesel', label: 'Diesel', short: 'Diesel', tag: 'bg-sign' },
  { kind: 'unleaded', label: 'Unleaded 91', short: '91', tag: 'bg-[#4cc38a]' },
  { kind: 'premium', label: 'Premium 95', short: '95', tag: 'bg-[#6db7ff]' },
];

export const PriceBoard: React.FC<PriceBoardProps> = ({
  cities,
  city,
  announcements,
  benchmark,
  onSelectCity,
  onRefresh,
  isRefreshing,
  note,
}) => {
  const { prices } = city;
  // Once DOE's report covers the week of the change, the price already includes it.
  const change = changeSinceReport(announcements, prices.weekEndIso);
  const nearby = cities.filter((c) => c.province === city.province && c.id !== city.id);
  const signLink = 'text-tar';

  return (
    <section aria-labelledby="prices-heading" className="on-sign bg-sign text-tar">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-4 lg:pt-8 grid lg:grid-cols-2 gap-x-14 gap-y-5">
        <div className="lg:col-start-1 lg:self-end">
          <h1 id="prices-heading" className="text-[2rem] sm:text-5xl font-extrabold leading-[1.05]">
            Fuel prices in {city.city}
          </h1>

          <label className="block mt-4 sm:mt-6 max-w-sm">
            <span className="flex items-center gap-1.5 font-semibold mb-1.5">
              <MapPin className="w-4 h-4" aria-hidden="true" /> Change city
            </span>
            <select
              id="city"
              value={city.id}
              onChange={(e) => {
                const next = cities.find((c) => c.id === e.target.value);
                if (next) onSelectCity(next);
              }}
              className="w-full min-h-12 px-3 text-base font-semibold bg-white text-tar border-2 border-tar rounded-lg scheme-light"
            >
              {ISLAND_GROUPS.map((island) => (
                <optgroup key={island} label={island}>
                  {cities
                    .filter((c) => c.island === island)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.city}, {c.province}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          </label>
        </div>

        {/* The price board, like the sign outside a gas station. */}
        <div className="on-board lg:col-start-2 lg:row-start-1 lg:row-span-2 flex flex-col">
          <div className="bg-tar text-white rounded-2xl px-4 sm:px-7 pt-4 pb-2">
            <div className="flex flex-wrap items-center justify-between gap-x-4 text-sm text-board-muted">
              <span>Pesos per liter</span>
              <SourceLink href={prices.sourceUrl} className="text-white">
                {prices.lastUpdated}
              </SourceLink>
            </div>
            <dl>
              {FUELS.map(({ kind, label, tag }) => {
                const [min, max] = prices[`${kind}Range`];
                const reported = prices.commonReported[kind];
                const delta = change ? (kind === 'diesel' ? change.diesel : change.gasoline) : 0;
                return (
                  <div
                    key={kind}
                    className="py-3 sm:py-4 border-t border-white/20 first:border-t-0 grid grid-cols-[1fr_auto] items-center gap-x-3"
                  >
                    <dt className="flex items-center gap-2.5 min-[360px]:text-lg sm:text-2xl font-bold whitespace-nowrap">
                      <span className={`w-3 h-7 rounded-sm shrink-0 ${tag}`} aria-hidden="true" />
                      {label}
                    </dt>
                    <dd
                      className={`num font-extrabold leading-none text-right ${
                        reported ? 'text-[2.75rem] sm:text-6xl' : 'text-xl min-[360px]:text-[1.7rem] sm:text-4xl whitespace-nowrap'
                      }`}
                    >
                      {reported ? prices[kind].toFixed(2) : `${min.toFixed(2)}–${max.toFixed(2)}`}
                    </dd>
                    <dd className="col-span-2 mt-1.5 flex flex-wrap justify-between gap-x-4 text-sm text-board-muted">
                      <span className="num">
                        {min === max
                          ? 'Only price reported'
                          : reported
                            ? `Stations: ${min.toFixed(2)} to ${max.toFixed(2)}`
                            : 'Lowest to highest station'}
                      </span>
                      {change && delta !== 0 && (
                        <Change amount={delta} onBoard>
                          {' '}
                          {change.announcements.length > 1 ? 'since' : 'from'} {shortDate(change.fromIso)}
                        </Change>
                      )}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </div>
          <div className="hidden lg:flex flex-1 min-h-8 justify-between px-16" aria-hidden="true">
            <span className="w-5 bg-tar" />
            <span className="w-5 bg-tar" />
          </div>
        </div>

        <div className="lg:col-start-1 pb-6 lg:pb-8">
          {nearby.length > 0 && (
            <>
              <h2 className="font-semibold mb-1.5">Also in {city.province}</h2>
              <ul className="space-y-2">
                {nearby.map((other) => (
                  <li key={other.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectCity(other);
                        document.getElementById('top')?.scrollIntoView();
                      }}
                      className="w-full min-h-14 flex items-center gap-3 px-4 py-2.5 text-left bg-white/55 hover:bg-white rounded-lg"
                    >
                      <span className="flex-1">
                        <span className="block font-bold">{other.city}</span>
                        <span className="num flex flex-wrap gap-x-4 text-sm">
                          {FUELS.map(({ kind, short }) => {
                            const [low, high] = other.prices[`${kind}Range`];
                            return (
                              <span key={kind}>
                                {short}{' '}
                                <strong>
                                  {other.prices.commonReported[kind]
                                    ? other.prices[kind].toFixed(2)
                                    : `${low.toFixed(2)}–${high.toFixed(2)}`}
                                </strong>
                              </span>
                            );
                          })}
                        </span>
                        {other.prices.lastUpdated !== prices.lastUpdated && (
                          <span className="block text-sm">{other.prices.lastUpdated}</span>
                        )}
                      </span>
                      <ChevronRight className="w-5 h-5 shrink-0" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-x-5 text-sm">
            {change && (
              <span className="flex flex-wrap items-center gap-x-2">
                Price change:
                {change.announcements.map((a) => (
                  <SourceLink key={a.url} href={a.url} className={signLink}>
                    DOE, {shortDate(a.startIso)}
                  </SourceLink>
                ))}
              </span>
            )}
            {benchmark?.gasoline && benchmark.diesel && (
              <span className="num flex flex-wrap items-center gap-x-1.5">
                National: gas {formatPhp(benchmark.gasoline)}, diesel {formatPhp(benchmark.diesel)}
                <SourceLink href="https://www.globalpetrolprices.com/Philippines/" className={signLink}>
                  GlobalPetrolPrices
                </SourceLink>
              </span>
            )}
            <button
              type="button"
              disabled={isRefreshing}
              onClick={onRefresh}
              className="inline-flex items-center gap-1.5 min-h-11 font-semibold underline underline-offset-2"
            >
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
              {isRefreshing ? 'Updating…' : 'Refresh'}
            </button>
            <span role="status" className="font-semibold">
              {note}
            </span>
          </div>
        </div>
      </div>
      <div className="road" aria-hidden="true" />
    </section>
  );
};
