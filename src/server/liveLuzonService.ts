import { PH_CITY_FUEL_DATA } from '../data/luzonFuelData.js';
import type {
  CityFuelEntry,
  NewsHeadline,
  NewsTopicGroup,
} from '../types/fuel.js';
import {
  type CityMatcherSpec,
  discoverDoePdfUrls,
  extractPdfTextTokens,
  type GlobalPetrolBenchmark,
  type ParsedDoeCityFuel,
  parseDoeCityPrices,
  parseGlobalPetrolPricesHtml,
} from '../utils/doePdfParser.js';
import {
  NEWS_TOPIC_DEFINITIONS,
  parseGoogleNewsRss,
  summarizeHeadlinesDirection,
} from '../utils/newsParser.js';

export interface LiveLuzonSnapshot {
  cities: CityFuelEntry[];
  doePeriodLabel: string;
  liveMatchedCount: number;
  nationalBenchmark: {
    dateLabel: string;
    gasoline: number | null;
    diesel: number | null;
  } | null;
  syncedAt: string;
}

const NCR_SPECS: CityMatcherSpec[] = [
  { id: 'ncr-quezon-city', cityRegex: /Quezon\s*City/i },
  { id: 'ncr-manila', cityRegex: /Manila\s*City/i },
  { id: 'ncr-makati', cityRegex: /Makati\s*City/i },
  { id: 'ncr-pasig', cityRegex: /Pasig\s*City/i },
];

const NORTH_LUZON_SPECS: CityMatcherSpec[] = [
  { id: 'car-baguio', cityRegex: /BAGUIO/i },
  { id: 'r1-san-fernando', cityRegex: /FERNANDO/i, pageRegex: /LA\s*UNION|Region\s*I\b|Ilocos/i },
  { id: 'r1-laoag', cityRegex: /LAOAG/i },
  { id: 'r2-tuguegarao', cityRegex: /TUGUEGARAO/i },
  { id: 'r3-angeles', cityRegex: /ANGELES/i },
  { id: 'r3-malolos', cityRegex: /MALOLOS/i },
  { id: 'r3-tarlac', cityRegex: /TARLAC/i },
  { id: 'r3-olongapo', cityRegex: /OLONGAPO|SUBIC/i },
];

const REGION_4A_SPECS: CityMatcherSpec[] = [
  { id: 'r4a-bacoor', cityRegex: /Bacoor|Imus/i },
  { id: 'r4a-santa-rosa', cityRegex: /Calamba|Santa\s*Rosa/i },
  { id: 'r4a-batangas', cityRegex: /Batangas\s*City/i },
  { id: 'r4a-antipolo', cityRegex: /Antipolo/i },
  { id: 'r4a-lucena', cityRegex: /Lucena/i },
];

const REGION_4B_SPECS: CityMatcherSpec[] = [
  { id: 'r4b-calapan', cityRegex: /Calapan/i },
];

const REGION_5_SPECS: CityMatcherSpec[] = [
  { id: 'r5-naga', cityRegex: /^Naga/i },
  { id: 'r5-legazpi', cityRegex: /Legaspi|Legazpi/i },
];

const VISAYAS_SPECS: CityMatcherSpec[] = [
  { id: 'r6-iloilo', cityRegex: /^Iloilo\s*City/i },
  { id: 'r6-bacolod', cityRegex: /^Bacolod\s*City/i },
  { id: 'r7-cebu', cityRegex: /^Cebu\s*City/i },
  { id: 'r7-mandaue', cityRegex: /^Mandaue\s*City/i },
  { id: 'r7-lapulapu', cityRegex: /^Lapu-?Lapu\s*City/i },
  { id: 'r7-tagbilaran', cityRegex: /^Tagbilaran\s*City/i },
  { id: 'r7-dumaguete', cityRegex: /^Dumaguete\s*City/i },
  { id: 'r8-tacloban', cityRegex: /^Tacloban\s*City/i },
];

const MINDANAO_SPECS: CityMatcherSpec[] = [
  { id: 'r9-zamboanga', cityRegex: /Zamboanga\s*City/i },
  { id: 'r10-cdo', cityRegex: /Cagayan\s*de\s*Oro/i },
  { id: 'r10-iligan', cityRegex: /Iligan\s*City/i },
  { id: 'r11-tagum', cityRegex: /Tagum\s*City/i },
  { id: 'r11-digos', cityRegex: /Digos\s*City/i },
  { id: 'r12-gensan', cityRegex: /General\s*Santos/i },
  { id: 'r12-koronadal', cityRegex: /Koronadal\s*City/i },
  { id: 'r13-butuan', cityRegex: /Butuan\s*City/i },
  { id: 'r13-surigao', cityRegex: /Surigao\s*City/i },
];

