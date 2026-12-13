export type DatePeriodId = 'current' | 'next';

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

// Only the latest DOE week and the news-based estimate for next week: no real weekly history exists.
export function buildFuelDatePeriods(params: {
  todayIso: string;
  currentPrices: { diesel: number; unleaded: number; premium: number };
  currentDeltas: { diesel: number; unleaded: number; premium: number };
  sourceLabel: string;
}): FuelDatePeriodOption[] {
  const { todayIso, currentPrices: p, currentDeltas: d, sourceLabel } = params;
  const currentStart = addUtcDays(todayIso, -6);
  const nextStart = addUtcDays(todayIso, 1);
  const nextEnd = addUtcDays(todayIso, 7);
  const est = (price: number, delta: number) => Number(Math.max(1, price + delta).toFixed(2));

  return [
    {
      id: 'current',
      shortLabel: 'Latest',
      rangeLabel: formatShortRange(currentStart, todayIso),
      anchorDateIso: todayIso,
      startDateIso: currentStart,
      endDateIso: todayIso,
      prices: p,
      deltas: d,
      badgeText: sourceLabel || `${formatShortRange(currentStart, todayIso)} (Latest)`,
    },
    {
      id: 'next',
      shortLabel: 'Next Tue Est.',
      rangeLabel: formatShortRange(nextStart, nextEnd),
      anchorDateIso: nextStart,
      startDateIso: nextStart,
      endDateIso: nextEnd,
      prices: {
        diesel: est(p.diesel, d.diesel),
        unleaded: est(p.unleaded, d.unleaded),
        premium: est(p.premium, d.premium),
      },
      deltas: d,
      badgeText: `Next Tuesday Est. (${formatShortRange(nextStart, nextEnd)})`,
    },
  ];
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
