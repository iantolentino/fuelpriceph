import React from 'react';
import { Calendar, MapPin, RefreshCw } from 'lucide-react';
import { ISLAND_GROUPS } from '../data/luzonFuelData';
import type { CityFuelEntry, FuelKind } from '../types/fuel';
import type { FuelDatePeriodOption } from '../utils/datePeriods';
import { formatPhp } from '../utils/fuelCalculations';
import { FuelPriceStrip } from './FuelPriceStrip';

interface LiteFuelViewProps {
  cities: CityFuelEntry[];
  selectedCity: CityFuelEntry;
  onSelectCity: (city: CityFuelEntry) => void;
  periods: FuelDatePeriodOption[];
  activePeriod: FuelDatePeriodOption;
  selectedDateIso: string;
  onChangeDateIso: (dateIso: string) => void;
  onSelectPeriod: (period: FuelDatePeriodOption) => void;
  selectedFuel: FuelKind;
  onSelectFuel: (kind: FuelKind) => void;
  isLoading: boolean;
  locationHeading: string;
  onRefreshLive: () => void;
  liveRangeOverrides?: {
    dieselRange?: string;
    unleadedRange?: string;
    premiumRange?: string;
  };
}

export const LiteFuelView: React.FC<LiteFuelViewProps> = ({
  cities,
  selectedCity,
  onSelectCity,
  periods,
  activePeriod,
  selectedDateIso,
  onChangeDateIso,
  onSelectPeriod,
  selectedFuel,
  onSelectFuel,
  isLoading,
  locationHeading,
  onRefreshLive,
  liveRangeOverrides,
}) => {
  const isCurrentOrFuture = activePeriod.id === 'current' || activePeriod.id === 'next';

  const items = [
    {
      kind: 'diesel' as const,
      label: 'Diesel',
      spec: 'For jeepneys, trucks & SUVs',
      audience: 'Jeepneys & SUVs',
      price: activePeriod.prices.diesel,
      rangeText:
        activePeriod.id === 'current' && liveRangeOverrides?.dieselRange
          ? liveRangeOverrides.dieselRange
          : activePeriod.id === 'current'
            ? `${formatPhp(selectedCity.prices.dieselRange[0])}–${formatPhp(selectedCity.prices.dieselRange[1])}`
            : activePeriod.rangeLabel,
      delta: activePeriod.deltas.diesel,
      trendValues: [
        ...periods.slice(0, 4).map((p) => p.prices.diesel),
      ],
    },
    {
      kind: 'unleaded' as const,
      label: 'Unleaded',
      spec: 'For most cars & motorcycles',
      audience: 'Cars & Motorcycles',
      price: activePeriod.prices.unleaded,
      rangeText:
        activePeriod.id === 'current' && liveRangeOverrides?.unleadedRange
          ? liveRangeOverrides.unleadedRange
          : activePeriod.id === 'current'
            ? `${formatPhp(selectedCity.prices.unleadedRange[0])}–${formatPhp(selectedCity.prices.unleadedRange[1])}`
            : activePeriod.rangeLabel,
      delta: activePeriod.deltas.unleaded,
      trendValues: [
        ...periods.slice(0, 4).map((p) => p.prices.unleaded),
      ],
    },
    {
      kind: 'premium' as const,
      label: 'Premium',
      spec: 'For high-performance engines',
      audience: 'Performance Cars',
      price: activePeriod.prices.premium,
      rangeText:
        activePeriod.id === 'current' && liveRangeOverrides?.premiumRange
          ? liveRangeOverrides.premiumRange
          : activePeriod.id === 'current'
            ? `${formatPhp(selectedCity.prices.premiumRange[0])}–${formatPhp(selectedCity.prices.premiumRange[1])}`
            : activePeriod.rangeLabel,
      delta: activePeriod.deltas.premium,
      trendValues: [
        ...periods.slice(0, 4).map((p) => p.prices.premium),
      ],
    },
  ];

  const minDate = periods[0]?.startDateIso;
  const maxDate = periods[periods.length - 1]?.endDateIso;

  return (
    <div className="max-w-5xl w-full mx-auto flex-1 flex flex-col justify-start sm:justify-center gap-4 py-2 sm:py-4">
      <section
        aria-label="Date and city selector"
        className="order-2 sm:order-1 bg-slate-900 border border-slate-800 rounded-xl p-3.5 sm:p-4 space-y-3"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="lite-city-select"
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-300 mb-1.5"
            >
              <MapPin className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
              <span>City</span>
            </label>
            <div className="flex items-center gap-2">
              <select
                id="lite-city-select"
                value={selectedCity.id}
                onChange={(e) => {
                  const next = cities.find((c) => c.id === e.target.value);
                  if (next) onSelectCity(next);
                }}
                className="w-full min-h-[42px] px-3 py-1.5 text-sm bg-slate-950 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-amber-400"
              >
                {ISLAND_GROUPS.map((island) => (
                  <optgroup key={island} label={island}>
                    {cities
                      .filter((c) => c.island === island)
                      .map((city) => (
                        <option key={city.id} value={city.id}>
                          {city.city} ({city.province})
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
              <button
                type="button"
                onClick={onRefreshLive}
                disabled={isLoading}
                aria-label="Refresh live prices"
                title="Refresh live prices"
                className="min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-lg bg-slate-950 border border-slate-700 text-sky-300 hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer shrink-0"
              >
                <RefreshCw
                  className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="lite-date-picker"
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-300 mb-1.5"
            >
              <Calendar className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
              <span>Week</span>
            </label>
            <input
              id="lite-date-picker"
              type="date"
              min={minDate}
              max={maxDate}
              value={selectedDateIso}
              onChange={(e) => onChangeDateIso(e.target.value)}
              className="w-full min-h-[42px] px-3 py-1.5 text-sm font-mono tabular-nums bg-slate-950 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-amber-400"
            />
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Select price date window"
          className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 pt-1"
        >
          {periods.map((period) => {
            const active = activePeriod.id === period.id;
            return (
              <button
                key={period.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelectPeriod(period)}
                className={`min-h-[42px] px-2.5 py-1.5 rounded-lg text-left sm:text-center border transition-colors cursor-pointer ${
                  active
                    ? 'bg-amber-400 text-slate-950 border-amber-300'
                    : 'bg-slate-950/70 text-slate-300 border-slate-800 hover:bg-slate-800/70 hover:text-white'
                }`}
              >
                <span className="block text-xs font-semibold leading-tight">
                  {period.shortLabel}
                </span>
                <span
                  className={`block text-[10px] font-mono tabular-nums mt-0.5 ${
                    active ? 'text-slate-900' : 'text-slate-400'
                  }`}
                >
                  {period.rangeLabel}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <div className="order-1 sm:order-2">
        <FuelPriceStrip
          items={items}
          selectedFuel={selectedFuel}
          onSelectFuel={onSelectFuel}
          isLoading={isLoading}
          locationHeading={locationHeading}
          sourceBadge={activePeriod.badgeText}
          liteMode
          isHistoricalDate={!isCurrentOrFuture}
        />
      </div>
    </div>
  );
};
