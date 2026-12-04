import React from 'react';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { ISLAND_GROUPS, PHILIPPINE_REGIONS } from '../data/luzonFuelData';
import type { CityFuelEntry, IslandGroup, PhilippineRegionId } from '../types/fuel';
import { formatPhp } from '../utils/fuelCalculations';

interface LuzonIndexTableProps {
  cities: CityFuelEntry[];
  selectedCityId: string;
  islandFilter: IslandGroup | 'ALL';
  onChangeIslandFilter: (island: IslandGroup | 'ALL') => void;
  regionFilter: PhilippineRegionId | 'ALL';
  onChangeRegionFilter: (region: PhilippineRegionId | 'ALL') => void;
  onSelectCity: (city: CityFuelEntry) => void;
  onClearSearch: () => void;
  onRunLiveSearchForQuery: () => void;
  hasSearchQuery: boolean;
  searchQuery: string;
}

export const LuzonIndexTable: React.FC<LuzonIndexTableProps> = ({
  cities,
  selectedCityId,
  islandFilter,
  onChangeIslandFilter,
  regionFilter,
  onChangeRegionFilter,
  onSelectCity,
  onClearSearch,
  onRunLiveSearchForQuery,
  hasSearchQuery,
  searchQuery,
}) => {
  const visibleRegions =
    islandFilter === 'ALL'
      ? PHILIPPINE_REGIONS
      : PHILIPPINE_REGIONS.filter((r) => r.island === islandFilter);

  return (
    <section
      aria-labelledby="ph-index-heading"
      className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden flex flex-col lg:h-full"
    >
      <div className="p-4 sm:p-5 border-b border-slate-800 space-y-2.5 shrink-0">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2
              id="ph-index-heading"
              className="font-display text-lg sm:text-xl font-bold text-white"
            >
              Philippines Regional Pump Index
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Select any Luzon, Visayas, or Mindanao city to update the Three-Part Pump Breakdown above.
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-400">
            {cities.length} {cities.length === 1 ? 'location' : 'locations'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Filter index by island group"
            className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-lg"
          >
            <button
              type="button"
              role="tab"
              aria-selected={islandFilter === 'ALL'}
              onClick={() => {
                onChangeIslandFilter('ALL');
                onChangeRegionFilter('ALL');
              }}
              className={`min-h-[36px] lg:min-h-0 px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                islandFilter === 'ALL'
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
              }`}
            >
              All PH
            </button>
            {ISLAND_GROUPS.map((island) => {
              const active = islandFilter === island;
              return (
                <button
                  key={island}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    onChangeIslandFilter(island);
                    onChangeRegionFilter('ALL');
                  }}
                  className={`min-h-[36px] lg:min-h-0 px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-amber-400 text-slate-950'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                  }`}
                >
                  {island}
                </button>
              );
            })}
          </div>

          <div
            role="tablist"
            aria-label="Filter by region"
            className="flex flex-wrap items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-lg"
          >
            <button
              type="button"
              role="tab"
              aria-selected={regionFilter === 'ALL'}
              onClick={() => onChangeRegionFilter('ALL')}
              className={`min-h-[36px] lg:min-h-0 px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                regionFilter === 'ALL'
                  ? 'bg-sky-500/20 text-sky-200 border-sky-400/50'
                  : 'text-slate-300 border-transparent hover:text-white hover:bg-slate-800/70'
              }`}
            >
              All Regions
            </button>
            {visibleRegions.map((region) => {
              const active = regionFilter === region.id;
              return (
                <button
                  key={region.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onChangeRegionFilter(region.id)}
                  className={`min-h-[36px] lg:min-h-0 px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                    active
                      ? 'bg-sky-500/20 text-sky-200 border-sky-400/50'
                      : 'text-slate-300 border-transparent hover:text-white hover:bg-slate-800/70'
                  }`}
                >
                  {region.shortLabel}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {cities.length === 0 ? (
        <div className="p-8 text-center space-y-3 flex-1 flex flex-col justify-center">
          <p className="text-sm font-medium text-white">
            No preset directory match found{hasSearchQuery ? ` for "${searchQuery}"` : ''}.
          </p>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            Fetch live Philippine fuel news and regional rates for this location, or reset the regional filter.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {hasSearchQuery && (
              <button
                type="button"
                onClick={onRunLiveSearchForQuery}
                className="min-h-[40px] px-3.5 py-1.5 text-xs font-semibold text-slate-950 bg-amber-400 rounded-lg hover:bg-amber-300 transition-colors cursor-pointer"
              >
                Fetch Live News for &ldquo;{searchQuery}&rdquo;
              </button>
            )}
            <button
              type="button"
              onClick={onClearSearch}
              className="min-h-[40px] px-3.5 py-1.5 text-xs font-medium text-slate-200 bg-slate-800 rounded-lg hover:bg-slate-700 transition-colors cursor-pointer"
            >
              Reset Filter
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Mobile stacked city cards (< 768px) to prevent cramped multi-column scrolling */}
          <div className="md:hidden divide-y divide-slate-800 max-h-[32rem] overflow-y-auto">
            {cities.map((city) => {
              const isSelected = city.id === selectedCityId;
              const dir = city.forecast.direction;
              const forecastColor =
                dir === 'up'
                  ? 'text-red-400'
                  : dir === 'down'
                    ? 'text-emerald-400'
                    : 'text-amber-400';

              return (
                <div
                  key={city.id}
                  className={`p-3.5 space-y-2.5 ${
                    isSelected ? 'bg-sky-950/35' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold text-sm text-white">{city.city}</div>
                      <div className="text-xs text-slate-400">
                        {city.province} · {city.island} ({city.region})
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`inline-flex items-center gap-0.5 text-xs font-semibold ${forecastColor}`}>
                        {dir === 'up' && <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />}
                        {dir === 'down' && <ArrowDownRight className="w-3.5 h-3.5" aria-hidden="true" />}
                        {dir === 'hold' && <Minus className="w-3.5 h-3.5" aria-hidden="true" />}
                        {dir === 'up' ? 'Up' : dir === 'down' ? 'Down' : 'Hold'}
                      </span>
                      <button
                        type="button"
                        onClick={() => onSelectCity(city)}
                        aria-label={`Inspect ${city.city} fuel prices`}
                        className={`min-h-[38px] px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                        }`}
                      >
                        {isSelected ? 'Selected' : 'Select'}
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs bg-slate-950/70 border border-slate-800 rounded-lg p-2">
                    <div>
                      <div className="text-[11px] text-slate-400">Diesel</div>
                      <div className="font-mono tabular-nums font-bold text-amber-300">
                        {formatPhp(city.prices.diesel)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-400">Unleaded</div>
                      <div className="font-mono tabular-nums font-bold text-emerald-300">
                        {formatPhp(city.prices.unleaded)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-400">Premium</div>
                      <div className="font-mono tabular-nums font-bold text-sky-300">
                        {formatPhp(city.prices.premium)}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Tablet & Desktop comparison table (>= 768px) */}
          <div className="hidden md:block lg:flex-1 lg:min-h-0 max-h-[34rem] lg:max-h-none overflow-y-auto overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 bg-slate-950 border-b border-slate-800 z-10">
                <tr className="text-xs font-semibold text-slate-400">
                  <th scope="col" className="py-2.5 px-4">City / Province</th>
                  <th scope="col" className="py-2.5 px-3">Island / Region</th>
                  <th scope="col" className="py-2.5 px-3 text-right text-amber-300">Diesel</th>
                  <th scope="col" className="py-2.5 px-3 text-right text-emerald-300">Unleaded</th>
                  <th scope="col" className="py-2.5 px-3 text-right text-sky-300">Premium</th>
                  <th scope="col" className="py-2.5 px-3">Forecast</th>
                  <th scope="col" className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80 text-xs sm:text-sm">
                {cities.map((city) => {
                  const isSelected = city.id === selectedCityId;
                  const dir = city.forecast.direction;
                  const forecastColor =
                    dir === 'up'
                      ? 'text-red-400'
                      : dir === 'down'
                        ? 'text-emerald-400'
                        : 'text-amber-400';

                  return (
                    <tr
                      key={city.id}
                      className={`transition-colors ${
                        isSelected ? 'bg-sky-950/40' : 'hover:bg-slate-800/50'
                      }`}
                    >
                      <td className="py-2.5 px-4">
                        <div className="font-semibold text-white">{city.city}</div>
                        <div className="text-xs text-slate-400">{city.province}</div>
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-400 whitespace-nowrap">
                        <span className="font-medium text-slate-200">{city.island}</span> · {city.region}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-amber-300">
                        {formatPhp(city.prices.diesel)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-emerald-300">
                        {formatPhp(city.prices.unleaded)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-sky-300">
                        {formatPhp(city.prices.premium)}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className={`inline-flex items-center gap-0.5 text-xs font-semibold ${forecastColor}`}>
                          {dir === 'up' && <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />}
                          {dir === 'down' && <ArrowDownRight className="w-3.5 h-3.5" aria-hidden="true" />}
                          {dir === 'hold' && <Minus className="w-3.5 h-3.5" aria-hidden="true" />}
                          {dir === 'up' ? 'Up' : dir === 'down' ? 'Down' : 'Hold'}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => onSelectCity(city)}
                          aria-label={`Inspect ${city.city} fuel prices`}
                          className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                            isSelected
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                          }`}
                        >
                          {isSelected ? 'Selected' : 'Select'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
};
