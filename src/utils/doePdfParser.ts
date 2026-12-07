import zlib from 'zlib';

export interface PdfTextToken {
  col: number;
  row: number;
  txt: string;
  rotated: boolean;
}

export interface ParsedFuelRow {
  common: number;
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
  threeMonthsAgo: number | null;
  oneYearAgo: number | null;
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

function decodeHexCodes(hex: string, cidOffset = 0): string {
  let out = '';
  for (let i = 0; i + 3 < hex.length; i += 4) {
    const rawCode = Number.parseInt(hex.slice(i, i + 4), 16);
    const code = rawCode + cidOffset;
    if (Number.isFinite(code) && code >= 32 && code <= 0xfffd) {
      out += String.fromCharCode(code);
    }
  }
  return out;
}

function detectCidOffset(streamText: string): number {
  let cidMarkerCount = 0;
  let stdSpaceCount = 0;
  for (const m of streamText.matchAll(/<([0-9a-fA-F]{4,})>/g)) {
    const hex = m[1];
    for (let i = 0; i + 3 < hex.length; i += 4) {
      const code = Number.parseInt(hex.slice(i, i + 4), 16);
      if (code === 0x0003 || code === 0x0010 || code === 0x0011) {
        cidMarkerCount += 1;
      } else if (code === 0x0020) {
        stdSpaceCount += 1;
      }
    }
    if (cidMarkerCount >= 8 || stdSpaceCount >= 8) break;
  }
  return cidMarkerCount >= 2 && stdSpaceCount === 0 ? 29 : 0;
}

export function extractDateScoreFromPdfName(filename: string): {
  timestamp: number;
  periodLabel: string;
} {
  const decoded = decodeURIComponent(filename);

  // Pattern 1: "24-30 November 2026" or "24 - 30 Nov 2026" or "3 to 9 Nov 2026"
  const rangeMonthYear = decoded.match(
    /(\d{1,2})\s*(?:-|to)\s*(\d{1,2})\s+([A-Za-z]+)\.?\s+(\d{4})/i
  );
  if (rangeMonthYear) {
    const dayEnd = Number(rangeMonthYear[2]);
    const monthIdx = MONTH_MAP[rangeMonthYear[3].toLowerCase()];
    const year = Number(rangeMonthYear[4]);
    if (monthIdx !== undefined && year >= 2020) {
      const dt = Date.UTC(year, monthIdx, dayEnd);
      const shortMon = rangeMonthYear[3].slice(0, 3);
      return {
        timestamp: dt,
        periodLabel: `${shortMon} ${rangeMonthYear[1]}–${rangeMonthYear[2]}, ${year}`,
      };
    }
  }

  // Pattern 2: "2026 November 10-16"
  const yearMonthRange = decoded.match(
    /\b(20\d{2})[\s_-]+([A-Za-z]+)\.?\s+(\d{1,2})\s*(?:-|to)\s*(\d{1,2})\b/i
  );
  if (yearMonthRange) {
    const year = Number(yearMonthRange[1]);
    const monthIdx = MONTH_MAP[yearMonthRange[2].toLowerCase()];
    const dayStart = Number(yearMonthRange[3]);
    const dayEnd = Number(yearMonthRange[4]);
    if (monthIdx !== undefined && year >= 2020) {
      const dt = Date.UTC(year, monthIdx, dayEnd);
      const shortMon = yearMonthRange[2].slice(0, 3);
      return {
        timestamp: dt,
        periodLabel: `${shortMon} ${dayStart}–${dayEnd}, ${year}`,
      };
    }
  }

  // Pattern 3: "NOV 3-9 2026" or "October 27 - November 2 2026"
  const monthFirst = decoded.match(
    /([A-Za-z]+)\.?\s+(\d{1,2})\s*(?:-|to)\s*(?:([A-Za-z]+)\.?\s+)?(\d{1,2}),?\s+(\d{4})/i
  );
  if (monthFirst) {
    const startMon = monthFirst[1].slice(0, 3);
    const endMonName = (monthFirst[3] || monthFirst[1]).toLowerCase();
    const monthIdx = MONTH_MAP[endMonName];
    const dayEnd = Number(monthFirst[4]);
    const year = Number(monthFirst[5]);
    if (monthIdx !== undefined && year >= 2020) {
      const dt = Date.UTC(year, monthIdx, dayEnd);
      const endShort = (monthFirst[3] || monthFirst[1]).slice(0, 3);
      const label = monthFirst[3]
        ? `${startMon} ${monthFirst[2]}–${endShort} ${monthFirst[4]}, ${year}`
        : `${startMon} ${monthFirst[2]}–${monthFirst[4]}, ${year}`;
      return { timestamp: dt, periodLabel: label };
    }
  }

  // Pattern 4: MMDDYYYY (e.g., "11172026")
  const compact8 = decoded.match(/\b(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])(20\d{2})\b/);
  if (compact8) {
    const monthIdx = Number(compact8[1]) - 1;
    const day = Number(compact8[2]);
    const year = Number(compact8[3]);
    const dt = Date.UTC(year, monthIdx, day);
    const monStr = new Date(dt).toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
    return { timestamp: dt, periodLabel: `${monStr} ${day}, ${year}` };
  }

