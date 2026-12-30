import React from 'react';
import { MapPin } from 'lucide-react';
import { ISLAND_GROUPS } from '../data/luzonFuelData';
import type { CityFuelEntry } from '../types/fuel';

interface LiteFuelViewProps {
  cities: CityFuelEntry[];
  selectedCity: CityFuelEntry;
  onSelectCity: (city: CityFuelEntry) => void;
  children: React.ReactNode;
}

export const LiteFuelView: React.FC<LiteFuelViewProps> = ({ cities, selectedCity, onSelectCity, children }) => (
  <div className="max-w-5xl w-full mx-auto flex flex-col gap-4 py-2 sm:py-4">
    <label className="block">
      <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-300 mb-1.5">
        <MapPin className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" /> City
      </span>
      <select
        value={selectedCity.id}
        onChange={(e) => {
          const next = cities.find((c) => c.id === e.target.value);
          if (next) onSelectCity(next);
        }}
        className="w-full sm:max-w-sm min-h-[44px] px-3 text-sm bg-slate-900 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-amber-400"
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
    {children}
  </div>
);
