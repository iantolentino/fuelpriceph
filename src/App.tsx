import { useEffect, useMemo, useState } from 'react';
import { CommuterCalculator } from './components/CommuterCalculator';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { NewsSection } from './components/NewsSection';
import { PriceBoard } from './components/PriceBoard';
import type {
  CityFuelEntry,
  LiveFuelResult,
  NationalBenchmark,
  PriceAnnouncement,
  ProviderPreference,
} from './types/fuel';
import { outlookByFuel, type FuelOutlook } from './utils/newsParser';

interface CityIndex {
  cities: CityFuelEntry[];
  announcements: PriceAnnouncement[];
  nationalBenchmark: NationalBenchmark | null;
  syncedAt: string;
}

async function fetchIndex(url: string): Promise<CityIndex> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(String(res.status));
  const data = (await res.json()) as CityIndex;
  if (!data?.cities?.length) throw new Error('empty');
  return data;
}

// DOE reports weekly, so an older saved copy would show outdated prices.
const SAVED_MAX_AGE_MS = 8 * 24 * 60 * 60 * 1000;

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
  // True while the prices on screen are the copy saved with the last deploy.
  const [isSaved, setIsSaved] = useState(false);

  async function loadCities() {
    setLoadError(false);
    let live = false;
    // The live prices usually arrive within a second. If not, show the saved ones meanwhile.
    const savedTimer = window.setTimeout(async () => {
      const saved = await fetchIndex('/prices.json').catch(() => null);
      if (live || !saved || Date.now() - Date.parse(saved.syncedAt) > SAVED_MAX_AGE_MS) return;
      setIndex((current) => current ?? saved);
      setIsSaved(true);
    }, 800);
    try {
      const data = await fetchIndex('/api/luzon/index');
      live = true;
      setIndex(data);
      setIsSaved(false);
    } catch {
      setLoadError(true);
    } finally {
      if (live) window.clearTimeout(savedTimer);
    }
  }

  useEffect(() => {
    void loadCities();
  }, []);

  if (!index) {
    return (
      <>
        <Header />
        <main className="bg-sign text-tar">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-4 pb-8 lg:pt-8 min-h-[36rem] grid lg:grid-cols-2 gap-x-14 gap-y-6 content-start">
            {loadError ? (
              <div role="alert">
                <h1 className="text-4xl font-extrabold">Prices didn't load</h1>
                <p className="mt-2">DOE's website may be slow right now.</p>
                <button
                  type="button"
                  onClick={() => void loadCities()}
                  className="mt-5 min-h-12 px-6 font-semibold bg-tar text-white rounded-lg"
                >
                  Try again
                </button>
              </div>
            ) : (
              <>
                <h1 role="status" className="text-4xl sm:text-5xl font-extrabold">
                  Getting DOE prices…
                </h1>
                <div className="h-96 bg-tar rounded-2xl animate-pulse" aria-hidden="true" />
              </>
            )}
          </div>
          <div className="road" aria-hidden="true" />
        </main>
      </>
    );
  }

  return (
    <Dashboard
      initialIndex={index}
      savedNote={!isSaved ? null : loadError ? "Newest prices didn't load. Showing saved ones." : 'Checking for newer prices…'}
    />
  );
}

function Dashboard({ initialIndex, savedNote }: { initialIndex: CityIndex; savedNote: string | null }) {
  const initialCities = initialIndex.cities;
  // The visitor's saved city, else Angeles.
  const DEFAULT_CITY =
    initialCities.find((c) => c.id === readStorage('fuelpriceph:city')) ??
    initialCities.find((c) => c.id === 'r3-angeles') ??
    initialCities[0];

  const [index, setIndex] = useState<CityIndex>(initialIndex);
  // The live prices replace the saved ones when they arrive.
  useEffect(() => setIndex(initialIndex), [initialIndex]);
  const phCities = index.cities;
  const [apiKeys, setApiKeys] = useState(() => ({
    gemini: readStorage('fuelpriceph:key:gemini'),
    groq: readStorage('fuelpriceph:key:groq'),
  }));
  const [selectedCityId, setSelectedCityId] = useState<string>(DEFAULT_CITY.id);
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

  const topicFeeds = liveResult?.topicFeeds ?? [];
  const headlines = liveResult?.headlines?.length ? liveResult.headlines : selectedCity.forecast.newsHeadlines;
  const isAi = Boolean(liveResult && liveResult.providerUsed !== 'rss-live');
  const outlook = useMemo(() => {
    if (!isAi || !liveResult) {
      return outlookByFuel([...headlines, ...topicFeeds.flatMap((t) => t.items)], new Date());
    }
    const { direction, deltaKnown, estimatedDeltaPhp } = liveResult.forecast;
    const fromAi = (known: boolean | undefined, amount: number): FuelOutlook | null => {
      const dir = known && amount !== 0 ? (amount > 0 ? 'up' : 'down') : direction;
      return dir === 'hold' ? null : { direction: dir, amount: known ? Math.abs(amount) || null : null, upTo: false, from: null };
    };
    return {
      gasoline: fromAi(deltaKnown?.unleaded, estimatedDeltaPhp.unleaded),
      diesel: fromAi(deltaKnown?.diesel, estimatedDeltaPhp.diesel),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveResult, selectedCity]);
  const signed = (o: FuelOutlook | null) => (o?.amount ? (o.direction === 'up' ? o.amount : -o.amount) : 0);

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

  return (
    <div id="top">
      <Header />
      <main>
        <PriceBoard
          cities={phCities}
          city={selectedCity}
          announcements={index.announcements}
          benchmark={index.nationalBenchmark}
          onSelectCity={handleSelectCity}
          onRefresh={() => void fetchLivePrices(selectedCity.city, true)}
          isRefreshing={isFetchingLive}
          note={savedNote}
        />
        {liveNotice && (
          <div role="alert" className="max-w-6xl mx-auto px-4 sm:px-6 pt-4 flex items-center justify-between gap-4">
            <p className="font-semibold">{liveNotice}</p>
            <button type="button" onClick={() => setLiveNotice(null)} className="min-h-11 underline shrink-0">
              Close
            </button>
          </div>
        )}
        <NewsSection
          outlook={outlook}
          isAi={isAi}
          headlines={headlines}
          topicFeeds={topicFeeds}
          isLoading={isFetchingLive}
        />
        <CommuterCalculator
          cityName={selectedCity.city}
          prices={selectedCity.prices}
          deltas={{ diesel: signed(outlook.diesel), unleaded: signed(outlook.gasoline), premium: signed(outlook.gasoline) }}
          upTo={{
            diesel: Boolean(outlook.diesel?.upTo),
            unleaded: Boolean(outlook.gasoline?.upTo),
            premium: Boolean(outlook.gasoline?.upTo),
          }}
        />
      </main>
      <Footer
        provider={provider}
        onChangeProvider={(next) => {
          setProvider(next);
          setLiveNotice(null);
        }}
        apiKeys={apiKeys}
        onChangeApiKey={(which, key) => {
          writeStorage(`fuelpriceph:key:${which}`, key);
          setApiKeys((prev) => ({ ...prev, [which]: key }));
        }}
        serverCaps={serverCaps}
      />
    </div>
  );
}
