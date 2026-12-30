import { useEffect, useMemo, useState } from 'react';
import { CommuterCalculator } from './components/CommuterCalculator';
import { ForecastPanel } from './components/ForecastPanel';
import { FuelPriceStrip } from './components/FuelPriceStrip';
import { Header } from './components/Header';
import { LiteFuelView } from './components/LiteFuelView';
import { RightSidebar } from './components/RightSidebar';
import type {
  CityFuelEntry,
  FuelKind,
  LiveFuelResult,
  NationalBenchmark,
  PriceAnnouncement,
  ProviderPreference,
  ViewMode,
  WorkspacePage,
} from './types/fuel';

interface CityIndex {
  cities: CityFuelEntry[];
  announcements: PriceAnnouncement[];
  nationalBenchmark: NationalBenchmark | null;
}

const AUTO_REFRESH_MS = 10 * 60 * 1000; // matches the server cache TTL

function readStorage(key: string): string {
  try {
    return window.localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}

function writeStorage(key: string, value: string) {
  try {
    if (value) window.localStorage.setItem(key, value);
    else window.localStorage.removeItem(key);
  } catch {
    // Ignore storage failures in restricted contexts
  }
}

// Prices only come from the live API (DOE reports + news). No built-in price data is shown.
export default function App() {
  const [index, setIndex] = useState<CityIndex | null>(null);
  const [loadError, setLoadError] = useState(false);

  async function loadCities() {
    setLoadError(false);
    try {
      const res = await fetch('/api/luzon/index');
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as CityIndex;
      if (!data?.cities?.length) throw new Error('empty');
      setIndex(data);
    } catch {
      setLoadError(true);
    }
  }

  useEffect(() => {
    void loadCities();
  }, []);

  if (!index) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-slate-950 text-slate-300 px-4 text-center">
        {loadError ? (
          <>
            <p>Couldn't load DOE prices.</p>
            <button
              onClick={() => void loadCities()}
              className="rounded-lg bg-amber-400 px-4 py-2 font-semibold text-slate-950"
            >
              Try again
            </button>
          </>
        ) : (
          <p className="animate-pulse">Loading prices…</p>
        )}
      </div>
    );
  }

  return <Dashboard initialIndex={index} />;
}

