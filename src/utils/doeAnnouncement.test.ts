import assert from 'node:assert/strict';
import test from 'node:test';
import { changeSinceReport, discoverFuelReleaseLinks, parseDoeAnnouncement } from './doeAnnouncement.ts';

const read = (text: string) => {
  const a = parseDoeAnnouncement(`<p>${text}</p>`, 'https://doe.gov.ph/x', 'x');
  return a && [a.startIso, a.gasoline, a.diesel, a.kerosene];
};

test('parseDoeAnnouncement reads the wordings DOE uses', () => {
  assert.deepEqual(
    read(
      'Media Release 28 December 2026 Motorists will see mixed adjustments in pump prices, with gasoline prices increasing by ₱1.20 per liter, diesel by ₱0.30 per liter, and kerosene decreasing by ₱0.50 per liter, effective December 29, 2026 to January 4, 2027. The estimated relief is ₱5.60 per liter of kerosene.'
    ),
    ['2026-12-29', 1.2, 0.3, -0.5]
  );
  assert.deepEqual(
    read(
      'MEDIA RELEASE 21 December 2026 Oil companies implement price rollbacks of ₱3.25 per liter for diesel, ₱2.70 per liter for kerosene, and ₱0.40 per liter for gasoline beginning 22 December. Next sentence.'
    ),
    ['2026-12-22', -0.4, -3.25, -2.7]
  );
});

test('parseDoeAnnouncement returns null instead of guessing', () => {
  assert.equal(read('Media Release 28 December 2026 Kerosene tax relief is ₱5.60 per liter.'), null);
  assert.equal(
    read('Media Release 28 December 2026 Gasoline may rise by ₱1.20 per liter and diesel by ₱0.30 per liter soon.'),
    null
  );
});

test('discoverFuelReleaseLinks keeps only price releases', () => {
  const card = (slug: string, title: string) =>
    `<h3 class="card-title"><a href="https://doe.gov.ph/${slug}">${title}</a></h3>`;
  const links = discoverFuelReleaseLinks(
    card('a', 'DOE Announces Fuel Price Rollback for 15-21 December') + card('b', 'Coal Bid Offers P15.5 Billion')
  );
  assert.deepEqual(links.map((l) => l.url), ['https://doe.gov.ph/a']);
});

test('changeSinceReport adds every week after the report, or nothing if one is missing', () => {
  const week = (startIso: string, gasoline: number, diesel: number) => ({
    startIso, gasoline, diesel, kerosene: null, title: '', url: startIso,
  });
  const all = [week('2026-12-29', 1.2, 0.3), week('2026-12-22', -0.4, -3.25), week('2026-12-15', -0.4, -4)];
  const sum = (end: string, list = all) => {
    const c = changeSinceReport(list, end);
    return c && [c.gasoline, c.diesel, c.fromIso];
  };
  assert.deepEqual(sum('2026-12-21'), [0.8, -2.95, '2026-12-22']);
  assert.deepEqual(sum('2026-12-28'), [1.2, 0.3, '2026-12-29']);
  assert.equal(sum('2027-01-04'), null);
  assert.equal(sum('2026-12-21', [all[0]]), null);
});
