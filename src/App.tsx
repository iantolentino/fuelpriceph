import { useEffect, useMemo, useState } from 'react';
import { CommuterCalculator } from './components/CommuterCalculator';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { NewsSection } from './components/NewsSection';
import { PriceBoard } from './components/PriceBoard';
import type { CityFuelEntry, NewsTopic, PriceIndex } from './types/fuel';
import { outlookByFuel } from './utils/newsParser';

const AUTO_REFRESH_MS = 10 * 60 * 1000; // matches the server cache TTL
// DOE reports weekly, so an older saved copy would show outdated prices.
const SAVED_MAX_AGE_MS = 8 * 24 * 60 * 60 * 1000;
const CITY_KEY = 'fuelpriceph:city';
const DEFAULT_CITY_ID = 'r3-angeles';

// Storage can be blocked (private windows), so failures are ignored.
function readSavedCity(): string {
  try {
    // API keys saved by an earlier version are no longer used.
    window.localStorage.removeItem('fuelpriceph:key:gemini');
    window.localStorage.removeItem('fuelpriceph:key:groq');
    return window.localStorage.getItem(CITY_KEY) ?? DEFAULT_CITY_ID;
  } catch {
    return DEFAULT_CITY_ID;
  }
}

function saveCity(id: string) {
  try {
    window.localStorage.setItem(CITY_KEY, id);
  } catch {
    // Not saved; the choice still works for this visit.
  }
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(String(res.status));
  return (await res.json()) as T;
}

async function fetchPrices(url: string): Promise<PriceIndex> {
  const data = await fetchJson<PriceIndex>(url);
  if (!data?.cities?.length) throw new Error('empty');
  return data;
}

// Prices only come from DOE reports. No built-in price data is shown.
export default function App() {
  const [index, setIndex] = useState<PriceIndex | null>(null);
  const [loadError, setLoadError] = useState(false);
  // True while the prices on screen are the copy saved with the last deploy.
  const [isSaved, setIsSaved] = useState(false);
  /** Null while loading. */
  const [topics, setTopics] = useState<NewsTopic[] | null>(null);
  const [cityId, setCityId] = useState(readSavedCity);

  async function loadPrices() {
    setLoadError(false);
    let live = false;
    // The live prices usually arrive within a second. If not, show the saved ones meanwhile.
    const savedTimer = window.setTimeout(async () => {
      const saved = await fetchPrices('/prices.json').catch(() => null);
      if (live || !saved || Date.now() - Date.parse(saved.syncedAt) > SAVED_MAX_AGE_MS) return;
      setIndex(saved);
      setIsSaved(true);
    }, 800);
    try {
      const data = await fetchPrices('/api/luzon/index');
      live = true;
      window.clearTimeout(savedTimer);
      setIndex(data);
      setIsSaved(false);
    } catch {
      setLoadError(true);
    }
  }

  async function loadNews() {
    const data = await fetchJson<{ topics: NewsTopic[] }>('/api/news').catch(() => null);
    setTopics((current) => data?.topics ?? current ?? []);
  }

  useEffect(() => {
    void loadPrices();
    void loadNews();
    // Keep prices and news current while the tab stays open. A failed try keeps what is shown.
    const id = window.setInterval(() => {
      void loadNews();
      fetchPrices('/api/luzon/index')
        .then((data) => {
          setIndex(data);
          setIsSaved(false);
        })
        .catch(() => undefined);
    }, AUTO_REFRESH_MS);
    return () => window.clearInterval(id);
  }, []);

  const outlook = useMemo(() => outlookByFuel((topics ?? []).flatMap((t) => t.items), new Date()), [topics]);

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
                  onClick={() => void loadPrices()}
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

  const { cities } = index;
  const city =
    cities.find((c) => c.id === cityId) ?? cities.find((c) => c.id === DEFAULT_CITY_ID) ?? cities[0];
  const selectCity = (next: CityFuelEntry) => {
    setCityId(next.id);
    saveCity(next.id);
  };

  return (
    <div id="top">
      <Header />
      <main>
        <PriceBoard
          cities={cities}
          city={city}
          announcements={index.announcements}
          benchmark={index.nationalBenchmark}
          onSelectCity={selectCity}
          note={
            !isSaved ? null : loadError ? "Newest prices didn't load. Showing saved ones." : 'Checking for newer prices…'
          }
        />
        <NewsSection outlook={outlook} topics={topics} />
        <CommuterCalculator cityName={city.city} prices={city.prices} outlook={outlook} />
      </main>
      <Footer />
    </div>
  );
}