  // Pattern 5: MMDDYY (e.g., "112426" in "NEW VFO PRICE MONITORING 112426_...")
  const compact6 = decoded.match(/(?:^|[^0-9])(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])(\d{2})(?:[^0-9]|$)/);
  if (compact6) {
    const monthIdx = Number(compact6[1]) - 1;
    const day = Number(compact6[2]);
    const year = 2000 + Number(compact6[3]);
    const dt = Date.UTC(year, monthIdx, day);
    const monStr = new Date(dt).toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
    return { timestamp: dt, periodLabel: `${monStr} ${day}, ${year}` };
  }

  return { timestamp: 0, periodLabel: 'Recent DOE Report' };
}

export function discoverLatestDoePdfUrl(
  html: string,
  filterRegex?: RegExp
): { url: string; periodLabel: string } | null {
  return discoverDoePdfUrls(html, filterRegex)[0] ?? null;
}

/** All DOE report PDFs linked on the page, newest first. */
export function discoverDoePdfUrls(
  html: string,
  filterRegex?: RegExp
): Array<{ url: string; periodLabel: string }> {
  const matches = [
    ...html.matchAll(/https:\/\/d24qbtp4vooyzi\.cloudfront\.net\/api\/media\/file\/[^"\\\s<>]+\.pdf/gi),
  ].map((m) => m[0]);

  const unique = [...new Set(matches)].filter((u) => (filterRegex ? filterRegex.test(u) : true));
  const scored = unique.map((url) => {
    const file = url.split('/').pop() ?? url;
    const { timestamp, periodLabel } = extractDateScoreFromPdfName(file);
    return { url, timestamp, periodLabel };
  });

  scored.sort((a, b) => b.timestamp - a.timestamp);
  // DOE sometimes mistypes dates in file names (e.g. "10-17 December" for Dec 1-7).
  // Never show a future week; still keep the report since it's the newest one.
  const tomorrow = Date.now() + 86_400_000;
  return scored.map(({ url, periodLabel, timestamp }) => ({
    url,
    periodLabel: timestamp > tomorrow ? 'latest report' : periodLabel,
  }));
}

function parseContentStreamTokens(inf: string, globalCidOffset?: number): PdfTextToken[] {
  if (!inf.includes('BT')) return [];
  const cidOffset = globalCidOffset ?? detectCidOffset(inf);
  const items: PdfTextToken[] = [];
  const btRegex = /BT([\s\S]*?)ET/g;
  let b: RegExpExecArray | null;

  while ((b = btRegex.exec(inf)) !== null) {
    const block = b[1];
    const tm = block.match(
      /([0-9.-]+)\s+([0-9.-]+)\s+([0-9.-]+)\s+([0-9.-]+)\s+([0-9.-]+)\s+([0-9.-]+)\s+Tm/
    );
    if (!tm) continue;

    const a = Number.parseFloat(tm[1]);
    const bCoef = Number.parseFloat(tm[2]);
    const origX = Number.parseFloat(tm[5]);
    const origY = Number.parseFloat(tm[6]);
    const rotated = Math.abs(bCoef) > Math.abs(a);

    const col = rotated ? 900 - origY : origX;
    const row = rotated ? origX : origY;

    let txt = '';
    const ops = [
      ...block.matchAll(/\(([^()]*)\)\s*Tj|<([0-9a-fA-F]+)>\s*Tj|\[([\s\S]*?)\]\s*TJ/g),
    ];
    for (const op of ops) {
      if (op[1]) {
        txt += op[1];
      } else if (op[2]) {
        txt += decodeHexCodes(op[2], cidOffset);
      } else if (op[3]) {
        const parts = [...op[3].matchAll(/\(([^()]*)\)|<([0-9a-fA-F]+)>/g)].map(
          (p) => p[1] ?? decodeHexCodes(p[2], cidOffset)
        );
        txt += parts.join('');
      }
    }

    const cleaned = txt.replace(/\\([()\\])/g, '$1').trim();
    if (cleaned) {
      items.push({ col, row, txt: cleaned, rotated });
    }
  }

  return items;
}

export function extractPdfTextTokens(buf: Buffer): PdfTextToken[][] {
  const str = buf.toString('latin1');

  // Parse PDF object table so multi-stream /Page entries (like Mindanao MFO PDFs) combine properly
  const objs = new Map<number, string>();
  for (const m of str.matchAll(/(\d+)\s+0\s+obj\b([\s\S]*?)endobj/g)) {
    objs.set(Number(m[1]), m[2]);
  }

  const pageObjects = [...objs.values()].filter((v) => /\/Type\s*\/Page\b/.test(v));
  const streamTextByObjId = (objId: number): string => {
    const body = objs.get(objId);
    if (!body) return '';
    const sm = body.match(/stream[\r\n]+([\s\S]*?)[\r\n]+endstream/);
    if (!sm) return '';
    try {
      return zlib.inflateSync(Buffer.from(sm[1], 'latin1')).toString('latin1');
    } catch {
      return '';
    }
  };

  if (pageObjects.length > 0) {
    const pages: PdfTextToken[][] = [];
    let detectedGlobalCidOffset: number | undefined;

    for (const pageObj of pageObjects) {
      const cMatch = pageObj.match(/\/Contents\s*(?:\[([^\]]+)\]|(\d+)\s+0\s+R)/);
      if (!cMatch) continue;
      const refs = cMatch[1]
        ? [...cMatch[1].matchAll(/(\d+)\s+0\s+R/g)].map((x) => Number(x[1]))
        : [Number(cMatch[2])];

      const pageTokens: PdfTextToken[] = [];
      for (const refId of refs) {
        const inf = streamTextByObjId(refId);
        if (!inf || !inf.includes('BT')) continue;
        if (detectedGlobalCidOffset === undefined) {
          const offset = detectCidOffset(inf);
          if (offset > 0) detectedGlobalCidOffset = offset;
        }
        const tokens = parseContentStreamTokens(inf, detectedGlobalCidOffset);
        pageTokens.push(...tokens);
      }

      if (pageTokens.length > 5) {
        pages.push(pageTokens);
      }
    }

    if (pages.length > 0) {
      return pages;
    }
  }

  // Fallback for synthetic/flat PDF streams without /Type /Page dictionaries
  const streamRegex = /stream[\r\n]+([\s\S]*?)[\r\n]+endstream/g;
  const pages: PdfTextToken[][] = [];
  let m: RegExpExecArray | null;

  while ((m = streamRegex.exec(str)) !== null) {
    let inf = '';
    try {
      inf = zlib.inflateSync(Buffer.from(m[1], 'latin1')).toString('latin1');
    } catch {
      continue;
    }
    const items = parseContentStreamTokens(inf);
    if (items.length > 5) {
      pages.push(items);
    }
  }

  return pages;
}

export interface CityMatcherSpec {
  id: string;
  cityRegex: RegExp;
  pageRegex?: RegExp;
}

function estimateRotatedPageTiltSlope(page: PdfTextToken[]): number {
  const productHeader = page.find((t) => /PRODUCT/i.test(t.txt) && t.col >= 130 && t.col <= 260);
  const rightHeader = page.find(
    (t) => /(?:COMMON|OVERALL)/i.test(t.txt) && t.col >= 750 && t.col <= 900
  );
  if (productHeader && rightHeader && rightHeader.col - productHeader.col > 400) {
    const rawSlope = (rightHeader.row - productHeader.row) / (rightHeader.col - productHeader.col);
    if (Math.abs(rawSlope) <= 0.03) {
      return Math.min(rawSlope, -0.005);
    }
  }
  return -0.0085;
}

function extractValidPrices(tokens: PdfTextToken[]): number[] {
  return tokens
    .flatMap((t) => t.txt.match(/\d{2,3}\.\d{2}/g) ?? [])
    .map(Number)
    .filter((n) => Number.isFinite(n) && n >= 42 && n <= 150);
}

export function parseDoeCityPrices(
  pages: PdfTextToken[][],
  specs: CityMatcherSpec[],
  periodLabel: string
): Record<string, ParsedDoeCityFuel> {
  const results: Record<string, ParsedDoeCityFuel> = {};

  for (const page of pages) {
    const isRotated = page.some((t) => t.rotated);
    const priceColMax = page.reduce(
      (acc, t) => (extractValidPrices([t]).length > 0 ? Math.max(acc, t.col) : acc),
      0
    );
    const maxCol =
      priceColMax > 200
        ? priceColMax
        : page.reduce((acc, t) => (t.col <= 1900 ? Math.max(acc, t.col) : acc), 0);
    const isExtraWide = !isRotated && maxCol > 1200; // Visayas DOE VFO landscape tables (maxCol ~1665)

    const maxLeftCol = isRotated ? 260 : isExtraWide ? 440 : 165;
    const minProdCol = isRotated ? 150 : isExtraWide ? 440 : 80;
    const maxProdCol = isRotated ? 280 : isExtraWide ? 560 : 235;
    const commonThreshold = isExtraWide
      ? maxCol * 0.90
      : Math.max(maxCol * 0.84, isRotated ? 360 : 620);
    const tiltSlope = isRotated ? estimateRotatedPageTiltSlope(page) : 0;

    const joinedPageText = page.map((t) => t.txt).join(' ');

    for (const spec of specs) {
      if (results[spec.id]) continue;
      if (spec.pageRegex && !spec.pageRegex.test(joinedPageText)) {
        continue;
      }

      const hit = page.find((t) => t.col <= maxLeftCol && spec.cityRegex.test(t.txt));
      if (!hit) continue;

      const nearby = page.filter((t) => Math.abs(t.row - hit.row) <= 45);

      const buildRowFromTokens = (anchorRow: number, anchorCol: number): ParsedFuelRow | null => {
        // On rotated scanned OCR pages, snap the row baseline to the nearest adjacent station price token
        let baseRow = anchorRow;
        let baseCol = anchorCol;
        if (isRotated) {
          const immediateStations = nearby
            .filter(
              (t) =>
                t.col > anchorCol + 10 &&
                t.col <= Math.min(anchorCol + 280, commonThreshold) &&
                Math.abs(t.row - anchorRow) <= 4.3 &&
                extractValidPrices([t]).length > 0
            )
            .sort((a, b) => Math.abs(a.row - anchorRow) - Math.abs(b.row - anchorRow));

          if (immediateStations.length > 0) {
            baseRow = immediateStations[0].row;
            baseCol = immediateStations[0].col;
          }
        }

        const stationTol = isRotated ? 2.6 : 4.2;
        const stationTokens = nearby
          .filter((t) => {
            if (t.col <= anchorCol + 10 || t.col >= commonThreshold) return false;
            const expectedRow = baseRow + tiltSlope * (t.col - baseCol);
            return Math.abs(t.row - expectedRow) <= stationTol;
          })
          .sort((a, b) => a.col - b.col);

        const stationPrices = extractValidPrices(stationTokens);

        const commonTol = isRotated ? 7.5 : 4.2;
        const commonTokens = nearby
          .filter((t) => {
            if (t.col < commonThreshold) return false;
            const expectedRow = baseRow + tiltSlope * (t.col - baseCol);
            return Math.abs(t.row - expectedRow) <= commonTol;
          })
          .sort((a, b) => {
            const expA = baseRow + tiltSlope * (a.col - baseCol);
            const expB = baseRow + tiltSlope * (b.col - baseCol);
            return Math.abs(a.row - expA) - Math.abs(b.row - expB);
          });

        const rawCommonPrices = extractValidPrices(commonTokens);
        const minStation = stationPrices.length > 0 ? Math.min(...stationPrices) : 0;
        const maxStation = stationPrices.length > 0 ? Math.max(...stationPrices) : 999;

        // Filter out rotated OCR outliers from adjacent fuel rows that sit >4.5 pesos outside station range
        const matchedCommonTokens = commonTokens.filter((t) => {
          const vals = extractValidPrices([t]);
          return vals.some(
            (v) => stationPrices.length === 0 || (v >= minStation - 4.5 && v <= maxStation + 4.5)
          );
        });
        const commonPrices = extractValidPrices(matchedCommonTokens);

        const combined = stationPrices.length > 0 ? stationPrices : rawCommonPrices;
        if (combined.length === 0) return null;

        const min = Number(Math.min(...combined).toFixed(2));
        const max = Number(Math.max(...combined).toFixed(2));
        const mid = Number(((min + max) / 2).toFixed(2));
        let chosenCommon: number;
        if (commonPrices.length > 0) {
          const bestRowDiff = Math.min(
            ...matchedCommonTokens.map((t) =>
              Math.abs(t.row - (baseRow + tiltSlope * (t.col - baseCol)))
            )
          );
          const sameRowPool = matchedCommonTokens
            .filter(
              (t) =>
                Math.abs(t.row - (baseRow + tiltSlope * (t.col - baseCol))) <= bestRowDiff + 2.0
            )
            .sort((a, b) => a.col - b.col);
          const sameRowPrices = extractValidPrices(sameRowPool);
          chosenCommon =
            sameRowPrices[sameRowPrices.length - 1] ?? commonPrices[commonPrices.length - 1];
        } else {
          chosenCommon =
            stationPrices.length > 0 ? mid : rawCommonPrices[rawCommonPrices.length - 1] ?? mid;
        }

        return {
          common: Number(chosenCommon.toFixed(2)),
          min: Number(Math.min(min, chosenCommon).toFixed(2)),
          max: Number(Math.max(max, chosenCommon).toFixed(2)),
        };
      };

      const findProdToken = (prodRegex: RegExp, excludePlus = false): PdfTextToken | null => {
        const candidates = nearby
          .filter((t) => {
            if (t.col < minProdCol || t.col > maxProdCol || !prodRegex.test(t.txt)) return false;
            if (excludePlus) {
              const hasPlusOnRow = nearby.some(
                (other) =>
                  other !== t &&
                  Math.abs(other.row - t.row) <= 3 &&
                  other.col >= minProdCol &&
                  other.col <= maxProdCol + 45 &&
                  /PLUS/i.test(other.txt)
              );
              if (hasPlusOnRow) return false;
            }
            return true;
          })
          .sort((a, b) => Math.abs(a.row - hit.row) - Math.abs(b.row - hit.row));
        return candidates[0] ?? null;
      };

      const unleadedTok = findProdToken(/^(?:RON\s*)?91$/i);
      const premiumTok = findProdToken(/^(?:RON\s*)?95$/i);
      let dieselTok = findProdToken(/^DIESEL$/i, true);

      let diesel = dieselTok ? buildRowFromTokens(dieselTok.row, dieselTok.col) : null;

      // North Luzon scanned OCR occasionally drops the "DIESEL" word between RON 91 and DIESEL PLUS
      if (!diesel && isRotated && unleadedTok) {
        const dieselPlusTok = nearby.find(
          (t) =>
            t.col >= minProdCol &&
            t.col <= maxProdCol + 40 &&
            /PLUS/i.test(t.txt) &&
            t.row < unleadedTok.row - 8 &&
            t.row >= unleadedTok.row - 24
        );
        const minRow = dieselPlusTok ? dieselPlusTok.row + 2.5 : unleadedTok.row - 9.5;
        const maxRow = unleadedTok.row - 2.5;
        const middlePrices = nearby
          .filter(
            (t) =>
              t.col >= maxProdCol - 10 &&
              t.col < commonThreshold &&
              t.row >= minRow &&
              t.row <= maxRow &&
              extractValidPrices([t]).length > 0
          )
          .sort((a, b) => a.col - b.col);

        if (middlePrices.length > 0) {
          dieselTok = {
            col: unleadedTok.col,
            row: middlePrices[0].row,
            txt: 'DIESEL',
            rotated: true,
          };
          diesel = buildRowFromTokens(dieselTok.row, dieselTok.col);
        }
      }

      const unleaded = unleadedTok ? buildRowFromTokens(unleadedTok.row, unleadedTok.col) : null;
      const premium = premiumTok ? buildRowFromTokens(premiumTok.row, premiumTok.col) : null;

      if (diesel && unleaded && premium) {
        results[spec.id] = {
          diesel,
          unleaded,
          premium,
          periodLabel,
        };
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
  const threeMonthMatch = clean.match(/Three months ago\s+([0-9]{2,3}\.[0-9]{2})/i);
  const oneYearMatch = clean.match(/One year ago\s+([0-9]{2,3}\.[0-9]{2})/i);

  const toNum = (m: RegExpMatchArray | null): number | null => {
    if (!m?.[1]) return null;
    const val = Number(m[1]);
    return Number.isFinite(val) && val > 20 && val < 200 ? Number(val.toFixed(2)) : null;
  };

  return {
    dateLabel,
    current: toNum(currentMatch),
    oneMonthAgo: toNum(oneMonthMatch),
    threeMonthsAgo: toNum(threeMonthMatch),
    oneYearAgo: toNum(oneYearMatch),
  };
}
