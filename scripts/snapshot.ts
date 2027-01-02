// Saves the current DOE prices with the build, so the first visitor after a deploy sees prices at once.
// The page still loads the live prices and replaces these. A failure never blocks the build.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { PH_CITY_FUEL_DATA } from '../src/data/luzonFuelData.js';
import { getLiveDoeLuzonSnapshot } from '../src/server/liveLuzonService.js';

const FILE = 'public/prices.json';
rmSync(FILE, { force: true });

const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timed out')), 45_000));
try {
  const snapshot = await Promise.race([getLiveDoeLuzonSnapshot(), timeout]);
  if (snapshot.cities.length < PH_CITY_FUEL_DATA.length) throw new Error(`only ${snapshot.cities.length} cities`);
  mkdirSync('public', { recursive: true });
  writeFileSync(FILE, JSON.stringify(snapshot));
  console.log(`Saved prices for ${snapshot.cities.length} cities.`);
} catch (err) {
  console.warn(`No saved prices in this build: ${err instanceof Error ? err.message : err}`);
}
process.exit(0);
