import React from 'react';
import { Calculator, Map, TrendingUp } from 'lucide-react';
import type { WorkspacePage } from '../types/fuel';

interface LeftSidebarProps {
  activePage: WorkspacePage;
  onSelectPage: (page: WorkspacePage) => void;
  locationName: string;
  regionLabel: string;
  stationBrands: string[];
  dataSourceText: string;
}

const NAV_ITEMS: Array<{
  id: WorkspacePage;
  label: string;
  description: string;
  Icon: React.ElementType;
}> = [
  {
    id: 'forecast',
    label: 'Price Forecast',
    description: 'Will gas prices go up or down?',
    Icon: TrendingUp,
  },
  {
    id: 'calculator',
    label: 'Vehicle & Commuter',
    description: 'Car, motorcycle & PUV budget',
    Icon: Calculator,
  },
  {
    id: 'index',
    label: 'PH Pump Index',
    description: 'Luzon, Visayas & Mindanao cities',
    Icon: Map,
  },
];

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  activePage,
  onSelectPage,
  locationName,
  regionLabel,
  stationBrands,
  dataSourceText,
}) => {
  return (
    <aside
      aria-label="Workspace views"
      className="order-3 lg:order-1 w-full lg:w-60 shrink-0 flex flex-col justify-between gap-4 bg-slate-900 border border-slate-800 rounded-xl p-4"
    >
      <div className="hidden lg:block space-y-4">
        <div>
          <h2 className="font-display text-xs font-semibold text-slate-400 px-2 mb-2">
            PH Fuel Dashboard
          </h2>
          <div role="tablist" aria-label="Dashboard pages" className="grid grid-cols-1 gap-1.5">
            {NAV_ITEMS.map(({ id, label, description, Icon }) => {
              const active = activePage === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onSelectPage(id)}
                  className={`w-full text-left px-3 py-2.5 rounded-lg transition-colors cursor-pointer flex items-start gap-2.5 border ${
                    active
                      ? 'bg-amber-400 text-slate-950 border-amber-300'
                      : 'text-slate-200 border-transparent hover:bg-slate-800/80 hover:text-white'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      active ? 'text-slate-950' : 'text-slate-400'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold leading-tight">
                      {label}
                    </span>
                    <span
                      className={`block text-xs mt-0.5 leading-snug ${
                        active ? 'text-slate-900' : 'text-slate-400'
                      }`}
                    >
                      {description}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="lg:pt-4 lg:border-t lg:border-slate-800 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-3 text-xs">
        <div>
          <div className="text-slate-400">Current Focus</div>
          <div className="font-display font-semibold text-white text-sm mt-0.5">
            {locationName}
          </div>
          <div className="text-slate-300">{regionLabel}</div>
        </div>
        <div>
          <div className="text-slate-400">Major Stations</div>
          <div className="text-slate-200 mt-0.5 leading-relaxed">
            {stationBrands.join(', ')}
          </div>
        </div>
        <div className="sm:pt-0 pt-2 lg:pt-2 border-t sm:border-t-0 lg:border-t border-slate-800 text-slate-400">
          {dataSourceText}
        </div>
      </div>
    </aside>
  );
};
