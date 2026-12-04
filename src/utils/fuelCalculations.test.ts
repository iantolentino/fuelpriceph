import test from 'node:test';
import assert from 'node:assert/strict';
import { LUZON_CITY_FUEL_DATA } from '../data/luzonFuelData';
import {
  calculateVehicleImpact,
  computeDirectionFromDeltas,
  formatPhp,
  getDefaultPresetForMode,
  searchLuzonCities,
} from './fuelCalculations';

test('formatPhp formats positive, negative, and unsigned PHP amounts cleanly', () => {
  assert.equal(formatPhp(55.45), '₱55.45');
  assert.equal(formatPhp(0.75, true), '+₱0.75');
  assert.equal(formatPhp(-0.4, true), '-₱0.40');
  assert.equal(formatPhp(0, true), '₱0.00');
});

test('computeDirectionFromDeltas classifies hike, rollback, and hold thresholds', () => {
  assert.equal(computeDirectionFromDeltas({ diesel: 0.8, unleaded: 0.5, premium: 0.6 }), 'up');
  assert.equal(computeDirectionFromDeltas({ diesel: -0.6, unleaded: -0.4, premium: -0.5 }), 'down');
  assert.equal(computeDirectionFromDeltas({ diesel: 0.1, unleaded: -0.05, premium: 0.05 }), 'hold');
});

test('searchLuzonCities filters by city, province, region, island group, and alias', () => {
  const baguioMatches = searchLuzonCities(LUZON_CITY_FUEL_DATA, 'baguio');
  assert.equal(baguioMatches.length, 1);
  assert.equal(baguioMatches[0].region, 'CAR');

  const caviteMatches = searchLuzonCities(LUZON_CITY_FUEL_DATA, 'cavite');
  assert.equal(caviteMatches.length, 1);
  assert.equal(caviteMatches[0].province, 'Cavite');

  const ncrOnly = searchLuzonCities(LUZON_CITY_FUEL_DATA, '', 'NCR');
  assert.ok(ncrOnly.length >= 4);
  assert.ok(ncrOnly.every((item) => item.region === 'NCR'));

  const visayasOnly = searchLuzonCities(LUZON_CITY_FUEL_DATA, '', 'ALL', 'Visayas');
  assert.ok(visayasOnly.length >= 8);
  assert.ok(visayasOnly.every((item) => item.island === 'Visayas'));

  const mindanaoOnly = searchLuzonCities(LUZON_CITY_FUEL_DATA, '', 'ALL', 'Mindanao');
  assert.ok(mindanaoOnly.length >= 9);
  assert.ok(mindanaoOnly.every((item) => item.island === 'Mindanao'));
});

test('calculateVehicleImpact computes full tank and weekly delta for car and motorcycle', () => {
  const carPreset = getDefaultPresetForMode('car');
  const carResult = calculateVehicleImpact({
    ...carPreset,
    mode: 'car',
    fuelKind: 'unleaded',
    currentPrice: 60.0,
    deltaPhp: 1.0,
  });

  assert.equal(carResult.fullTankCost, 2520);
  assert.equal(carResult.projectedFullTankCost, 2562);
  assert.equal(carResult.fullTankDelta, 42);
  assert.ok(carResult.recommendation.includes('Tuesday'));

  const mcPreset = getDefaultPresetForMode('motorcycle');
  const mcResult = calculateVehicleImpact({
    ...mcPreset,
    mode: 'motorcycle',
    fuelKind: 'unleaded',
    currentPrice: 60.0,
    deltaPhp: -0.8,
  });

  assert.equal(mcResult.fullTankCost, 330);
  assert.ok(mcResult.fullTankDelta < 0);
  assert.ok(mcResult.recommendation.includes('rollback'));
});

test('calculateVehicleImpact computes commuter budget sensitivity accurately', () => {
  const commuterPreset = getDefaultPresetForMode('commuter');
  const commuterResult = calculateVehicleImpact({
    ...commuterPreset,
    mode: 'commuter',
    fuelKind: 'diesel',
    currentPrice: 55.0,
    deltaPhp: 1.0,
  });

  assert.equal(commuterResult.weeklySpend, 420);
  assert.ok(commuterResult.weeklyDelta > 0);
  assert.ok(commuterResult.commuterNote.includes('jeepneys'));
});
