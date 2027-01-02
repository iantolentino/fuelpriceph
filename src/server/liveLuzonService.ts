import { PH_CITY_FUEL_DATA } from '../data/luzonFuelData.js';
import { SCANNED_READINGS } from '../data/scannedReadings.js';
import type {
  CityFuelEntry,
  NewsHeadline,
  NewsTopic,
  PriceAnnouncement,
  PriceIndex,
} from '../types/fuel.js';
import { discoverFuelReleaseLinks, parseDoeAnnouncement } from '../utils/doeAnnouncement.js';
import {
  type CityMatcherSpec,
  discoverDoePdfUrls,
  doeWeekOf,
  extractPeriodFromPages,
  type ParsedDoeCityFuel,
  type ParsedFuelRow,
  parseDoeCityPrices,
  parseGlobalPetrolPricesHtml,
} from '../utils/doePdfParser.js';
import { extractPdfTokens } from './pdfText.js';
import { NEWS_TOPICS, parseGoogleNewsRss } from '../utils/newsParser.js';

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
  { id: 'r3-mabalacat', cityRegex: /MABALACAT/i },
  { id: 'r3-malolos', cityRegex: /MALOLOS/i },
  { id: 'r3-tarlac', cityRegex: /TARLAC\s*CITY/i },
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
  { id: 'r11-davao', cityRegex: /Davao\s*City/i },
  { id: 'r11-tagum', cityRegex: /Tagum\s*City/i },
  { id: 'r11-digos', cityRegex: /Digos\s*City/i },
  { id: 'r12-gensan', cityRegex: /General\s*Santos/i },
  { id: 'r12-koronadal', cityRegex: /Koronadal\s*City/i },
  { id: 'r13-butuan', cityRegex: /Butuan\s*City/i },
  { id: 'r13-surigao', cityRegex: /Surigao\s*City/i },
];

const CACHE_TTL_MS = 10 * 60 * 1000; // Auto-refresh every 10 minutes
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

// DOE's site drops requests now and then, so each download gets a second try.
async function fetchTextSafe(url: string, timeoutMs = 12000): Promise<string> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const resp = await fetchWithTimeout(url, timeoutMs);
      if (resp.ok) return await resp.text();
    } catch {
      // Try again
    }
  }
  return '';
}

async function fetchBufferSafe(url: string, timeoutMs = 12000): Promise<Buffer | null> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const resp = await fetchWithTimeout(url, timeoutMs);
      if (resp.ok) return Buffer.from(await resp.arrayBuffer());
    } catch {
      // Try again
    }
  }
  return null;
}

/** Recent weekly changes published by DOE, newest first, one per week. */
async function fetchDoeAnnouncements(): Promise<PriceAnnouncement[]> {
  const listing = await fetchTextSafe('https://doe.gov.ph/news-and-events/press-releases');
  const links = discoverFuelReleaseLinks(listing).slice(0, 4);
  const parsed = await Promise.all(
    links.map(async ({ url, title }) => parseDoeAnnouncement(await fetchTextSafe(url), url, title))
  );
  const newestFirst = parsed
    .filter((a): a is PriceAnnouncement => a !== null)
    .sort((x, y) => y.startIso.localeCompare(x.startIso));
  return newestFirst.filter((a, n) => a.startIso !== newestFirst[n - 1]?.startIso);
}

