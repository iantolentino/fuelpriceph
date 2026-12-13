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
  ProviderPreference,
  ViewMode,
  WorkspacePage,
} from './types/fuel';
import {
  buildFuelDatePeriods,
  getTodayManilaIso,
  resolveDatePeriodByIso,
} from './utils/datePeriods';
import { formatPhp } from './utils/fuelCalculations';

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
  const [cities, setCities] = useState<CityFuelEntry[] | null>(null);
  const [latestLabel, setLatestLabel] = useState('');
  const [loadError, setLoadError] = useState(false);

  async function loadCities() {
    setLoadError(false);
    try {
      const res = await fetch('/api/luzon/index?refresh=1');
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as { cities?: CityFuelEntry[]; doePeriodLabel?: string };
      if (!data?.cities?.length) throw new Error('empty');
      setLatestLabel(data.doePeriodLabel ?? '');
      setCities(data.cities);
    } catch {
      setLoadError(true);
    }
  }

  useEffect(() => {
    void loadCities();
  }, []);

  if (!cities) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-slate-950 text-slate-300 px-4 text-center">
        {loadError ? (
          <>
            <p>Couldn't load the latest DOE fuel prices right now.</p>
            <button
              onClick={() => void loadCities()}
              className="rounded-lg bg-amber-400 px-4 py-2 font-semibold text-slate-950"
            >
              Try again
            </button>
          </>
        ) : (
          <p className="animate-pulse">Loading latest DOE pump prices and fuel news…</p>
        )}
      </div>
    );
  }

  return <Dashboard initialCities={cities} initialLatestLabel={latestLabel} />;
}

