import React from 'react';
import type { ViewMode, WorkspacePage } from '../types/fuel';

interface HeaderProps {
  viewMode: ViewMode;
  onChangeViewMode: (mode: ViewMode) => void;
  activePage: WorkspacePage;
  onSelectPage: (page: WorkspacePage) => void;
  onFocusSearch: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  viewMode,
  onChangeViewMode,
  activePage,
  onSelectPage,
  onFocusSearch,
}) => {
  return (
    <header className="h-14 shrink-0 bg-slate-950/95 text-slate-100 border-b border-slate-800">
      <div className="max-w-[1440px] mx-auto h-full px-3 sm:px-5 lg:px-6 flex items-center justify-between gap-2 sm:gap-6">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            onSelectPage('forecast');
          }}
          className="font-display text-base sm:text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
        >
          FuelPricePH
        </a>

        {viewMode === 'detailed' && (
          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-300"
          >
            <button
              type="button"
              onClick={() => onSelectPage('forecast')}
              className={`hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activePage === 'forecast' ? 'text-amber-300 underline' : ''
              }`}
            >
              Price Forecast
            </button>
            <button
              type="button"
              onClick={() => onSelectPage('calculator')}
              className={`hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activePage === 'calculator' ? 'text-amber-300 underline' : ''
              }`}
            >
              Commuter Calc
            </button>
            <button
              type="button"
              onClick={() => onSelectPage('index')}
              className={`hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activePage === 'index' ? 'text-amber-300 underline' : ''
              }`}
            >
              PH Index
            </button>
          </nav>
        )}

        <div className="flex items-center gap-2 shrink-0">
          <div
            role="group"
            aria-label="Display mode"
            className="inline-flex items-center p-0.5 bg-slate-900 border border-slate-700 rounded-lg"
          >
            <button
              type="button"
              aria-pressed={viewMode === 'lite'}
              onClick={() => onChangeViewMode('lite')}
              className={`min-h-[34px] px-2.5 sm:px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                viewMode === 'lite'
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Lite Mode
            </button>
            <button
              type="button"
              aria-pressed={viewMode === 'detailed'}
              onClick={() => onChangeViewMode('detailed')}
              className={`min-h-[34px] px-2.5 sm:px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                viewMode === 'detailed'
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Detailed
            </button>
          </div>

          {viewMode === 'detailed' && (
            <button
              type="button"
              onClick={onFocusSearch}
              className="min-h-[36px] lg:min-h-0 px-2.5 sm:px-3.5 py-1.5 text-xs sm:text-sm font-semibold text-slate-950 bg-sky-400 rounded-lg hover:bg-sky-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Check City
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
