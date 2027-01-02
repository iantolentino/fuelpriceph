import React, { useEffect, useState } from 'react';
import { Bike, Bus, Car } from 'lucide-react';
import type { FuelKind, TransportMode } from '../types/fuel';
import { calculateVehicleImpact, formatPhp, getDefaultPresetForMode } from '../utils/fuelCalculations';
import { Change } from './ui';

interface CommuterCalculatorProps {
  cityName: string;
  prices: Record<FuelKind, number> & { commonReported: Record<FuelKind, boolean> };
  /** Next Tuesday's change per liter, 0 when no article states one. */
  deltas: Record<FuelKind, number>;
  /** True when the article says "up to". */
  upTo: Record<FuelKind, boolean>;
}

const MODES: Array<{ id: TransportMode; label: string; Icon: React.ElementType }> = [
  { id: 'motorcycle', label: 'Motorcycle', Icon: Bike },
  { id: 'car', label: 'Car', Icon: Car },
  { id: 'commuter', label: 'Commute', Icon: Bus },
];

const FUELS: Array<{ id: FuelKind; label: string }> = [
  { id: 'diesel', label: 'Diesel' },
  { id: 'unleaded', label: 'Unleaded 91' },
  { id: 'premium', label: 'Premium 95' },
];

/** Keeps what the person is typing; the total only uses it once it is a valid number. */
const NumberField: React.FC<{
  id: string;
  label: string;
  unit: string;
  min: number;
  max: number;
  value: number;
  onChange: (value: number) => void;
}> = ({ id, label, unit, min, max, value, onChange }) => {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const parsed = Number(draft);
  const invalid = draft.trim() === '' || !(parsed >= min && parsed <= max);

  return (
    <div>
      <label htmlFor={id} className="block font-semibold mb-1.5">
        {label}
      </label>
      <div className="flex items-center gap-2">
        <input
          id={id}
          type="number"
          inputMode="decimal"
          step="any"
          min={min}
          max={max}
          value={draft}
          aria-invalid={invalid}
          aria-describedby={`${id}-help`}
          onChange={(e) => {
            setDraft(e.target.value);
            const next = Number(e.target.value);
            if (e.target.value.trim() !== '' && next >= min && next <= max) onChange(next);
          }}
          onBlur={() => invalid && setDraft(String(value))}
          className={`num w-24 min-h-12 px-3 text-lg font-semibold bg-paper border-2 rounded-lg ${
            invalid ? 'border-up' : 'border-field'
          }`}
        />
        <span className="text-muted">{unit}</span>
      </div>
      <p id={`${id}-help`} className={`text-sm text-up ${invalid ? '' : 'sr-only'}`}>
        Enter {min} to {max}
      </p>
    </div>
  );
};

export const CommuterCalculator: React.FC<CommuterCalculatorProps> = ({ cityName, prices, deltas, upTo }) => {
  const [mode, setMode] = useState<TransportMode>('motorcycle');
  const [fuel, setFuel] = useState<FuelKind>('unleaded');
  const [inputs, setInputs] = useState(() => getDefaultPresetForMode('motorcycle'));
  const set = (key: keyof typeof inputs) => (value: number) => setInputs((prev) => ({ ...prev, [key]: value }));

  const commute = mode === 'commuter';
  // No fare forecast: nobody publishes how a pump change moves fares.
  const delta = commute ? 0 : deltas[fuel];
  const impact = calculateVehicleImpact({
    ...inputs,
    mode,
    fuelKind: fuel,
    currentPrice: prices[fuel],
    deltaPhp: delta,
  });

  return (
    <section id="budget" aria-labelledby="budget-heading" className="bg-card">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 lg:py-14">
        <h2 id="budget-heading" className="text-3xl font-extrabold leading-tight">
          What will you spend?
        </h2>

        <div className="mt-5 grid lg:grid-cols-2 gap-x-14 gap-y-8">
          <div className="space-y-6">
            <div role="group" aria-label="How you travel" className="grid grid-cols-3 gap-2 max-w-md">
              {MODES.map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={mode === id}
                  onClick={() => {
                    setMode(id);
                    setInputs(getDefaultPresetForMode(id));
                  }}
                  className={`min-h-16 px-1 py-2 flex flex-col items-center justify-center gap-1 font-semibold rounded-lg border-2 ${
                    mode === id ? 'bg-sign text-tar border-tar' : 'bg-paper border-line hover:border-field'
                  }`}
                >
                  <Icon className="w-6 h-6" aria-hidden="true" />
                  {label}
                </button>
              ))}
            </div>

            {commute ? (
              <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-x-4 sm:gap-x-8 gap-y-5">
                <NumberField id="rides" label="Rides per week" unit="rides" min={1} max={60} value={inputs.commuterTripsPerWeek} onChange={set('commuterTripsPerWeek')} />
                <NumberField id="fare" label="Fare per ride" unit="pesos" min={13} max={1000} value={inputs.baseFarePhp} onChange={set('baseFarePhp')} />
              </div>
            ) : (
              <>
                <div className="max-w-md">
                  <label htmlFor="fuel" className="block font-semibold mb-1.5">
                    Fuel
                  </label>
                  <select
                    id="fuel"
                    value={fuel}
                    onChange={(e) => setFuel(e.target.value as FuelKind)}
                    className="w-full min-h-12 px-3 text-base font-semibold bg-paper border-2 border-field rounded-lg"
                  >
                    {FUELS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.label}, {formatPhp(prices[f.id])}
                      </option>
                    ))}
                  </select>
                  {!prices.commonReported[fuel] && (
                    <p className="text-sm text-muted mt-1">Uses the middle of the station range.</p>
                  )}
                </div>
                <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-x-4 sm:gap-x-8 gap-y-5">
                  <NumberField id="km-week" label="Distance per week" unit="km" min={1} max={3000} value={inputs.weeklyKm} onChange={set('weeklyKm')} />
                  <NumberField id="km-liter" label="Fuel economy" unit="km/L" min={1} max={100} value={inputs.kmPerLiter} onChange={set('kmPerLiter')} />
                  <NumberField id="tank" label="Tank size" unit="liters" min={1} max={150} value={inputs.tankLiters} onChange={set('tankLiters')} />
                </div>
              </>
            )}
          </div>

          <div className="bg-tar text-white rounded-2xl p-5 sm:p-7 self-start" aria-live="polite">
            <p className="text-board-muted">{commute ? 'Your rides' : `At ${cityName} prices`}</p>
            <p className="num text-5xl sm:text-6xl font-extrabold leading-none mt-2">{formatPhp(impact.weeklySpend)}</p>
            <p className="text-lg font-semibold mt-1">per week</p>
            <dl className="num mt-5 pt-4 border-t border-white/20 grid grid-cols-2 gap-4">
              <div>
                <dt className="text-board-muted">Per month</dt>
                <dd className="text-2xl font-bold">{formatPhp(impact.monthlySpend)}</dd>
              </div>
              <div>
                <dt className="text-board-muted">{commute ? 'Per ride' : 'Full tank'}</dt>
                <dd className="text-2xl font-bold">{formatPhp(impact.fullTankCost)}</dd>
              </div>
            </dl>
            {delta !== 0 && (
              <p className="mt-4 pt-4 border-t border-white/20">
                If the news is right, a full tank goes{' '}
                <span className="lowercase">
                  <Change amount={impact.fullTankDelta} upTo={upTo[fuel]} onBoard />
                </span>{' '}
                on Tuesday.
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
