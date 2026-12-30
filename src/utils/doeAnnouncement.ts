import type { PriceAnnouncement } from '../types/fuel.js';

const DAY_MS = 86_400_000;
const UP = /increas|hike|rise|rising|higher|\bup\b|climb/gi;
const DOWN = /decreas|rollback|roll back|\bdown\b|lower|drop|\bcut|fall|reduc/gi;
const FUEL = '(gasoline|diesel|kerosene)';
const AMOUNT = '(?:₱|PHP|P)\\s*(\\d{1,2}(?:\\.\\d{1,2})?)';

/** Newest-first links to DOE press releases whose title is about fuel prices. */
export function discoverFuelReleaseLinks(html: string): Array<{ title: string; url: string }> {
  const found = new Map<string, string>();
  for (const m of html.matchAll(
    /<h3 class="card-title"><a href="(https:\/\/doe\.gov\.ph\/[a-z0-9-]+)"[^>]*>([^<]+)<\/a>/gi
  )) {
    const title = m[2].replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, '&').trim();
    if (/fuel|\boil\b|pump|gasoline|diesel/i.test(title) && /price|rollback|hike|adjust/i.test(title)) {
      if (!found.has(m[1])) found.set(m[1], title);
    }
  }
  return [...found].map(([url, title]) => ({ title, url }));
}

function lastIndexOfMatch(regex: RegExp, text: string): number {
  let last = -1;
  for (const m of text.matchAll(regex)) last = m.index;
  return last;
}

/**
 * Reads the exact weekly change from a DOE release. Returns null unless the release states
 * both gasoline and diesel amounts and its Tuesday start date, so nothing is ever guessed.
 */
export function parseDoeAnnouncement(html: string, url: string, title: string): PriceAnnouncement | null {
  const text = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ');

  const release = text.match(/(?:media|press) release\s+(\d{1,2})\s+([A-Z][a-z]+)\s+(20\d{2})/i);
  if (!release) return null;
  const releaseDay = Date.parse(`${release[1]} ${release[2]} ${release[3]} UTC`);
  if (Number.isNaN(releaseDay)) return null;

  const body = text.slice(release.index);
  const sentence = body
    .split(/\.\s+(?=[A-Z“"])/)
    .find((s) => /per liter/i.test(s) && /gasoline/i.test(s) && /diesel/i.test(s) && new RegExp(AMOUNT).test(s));
  if (!sentence) return null;

  // Philippine pump prices change on Tuesdays; the release must name that Tuesday.
  const untilTuesday = (2 - new Date(releaseDay).getUTCDay() + 7) % 7;
  const start = new Date(releaseDay + untilTuesday * DAY_MS);
  if (!new RegExp(`(?:^|\\D)${start.getUTCDate()}(?:\\D|$)`).test(sentence.replace(/[₱P]\s*[\d.]+/g, ''))) {
    return null;
  }

  // "₱3.25 per liter for diesel" or "diesel by ₱0.30 per liter"
  const amountFirst = new RegExp(`${AMOUNT}\\s*per liter for ${FUEL}`, 'gi');
  const fuelFirst = new RegExp(`${FUEL}(?:(?!gasoline|diesel|kerosene|up to)[^₱\\d]){0,40}${AMOUNT}`, 'gi');
  const isAmountFirst = amountFirst.test(sentence);
  amountFirst.lastIndex = 0;

  const changes: Record<string, number> = {};
  for (const m of sentence.matchAll(isAmountFirst ? amountFirst : fuelFirst)) {
    const fuel = (isAmountFirst ? m[2] : m[1]).toLowerCase();
    const amount = Number(isAmountFirst ? m[1] : m[2]);
    const amountAt = m.index + m[0].search(/\d/);
    const before = sentence.slice(0, amountAt);
    const up = lastIndexOfMatch(UP, before);
    const down = lastIndexOfMatch(DOWN, before);
    if (up === down || fuel in changes) continue;
    changes[fuel] = up > down ? amount : -amount;
  }
  if (changes.gasoline === undefined || changes.diesel === undefined) return null;

  return {
    gasoline: changes.gasoline,
    diesel: changes.diesel,
    kerosene: changes.kerosene ?? null,
    startIso: start.toISOString().slice(0, 10),
    title,
    url,
  };
}

export interface ChangeSinceReport {
  gasoline: number;
  diesel: number;
  /** First Tuesday included. */
  fromIso: string;
  announcements: PriceAnnouncement[];
}

/**
 * Adds up DOE's weekly changes made after a report's week. If a week in between has no
 * readable release the total would be wrong, so nothing is returned.
 */
export function changeSinceReport(
  announcements: PriceAnnouncement[],
  weekEndIso: string
): ChangeSinceReport | null {
  const later = announcements
    .filter((a) => a.startIso > weekEndIso)
    .sort((a, b) => a.startIso.localeCompare(b.startIso));
  if (later.length === 0) return null;
  const firstTuesday = Date.parse(weekEndIso) + DAY_MS;
  if (later.some((a, i) => Date.parse(a.startIso) !== firstTuesday + i * 7 * DAY_MS)) return null;
  const sum = (pick: (a: PriceAnnouncement) => number) =>
    Number(later.reduce((total, a) => total + pick(a), 0).toFixed(2));
  return {
    gasoline: sum((a) => a.gasoline),
    diesel: sum((a) => a.diesel),
    fromIso: later[0].startIso,
    announcements: later,
  };
}
