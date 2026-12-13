import assert from 'node:assert/strict';
import test from 'node:test';
import { buildFuelDatePeriods, resolveDatePeriodByIso } from './datePeriods.ts';

const periods = buildFuelDatePeriods({
  todayIso: '2026-12-03',
  currentPrices: { diesel: 83.1, unleaded: 65.4, premium: 66.4 },
  currentDeltas: { diesel: -2.6, unleaded: -2.4, premium: -2.4 },
  sourceLabel: 'DOE Nov 24–30, 2026',
});

test('buildFuelDatePeriods returns the latest DOE week and next week estimate', () => {
  assert.deepEqual(periods.map((p) => p.id), ['current', 'next']);
  assert.equal(periods[0].badgeText, 'DOE Nov 24–30, 2026');
  assert.deepEqual(periods[1].prices, { diesel: 80.5, unleaded: 63, premium: 64 });
});

test('resolveDatePeriodByIso maps past, current, and future dates', () => {
  assert.equal(resolveDatePeriodByIso(periods, '2026-12-03').id, 'current');
  assert.equal(resolveDatePeriodByIso(periods, '2026-11-01').id, 'current');
  assert.equal(resolveDatePeriodByIso(periods, '2026-12-08').id, 'next');
});
