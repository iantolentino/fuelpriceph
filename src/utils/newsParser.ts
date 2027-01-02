import type { NewsHeadline, NewsTopicId } from '../types/fuel.js';

/** Google News searches per topic. The second one looks further back when the first finds too little. */
export const NEWS_TOPICS: Array<{ id: NewsTopicId; query: string; fallbackQuery: string }> = [
  {
    id: 'adjustments',
    query: 'Philippines (fuel OR oil OR pump) (rollback OR hike OR "price watch") when:14d',
    fallbackQuery: 'Philippines (fuel OR oil) (rollback OR hike OR "price watch") when:45d',
  },
  {
    id: 'diesel',
    query: 'Philippines diesel (price OR rollback OR hike OR jeepney OR transport) when:21d',
    fallbackQuery: 'Philippines diesel (price OR rollback OR hike OR transport) when:60d',
  },
  {
    id: 'gasoline',
    query: 'Philippines (gasoline OR unleaded OR "RON 95" OR "RON 91") (price OR rollback OR hike) when:21d',
    fallbackQuery: 'Philippines (gasoline OR unleaded) (price OR rollback OR hike) when:60d',
  },
  {
    id: 'doe',
    query: '(DOE OR Petron OR Shell OR Caltex) ("fuel price" OR "pump price" OR "oil price" OR "gas station") Philippines when:21d',
    fallbackQuery: 'DOE Philippines ("pump price" OR "fuel price" OR "oil price") when:60d',
  },
];

function decodeXmlEntities(text: string): string {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#039;|&apos;/g, "'")
    .replace(/&rsquo;|&lsquo;/g, "'")
    .replace(/&ldquo;|&rdquo;/g, '"')
    .replace(/&ndash;/g, '–')
    .replace(/&mdash;/g, '—')
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => String.fromCharCode(Number.parseInt(hex, 16)))
    .trim();
}

export function isFuelRelevantTitle(title: string): boolean {
  const lower = title.toLowerCase();
  if (/\b(airlines?|aviation|jet fuel)\b/.test(lower)) return false;
  return /\b(fuel|gasoline|diesel|oil price|pump price|petrol|unleaded|kerosene|ron\s*91|ron\s*95|ron\s*97|rollback|price hike|doe|crude|opec|gas station|fuel price)\b/i.test(
    lower
  );
}

function normalizeTitleKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 72);
}

function cleanHeadlineTitle(raw: string): string {
  let cleaned = raw
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/#[A-Za-z0-9_]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length > 145) {
    cleaned = `${cleaned.slice(0, 142).trimEnd()}…`;
  }
  return cleaned;
}

export function parseGoogleNewsRss(xml: string, limit = 5): NewsHeadline[] {
  const itemMatches = xml.match(/<item>[\s\S]*?<\/item>/g) ?? [];
  const parsedItems: Array<{ item: NewsHeadline; timestamp: number}> = [];
  const seenKeys = new Set<string>();

  for (const itemXml of itemMatches) {
    const rawTitle = itemXml.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? '';
    const rawLink = itemXml.match(/<link>([\s\S]*?)<\/link>/i)?.[1] ?? '';
    const rawPubDate = itemXml.match(/<pubDate>([\s\S]*?)<\/pubDate>/i)?.[1] ?? '';
    const rawSource = itemXml.match(/<source[^>]*>([\s\S]*?)<\/source>/i)?.[1] ?? '';

    const fullTitle = decodeXmlEntities(rawTitle);
    const link = decodeXmlEntities(rawLink);
    // Only real web links, never script or data links from a feed.
    if (!fullTitle || !/^https:\/\//i.test(link)) continue;

    let cleanTitle = fullTitle;
    let source = decodeXmlEntities(rawSource);
    const lastDashIdx = fullTitle.lastIndexOf(' - ');
    if (lastDashIdx > 15) {
      cleanTitle = fullTitle.slice(0, lastDashIdx).trim();
      if (!source) {
        source = fullTitle.slice(lastDashIdx + 3).trim();
      }
    }

    cleanTitle = cleanHeadlineTitle(cleanTitle);
    if (!cleanTitle || !isFuelRelevantTitle(cleanTitle)) continue;

    const dedupeKey = normalizeTitleKey(cleanTitle);
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);

    let publishedLabel = 'Recent';
    let timestamp = 0;
    if (rawPubDate) {
      const parsedDate = new Date(decodeXmlEntities(rawPubDate));
      if (!Number.isNaN(parsedDate.getTime())) {
        timestamp = parsedDate.getTime();
        publishedLabel = parsedDate.toLocaleDateString('en-PH', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
          timeZone: 'Asia/Manila',
        });
      }
    }

    const cleanSource = source || 'PH News';
    // Social posts are reposts, not sources.
    if (/facebook|youtube|tiktok|instagram/i.test(cleanSource)) continue;

    parsedItems.push({
      timestamp,
      item: {
        title: cleanTitle,
        source: cleanSource,
        url: link,
        publishedAt: publishedLabel,
      },
    });
  }

  parsedItems.sort((a, b) => b.timestamp - a.timestamp);

  return parsedItems.slice(0, limit).map((entry) => entry.item);
}