function Dashboard({ initialIndex }: { initialIndex: CityIndex }) {
  const initialCities = initialIndex.cities;
  // The visitor's saved city, else Angeles.
  const DEFAULT_CITY =
    initialCities.find((c) => c.id === readStorage('fuelpriceph:city')) ??
    initialCities.find((c) => c.id === 'r3-angeles') ??
    initialCities[0];

  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    try {
      return window.localStorage.getItem('fuelpriceph:viewMode') === 'lite' ? 'lite' : 'detailed';
    } catch {
      return 'detailed';
    }
  });
  const [activePage, setActivePage] = useState<WorkspacePage>('forecast');
  const [index, setIndex] = useState<CityIndex>(initialIndex);
  const phCities = index.cities;
  const [apiKeys, setApiKeys] = useState(() => ({
    gemini: readStorage('fuelpriceph:key:gemini'),
    groq: readStorage('fuelpriceph:key:groq'),
  }));
  const [selectedCityId, setSelectedCityId] = useState<string>(DEFAULT_CITY.id);
  const [selectedFuel, setSelectedFuel] = useState<FuelKind>('unleaded');
  const [provider, setProvider] = useState<ProviderPreference>('rss');

  const [liveResult, setLiveResult] = useState<LiveFuelResult | null>(null);
  const [isFetchingLive, setIsFetchingLive] = useState<boolean>(false);
  const [liveNotice, setLiveNotice] = useState<string | null>(null);
  const [serverCaps, setServerCaps] = useState<{
    groqConfigured: boolean;
    geminiConfigured: boolean;
  }>({ groqConfigured: false, geminiConfigured: false });

  const selectedCity = useMemo(
    () => phCities.find((c) => c.id === selectedCityId) ?? phCities[0],
    [phCities, selectedCityId]
  );

  async function refreshCityIndex(forceRefresh: boolean) {
    try {
      const res = await fetch(`/api/luzon/index${forceRefresh ? '?refresh=1' : ''}`);
      if (!res.ok) return;
      const data = (await res.json()) as CityIndex;
      if (data?.cities?.length) setIndex(data);
    } catch {
      // Keep existing city dataset on transient network hiccup
    }
  }

  useEffect(() => {
    fetch('/api/health')
      .then((res) => res.json())
      .then((data: { groqConfigured?: boolean; geminiConfigured?: boolean }) => {
        setServerCaps({
          groqConfigured: Boolean(data.groqConfigured),
          geminiConfigured: Boolean(data.geminiConfigured),
        });
      })
      .catch(() => {
        // Ignore transient startup check errors
      });

    void fetchLivePrices(DEFAULT_CITY.city, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep prices and news current while the tab stays open.
  useEffect(() => {
    const id = window.setInterval(() => {
      void refreshCityIndex(false);
      void fetchLivePrices(selectedCity.city, false);
    }, AUTO_REFRESH_MS);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCity.id, provider, apiKeys]);

  // Pump prices always come from the city's DOE report, never from the news or an AI.
  const activePrices = selectedCity.prices;
  const forecast = liveResult?.forecast ?? selectedCity.forecast;
  const known = forecast.deltaKnown;
  const nextWeekDeltas = {
    diesel: known?.diesel ? forecast.estimatedDeltaPhp.diesel : 0,
    unleaded: known?.unleaded ? forecast.estimatedDeltaPhp.unleaded : 0,
    premium: known?.premium ? forecast.estimatedDeltaPhp.premium : 0,
  };

  async function fetchLivePrices(queryToFetch: string, forceRefresh = false) {
    const trimmed = queryToFetch.trim();
    if (!trimmed) {
      setLiveNotice('Please enter a Philippine city, province, or region first.');
      return;
    }

    setIsFetchingLive(true);
    setLiveNotice(null);

    try {
      const response = await fetch('/api/fuel/live', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: trimmed,
          provider,
          apiKey: provider === 'gemini' || provider === 'groq' ? apiKeys[provider] || undefined : undefined,
        }),
      });

      const data = (await response.json()) as LiveFuelResult & { error?: string };
      if (!response.ok) {
        setLiveNotice(data.error || 'Unable to fetch live fuel prices right now.');
        return;
      }

      setLiveResult(data);
      if (data.aiNotice) {
        setLiveNotice(data.aiNotice);
      }
      if (forceRefresh) {
        void refreshCityIndex(true);
      }
    } catch {
      setLiveNotice('Network error while connecting to live fuel search.');
    } finally {
      setIsFetchingLive(false);
    }
  }

  function handleSelectCity(city: CityFuelEntry) {
    setSelectedCityId(city.id);
    writeStorage('fuelpriceph:city', city.id);
    setLiveNotice(null);
    void fetchLivePrices(city.city, false);
  }

  function handleChangeViewMode(nextMode: ViewMode) {
    setViewMode(nextMode);
    try {
      window.localStorage.setItem('fuelpriceph:viewMode', nextMode);
    } catch {
      // Ignore storage failures in restricted contexts
    }
  }

  const priceStrip = (
    <FuelPriceStrip
      city={selectedCity}
      announcements={index.announcements}
      nearby={phCities.filter((c) => c.province === selectedCity.province && c.id !== selectedCity.id)}
      onSelectCity={handleSelectCity}
      benchmark={index.nationalBenchmark}
      selectedFuel={selectedFuel}
      onSelectFuel={setSelectedFuel}
    />
  );

  return (
    <div id="top" className="min-h-screen lg:h-screen flex flex-col bg-slate-950 text-slate-100">
      <Header
        viewMode={viewMode}
        onChangeViewMode={handleChangeViewMode}
        activePage={activePage}
        onSelectPage={setActivePage}
      />

      {viewMode === 'lite' ? (
        <main className="flex-1 min-h-0 max-w-[1440px] w-full mx-auto px-3 sm:px-5 lg:px-6 py-4">
          <LiteFuelView cities={phCities} selectedCity={selectedCity} onSelectCity={handleSelectCity}>
            {priceStrip}
          </LiteFuelView>
        </main>
      ) : (
        <main className="flex-1 min-h-0 max-w-[1440px] w-full mx-auto px-3 sm:px-5 lg:px-6 py-3 flex flex-col lg:flex-row gap-3.5 lg:gap-4 lg:overflow-hidden">

        {/* Center Workspace: Three-Part Pump Breakdown FIRST on Mobile, Tablet & Desktop */}
        <div className="order-1 lg:order-2 flex-1 min-w-0 min-h-0 flex flex-col gap-3.5 lg:gap-4 lg:overflow-hidden">
          {priceStrip}

          {/* Compact Mobile & Tablet Workspace Switcher right below the 3-Part Pump Breakdown */}
          <div
            role="tablist"
            aria-label="Switch dashboard view"
            className="lg:hidden grid grid-cols-2 gap-1 p-1 bg-slate-900 border border-slate-800 rounded-xl shrink-0"
          >
            {(
              [
                { id: 'forecast', label: 'News' },
                { id: 'calculator', label: 'Fuel Budget' },
              ] as const
            ).map((tab) => {
              const active = activePage === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActivePage(tab.id)}
                  className={`min-h-[44px] px-2 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap text-center cursor-pointer ${
                    active
                      ? 'bg-amber-400 text-slate-950'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="lg:flex-1 lg:min-h-0">
            {activePage === 'forecast' && (
              <ForecastPanel
                forecast={forecast}
                isAi={Boolean(liveResult && liveResult.providerUsed !== 'rss-live')}
                headlines={
                  liveResult?.headlines?.length
                    ? liveResult.headlines
                    : selectedCity.forecast.newsHeadlines
                }
                topicFeeds={liveResult?.topicFeeds ?? []}
                isLoading={isFetchingLive}
              />
            )}

            {activePage === 'calculator' && (
              <CommuterCalculator
                prices={activePrices}
                deltas={nextWeekDeltas}
                selectedFuel={selectedFuel}
                onSelectFuel={setSelectedFuel}
              />
            )}

          </div>
        </div>

        <RightSidebar
          cities={phCities}
          activeCityId={selectedCity.id}
          onSelectCity={handleSelectCity}
          provider={provider}
          onChangeProvider={(nextProvider) => {
            setProvider(nextProvider);
            setLiveNotice(null);
          }}
          apiKeys={apiKeys}
          onChangeApiKey={(which, key) => {
            writeStorage(`fuelpriceph:key:${which}`, key);
            setApiKeys((prev) => ({ ...prev, [which]: key }));
          }}
          serverCaps={serverCaps}
          onRefreshLive={() => void fetchLivePrices(selectedCity.city, true)}
          isFetchingLive={isFetchingLive}
          liveNotice={liveNotice}
          onDismissNotice={() => setLiveNotice(null)}
        />
      </main>
      )}

    </div>
  );
}
