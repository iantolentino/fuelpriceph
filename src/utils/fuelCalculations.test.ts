import test from 'node:test';
import assert from 'node:assert/strict';
import { BUDGET_PRESETS, calculateBudget, formatPhp } from './fuelCalculations';

test('formatPhp shows two decimals and thousands commas', () => {
  assert.equal(formatPhp(55.45), '₱55.45');
  assert.equal(formatPhp(1195.657), '₱1,195.66');
});

test('calculateBudget: drivers pay for the liters they use', () => {
  const car = calculateBudget('car', { ...BUDGET_PRESETS.car, weeklyKm: 115, kmPerLiter: 11.5 }, 60);
  assert.equal(car.fullTank, 2520);
  assert.equal(car.weekly, 600);
  assert.equal(Number(car.monthly.toFixed(2)), 2598);
});

test('calculateBudget: commuters pay fares, whatever the pump price', () => {
  const commute = calculateBudget('commuter', BUDGET_PRESETS.commuter, 60);
  assert.equal(commute.weekly, 420);
  assert.equal(calculateBudget('commuter', BUDGET_PRESETS.commuter, 90).weekly, 420);
});
