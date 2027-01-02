import type { DeltaSource,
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
    'rising',
    'rises',
    'to rise',
    'go up',
    'goes up',
    'climb',
    'dagdag',
    'taas-presyo',
    'umento',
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
    'rolled back',
    'decline',
    'go down',
    'goes down',
    'bawas',
    'tapyas',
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
  const parsedItems: Array<{ item: NewsHeadline; timestamp: number}> = [];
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
        signal: classifyHeadlineSignal(cleanTitle),
        ...(topicId ? { topicId } : {}),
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

/** Peso amount for a fuel, or a general per-liter amount when no fuel is named. */
function extractGeneralPesoPerLiter(text: string): number | null {
  const m = text.toLowerCase().match(/(?:p|₱|php)\s*([0-9]+(?:\.[0-9]+)?)\s*(?:\/\s*l\b|per\s+lit(?:er|re))/i);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) && n > 0 && n <= 20 ? n : null;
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
  from: NewsHeadline | null;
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

export function summarizeHeadlinesDirection(headlines: NewsHeadline[], now?: Date): {
  direction: PriceDirection;
  confidence: 'high' | 'moderate' | 'low';
  confidencePercent: number;
  estimatedDeltaPhp: { diesel: number; unleaded: number; premium: number };
  deltaKnown: { diesel: boolean; unleaded: boolean; premium: boolean };
  deltaSources: DeltaSource[];
  summary: string;
  drivers: ForecastDriver[];
} {
  const seen = new Set<string>();
  const unique = headlines.filter((h) => {
    const key = normalizeTitleKey(h.title);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  unique.sort((a, b) => headlineTime(b) - headlineTime(a));

  // Prices change every Tuesday and the news recaps that change until Wednesday.
  // Only articles from Thursday on are about the next change; before that there is no outlook.
  const recent = now ? sinceThursday(unique, now) : unique;

  let upCount = 0;
  let downCount = 0;
  for (const h of recent) {
    if (h.signal === 'up') upCount += 1;
    if (h.signal === 'down') downCount += 1;
  }
  const direction: PriceDirection =
    upCount > downCount ? 'up' : downCount > upCount ? 'down' : 'hold';

  // Peso amounts: take the newest article that states one and agrees with the overall direction.
  let parsedDiesel: number | null = null;
  let parsedGas: number | null = null;
  let parsedGeneral: number | null = null;
  let dieselFrom: NewsHeadline | null = null;
  let gasFrom: NewsHeadline | null = null;
  let generalFrom: NewsHeadline | null = null;
  if (direction !== 'hold') {
    const sign = direction === 'up' ? 1 : -1;
    const ordered = [
      ...recent.filter((h) => TRUSTED_SOURCE.test(h.source)),
      ...recent.filter((h) => !TRUSTED_SOURCE.test(h.source)),
    ];
    for (const h of ordered) {
      if (h.signal !== direction) continue;
      const extracted = extractPesoAdjustmentsFromText(h.title);
      if (parsedDiesel === null && extracted.diesel !== null) {
        parsedDiesel = extracted.diesel;
        dieselFrom = h;
      }
      if (parsedGas === null && extracted.gasoline !== null) {
        parsedGas = extracted.gasoline;
        gasFrom = h;
      }
      if (parsedGeneral === null) {
        const g = extractGeneralPesoPerLiter(h.title);
        if (g !== null) {
          parsedGeneral = Number((g * sign).toFixed(2));
          generalFrom = h;
        }
      }
    }
  }

  const dieselVal = parsedDiesel ?? parsedGeneral;
  const gasVal = parsedGas ?? parsedGeneral;

  // Record exactly which article each amount came from.
  const deltaSources: DeltaSource[] = [];
  const addSource = (
    from: NewsHeadline | null,
    amount: number | null,
    fuels: DeltaSource['fuels']
  ) => {
    if (!from || amount === null || fuels.length === 0) return;
    const existing = deltaSources.find((d) => d.url === from.url && d.amount === amount);
    if (existing) {
      existing.fuels.push(...fuels);
      return;
    }
    deltaSources.push({
      fuels: [...fuels],
      amount,
      upTo: /up\s+to/i.test(from.title),
      title: from.title,
      source: from.source,
      url: from.url,
      publishedAt: from.publishedAt,
    });
  };
  addSource(dieselFrom, parsedDiesel, ['diesel']);
  addSource(gasFrom, parsedGas, ['unleaded', 'premium']);
  addSource(
    generalFrom,
    parsedGeneral,
    [
      ...(parsedDiesel === null ? (['diesel'] as const) : []),
      ...(parsedGas === null ? (['unleaded', 'premium'] as const) : []),
    ]
  );
  const deltaKnown = {
    diesel: dieselVal !== null,
    unleaded: gasVal !== null,
    premium: gasVal !== null,
  };
  const estimatedDeltaPhp = {
    diesel: dieselVal ?? 0,
    unleaded: gasVal ?? 0,
    premium: gasVal ?? 0,
  };

  const total = recent.length;
  const dominant = Math.max(upCount, downCount);
  const opposing = Math.min(upCount, downCount);
  const activeSignals = upCount + downCount;
  const hasExplicitDelta = dieselVal !== null || gasVal !== null;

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

  const summary =
    direction === 'up'
      ? `${upCount} of ${total} news reports this week say fuel prices will go up.`
      : direction === 'down'
        ? `${downCount} of ${total} news reports this week say fuel prices will go down.`
        : total > 0
          ? `This week's news doesn't clearly point up or down.`
          : 'No recent fuel price news found.';

  const drivers: ForecastDriver[] = [];
  if (total > 0) {
    drivers.push({
      title: 'What the news says',
      impact: direction,
      detail: `${upCount} report${upCount === 1 ? '' : 's'} say up, ${downCount} say down (out of ${total} this week).`,
    });
  }
  if (hasExplicitDelta) {
    const fmt = (v: number) => `${v < 0 ? '-₱' : '+₱'}${Math.abs(v).toFixed(2)}/L`;
    const parts = [
      dieselVal !== null ? `diesel ${fmt(dieselVal)}` : '',
      gasVal !== null ? `gasoline ${fmt(gasVal)}` : '',
    ].filter(Boolean);
    drivers.push({ title: 'Amount in the news', impact: direction, detail: `Reports mention ${parts.join(' and ')}.` });
  }
  for (const h of recent.slice(0, 4)) {
    drivers.push({ title: h.source, impact: h.signal, detail: `${h.title} (${h.publishedAt})` });
  }

  return {
    direction,
    confidence,
    confidencePercent,
    estimatedDeltaPhp,
    deltaKnown,
    deltaSources,
    summary,
    drivers,
  };
}
