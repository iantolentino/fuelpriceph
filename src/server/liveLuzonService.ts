import { PH_CITY_FUEL_DATA } from '../data/luzonFuelData.js';
import type {
  CityFuelEntry,
  NewsHeadline,
  NewsTopicGroup,
} from '../types/fuel.js';
import {
  type CityMatcherSpec,
  discoverLatestDoePdfUrl,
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

async function fetchTextSafe(url: string, timeoutMs = 7000): Promise<string> {
  try {
    const resp = await fetchWithTimeout(url, timeoutMs);
    if (!resp.ok) return '';
    return await resp.text();
  } catch {
    return '';
  }
}

async function fetchBufferSafe(url: string, timeoutMs = 9500): Promise<Buffer | null> {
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
  const gasMonthDelta =
    gasBench?.current && gasBench?.oneMonthAgo ? gasBench.oneMonthAgo - gasBench.current : 1.5;
  const dieselMonthDelta =
    dieselBench?.current && dieselBench?.oneMonthAgo
      ? dieselBench.oneMonthAgo - dieselBench.current
      : 1.8;

  const scale = (delta: number, factor: number) => Number((delta * factor).toFixed(2));

  return [
    {
      weekLabel: 'Wk -3',
      diesel: Number((currentDiesel + scale(dieselMonthDelta, 0.75)).toFixed(2)),
      unleaded: Number((currentUnleaded + scale(gasMonthDelta, 0.75)).toFixed(2)),
      premium: Number((currentPremium + scale(gasMonthDelta, 0.75)).toFixed(2)),
    },
    {
      weekLabel: 'Wk -2',
      diesel: Number((currentDiesel + scale(dieselMonthDelta, 0.5)).toFixed(2)),
      unleaded: Number((currentUnleaded + scale(gasMonthDelta, 0.5)).toFixed(2)),
      premium: Number((currentPremium + scale(gasMonthDelta, 0.5)).toFixed(2)),
    },
    {
      weekLabel: 'Wk -1',
      diesel: Number((currentDiesel + scale(dieselMonthDelta, 0.25)).toFixed(2)),
      unleaded: Number((currentUnleaded + scale(gasMonthDelta, 0.25)).toFixed(2)),
      premium: Number((currentPremium + scale(gasMonthDelta, 0.25)).toFixed(2)),
    },
    {
      weekLabel: 'Now',
      diesel: currentDiesel,
      unleaded: currentUnleaded,
      premium: currentPremium,
    },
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
    info: { url: string; periodLabel: string } | null;
    specs: CityMatcherSpec[];
  }> = [
    { info: ncrHtml ? discoverLatestDoePdfUrl(ncrHtml) : null, specs: NCR_SPECS },
    { info: nlHtml ? discoverLatestDoePdfUrl(nlHtml) : null, specs: NORTH_LUZON_SPECS },
    {
      info: slHtml ? discoverLatestDoePdfUrl(slHtml, /CALABARZON|IV-A/i) : null,
      specs: REGION_4A_SPECS,
    },
    {
      info: slHtml ? discoverLatestDoePdfUrl(slHtml, /MIMAROPA|IV-B/i) : null,
      specs: REGION_4B_SPECS,
    },
    {
      info: slHtml ? discoverLatestDoePdfUrl(slHtml, /Bicol|Region%20V/i) : null,
      specs: REGION_5_SPECS,
    },
    { info: visHtml ? discoverLatestDoePdfUrl(visHtml) : null, specs: VISAYAS_SPECS },
    { info: minHtml ? discoverLatestDoePdfUrl(minHtml) : null, specs: MINDANAO_SPECS },
  ];

  const parsedByCityId: Record<string, ParsedDoeCityFuel> = {};
  let latestPeriodLabel = '';

  await Promise.all(
    pdfJobs.map(async (job) => {
      if (!job.info) return;
      if (!latestPeriodLabel) latestPeriodLabel = job.info.periodLabel;
      const buf = await fetchBufferSafe(job.info.url);
      if (!buf) return;
      const pages = extractPdfTextTokens(buf);
      const parsed = parseDoeCityPrices(pages, job.specs, job.info.periodLabel);
      Object.assign(parsedByCityId, parsed);
    })
  );

  // Also grab latest headlines once so the PH index table reflects current market direction
  const quickNewsXml = await fetchTextSafe(
    'https://news.google.com/rss/search?q=Philippines+fuel+price+rollback+hike+when:14d&hl=en-PH&gl=PH&ceid=PH:en'
  );
  const quickHeadlines = quickNewsXml ? parseGoogleNewsRss(quickNewsXml, 5, 'adjustments') : [];
  const quickForecast =
    quickHeadlines.length > 0 ? summarizeHeadlinesDirection(quickHeadlines) : null;

  const liveMatchedCount = Object.keys(parsedByCityId).length;
  const doePeriodLabel = latestPeriodLabel ? `DOE ${latestPeriodLabel}` : 'DOE Reference';

  const cities: CityFuelEntry[] = PH_CITY_FUEL_DATA.map((entry) => {
    const live = parsedByCityId[entry.id];
    const diesel = live ? live.diesel.common : entry.prices.diesel;
    const unleaded = live ? live.unleaded.common : entry.prices.unleaded;
    const premium = live ? live.premium.common : entry.prices.premium;

    return {
      ...entry,
      prices: {
        diesel,
        unleaded,
        premium,
        dieselRange: live ? [live.diesel.min, live.diesel.max] : entry.prices.dieselRange,
        unleadedRange: live ? [live.unleaded.min, live.unleaded.max] : entry.prices.unleadedRange,
        premiumRange: live ? [live.premium.min, live.premium.max] : entry.prices.premiumRange,
        lastUpdated: live ? `DOE ${live.periodLabel}` : entry.prices.lastUpdated,
        weeklyTrend: live
          ? buildLiveTrend(diesel, unleaded, premium, gasBench, dieselBench)
          : entry.prices.weeklyTrend,
      },
      forecast: quickForecast
        ? {
            ...entry.forecast,
            direction: quickForecast.direction,
            estimatedDeltaPhp: quickForecast.estimatedDeltaPhp,
            summary: quickForecast.summary,
            drivers: quickForecast.drivers,
            newsHeadlines: quickHeadlines,
          }
        : entry.forecast,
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
