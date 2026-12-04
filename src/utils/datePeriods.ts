import type { FuelPriceSnapshot } from '../types/fuel.js';

export type DatePeriodId = 'w-3' | 'w-2' | 'w-1' | 'current' | 'next';

export interface FuelDatePeriodOption {
  id: DatePeriodId;
  shortLabel: string;
  rangeLabel: string;
  anchorDateIso: string;
  startDateIso: string;
  endDateIso: string;
  prices: {
    diesel: number;
    unleaded: number;
    premium: number;
  };
  deltas: {
    diesel: number;
    unleaded: number;
    premium: number;
  };
  badgeText: string;
}

function addUtcDays(dateIso: string, days: number): string {
  const [y, m, d] = dateIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + days));
  return dt.toISOString().slice(0, 10);
}

function formatShortRange(startIso: string, endIso: string): string {
  const start = new Date(`${startIso}T00:00:00Z`);
  const end = new Date(`${endIso}T00:00:00Z`);
  const startMon = start.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
  const endMon = end.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
  const startDay = start.getUTCDate();
  const endDay = end.getUTCDate();
  if (startMon === endMon) {
    return `${startMon} ${startDay}–${endDay}`;
  }
  return `${startMon} ${startDay}–${endMon} ${endDay}`;
}

export function getTodayManilaIso(now = new Date()): string {
  // Format YYYY-MM-DD in Asia/Manila (UTC+8)
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const month = parts.find((p) => p.type === 'month')?.value ?? '12';
  const day = parts.find((p) => p.type === 'day')?.value ?? '03';
  return `${year}-${month}-${day}`;
}

export function buildFuelDatePeriods(params: {
  todayIso: string;
  currentPrices: { diesel: number; unleaded: number; premium: number };
  currentDeltas: { diesel: number; unleaded: number; premium: number };
  weeklyTrend: FuelPriceSnapshot['weeklyTrend'];
  sourceLabel: string;
}): FuelDatePeriodOption[] {
  const { todayIso, currentPrices, currentDeltas, weeklyTrend, sourceLabel } = params;

  const currentStart = addUtcDays(todayIso, -6);
  const currentEnd = todayIso;
  const w1Start = addUtcDays(currentStart, -7);
  const w1End = addUtcDays(currentStart, -1);
  const w2Start = addUtcDays(w1Start, -7);
  const w2End = addUtcDays(w1Start, -1);
  const w3Start = addUtcDays(w2Start, -7);
  const w3End = addUtcDays(w2Start, -1);
  const nextStart = addUtcDays(currentEnd, 1);
  const nextEnd = addUtcDays(currentEnd, 7);

  const w3 = weeklyTrend[0] ?? {
    diesel: currentPrices.diesel,
    unleaded: currentPrices.unleaded,
    premium: currentPrices.premium,
  };
  const w2 = weeklyTrend[1] ?? w3;
  const w1 = weeklyTrend[2] ?? w2;

  const roundDelta = (a: number, b: number) => Number((a - b).toFixed(2));

  // Past weeks are only shown when the source provides real weekly history
  // (4 points). Otherwise only the latest DOE period and the news-based estimate are shown.
  const hasWeeklyHistory = weeklyTrend.length >= 4;

  const periods: FuelDatePeriodOption[] = [
    {
      id: 'w-3',
      shortLabel: '3 Wks Ago',
      rangeLabel: formatShortRange(w3Start, w3End),
      anchorDateIso: w3End,
      startDateIso: w3Start,
      endDateIso: w3End,
      prices: {
        diesel: w3.diesel,
        unleaded: w3.unleaded,
        premium: w3.premium,
      },
      deltas: {
        diesel: 0,
        unleaded: 0,
        premium: 0,
      },
      badgeText: `${formatShortRange(w3Start, w3End)} (Historical)`,
    },
    {
      id: 'w-2',
      shortLabel: '2 Wks Ago',
      rangeLabel: formatShortRange(w2Start, w2End),
      anchorDateIso: w2End,
      startDateIso: w2Start,
      endDateIso: w2End,
      prices: {
        diesel: w2.diesel,
        unleaded: w2.unleaded,
        premium: w2.premium,
      },
      deltas: {
        diesel: roundDelta(w2.diesel, w3.diesel),
        unleaded: roundDelta(w2.unleaded, w3.unleaded),
        premium: roundDelta(w2.premium, w3.premium),
      },
      badgeText: `${formatShortRange(w2Start, w2End)} (Historical)`,
    },
    {
      id: 'w-1',
      shortLabel: 'Last Week',
      rangeLabel: formatShortRange(w1Start, w1End),
      anchorDateIso: w1End,
      startDateIso: w1Start,
      endDateIso: w1End,
      prices: {
        diesel: w1.diesel,
        unleaded: w1.unleaded,
        premium: w1.premium,
      },
      deltas: {
        diesel: roundDelta(w1.diesel, w2.diesel),
        unleaded: roundDelta(w1.unleaded, w2.unleaded),
        premium: roundDelta(w1.premium, w2.premium),
      },
      badgeText: `${formatShortRange(w1Start, w1End)} (Prior Week)`,
    },
    {
      id: 'current',
      shortLabel: 'Latest',
      rangeLabel: formatShortRange(currentStart, currentEnd),
      anchorDateIso: currentEnd,
      startDateIso: currentStart,
      endDateIso: currentEnd,
      prices: currentPrices,
      deltas: currentDeltas,
      badgeText: sourceLabel || `${formatShortRange(currentStart, currentEnd)} (Latest)`,
    },
    {
      id: 'next',
      shortLabel: 'Next Tue Est.',
      rangeLabel: formatShortRange(nextStart, nextEnd),
      anchorDateIso: nextStart,
      startDateIso: nextStart,
      endDateIso: nextEnd,
      prices: {
        diesel: Number(Math.max(1, currentPrices.diesel + currentDeltas.diesel).toFixed(2)),
        unleaded: Number(Math.max(1, currentPrices.unleaded + currentDeltas.unleaded).toFixed(2)),
        premium: Number(Math.max(1, currentPrices.premium + currentDeltas.premium).toFixed(2)),
      },
      deltas: currentDeltas,
      badgeText: `Next Tuesday Est. (${formatShortRange(nextStart, nextEnd)})`,
    },
  ];
  return hasWeeklyHistory ? periods : periods.filter((p) => p.id === 'current' || p.id === 'next');
}

export function resolveDatePeriodByIso(
  periods: FuelDatePeriodOption[],
  dateIso: string
): FuelDatePeriodOption {
  const current = periods.find((p) => p.id === 'current') ?? periods[periods.length - 1];
  if (!dateIso || !/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) {
    return current;
  }

  for (const period of periods) {
    if (dateIso >= period.startDateIso && dateIso <= period.endDateIso) {
      return period;
    }
  }

  if (dateIso < periods[0].startDateIso) {
    return periods[0];
  }
  return periods[periods.length - 1];
}
