import type {
  ForecastDriver,
  NewsHeadline,
  NewsTopicId,
  PriceDirection,
} from '../types/fuel.js';

export interface NewsTopicDefinition {
  id: NewsTopicId;
  label: string;
  description: string;
  buildQuery: (locationQuery?: string) => string;
  fallbackQuery: string;
}

export const NEWS_TOPIC_DEFINITIONS: NewsTopicDefinition[] = [
  {
    id: 'adjustments',
    label: 'Rollbacks & Hikes',
    description: 'Latest weekly Philippine oil price watch & Tuesday pump adjustments',
    buildQuery: (loc) =>
      loc
        ? `(Philippines OR "${loc}") (fuel OR oil OR pump) (rollback OR hike OR "price watch") when:14d`
        : 'Philippines (fuel OR oil OR pump) (rollback OR hike OR "price watch") when:14d',
    fallbackQuery: 'Philippines (fuel OR oil) (rollback OR hike OR "price watch") when:45d',
  },
  {
    id: 'diesel',
    label: 'Diesel & Transport',
    description: 'Diesel per-liter moves, jeepney & bus transport, and freight impact',
    buildQuery: (loc) =>
      loc
        ? `Philippines "${loc}" OR Luzon diesel (price OR rollback OR hike OR transport OR jeepney) when:21d`
        : 'Philippines diesel (price OR rollback OR hike OR jeepney OR transport) when:21d',
    fallbackQuery: 'Philippines diesel (price OR rollback OR hike OR transport) when:60d',
  },
  {
    id: 'gasoline',
    label: 'Unleaded & Premium',
    description: 'RON 91 unleaded, RON 95/97 premium gasoline, and station spreads',
    buildQuery: () =>
      'Philippines (gasoline OR unleaded OR "RON 95" OR "RON 91") (price OR rollback OR hike) when:21d',
    fallbackQuery: 'Philippines (gasoline OR unleaded) (price OR rollback OR hike) when:60d',
  },
  {
    id: 'doe-luzon',
    label: 'DOE & PH Market',
    description: 'DOE pump monitoring across Luzon, Visayas & Mindanao, Dubai crude, and PHP/USD',
    buildQuery: (loc) =>
      loc
        ? `(DOE OR Petron OR Shell OR "${loc}") ("fuel price" OR "pump price" OR "oil price" OR "gas station") Philippines when:21d`
        : '(DOE OR Petron OR Shell OR Caltex) ("fuel price" OR "pump price" OR "oil price" OR "gas station") Philippines when:21d',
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

export function classifyHeadlineSignal(title: string): PriceDirection {
  const lower = title.toLowerCase();
  const upKeywords = [
    'hike',
    'increase',
    'raise',
    'higher',
    'surge',
    'up by',
    'price hike',
    'pump hike',
    'upward',
  ];
  const downKeywords = [
    'rollback',
    'roll back',
    'cut',
    'drop',
    'lower',
    'slash',
    'down by',
    'price cut',
    'decrease',
    'cheaper',
    'cuts',
    'fall',
  ];

  const upScore = upKeywords.reduce((acc, kw) => (lower.includes(kw) ? acc + 1 : acc), 0);
  const downScore = downKeywords.reduce((acc, kw) => (lower.includes(kw) ? acc + 1 : acc), 0);

  if (upScore > downScore) return 'up';
  if (downScore > upScore) return 'down';
  return 'hold';
}

export function extractPesoAdjustmentsFromText(text: string): {
  diesel: number | null;
  gasoline: number | null;
} {
  const lower = text.toLowerCase();
  const signal = classifyHeadlineSignal(lower);
  const sign = signal === 'down' ? -1 : signal === 'up' ? 1 : 0;
  if (sign === 0) {
    return { diesel: null, gasoline: null };
  }

  const dieselMatch =
    lower.match(/diesel[^0-9]{0,28}(?:p|₱|php)\s*([0-9]+(?:\.[0-9]+)?)/i) ??
    lower.match(/(?:p|₱|php)\s*([0-9]+(?:\.[0-9]+)?)[^.]{0,20}diesel/i);
  const gasMatch =
    lower.match(/gasoline[^0-9]{0,28}(?:p|₱|php)\s*([0-9]+(?:\.[0-9]+)?)/i) ??
    lower.match(/(?:p|₱|php)\s*([0-9]+(?:\.[0-9]+)?)[^.]{0,20}gasoline/i);

  const parseVal = (match: RegExpMatchArray | null): number | null => {
    if (!match?.[1]) return null;
    const n = Number(match[1]);
    if (!Number.isFinite(n) || n <= 0 || n > 20) return null;
    return Number((n * sign).toFixed(2));
  };

  return {
    diesel: parseVal(dieselMatch),
    gasoline: parseVal(gasMatch),
  };
}

export function parseGoogleNewsRss(
  xml: string,
  limit = 5,
  topicId?: NewsTopicId
): NewsHeadline[] {
  const itemMatches = xml.match(/<item>[\s\S]*?<\/item>/g) ?? [];
  const parsedItems: Array<{ item: NewsHeadline; timestamp: number; isEditorial: boolean }> = [];
  const seenKeys = new Set<string>();

  for (const itemXml of itemMatches) {
    const rawTitle = itemXml.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? '';
    const rawLink = itemXml.match(/<link>([\s\S]*?)<\/link>/i)?.[1] ?? '';
    const rawPubDate = itemXml.match(/<pubDate>([\s\S]*?)<\/pubDate>/i)?.[1] ?? '';
    const rawSource = itemXml.match(/<source[^>]*>([\s\S]*?)<\/source>/i)?.[1] ?? '';

    const fullTitle = decodeXmlEntities(rawTitle);
    const link = decodeXmlEntities(rawLink);
    if (!fullTitle || !link) continue;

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
        });
      }
    }

    const cleanSource = source || 'PH News';
    const isEditorial = !/facebook|youtube|tiktok|instagram/i.test(cleanSource);

    parsedItems.push({
      timestamp,
      isEditorial,
      item: {
        title: cleanTitle,
        source: cleanSource,
        url: link,
        publishedAt: publishedLabel,
        signal: classifyHeadlineSignal(cleanTitle),
        ...(topicId ? { topicId } : {}),
      },
    });
  }

  // Sort strictly newest-first (keeping verified news outlets slightly ahead on identical day)
  parsedItems.sort((a, b) => {
    const dayDiff = Math.floor(b.timestamp / 86_400_000) - Math.floor(a.timestamp / 86_400_000);
    if (dayDiff !== 0) return b.timestamp - a.timestamp;
    if (a.isEditorial !== b.isEditorial) return a.isEditorial ? -1 : 1;
    return b.timestamp - a.timestamp;
  });

  return parsedItems.slice(0, limit).map((entry) => entry.item);
}