async function fetchSnapshot(): Promise<PriceIndex> {
  const listing = (region: string) =>
    fetchTextSafe(`https://doe.gov.ph/data-and-prices/liquid-fuels/retail-pump-prices/${region}-pump-prices`);
  const southLuzon = listing('south-luzon');
  // Each region starts reading its reports as soon as its own list is in.
  const pdfJobs: Array<{ html: Promise<string>; only?: RegExp; specs: CityMatcherSpec[] }> = [
    { html: listing('ncr'), specs: NCR_SPECS },
    { html: listing('north-luzon'), specs: NORTH_LUZON_SPECS },
    { html: southLuzon, only: /CALABARZON|IV-A/i, specs: REGION_4A_SPECS },
    { html: southLuzon, only: /MIMAROPA|IV-B/i, specs: REGION_4B_SPECS },
    { html: southLuzon, only: /Bicol|Region%20V/i, specs: REGION_5_SPECS },
    { html: listing('visayas'), specs: VISAYAS_SPECS },
    { html: listing('mindanao'), specs: MINDANAO_SPECS },
  ];
  const others = Promise.all([
    fetchTextSafe('https://www.globalpetrolprices.com/Philippines/gasoline_prices/'),
    fetchTextSafe('https://www.globalpetrolprices.com/Philippines/diesel_prices/'),
    fetchDoeAnnouncements(),
  ]);

  const parsedByCityId: Record<string, ParsedDoeCityFuel & { weekEnd: number; url: string }> = {};

  let doeReachable = false;

  // Newest report first. A city missing from it (DOE sometimes skips a province for a week)
  // falls back to the most recent older DOE report that has it, labeled with that report's week.
  // ponytail: checks up to 3 reports per region; widen if DOE skips cities for longer.
  await Promise.all(
    pdfJobs.map(async (job) => {
      const html = await job.html;
      const infos = html ? discoverDoePdfUrls(html, job.only) : [];
      if (infos.length > 0) doeReachable = true;
      let remaining = job.specs;
      for (const info of infos.slice(0, 3)) {
        // A city already read by eye gains nothing from that week's report or an older one.
        // Those scans are up to 9 MB, and were most of the loading time.
        remaining = remaining.filter((spec) => {
          const reading = SCANNED_READINGS[spec.id];
          return !reading || info.timestamp > doeWeekOf(Date.parse(reading.weekEndIso)).timestamp;
        });
        if (remaining.length === 0) break;
        const buf = await fetchBufferSafe(info.url);
        if (!buf) continue;
        const pages = await extractPdfTokens(buf).catch(() => []);
        // The week printed in the report wins over its file name, which DOE sometimes mistypes.
        const week = extractPeriodFromPages(pages) ?? info;
        const parsed = parseDoeCityPrices(pages, remaining, week.periodLabel);
        for (const [id, prices] of Object.entries(parsed)) {
          parsedByCityId[id] = { ...prices, weekEnd: week.timestamp, url: info.url };
        }
        remaining = remaining.filter((spec) => !parsed[spec.id]);
      }
    })
  );

  if (doeReachable) {
    const toRow = ([min, max, common]: [number, number, number | null]): ParsedFuelRow => ({
      min,
      max,
      common: common ?? Number(((min + max) / 2).toFixed(2)),
      commonReported: common !== null,
    });
    for (const [id, reading] of Object.entries(SCANNED_READINGS)) {
      const week = doeWeekOf(Date.parse(reading.weekEndIso));
      if (parsedByCityId[id] && parsedByCityId[id].weekEnd >= week.timestamp) continue;
      parsedByCityId[id] = {
        diesel: toRow(reading.diesel),
        unleaded: toRow(reading.unleaded),
        premium: toRow(reading.premium),
        periodLabel: week.periodLabel,
        weekEnd: week.timestamp,
        url: reading.sourceUrl,
      };
    }
  }

  const [gppGasHtml, gppDieselHtml, announcements] = await others;
  const gasBench = gppGasHtml ? parseGlobalPetrolPricesHtml(gppGasHtml) : null;
  const dieselBench = gppDieselHtml ? parseGlobalPetrolPricesHtml(gppDieselHtml) : null;
  // Only cities with prices parsed from the latest DOE report are returned.
  // The city list file supplies names only, never prices.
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
        weekEndIso: new Date(live.weekEnd).toISOString().slice(0, 10),
        sourceUrl: live.url,
        commonReported: {
          diesel: live.diesel.commonReported,
          unleaded: live.unleaded.commonReported,
          premium: live.premium.commonReported,
        },
      },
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
    announcements,
    nationalBenchmark,
    syncedAt: new Date().toISOString(),
  };
}

/** Runs `load` at most once per 10 minutes and keeps the last good result when it comes back empty. */
function cached<T>(load: () => Promise<T>, isGood: (data: T) => boolean): () => Promise<T> {
  let last: { data: T; expiresAt: number } | null = null;
  let inFlight: Promise<T> | null = null;
  return () => {
    if (last && Date.now() < last.expiresAt) return Promise.resolve(last.data);
    inFlight ??= load()
      .then((data) => {
        const good = isGood(data);
        // The source is down: try again in a minute. DOE prices carry their own week label.
        last = {
          data: good || !last ? data : last.data,
          expiresAt: Date.now() + (good ? CACHE_TTL_MS : 60_000),
        };
        return last.data;
      })
      .finally(() => {
        inFlight = null;
      });
    return inFlight;
  };
}

export const getLiveDoeLuzonSnapshot = cached(fetchSnapshot, (data) => data.cities.length > 0);

const NEWS_PER_TOPIC = 5;

async function searchNews(query: string): Promise<NewsHeadline[]> {
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-PH&gl=PH&ceid=PH:en`;
  return parseGoogleNewsRss(await fetchTextSafe(url, 5500), 10);
}

export const getFuelNews = cached(
  () =>
    Promise.all(
      NEWS_TOPICS.map(async ({ id, query, fallbackQuery }): Promise<NewsTopic> => {
        const items = await searchNews(query);
        if (items.length < NEWS_PER_TOPIC) {
          const seen = new Set(items.map((i) => i.title.toLowerCase()));
          items.push(...(await searchNews(fallbackQuery)).filter((i) => !seen.has(i.title.toLowerCase())));
        }
        return { id, items: items.slice(0, NEWS_PER_TOPIC) };
      })
    ),
  (topics) => topics.some((t) => t.items.length > 0)
);