function Dashboard({
  initialCities,
  initialLatestLabel,
}: {
  initialCities: CityFuelEntry[];
  initialLatestLabel: string;
}) {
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
  const [selectedDateIso, setSelectedDateIso] = useState<string>(() => getTodayManilaIso());
  const [activePage, setActivePage] = useState<WorkspacePage>('forecast');
  const [phCities, setPhCities] = useState<CityFuelEntry[]>(initialCities);
  const [latestLabel, setLatestLabel] = useState(initialLatestLabel);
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
      const data = (await res.json()) as { cities?: CityFuelEntry[]; doePeriodLabel?: string };
      if (data?.cities && data.cities.length > 0) {
        setPhCities(data.cities);
        if (data.doePeriodLabel) setLatestLabel(data.doePeriodLabel);
      }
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

    // Clear server cache on browser reload so users always receive updated pump prices & news
    void fetchLivePrices(DEFAULT_CITY.city, true);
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

  const activePrices = useMemo(() => {
    if (liveResult) {
      return {
        diesel: liveResult.prices.diesel,
        unleaded: liveResult.prices.unleaded,
        premium: liveResult.prices.premium,
      };
    }
    return {
      diesel: selectedCity.prices.diesel,
      unleaded: selectedCity.prices.unleaded,
      premium: selectedCity.prices.premium,
    };
  }, [liveResult, selectedCity]);

  const activeDeltas = useMemo(() => {
    if (liveResult) {
      return liveResult.forecast.estimatedDeltaPhp;
    }
    return selectedCity.forecast.estimatedDeltaPhp;
  }, [liveResult, selectedCity]);

  const activeLocationLabel = liveResult
    ? `${liveResult.resolvedLocation} · ${liveResult.regionLabel}`
    : `${selectedCity.city}, ${selectedCity.province} · ${selectedCity.regionName}`;

  const fuelStripItems = useMemo(() => {
    const trend = selectedCity.prices.weeklyTrend;
    return [
      {
        kind: 'diesel' as const,
        label: 'Diesel',
        price: activePrices.diesel,
        rangeText:
          liveResult?.prices.dieselRange ??
          `${formatPhp(selectedCity.prices.dieselRange[0])}–${formatPhp(selectedCity.prices.dieselRange[1])}`,
        delta: activeDeltas.diesel,
        trendValues: liveResult
          ? [...trend.slice(0, 3).map((t) => t.diesel), activePrices.diesel]
          : trend.map((t) => t.diesel),
      },
      {
        kind: 'unleaded' as const,
        label: 'Unleaded',
        price: activePrices.unleaded,
        rangeText:
          liveResult?.prices.unleadedRange ??
          `${formatPhp(selectedCity.prices.unleadedRange[0])}–${formatPhp(selectedCity.prices.unleadedRange[1])}`,
        delta: activeDeltas.unleaded,
        trendValues: liveResult
          ? [...trend.slice(0, 3).map((t) => t.unleaded), activePrices.unleaded]
          : trend.map((t) => t.unleaded),
      },
      {
        kind: 'premium' as const,
        label: 'Premium',
        price: activePrices.premium,
        rangeText:
          liveResult?.prices.premiumRange ??
          `${formatPhp(selectedCity.prices.premiumRange[0])}–${formatPhp(selectedCity.prices.premiumRange[1])}`,
        delta: activeDeltas.premium,
        trendValues: liveResult
          ? [...trend.slice(0, 3).map((t) => t.premium), activePrices.premium]
          : trend.map((t) => t.premium),
      },
    ];
  }, [activePrices, activeDeltas, liveResult, selectedCity]);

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
          refresh: forceRefresh,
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
        void refreshCityIndex(false);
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

  const sourceBadge = liveResult?.priceSourceLabel || selectedCity.prices.lastUpdated;

  const datePeriods = useMemo(
    () =>
      buildFuelDatePeriods({
        todayIso: getTodayManilaIso(),
        currentPrices: activePrices,
        currentDeltas: activeDeltas,
        sourceLabel: sourceBadge,
      }),
    [activePrices, activeDeltas, sourceBadge]
  );

  const activeDatePeriod = useMemo(
    () => resolveDatePeriodByIso(datePeriods, selectedDateIso),
    [datePeriods, selectedDateIso]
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
        <main className="flex-1 min-h-0 max-w-[1440px] w-full mx-auto px-3 sm:px-5 lg:px-6 py-4 flex flex-col justify-center">
          <LiteFuelView
            cities={phCities}
            selectedCity={selectedCity}
            onSelectCity={handleSelectCity}
            periods={datePeriods}
            activePeriod={activeDatePeriod}
            selectedDateIso={selectedDateIso}
            onChangeDateIso={setSelectedDateIso}
            onSelectPeriod={(period) => setSelectedDateIso(period.anchorDateIso)}
            selectedFuel={selectedFuel}
            onSelectFuel={setSelectedFuel}
            isLoading={isFetchingLive}
            locationHeading={liveResult ? liveResult.resolvedLocation : selectedCity.city}
            onRefreshLive={() =>
              void fetchLivePrices(
                liveResult ? liveResult.query : `${selectedCity.city}, ${selectedCity.province}`,
                true
              )
            }
            liveRangeOverrides={
              liveResult
                ? {
                    dieselRange: liveResult.prices.dieselRange,
                    unleadedRange: liveResult.prices.unleadedRange,
                    premiumRange: liveResult.prices.premiumRange,
                  }
                : undefined
            }
          />
        </main>
      ) : (
        <main className="flex-1 min-h-0 max-w-[1440px] w-full mx-auto px-3 sm:px-5 lg:px-6 py-3 flex flex-col lg:flex-row gap-3.5 lg:gap-4 lg:overflow-hidden">

        {/* Center Workspace: Three-Part Pump Breakdown FIRST on Mobile, Tablet & Desktop */}
        <div className="order-1 lg:order-2 flex-1 min-w-0 min-h-0 flex flex-col gap-3.5 lg:gap-4 lg:overflow-hidden">
          <FuelPriceStrip
            items={fuelStripItems}
            selectedFuel={selectedFuel}
            onSelectFuel={(kind) => {
              setSelectedFuel(kind);
            }}
            isLoading={isFetchingLive}
            locationHeading={liveResult ? liveResult.resolvedLocation : selectedCity.city}
            sourceBadge={sourceBadge}
            latestLabel={latestLabel}
          />

          {/* Compact Mobile & Tablet Workspace Switcher right below the 3-Part Pump Breakdown */}
          <div
            role="tablist"
            aria-label="Switch dashboard view"
            className="lg:hidden grid grid-cols-2 gap-1 p-1 bg-slate-900 border border-slate-800 rounded-xl shrink-0"
          >
            {(
              [
                { id: 'forecast', label: 'Forecast' },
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
                locationLabel={activeLocationLabel}
                direction={
                  liveResult ? liveResult.forecast.direction : selectedCity.forecast.direction
                }
                confidence={
                  liveResult ? liveResult.forecast.confidence : selectedCity.forecast.confidence
                }
                confidencePercent={
                  liveResult
                    ? liveResult.forecast.confidencePercent
                    : selectedCity.forecast.confidencePercent
                }
                effectiveWindow={
                  liveResult
                    ? liveResult.forecast.effectiveWindow
                    : selectedCity.forecast.effectiveWindow
                }
                summary={
                  liveResult ? liveResult.forecast.summary : selectedCity.forecast.summary
                }
                estimatedDeltaPhp={activeDeltas}
                deltaKnown={
                  liveResult ? liveResult.forecast.deltaKnown : selectedCity.forecast.deltaKnown
                }
                deltaSources={
                  liveResult ? liveResult.forecast.deltaSources : selectedCity.forecast.deltaSources
                }
                drivers={
                  liveResult ? liveResult.forecast.drivers : selectedCity.forecast.drivers
                }
                headlines={
                  liveResult?.headlines && liveResult.headlines.length > 0
                    ? liveResult.headlines
                    : selectedCity.forecast.newsHeadlines
                }
                topicFeeds={liveResult?.topicFeeds ?? []}
                liveSources={liveResult?.sources ?? []}
                sourceMode={liveResult ? 'live-web' : 'reference'}
                isLoading={isFetchingLive}
              />
            )}

            {activePage === 'calculator' && (
              <CommuterCalculator
                locationLabel={activeLocationLabel}
                prices={activePrices}
                deltas={activeDeltas}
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

      <footer className="py-2.5 lg:py-0 lg:h-10 shrink-0 border-t border-slate-800 bg-slate-900">
        <div className="max-w-[1440px] mx-auto h-full px-3 sm:px-5 lg:px-6 flex flex-col sm:flex-row items-center justify-between gap-2 sm:gap-4 text-xs text-slate-400">
          <div className="truncate max-w-full">
            Source: DOE weekly pump price reports
          </div>
        </div>
      </footer>
    </div>
  );
}
