import React, { useEffect, useState } from 'react';
import { Bike, Bus, Car } from 'lucide-react';
import type { FuelKind, TransportMode } from '../types/fuel';
import {
  calculateVehicleImpact,
  formatPhp,
  getDefaultPresetForMode,
} from '../utils/fuelCalculations';

interface CommuterCalculatorProps {
  prices: {
    diesel: number;
    unleaded: number;
    premium: number;
    commonReported: Record<FuelKind, boolean>;
  };
  deltas: {
    diesel: number;
    unleaded: number;
    premium: number;
  };
  selectedFuel: FuelKind;
  onSelectFuel: (kind: FuelKind) => void;
}

const MODE_TABS: Array<{ id: TransportMode; label: string; Icon: React.ElementType }> = [
  { id: 'motorcycle', label: 'Motorcycle', Icon: Bike },
  { id: 'car', label: 'Car', Icon: Car },
  { id: 'commuter', label: 'Commute', Icon: Bus },
];

const FUEL_TABS: Array<{ id: FuelKind; label: string }> = [
  { id: 'diesel', label: 'Diesel' },
  { id: 'unleaded', label: 'Unleaded' },
  { id: 'premium', label: 'Premium' },
];

export const CommuterCalculator: React.FC<CommuterCalculatorProps> = ({
  prices,
  deltas,
  selectedFuel,
  onSelectFuel,
}) => {
  const [mode, setMode] = useState<TransportMode>('motorcycle');
  const [tankLiters, setTankLiters] = useState<number>(5.5);
  const [weeklyKm, setWeeklyKm] = useState<number>(120);
  const [kmPerLiter, setKmPerLiter] = useState<number>(43);
  const [commuterTripsPerWeek, setCommuterTripsPerWeek] = useState<number>(12);
  const [baseFarePhp, setBaseFarePhp] = useState<number>(35);

  useEffect(() => {
    const preset = getDefaultPresetForMode(mode);
    setTankLiters(preset.tankLiters);
    setWeeklyKm(preset.weeklyKm);
    setKmPerLiter(preset.kmPerLiter);
    setCommuterTripsPerWeek(preset.commuterTripsPerWeek);
    setBaseFarePhp(preset.baseFarePhp);
  }, [mode]);

  const currentPrice = prices[selectedFuel];
  const currentDelta = deltas[selectedFuel];
  // Only show next-week amounts when a news report states one.
  const hasOutlook = currentDelta !== 0;

  const impact = calculateVehicleImpact({
    mode,
    fuelKind: selectedFuel,
    currentPrice,
    deltaPhp: currentDelta,
    tankLiters,
    weeklyKm,
    kmPerLiter,
    commuterTripsPerWeek,
    baseFarePhp,
  });

  const deltaColor =
    impact.weeklyDelta > 0.01
      ? 'text-red-400'
      : impact.weeklyDelta < -0.01
        ? 'text-emerald-400'
        : 'text-amber-400';

  return (
    <section
      aria-labelledby="commuter-calc-heading"
      className="bg-slate-900 border border-slate-800 rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-4 lg:h-full lg:overflow-y-auto"
    >
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3 pb-4 border-b border-slate-800">
        <div>
          <h2
            id="commuter-calc-heading"
            className="font-display text-lg sm:text-xl font-bold text-white"
          >
            Fuel budget
          </h2>
        </div>

        <div
          role="tablist"
          aria-label="Select transport mode"
          className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-lg self-start"
        >
          {MODE_TABS.map(({ id, label, Icon }) => {
            const active = mode === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setMode(id)}
                className={`min-h-[40px] lg:min-h-0 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                }`}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 lg:gap-6 lg:flex-1 lg:min-h-0">
        <div className="xl:col-span-5 space-y-4">
          <div>
            <span className="block text-xs font-semibold text-slate-300 mb-1.5">
              Fuel type
            </span>
            <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-lg">
              {FUEL_TABS.map((tab) => {
                const active = selectedFuel === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => onSelectFuel(tab.id)}
                    aria-pressed={active}
                    className={`min-h-[38px] lg:min-h-0 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                      active
                        ? 'bg-sky-500/20 text-sky-200 border-sky-400/50'
                        : 'text-slate-300 border-transparent hover:text-white hover:bg-slate-800/70'
                    }`}
                  >
                    {tab.label} ({formatPhp(prices[tab.id])})
                  </button>
                );
              })}
            </div>
          </div>

          {!prices.commonReported[selectedFuel] && (
            <p className="text-xs text-slate-400">Uses the middle of the station range.</p>
          )}

          {mode === 'commuter' ? (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="commuter-trips"
                  className="block text-xs font-medium text-slate-300 mb-1"
                >
                  Rides per week
                </label>
                <input
                  id="commuter-trips"
                  type="number"
                  min={1}
                  max={60}
                  value={commuterTripsPerWeek}
                  onChange={(e) => setCommuterTripsPerWeek(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full min-h-[42px] lg:min-h-0 px-3 py-1.5 text-sm font-mono tabular-nums bg-slate-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-amber-400"
                />
              </div>
              <div>
                <label
                  htmlFor="commuter-fare"
                  className="block text-xs font-medium text-slate-300 mb-1"
                >
                  Fare per ride (₱)
                </label>
                <input
                  id="commuter-fare"
                  type="number"
                  min={13}
                  max={1000}
                  value={baseFarePhp}
                  onChange={(e) => setBaseFarePhp(Math.max(13, Number(e.target.value) || 13))}
                  className="w-full min-h-[42px] lg:min-h-0 px-3 py-1.5 text-sm font-mono tabular-nums bg-slate-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label
                  htmlFor="tank-liters"
                  className="block text-xs font-medium text-slate-300 mb-1"
                >
                  Tank size (liters)
                </label>
                <input
                  id="tank-liters"
                  type="number"
                  min={1}
                  max={150}
                  step={0.5}
                  value={tankLiters}
                  onChange={(e) => setTankLiters(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full min-h-[42px] lg:min-h-0 px-2.5 py-1.5 text-sm font-mono tabular-nums bg-slate-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-amber-400"
                />
              </div>
              <div>
                <label
                  htmlFor="weekly-km"
                  className="block text-xs font-medium text-slate-300 mb-1"
                >
                  Km driven per week
                </label>
                <input
                  id="weekly-km"
                  type="number"
                  min={10}
                  max={3000}
                  step={10}
                  value={weeklyKm}
                  onChange={(e) => setWeeklyKm(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full min-h-[42px] lg:min-h-0 px-2.5 py-1.5 text-sm font-mono tabular-nums bg-slate-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-amber-400"
                />
              </div>
              <div>
                <label
                  htmlFor="km-per-liter"
                  className="block text-xs font-medium text-slate-300 mb-1"
                >
                  Km per liter
                </label>
                <input
                  id="km-per-liter"
                  type="number"
                  min={1}
                  max={100}
                  step={0.5}
                  value={kmPerLiter}
                  onChange={(e) => setKmPerLiter(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full min-h-[42px] lg:min-h-0 px-2.5 py-1.5 text-sm font-mono tabular-nums bg-slate-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>
          )}

          {impact.commuterNote && (
            <p className="text-xs text-slate-400 leading-relaxed">{impact.commuterNote}</p>
          )}
        </div>

        <div className="xl:col-span-7 xl:border-l xl:border-slate-800 xl:pl-6 flex flex-col justify-between gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
            <div className="bg-slate-950/75 rounded-lg p-3.5 border border-slate-800">
              <div className="text-xs text-slate-400">
                {mode === 'commuter' ? 'Per ride' : 'Full tank'}
              </div>
              <div className="font-mono tabular-nums text-xl font-bold text-white mt-1">
                {formatPhp(impact.fullTankCost)}
              </div>
              {hasOutlook && (
                <div className="text-xs text-slate-400 mt-0.5 font-mono tabular-nums">
                  Next week: {formatPhp(impact.projectedFullTankCost)}
                </div>
              )}
            </div>

            <div className="bg-slate-950/75 rounded-lg p-3.5 border border-slate-800">
              <div className="text-xs text-slate-400">Per week</div>
              <div className="font-mono tabular-nums text-xl font-bold text-white mt-1">
                {formatPhp(impact.weeklySpend)}
              </div>
              {hasOutlook && (
                <div className={`text-xs font-mono tabular-nums font-semibold mt-0.5 ${deltaColor}`}>
                  {formatPhp(impact.weeklyDelta, true)} next week
                </div>
              )}
            </div>

            <div className="bg-slate-950/75 rounded-lg p-3.5 border border-slate-800">
              <div className="text-xs text-slate-400">Per month</div>
              <div className="font-mono tabular-nums text-xl font-bold text-white mt-1">
                {formatPhp(impact.monthlySpend)}
              </div>
              <div className="text-xs text-slate-400 mt-0.5 font-mono tabular-nums">
                {mode === 'commuter'
                  ? `${commuterTripsPerWeek} rides a week`
                  : `${impact.weeklyLiters} liters a week`}
              </div>
            </div>
          </div>

          {hasOutlook && (
            <p className="p-3 rounded-lg bg-sky-950/45 border border-sky-500/35 text-xs sm:text-sm text-sky-100">
              {impact.recommendation}
            </p>
          )}
        </div>
      </div>
    </section>
  );
};
