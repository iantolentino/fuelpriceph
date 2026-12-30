export interface PdfTextToken {
  col: number;
  row: number;
  txt: string;
}

export interface ParsedFuelRow {
  common: number;
  /** False when DOE printed no common price and `common` is only the middle of the station range. */
  commonReported: boolean;
  min: number;
  max: number;
}

export interface ParsedDoeCityFuel {
  diesel: ParsedFuelRow;
  unleaded: ParsedFuelRow;
  premium: ParsedFuelRow;
  periodLabel: string;
}

export interface GlobalPetrolBenchmark {
  dateLabel: string | null;
  current: number | null;
  oneMonthAgo: number | null;
}

const MONTH_MAP: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

const DAY_MS = 86_400_000;
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** DOE weeks run Tuesday to Monday. Returns the week holding the given day. */
export function doeWeekOf(dayUtc: number): { timestamp: number; periodLabel: string } {
  const sinceTuesday = (new Date(dayUtc).getUTCDay() - 2 + 7) % 7;
  const start = new Date(dayUtc - sinceTuesday * DAY_MS);
  const end = new Date(start.getTime() + 6 * DAY_MS);
  const startMon = SHORT_MONTHS[start.getUTCMonth()];
  const endMon = SHORT_MONTHS[end.getUTCMonth()];
  return {
    timestamp: end.getTime(),
    periodLabel: `${startMon} ${start.getUTCDate()}–${startMon === endMon ? '' : `${endMon} `}${end.getUTCDate()}, ${end.getUTCFullYear()}`,
  };
}

/**
 * Reads the report week from a DOE file name or from the report's own heading.
 * DOE uses many styles: "24-30 November 2026", "December-22-28-2026", "12.28.26", "122226".
 */
export function extractDateScoreFromPdfName(filename: string): {
  timestamp: number;
  periodLabel: string;
} {
  let text = filename;
  try {
    text = decodeURIComponent(filename);
  } catch {
    // Keep the raw name when it isn't valid URL encoding.
  }
  text = text.replace(/[\s_]+/g, ' ');
  const sep = '[\\s,.-]+';
  const to = '\\s*(?:-|–|to)\\s*';
  const word = '([A-Za-z]{3,9})';
  const day = '(\\d{1,2})';
  const year = '(20\\d{2})';

  // [pattern, end-day group, end-month group (falls back to start month), year group]
  const patterns: Array<[RegExp, number, number[], number]> = [
    // "24-30 November 2026"
    [new RegExp(`\\b${day}${to}${day}${sep}${word}${sep}${year}`, 'gi'), 2, [3], 4],
    // "27 October to 2 November 2026"
    [new RegExp(`\\b${day}${sep}${word}${to}${day}${sep}${word}${sep}${year}`, 'gi'), 3, [4], 5],
    // "2026 November 10-16"
    [new RegExp(`\\b${year}${sep}${word}${sep}${day}${to}${day}\\b`, 'gi'), 4, [2], 1],
    // "NOV 3-9 2026", "October 27 - November 2 2026", "December-22-28-2026"
    [new RegExp(`${word}${sep}${day}${to}(?:${word}${sep})?${day}${sep}${year}`, 'gi'), 4, [3, 1], 5],
  ];
  for (const [regex, dayGroup, monthGroups, yearGroup] of patterns) {
    for (const m of text.matchAll(regex)) {
      const monthName = monthGroups.map((g) => m[g]).find(Boolean) ?? '';
      const month = MONTH_MAP[monthName.toLowerCase()];
      if (month === undefined) continue;
      return doeWeekOf(Date.UTC(Number(m[yearGroup]), month, Number(m[dayGroup])));
    }
  }

  // "12222026", "122226", "12.28.26", "12-14-2026"
  const numeric = text.match(
    /(?:^|\D)(0[1-9]|1[0-2])[.-]?(0[1-9]|[12]\d|3[01])[.-]?(20\d{2}|\d{2})(?!\d)/
  );
  if (numeric) {
    const y = Number(numeric[3]);
    return doeWeekOf(Date.UTC(y < 100 ? 2000 + y : y, Number(numeric[1]) - 1, Number(numeric[2])));
  }

  return { timestamp: 0, periodLabel: 'Recent DOE Report' };
}

/** The week printed inside the report. DOE sometimes mistypes it in the file name. */
export function extractPeriodFromPages(
  pages: PdfTextToken[][]
): { timestamp: number; periodLabel: string } | null {
  const text = pages
    .slice(0, 2)
    .map((page) => page.map((t) => t.txt).join(' '))
    .join(' ');
  for (const m of text.matchAll(/\b(?:week|period)\b/gi)) {
    const found = extractDateScoreFromPdfName(text.slice(m.index, m.index + 60));
    if (found.timestamp > 0) return found;
  }
  return null;
}

