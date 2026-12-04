import assert from 'node:assert/strict';
import test from 'node:test';
import { buildFuelDatePeriods, resolveDatePeriodByIso } from './datePeriods.ts';

test('buildFuelDatePeriods creates 5 ordered periods anchored to todayIso', () => {
  const periods = buildFuelDatePeriods({
    todayIso: '2026-12-03',
    currentPrices: { diesel: 83.1, unleaded: 65.4, premium: 66.4 },
    currentDeltas: { diesel: -2.6, unleaded: -2.4, premium: -2.4 },
    weeklyTrend: [
      { weekLabel: 'Wk -3', diesel: 84.45, unleaded: 66.3, premium: 67.35 },
      { weekLabel: 'Wk -2', diesel: 83.95, unleaded: 65.95, premium: 67.0 },
      { weekLabel: 'Wk -1', diesel: 83.5, unleaded: 65.65, premium: 66.7 },
      { weekLabel: 'Now', diesel: 83.1, unleaded: 65.4, premium: 66.4 },
    ],
    sourceLabel: 'DOE Nov 24–30, 2026',
  });

  assert.equal(periods.length, 5);
  assert.deepEqual(
    periods.map((p) => p.id),
    ['w-3', 'w-2', 'w-1', 'current', 'next']
  );

  const current = periods.find((p) => p.id === 'current')!;
  assert.equal(current.prices.diesel, 83.1);
  assert.equal(current.badgeText, 'DOE Nov 24–30, 2026');

  const next = periods.find((p) => p.id === 'next')!;
  assert.equal(next.prices.diesel, 80.5);
  assert.equal(next.prices.unleaded, 63.0);
  assert.equal(next.prices.premium, 64.0);
});

test('resolveDatePeriodByIso maps past, current, and future dates cleanly', () => {
  const periods = buildFuelDatePeriods({
    todayIso: '2026-12-03',
    currentPrices: { diesel: 83.1, unleaded: 65.4, premium: 66.4 },
    currentDeltas: { diesel: -2.6, unleaded: -2.4, premium: -2.4 },
    weeklyTrend: [
      { weekLabel: 'Wk -3', diesel: 84.45, unleaded: 66.3, premium: 67.35 },
      { weekLabel: 'Wk -2', diesel: 83.95, unleaded: 65.95, premium: 67.0 },
      { weekLabel: 'Wk -1', diesel: 83.5, unleaded: 65.65, premium: 66.7 },
      { weekLabel: 'Now', diesel: 83.1, unleaded: 65.4, premium: 66.4 },
    ],
    sourceLabel: 'DOE Nov 24–30, 2026',
  });

  assert.equal(resolveDatePeriodByIso(periods, '2026-12-03').id, 'current');
  assert.equal(resolveDatePeriodByIso(periods, '2026-11-24').id, 'w-1');
  assert.equal(resolveDatePeriodByIso(periods, '2026-11-15').id, 'w-2');
  assert.equal(resolveDatePeriodByIso(periods, '2026-11-01').id, 'w-3');
  assert.equal(resolveDatePeriodByIso(periods, '2026-12-08').id, 'next');
});