// PH oil firms apply weekly pump adjustments every Tuesday at 6 AM.
const NEXT_ADJUSTMENT = 'Next Tuesday, 6:00 AM';

const CACHE_TTL_MS = 10 * 60 * 1000; // Auto-refresh every 10 minutes
let cachedSnapshot: { data: LiveLuzonSnapshot; expiresAt: number } | null = null;
let inFlightSnapshot: Promise<LiveLuzonSnapshot> | null = null;

export function clearLiveSnapshotCache(): void {
  cachedSnapshot = null;
  inFlightSnapshot = null;
}

async function fetchWithTimeout(url: string, timeoutMs = 8000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'FuelPricePH/1.0 (https://doe.gov.ph)',
        'Cache-Control': 'no-cache',
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchTextSafe(url: string, timeoutMs = 20000): Promise<string> {
  try {
    const resp = await fetchWithTimeout(url, timeoutMs);
    if (!resp.ok) return '';
    return await resp.text();
  } catch {
    return '';
  }
}

async function fetchBufferSafe(url: string, timeoutMs = 20000): Promise<Buffer | null> {
  try {
    const resp = await fetchWithTimeout(url, timeoutMs);
    if (!resp.ok) return null;
    return Buffer.from(await resp.arrayBuffer());
  } catch {
    return null;
  }
}

function buildLiveTrend(
  currentDiesel: number,
  currentUnleaded: number,
  currentPremium: number,
  gasBench: GlobalPetrolBenchmark | null,
  dieselBench: GlobalPetrolBenchmark | null
) {
  const now = { weekLabel: 'Now', diesel: currentDiesel, unleaded: currentUnleaded, premium: currentPremium };
  // Only show a past point when GlobalPetrolPrices actually reports last month's price.
  if (!gasBench?.current || !gasBench.oneMonthAgo || !dieselBench?.current || !dieselBench.oneMonthAgo) {
    return [now];
  }
  const gasDelta = gasBench.oneMonthAgo - gasBench.current;
  const dieselDelta = dieselBench.oneMonthAgo - dieselBench.current;
  const r = (n: number) => Number(n.toFixed(2));
  return [
    {
      weekLabel: '1 mo ago',
      diesel: r(currentDiesel + dieselDelta),
      unleaded: r(currentUnleaded + gasDelta),
      premium: r(currentPremium + gasDelta),
    },
    now,
  ];
}

async function fetchLiveDoeLuzonSnapshotUncached(): Promise<LiveLuzonSnapshot> {
  const [ncrHtml, nlHtml, slHtml, visHtml, minHtml, gppGasHtml, gppDieselHtml] = await Promise.all([
    fetchTextSafe('https://doe.gov.ph/data-and-prices/liquid-fuels/retail-pump-prices/ncr-pump-prices'),
    fetchTextSafe(
      'https://doe.gov.ph/data-and-prices/liquid-fuels/retail-pump-prices/north-luzon-pump-prices'
    ),
    fetchTextSafe(
      'https://doe.gov.ph/data-and-prices/liquid-fuels/retail-pump-prices/south-luzon-pump-prices'
    ),
    fetchTextSafe(
      'https://doe.gov.ph/data-and-prices/liquid-fuels/retail-pump-prices/visayas-pump-prices'
    ),
    fetchTextSafe(
      'https://doe.gov.ph/data-and-prices/liquid-fuels/retail-pump-prices/mindanao-pump-prices'
    ),
    fetchTextSafe('https://www.globalpetrolprices.com/Philippines/gasoline_prices/'),
    fetchTextSafe('https://www.globalpetrolprices.com/Philippines/diesel_prices/'),
  ]);

  const gasBench = gppGasHtml ? parseGlobalPetrolPricesHtml(gppGasHtml) : null;
  const dieselBench = gppDieselHtml ? parseGlobalPetrolPricesHtml(gppDieselHtml) : null;

  const pdfJobs: Array<{
    infos: Array<{ url: string; periodLabel: string; timestamp: number }>;
    specs: CityMatcherSpec[];
  }> = [
    { infos: ncrHtml ? discoverDoePdfUrls(ncrHtml) : [], specs: NCR_SPECS },
    { infos: nlHtml ? discoverDoePdfUrls(nlHtml) : [], specs: NORTH_LUZON_SPECS },
    { infos: slHtml ? discoverDoePdfUrls(slHtml, /CALABARZON|IV-A/i) : [], specs: REGION_4A_SPECS },
    { infos: slHtml ? discoverDoePdfUrls(slHtml, /MIMAROPA|IV-B/i) : [], specs: REGION_4B_SPECS },
    { infos: slHtml ? discoverDoePdfUrls(slHtml, /Bicol|Region%20V/i) : [], specs: REGION_5_SPECS },
    { infos: visHtml ? discoverDoePdfUrls(visHtml) : [], specs: VISAYAS_SPECS },
    { infos: minHtml ? discoverDoePdfUrls(minHtml) : [], specs: MINDANAO_SPECS },
  ];

  const parsedByCityId: Record<string, ParsedDoeCityFuel> = {};
  let latestPeriodLabel = '';
  let latestTs = 0;

  // Newest report first. A city missing from it (DOE sometimes skips a province for a week)
  // falls back to the most recent older DOE report that has it, labeled with that report's week.
  // ponytail: checks up to 3 reports per region; widen if DOE skips cities for longer.
  await Promise.all(
    pdfJobs.map(async (job) => {
      // Newest report across ALL regions, not whichever region finished downloading first.
      const top = job.infos[0];
      if (top && top.timestamp > latestTs) {
        latestTs = top.timestamp;
        latestPeriodLabel = top.periodLabel;
      }
      let remaining = job.specs;
      for (const info of job.infos.slice(0, 3)) {
        if (remaining.length === 0) break;
        const buf = await fetchBufferSafe(info.url);
        if (!buf) continue;
        const parsed = parseDoeCityPrices(extractPdfTextTokens(buf), remaining, info.periodLabel);
        Object.assign(parsedByCityId, parsed);
        remaining = remaining.filter((spec) => !parsed[spec.id]);
      }
    })
  );

  // News about next week's price change drives the forecast
  const signalHeadlines = await fetchForecastSignalHeadlines();
  const quickHeadlines = signalHeadlines.slice(0, 5);
  const quickForecast =
    signalHeadlines.length > 0 ? summarizeHeadlinesDirection(signalHeadlines) : null;

  const liveMatchedCount = Object.keys(parsedByCityId).length;
  const doePeriodLabel = latestPeriodLabel ? `DOE ${latestPeriodLabel}` : 'DOE Reference';

  const noNewsForecast = {
    direction: 'hold' as const,
    confidence: 'low' as const,
    confidencePercent: 0,
    estimatedDeltaPhp: { diesel: 0, unleaded: 0, premium: 0 },
    deltaKnown: { diesel: false, unleaded: false, premium: false },
    deltaSources: [],
    summary: 'No recent Philippine fuel price news found, so no forecast is available yet.',
    drivers: [],
    newsHeadlines: [],
  };

  // Only cities with prices parsed from the latest DOE report are returned.
  // The city list file supplies names, aliases and station brands only, never prices.
  const cities: CityFuelEntry[] = PH_CITY_FUEL_DATA.filter((entry) => parsedByCityId[entry.id]).map((entry) => {
    const live = parsedByCityId[entry.id];
    const diesel = live.diesel.common;
    const unleaded = live.unleaded.common;
    const premium = live.premium.common;

    return {
      ...entry,
      prices: {
        diesel,
        unleaded,
        premium,
        dieselRange: [live.diesel.min, live.diesel.max],
        unleadedRange: [live.unleaded.min, live.unleaded.max],
        premiumRange: [live.premium.min, live.premium.max],
        lastUpdated: `DOE ${live.periodLabel}`,
        weeklyTrend: buildLiveTrend(diesel, unleaded, premium, gasBench, dieselBench),
      },
      forecast: quickForecast
        ? {
            effectiveWindow: NEXT_ADJUSTMENT,
            direction: quickForecast.direction,
            confidence: quickForecast.confidence,
            confidencePercent: quickForecast.confidencePercent,
            estimatedDeltaPhp: quickForecast.estimatedDeltaPhp,
            deltaKnown: quickForecast.deltaKnown,
            deltaSources: quickForecast.deltaSources,
            summary: quickForecast.summary,
            drivers: quickForecast.drivers,
            newsHeadlines: quickHeadlines,
          }
        : { effectiveWindow: NEXT_ADJUSTMENT, ...noNewsForecast },
    };
  });

  const nationalBenchmark =
    gasBench?.current || dieselBench?.current
      ? {
          dateLabel: gasBench?.dateLabel || dieselBench?.dateLabel || 'Latest GlobalPetrolPrices',
          gasoline: gasBench?.current ?? null,
          diesel: dieselBench?.current ?? null,
        }
      : null;

  return {
    cities,
    doePeriodLabel,
    liveMatchedCount,
    nationalBenchmark,
    syncedAt: new Date().toISOString(),
  };
}

export async function getLiveDoeLuzonSnapshot(forceRefresh = false): Promise<LiveLuzonSnapshot> {
  if (forceRefresh) {
    clearLiveSnapshotCache();
  }
  if (cachedSnapshot && Date.now() < cachedSnapshot.expiresAt) {
    return cachedSnapshot.data;
  }
  if (!inFlightSnapshot) {
    inFlightSnapshot = fetchLiveDoeLuzonSnapshotUncached()
      .then((data) => {
        cachedSnapshot = {
          data,
          expiresAt: Date.now() + (data.liveMatchedCount > 0 ? CACHE_TTL_MS : 60_000),
        };
        inFlightSnapshot = null;
        return data;
      })
      .catch((err) => {
        inFlightSnapshot = null;
        throw err;
      });
  }
  return inFlightSnapshot;
}

/**
 * Up to ~30 recent Philippine news headlines about next week's pump price change
 * (hikes and rollbacks), used only to compute the forecast.
 */
export async function fetchForecastSignalHeadlines(): Promise<NewsHeadline[]> {
  const queries = [
    'Philippines fuel price hike next week when:7d',
    'Philippines fuel price rollback next week when:7d',
    'oil price adjustment next week diesel gasoline Philippines when:7d',
  ];
  const results = await Promise.all(
    queries.map(async (q) => {
      const xml = await fetchTextSafe(
        `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-PH&gl=PH&ceid=PH:en`,
        5500
      );
      return xml ? parseGoogleNewsRss(xml, 12, 'adjustments') : [];
    })
  );
  return results.flat();
}

export async function fetchTopicFuelNews(
  locationQuery: string,
  perTopicCount = 5
): Promise<{ topicFeeds: NewsTopicGroup[]; combinedHeadlines: NewsHeadline[] }> {
  const fetchRssItems = async (
    query: string,
    limit: number,
    topicId: NewsTopicGroup['id']
  ): Promise<NewsHeadline[]> => {
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(
      query
    )}&hl=en-PH&gl=PH&ceid=PH:en`;
    const xml = await fetchTextSafe(url, 5500);
    if (!xml) return [];
    return parseGoogleNewsRss(xml, limit, topicId);
  };

  const topicFeeds = await Promise.all(
    NEWS_TOPIC_DEFINITIONS.map(async (topic): Promise<NewsTopicGroup> => {
      const primaryItems = await fetchRssItems(
        topic.buildQuery(locationQuery),
        8,
        topic.id
      );

      if (primaryItems.length >= perTopicCount) {
        return {
          id: topic.id,
          label: topic.label,
          description: topic.description,
          items: primaryItems.slice(0, perTopicCount),
        };
      }

      const fallbackItems = await fetchRssItems(topic.fallbackQuery, 10, topic.id);
      const merged = [...primaryItems];
      const seen = new Set(primaryItems.map((i) => i.title.toLowerCase()));
      for (const item of fallbackItems) {
        const key = item.title.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          merged.push(item);
        }
        if (merged.length >= perTopicCount) break;
      }

      return {
        id: topic.id,
        label: topic.label,
        description: topic.description,
        items: merged.slice(0, perTopicCount),
      };
    })
  );

  // Merge newest primary headlines across topics for forecast consensus & overview
  const combinedHeadlines: NewsHeadline[] = [];
  const seenTitles = new Set<string>();
  for (const group of topicFeeds) {
    for (const item of group.items) {
      const key = item.title.toLowerCase();
      if (!seenTitles.has(key)) {
        seenTitles.add(key);
        combinedHeadlines.push(item);
      }
    }
  }

  return {
    topicFeeds,
    combinedHeadlines: combinedHeadlines.slice(0, 12),
  };
}
