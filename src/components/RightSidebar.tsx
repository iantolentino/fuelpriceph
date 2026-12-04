import React from 'react';
import { AlertCircle, MapPin, RefreshCw, Search, X } from 'lucide-react';
import { ISLAND_GROUPS } from '../data/luzonFuelData';
import type { CityFuelEntry, IslandGroup, ProviderPreference } from '../types/fuel';
import { formatPhp } from '../utils/fuelCalculations';

interface RightSidebarProps {
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  searchInput: string;
  onChangeSearch: (value: string) => void;
  onClearSearch: () => void;
  onSubmitSearch: (e: React.FormEvent) => void;
  provider: ProviderPreference;
  onChangeProvider: (provider: ProviderPreference) => void;
  selectedIsland: IslandGroup;
  onSelectIsland: (island: IslandGroup) => void;
  islandCities: CityFuelEntry[];
  activeCityId: string;
  isLiveMode: boolean;
  onSelectCity: (city: CityFuelEntry) => void;
  onRefreshLive: () => void;
  isFetchingLive: boolean;
  resolvedLocation: string;
  resolvedRegion: string;
  liveNotice: string | null;
  onDismissNotice: () => void;
  serverCaps: { groqConfigured: boolean; geminiConfigured: boolean };
}

export const RightSidebar: React.FC<RightSidebarProps> = ({
  searchInputRef,
  searchInput,
  onChangeSearch,
  onClearSearch,
  onSubmitSearch,
  provider,
  onChangeProvider,
  selectedIsland,
  onSelectIsland,
  islandCities,
  activeCityId,
  isLiveMode,
  onSelectCity,
  onRefreshLive,
  isFetchingLive,
  resolvedLocation,
  resolvedRegion,
  liveNotice,
  onDismissNotice,
  serverCaps,
}) => {
  return (
    <aside
      aria-label="Philippines city selector and forecast engine"
      className="order-2 lg:order-3 w-full lg:w-80 shrink-0 bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col gap-3.5 min-h-0 lg:overflow-hidden"
    >
      <form onSubmit={onSubmitSearch} className="space-y-2 shrink-0">
        <label
          htmlFor="city-region-search"
          className="block font-display text-sm font-semibold text-white"
        >
          Search PH City or Region
        </label>
        <div className="relative">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            ref={searchInputRef}
            id="city-region-search"
            type="text"
            value={searchInput}
            onChange={(e) => onChangeSearch(e.target.value)}
            placeholder="e.g. Angeles, Baguio, Cebu, Davao"
            className="w-full min-h-[42px] lg:min-h-0 pl-9 pr-9 py-1.5 text-sm bg-slate-950 border border-slate-700 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
          />
          {searchInput && (
            <button
              type="button"
              onClick={onClearSearch}
              aria-label="Clear search query"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <button
          type="submit"
          disabled={isFetchingLive}
          className="w-full min-h-[44px] lg:min-h-0 inline-flex items-center justify-center gap-2 px-3.5 py-2 lg:py-1.5 text-sm font-semibold text-slate-950 bg-amber-400 rounded-lg hover:bg-amber-300 disabled:opacity-60 transition-colors cursor-pointer"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${isFetchingLive ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>{isFetchingLive ? 'Updating Prices...' : 'Search & Predict'}</span>
        </button>
      </form>

      <div className="pt-2.5 border-t border-slate-800 space-y-1.5 shrink-0">
        <label
          htmlFor="forecast-engine-select"
          className="block text-xs font-semibold text-slate-300"
        >
          Forecast Data Engine
        </label>
        <select
          id="forecast-engine-select"
          value={provider}
          onChange={(e) => onChangeProvider(e.target.value as ProviderPreference)}
          className="w-full min-h-[40px] lg:min-h-0 px-2.5 py-1.5 text-xs bg-slate-950 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-amber-400"
        >
          <option value="rss">
            1. Live Web &amp; News (Auto · 10m / Refresh)
          </option>
          <option value="gemini">
            2. Built-in Gemini Search{serverCaps.geminiConfigured ? ' (Ready)' : ''}
          </option>
          <option value="groq">
            3. Custom AI · Groq{serverCaps.groqConfigured ? ' (Ready)' : ''}
          </option>
        </select>
      </div>

      <div className="pt-2.5 border-t border-slate-800 space-y-1.5 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-400">
            <MapPin className="w-3.5 h-3.5 text-sky-400 shrink-0" aria-hidden="true" />
            <span>{isLiveMode ? 'Live Pump & News' : 'DOE Monitor'}</span>
          </div>
          <button
            type="button"
            disabled={isFetchingLive}
            onClick={onRefreshLive}
            className="min-h-[34px] lg:min-h-0 px-2.5 py-1 text-xs font-medium text-sky-300 bg-sky-950/60 border border-sky-500/40 rounded-md hover:bg-sky-900/60 disabled:opacity-60 transition-colors cursor-pointer"
          >
            Refresh Live
          </button>
        </div>

        <div>
          <div className="font-display text-base font-bold text-white leading-tight">
            {resolvedLocation}
          </div>
          <div className="text-xs text-slate-400 truncate">{resolvedRegion}</div>
        </div>

        {liveNotice && (
          <div
            role="alert"
            className="flex items-start justify-between gap-2 p-2.5 bg-amber-950/50 border border-amber-500/40 rounded-lg text-xs text-amber-200"
          >
            <div className="flex items-start gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{liveNotice}</span>
            </div>
            <button
              type="button"
              onClick={onDismissNotice}
              aria-label="Dismiss notice"
              className="p-0.5 text-amber-300 hover:text-white shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      <div className="pt-2.5 border-t border-slate-800 lg:flex-1 lg:min-h-0 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2 shrink-0">
          <span className="text-xs font-semibold text-slate-300">
            Select Island &amp; City
          </span>
          <span className="text-xs font-mono tabular-nums text-slate-400">
            {islandCities.length} cities
          </span>
        </div>

        <div
          role="tablist"
          aria-label="Select Philippine island group"
          className="grid grid-cols-3 gap-1 p-1 bg-slate-950 border border-slate-800 rounded-lg shrink-0"
        >
          {ISLAND_GROUPS.map((island) => {
            const active = selectedIsland === island;
            return (
              <button
                key={island}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelectIsland(island)}
                className={`min-h-[38px] lg:min-h-0 px-2 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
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

        <div className="max-h-72 sm:max-h-80 lg:max-h-none lg:flex-1 min-h-0 overflow-y-auto pr-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-col gap-1.5 lg:gap-1">
            {islandCities.map((city) => {
              const active = activeCityId === city.id;
              return (
                <button
                  key={city.id}
                  type="button"
                  onClick={() => onSelectCity(city)}
                  className={`w-full shrink-0 min-h-[48px] lg:min-h-0 px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer flex items-center justify-between gap-2 border ${
                    active
                      ? 'bg-sky-500/15 text-white border-sky-400/70'
                      : 'bg-slate-950/60 text-slate-200 border-slate-800 hover:bg-slate-800/70 hover:border-slate-700'
                  }`}
                >
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold truncate text-white">
                      {city.city}
                    </span>
                    <span
                      className={`block text-[11px] truncate ${
                        active ? 'text-sky-200' : 'text-slate-400'
                      }`}
                    >
                      {city.province} · {city.region}
                    </span>
                  </span>
                  <span className="text-right shrink-0">
                    <span className="block font-mono tabular-nums text-xs font-bold text-amber-300">
                      {formatPhp(city.prices.diesel)}
                    </span>
                    <span className="block font-mono tabular-nums text-[10px] text-emerald-300">
                      RON91 {formatPhp(city.prices.unleaded)}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </aside>
  );
};
