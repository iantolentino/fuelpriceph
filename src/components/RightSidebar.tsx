import React, { useState } from 'react';
import { AlertCircle, KeyRound, MapPin, RefreshCw, X } from 'lucide-react';
import { ISLAND_GROUPS } from '../data/luzonFuelData';
import type { CityFuelEntry, ProviderPreference } from '../types/fuel';

interface RightSidebarProps {
  cities: CityFuelEntry[];
  activeCityId: string;
  onSelectCity: (city: CityFuelEntry) => void;
  provider: ProviderPreference;
  onChangeProvider: (provider: ProviderPreference) => void;
  apiKeys: { gemini: string; groq: string };
  onChangeApiKey: (provider: 'gemini' | 'groq', key: string) => void;
  serverCaps: { groqConfigured: boolean; geminiConfigured: boolean };
  onRefreshLive: () => void;
  isFetchingLive: boolean;
  liveNotice: string | null;
  onDismissNotice: () => void;
}

export const RightSidebar: React.FC<RightSidebarProps> = ({
  cities,
  activeCityId,
  onSelectCity,
  provider,
  onChangeProvider,
  apiKeys,
  onChangeApiKey,
  serverCaps,
  onRefreshLive,
  isFetchingLive,
  liveNotice,
  onDismissNotice,
}) => {
  const [keyDraft, setKeyDraft] = useState('');
  const aiProvider = provider === 'gemini' || provider === 'groq' ? provider : null;
  const hasKey = aiProvider
    ? Boolean(apiKeys[aiProvider]) ||
      (aiProvider === 'gemini' ? serverCaps.geminiConfigured : serverCaps.groqConfigured)
    : true;

  return (
    <aside
      aria-label="City and forecast settings"
      className="order-2 lg:order-3 w-full lg:w-72 shrink-0 bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col gap-3 min-h-0"
    >
      {/* ponytail: native <select> is the "button that opens a city list" — keyboard, mobile picker and a11y for free */}
      <label className="block">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-300 mb-1">
          <MapPin className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" /> City
        </span>
        <select
          value={activeCityId}
          onChange={(e) => {
            const next = cities.find((c) => c.id === e.target.value);
            if (next) onSelectCity(next);
          }}
          className="w-full min-h-[44px] px-3 text-sm font-semibold bg-amber-400 text-slate-950 rounded-lg cursor-pointer focus:outline-none focus:ring-2 focus:ring-amber-200"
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

      <button
        type="button"
        disabled={isFetchingLive}
        onClick={onRefreshLive}
        className="inline-flex items-center justify-center gap-2 min-h-[36px] px-3 text-xs font-medium text-sky-300 bg-sky-950/60 border border-sky-500/40 rounded-lg hover:bg-sky-900/60 disabled:opacity-60 cursor-pointer"
      >
        <RefreshCw className={`w-3.5 h-3.5 ${isFetchingLive ? 'animate-spin' : ''}`} aria-hidden="true" />
        {isFetchingLive ? 'Updating…' : 'Refresh prices'}
      </button>

      <div className="pt-3 border-t border-slate-800 space-y-2">
        <label htmlFor="forecast-engine-select" className="block text-xs font-semibold text-slate-300">
          Next-week outlook by
        </label>
        <select
          id="forecast-engine-select"
          value={provider}
          onChange={(e) => onChangeProvider(e.target.value as ProviderPreference)}
          className="w-full min-h-[40px] px-2.5 text-xs bg-slate-950 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-amber-400"
        >
          <option value="rss">News headlines</option>
          <option value="gemini">Gemini AI</option>
          <option value="groq">Groq AI</option>
        </select>

        {aiProvider && (
          <form
            className="space-y-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              onChangeApiKey(aiProvider, keyDraft.trim());
              setKeyDraft('');
            }}
          >
            {apiKeys[aiProvider] ? (
              <div className="flex items-center justify-between gap-2 text-xs text-emerald-300">
                <span className="inline-flex items-center gap-1">
                  <KeyRound className="w-3.5 h-3.5" aria-hidden="true" /> Your key is saved in this browser
                </span>
                <button
                  type="button"
                  onClick={() => onChangeApiKey(aiProvider, '')}
                  className="text-slate-400 hover:text-white underline cursor-pointer"
                >
                  Remove
                </button>
              </div>
            ) : (
              <>
                <input
                  type="password"
                  autoComplete="off"
                  value={keyDraft}
                  onChange={(e) => setKeyDraft(e.target.value)}
                  placeholder={hasKey ? 'Optional: your own API key' : `Paste ${aiProvider === 'gemini' ? 'Gemini' : 'Groq'} API key`}
                  aria-label={`${aiProvider} API key`}
                  className="w-full min-h-[38px] px-2.5 text-xs bg-slate-950 border border-slate-700 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                />
                <button
                  type="submit"
                  disabled={!keyDraft.trim()}
                  className="w-full min-h-[34px] text-xs font-semibold text-slate-950 bg-amber-400 rounded-lg disabled:opacity-50 cursor-pointer"
                >
                  Save key
                </button>
                <a
                  href={aiProvider === 'gemini' ? 'https://aistudio.google.com/apikey' : 'https://console.groq.com/keys'}
                  target="_blank"
                  rel="noreferrer"
                  className="block text-[11px] text-sky-300 hover:underline"
                >
                  Get a free key
                </a>
              </>
            )}
          </form>
        )}
      </div>

      {liveNotice && (
        <div
          role="alert"
          className="flex items-start justify-between gap-2 p-2.5 bg-amber-950/50 border border-amber-500/40 rounded-lg text-xs text-amber-200"
        >
          <span className="flex items-start gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
            {liveNotice}
          </span>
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
    </aside>
  );
};