export function discoverDoePdfUrls(
  html: string,
  filterRegex?: RegExp
): Array<{ url: string; periodLabel: string; timestamp: number }> {
  const matches = [
    ...html.matchAll(/https:\/\/d24qbtp4vooyzi\.cloudfront\.net\/api\/media\/file\/[^"\\\s<>]+\.pdf/gi),
  ].map((m) => m[0]);

  const unique = [...new Set(matches)].filter((u) => (filterRegex ? filterRegex.test(u) : true));
  const scored = unique.map((url) => {
    const file = url.split('/').pop() ?? url;
    const { timestamp, periodLabel } = extractDateScoreFromPdfName(file);
    return { url, timestamp, periodLabel };
  });

  // DOE sometimes mistypes dates in file names (e.g. "10-17 December" uploaded for Dec 1-7).
  // A week that hasn't started can't be the newest real report: rank it last, keep DOE's label.
  const latestPossibleEnd = Date.now() + 7 * DAY_MS;
  for (const s of scored) if (s.timestamp > latestPossibleEnd) s.timestamp = 0;
  scored.sort((a, b) => b.timestamp - a.timestamp);
  return scored;
}

export interface CityMatcherSpec {
  id: string;
  cityRegex: RegExp;
  pageRegex?: RegExp;
}

function pricesIn(tokens: PdfTextToken[]): number[] {
  return tokens
    // DOE mixes "85.50" and "84.6 - 85.5"; accept 1 or 2 decimals.
    .flatMap((t) => t.txt.match(/\d{2,3}\.\d{1,2}/g) ?? [])
    .map(Number)
    .filter((n) => n >= 42 && n <= 150);
}

const round2 = (n: number) => Number(n.toFixed(2));

/**
 * Reads DOE's price tables. Every city is a block of rows from RON 100 down to KEROSENE,
 * with the overall range and then the common price in the last columns.
 */
export function parseDoeCityPrices(
  pages: PdfTextToken[][],
  specs: CityMatcherSpec[],
  periodLabel: string
): Record<string, ParsedDoeCityFuel> {
  const results: Record<string, ParsedDoeCityFuel> = {};

  for (const page of pages) {
    const productHeader = page.find((t) => /^PRODUCT$/i.test(t.txt));
    const commonHeader = page.find((t) => /^COMMON(\s+PRICE)?$/i.test(t.txt));
    if (!productHeader || !commonHeader) continue;

    const products = page
      .filter(
        (t) =>
          Math.abs(t.col - productHeader.col) <= 40 &&
          /^(RON\s*(100|97|95|91)|DIESEL(\s+PLUS)?|KEROSENE)$/i.test(t.txt)
      )
      .sort((x, y) => y.row - x.row);
    const blocks: PdfTextToken[][] = [];
    for (const t of products) {
      if (/100$/.test(t.txt) || blocks.length === 0) blocks.push([]);
      blocks[blocks.length - 1].push(t);
    }

    const pageText = page.map((t) => t.txt).join(' ');
    for (const block of blocks) {
      if (block.length < 3) continue;
      const spacing = (block[0].row - block[block.length - 1].row) / (block.length - 1);
      const inBlock = (t: PdfTextToken) =>
        t.row <= block[0].row + spacing / 2 && t.row >= block[block.length - 1].row - spacing / 2;
      const labels = page.filter((t) => t.col < productHeader.col && inBlock(t));

      const readRow = (fuel: RegExp): ParsedFuelRow | null => {
        const anchor = block.find((t) => fuel.test(t.txt));
        if (!anchor) return null;
        const row = page.filter(
          (t) => t.col > anchor.col + 10 && Math.abs(t.row - anchor.row) <= spacing * 0.4
        );
        const isCommon = (t: PdfTextToken) => t.col >= commonHeader.col - 3;
        const stations = pricesIn(row.filter((t) => !isCommon(t)));
        if (stations.length === 0) return null;
        const min = Math.min(...stations);
        const max = Math.max(...stations);
        const printed = pricesIn(row.filter(isCommon));
        const commonReported = printed.length === 1 && printed[0] >= min && printed[0] <= max;
        return {
          common: commonReported ? printed[0] : round2((min + max) / 2),
          commonReported,
          min,
          max,
        };
      };

      for (const spec of specs) {
        if (results[spec.id]) continue;
        if (spec.pageRegex && !spec.pageRegex.test(pageText)) continue;
        if (!labels.some((t) => spec.cityRegex.test(t.txt))) continue;
        const diesel = readRow(/^DIESEL$/i);
        const unleaded = readRow(/91$/);
        const premium = readRow(/95$/);
        if (diesel && unleaded && premium) {
          results[spec.id] = { diesel, unleaded, premium, periodLabel };
        }
      }
    }
  }

  return results;
}

export function parseGlobalPetrolPricesHtml(html: string): GlobalPetrolBenchmark {
  const titleMatch = html.match(/<title>[^<]*?,\s*([0-9]{1,2}-[A-Za-z]{3}-[0-9]{4})/i);
  const dateLabel = titleMatch ? titleMatch[1] : null;

  const clean = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ');

  const currentMatch = clean.match(
    /(?:Latest price|Current price|gasoline price|diesel price)[^0-9]{0,25}([0-9]{2,3}\.[0-9]{2})/i
  );
  const oneMonthMatch = clean.match(/One month ago\s+([0-9]{2,3}\.[0-9]{2})/i);

  const toNum = (m: RegExpMatchArray | null): number | null => {
    if (!m?.[1]) return null;
    const val = Number(m[1]);
    return Number.isFinite(val) && val > 20 && val < 200 ? Number(val.toFixed(2)) : null;
  };

  return {
    dateLabel,
    current: toNum(currentMatch),
    oneMonthAgo: toNum(oneMonthMatch),
  };
}