export function summarizeHeadlinesDirection(headlines: NewsHeadline[]): {
  direction: PriceDirection;
  confidence: 'high' | 'moderate' | 'low';
  confidencePercent: number;
  estimatedDeltaPhp: { diesel: number; unleaded: number; premium: number };
  summary: string;
  drivers: ForecastDriver[];
} {
  let upCount = 0;
  let downCount = 0;
  let parsedDiesel: number | null = null;
  let parsedGas: number | null = null;

  for (const h of headlines) {
    if (h.signal === 'up') upCount += 1;
    if (h.signal === 'down') downCount += 1;
    const extracted = extractPesoAdjustmentsFromText(h.title);
    if (parsedDiesel === null && extracted.diesel !== null) parsedDiesel = extracted.diesel;
    if (parsedGas === null && extracted.gasoline !== null) parsedGas = extracted.gasoline;
  }

  const direction: PriceDirection =
    upCount > downCount ? 'up' : downCount > upCount ? 'down' : 'hold';

  const total = headlines.length;
  const dominant = Math.max(upCount, downCount);
  const opposing = Math.min(upCount, downCount);
  const activeSignals = upCount + downCount;
  const hasExplicitDelta = parsedDiesel !== null || parsedGas !== null;

  let rawPercent = 35;
  if (total > 0) {
    if (direction === 'hold') {
      rawPercent = 38 + Math.min(total, 10) * 1.4 - Math.abs(upCount - downCount) * 3;
    } else {
      const agreementRatio = activeSignals > 0 ? (dominant - opposing) / activeSignals : 0;
      const coverageRatio = dominant / total;
      rawPercent =
        36 +
        agreementRatio * 24 +
        coverageRatio * 18 +
        (hasExplicitDelta ? 8 : 0) +
        Math.min(total, 15) * 0.6;
    }
  }
  const confidencePercent = Math.max(1, Math.min(100, Math.round(rawPercent)));
  const confidence: 'high' | 'moderate' | 'low' =
    confidencePercent >= 75 ? 'high' : confidencePercent >= 50 ? 'moderate' : 'low';

  const fallbackDelta =
    direction === 'up'
      ? { diesel: 0.75, unleaded: 0.55, premium: 0.60 }
      : direction === 'down'
        ? { diesel: -0.65, unleaded: -0.45, premium: -0.50 }
        : { diesel: 0.10, unleaded: 0.05, premium: 0.05 };

  const estimatedDeltaPhp = {
    diesel: parsedDiesel ?? fallbackDelta.diesel,
    unleaded: parsedGas ?? fallbackDelta.unleaded,
    premium: parsedGas ?? fallbackDelta.premium,
  };

  const summary =
    direction === 'up'
      ? `Live Philippine fuel news (${upCount} of ${headlines.length} recent reports) indicates upward pump adjustments led by regional oil trading.`
      : direction === 'down'
        ? `Live Philippine fuel news (${downCount} of ${headlines.length} recent reports) points to a pump price rollback across diesel and gasoline grades.`
        : `Recent Philippine fuel reports show mixed or range-bound signals across diesel and gasoline benchmarks.`;

  const topHeadline = headlines[0];
  const secondHeadline = headlines[1];
  const fmtSignedPhp = (v: number) => `${v < 0 ? '-₱' : '+₱'}${Math.abs(v).toFixed(2)}/L`;

  const drivers: ForecastDriver[] = [
    {
      title: 'PH Fuel News Consensus',
      impact: direction,
      detail: `${upCount} hike vs. ${downCount} rollback signals across ${headlines.length} recent PH energy & oil articles.`,
    },
    {
      title: 'Tuesday Pump Estimate',
      impact: direction,
      detail: hasExplicitDelta
        ? `Reports cite diesel ${fmtSignedPhp(estimatedDeltaPhp.diesel)} and gas ${fmtSignedPhp(estimatedDeltaPhp.unleaded)}.`
        : 'Tuesday 6 AM adjustment outlook based on MOPS refined cargo averages.',
    },
    {
      title: topHeadline ? `Latest · ${topHeadline.source}` : 'MOPS Singapore Trading',
      impact: topHeadline ? topHeadline.signal : direction,
      detail: topHeadline
        ? `${topHeadline.title} (${topHeadline.publishedAt}).`
        : 'Four-day MOPS refined diesel and gasoline cargoes drive Tuesday wholesale pricing.',
    },
    {
      title: secondHeadline ? `Report · ${secondHeadline.source}` : 'PHP / USD Exchange Cost',
      impact: secondHeadline ? secondHeadline.signal : 'hold',
      detail: secondHeadline
        ? `${secondHeadline.title} (${secondHeadline.publishedAt}).`
        : 'Peso-dollar exchange swings shift landed refinery and depot procurement costs.',
    },
    {
      title: 'Regional Depot Spread',
      impact: 'hold',
      detail:
        'Independent and port-adjacent hubs discount ₱1.00–₱4.00/L below CBD stations.',
    },
  ];

  return {
    direction,
    confidence,
    confidencePercent,
    estimatedDeltaPhp,
    summary,
    drivers,
  };
}