function headlineTime(h: NewsHeadline): number {
  const t = Date.parse(`${h.publishedAt} UTC`);
  return Number.isNaN(t) ? 0 : t;
}

/** Articles about the next Tuesday change: published from the latest Thursday on. */
function sinceThursday(headlines: NewsHeadline[], now: Date): NewsHeadline[] {
  const manilaToday = new Date(now.getTime() + 8 * 3_600_000).toISOString().slice(0, 10);
  const today = Date.parse(`${manilaToday}T00:00:00Z`);
  const sinceTuesday = (new Date(today).getUTCDay() - 2 + 7) % 7;
  const thursday = today - (sinceTuesday - 2) * 86_400_000;
  return headlines.filter((h) => headlineTime(h) >= thursday);
}

// Prefer established Philippine news outlets when picking the article an amount comes from.
const TRUSTED_SOURCE =
  /inquirer|philstar|gma|abs-cbn|news\.abs|philippine news agency|pna|manila bulletin|mb\.com|rappler|businessworld|businessmirror|manila times|daily tribune|sunstar|ptv|department of energy|doe/i;

export interface FuelOutlook {
  direction: 'up' | 'down';
  /** Pesos per liter as stated in the article, or null when none is stated. */
  amount: number | null;
  upTo: boolean;
  /** The article it was taken from. */
  from: NewsHeadline;
}

type FuelClaim = Omit<FuelOutlook, 'from'>;

/** Reads gasoline and diesel separately, e.g. "Rollback for diesel, P2 hike for gasoline". */
export function readHeadlineClaims(title: string): { gasoline?: FuelClaim; diesel?: FuelClaim } {
  // "after two rollbacks" is about earlier weeks.
  const text = title.toLowerCase().split(/\s+after\s+/)[0];
  const result: { gasoline?: FuelClaim; diesel?: FuelClaim } = {};
  let waiting: Array<'gasoline' | 'diesel'> = [];
  for (const clause of text.split(/[,;:]\s|\s(?:as|while|but)\s/)) {
    const fuels: Array<'gasoline' | 'diesel'> = [];
    if (/\bgasoline\b|\bgas prices?\b/.test(clause)) fuels.push('gasoline');
    if (/\bdiesel\b/.test(clause)) fuels.push('diesel');
    if (fuels.length === 0 && /\b(fuel|oil|pump) prices?\b|\bfuel (hike|rollback)/.test(clause) && !/\bmixed\b/.test(clause)) {
      fuels.push('gasoline', 'diesel');
    }
    const down = /\b(rollbacks?|cuts?|drops?|falls?|falling|decreases?|lower|cheaper|slash\w*|declines?|bawas|tapyas)\b/.test(clause);
    const up = /\b(hikes?|increases?|rises?|rising|higher|surges?|climbs?|dagdag|umento)\b/.test(clause);
    const direction =
      up && down ? null : up ? 'up' : down ? 'down' : /\bdown\b/.test(clause) ? 'down' : /\bup\b(?!\s+to)/.test(clause) ? 'up' : null;
    if (!direction) {
      // "Gasoline, diesel hike looms": the direction comes in the next part.
      if (!up && !down) waiting.push(...fuels);
      continue;
    }
    const m = clause.match(/(?:\bp|₱|php)\s*([0-9]+(?:\.[0-9]+)?)/);
    const n = m ? Number(m[1]) : NaN;
    const amount = n > 0 && n <= 20 ? n : null;
    for (const fuel of fuels) {
      result[fuel] ??= { direction, amount, upTo: /up to\s+(?:p|₱|php)/.test(clause) };
    }
    if (fuels.length) for (const fuel of waiting) result[fuel] ??= { direction, amount: null, upTo: false };
    waiting = [];
  }
  return result;
}

/** What this week's articles expect for each fuel next Tuesday. Null when they disagree or say nothing. */
export function outlookByFuel(
  headlines: NewsHeadline[],
  now: Date
): { gasoline: FuelOutlook | null; diesel: FuelOutlook | null } {
  const unique = [...new Map(headlines.map((h) => [normalizeTitleKey(h.title), h])).values()];
  const recent = sinceThursday(unique, now).sort(
    (a, b) =>
      Number(TRUSTED_SOURCE.test(b.source)) - Number(TRUSTED_SOURCE.test(a.source)) || headlineTime(b) - headlineTime(a)
  );
  const claims = recent.map((from) => ({ from, claim: readHeadlineClaims(from.title) }));
  const pick = (fuel: 'gasoline' | 'diesel'): FuelOutlook | null => {
    const all = claims.flatMap(({ from, claim }) => (claim[fuel] ? [{ ...claim[fuel], from }] : []));
    const ups = all.filter((c) => c.direction === 'up').length;
    if (ups * 2 === all.length) return null;
    const direction = ups * 2 > all.length ? 'up' : 'down';
    const agreeing = all.filter((c) => c.direction === direction);
    return agreeing.find((c) => c.amount !== null) ?? agreeing[0];
  };
  return { gasoline: pick('gasoline'), diesel: pick('diesel') };
}
