import test from 'node:test';
import assert from 'node:assert/strict';
import {
  discoverDoePdfUrls,
  extractDateScoreFromPdfName,
  extractPeriodFromPages,
  parseDoeCityPrices,
  parseGlobalPetrolPricesHtml,
} from './doePdfParser';

test('extractDateScoreFromPdfName sorts newer DOE PDF dates ahead of older ones', () => {
  const older = extractDateScoreFromPdfName('Region%20IV-A%20CALABARZON%2025-31%20Aug%202026.pdf');
  const mid = extractDateScoreFromPdfName('Region%20IV-A%20CALABARZON%20LF%2010-16%20Nov%202026.pdf');
  const newest = extractDateScoreFromPdfName(
    'Region%20IV-A%20CALABARZON%20for%2024-30%20November%202026%20LF.pdf'
  );

  assert.ok(newest.timestamp > mid.timestamp);
  assert.ok(mid.timestamp > older.timestamp);
  assert.match(newest.periodLabel, /Nov 24–30, 2026/i);
});

test('discoverDoePdfUrls ranks the newest matching DOE PDF link from HTML', () => {
  const html = `
    <a href="https://d24qbtp4vooyzi.cloudfront.net/api/media/file/Region%20IV-A%20CALABARZON%20LF%2010-16%20Nov%202026.pdf">Old</a>
    <a href="https://d24qbtp4vooyzi.cloudfront.net/api/media/file/Region%20IV-A%20CALABARZON%20for%2024-30%20November%202026%20LF.pdf">New</a>
    <a href="https://d24qbtp4vooyzi.cloudfront.net/api/media/file/Region%20IV-B%20MIMAROPA%20for%2024-30%20November%202026%20LF.pdf">Other</a>
  `;
  const best4A = discoverDoePdfUrls(html, /CALABARZON|IV-A/i)[0];
  assert.ok(best4A);
  assert.ok(best4A.url.includes('24-30%20November%202026'));
});

test('extractDateScoreFromPdfName handles MMDDYY Visayas filenames cleanly', () => {
  const oct = extractDateScoreFromPdfName('NEW%20VFO%20PRICE%20MONITORING%20102726_%20with%20LGU.pdf');
  const nov = extractDateScoreFromPdfName('NEW%20VFO%20PRICE%20MONITORING%20112426_%20with%20LGU.pdf');
  assert.ok(nov.timestamp > oct.timestamp);
  assert.match(nov.periodLabel, /Nov 24–30, 2026/i);
});

test('parseGlobalPetrolPricesHtml extracts live benchmark price and historical points', () => {
  const html = `
    <html><head><title>Philippines gasoline prices, 30-Nov-2026 | GlobalPetrolPrices.com</title></head>
    <body>Latest price 66.90 One month ago 84.20 Three months ago 74.70 One year ago 59.80</body></html>
  `;
  const parsed = parseGlobalPetrolPricesHtml(html);
  assert.equal(parsed.dateLabel, '30-Nov-2026');
  assert.equal(parsed.current, 66.9);
  assert.equal(parsed.oneMonthAgo, 84.2);
});

test('discoverDoePdfUrls ranks a future-dated (mistyped) DOE file below real ones', () => {
  const base = 'https://d24qbtp4vooyzi.cloudfront.net/api/media/file/';
  const html = `${base}MFO%20LFRO%2010-17%20December%202099.pdf ${base}MFO%20LFRO%20for%208-14%20December%202026.pdf`;
  const list = discoverDoePdfUrls(html);
  assert.match(list[0].url, /8-14/);
});

test('extractDateScoreFromPdfName reads every DOE file name style as a Tuesday-Monday week', () => {
  const week = (name: string) => extractDateScoreFromPdfName(name).periodLabel;
  assert.equal(week('Region%20IV-A%20CALABARZON%2012.28.26.pdf'), 'Dec 22–28, 2026');
  assert.equal(week('Region%20V%20Bicol%2012-14-2026.pdf'), 'Dec 8–14, 2026');
  assert.equal(week('51.%20LFRO-Price-Monitoring-December-22-28-2026-for-Usec-Sales.pdf'), 'Dec 22–28, 2026');
  assert.equal(week('NCR%20Price%20Monitoring%2012222026.pdf'), 'Dec 22–28, 2026');
  assert.equal(week('NCR%20for%2027%20October%20to%202%20November%202026.pdf'), 'Oct 27–Nov 2, 2026');
  assert.equal(week('NCR%20Dec%2029%20-%20January%204%202027.pdf'), 'Dec 29–Jan 4, 2027');
});

test('extractPeriodFromPages trusts the week printed inside the report', () => {
  const page = [{ col: 0, row: 0, txt: '(For the week: December 1-7, 2026)' }];
  assert.equal(extractPeriodFromPages([page])?.periodLabel, 'Dec 1–7, 2026');
  assert.equal(extractPeriodFromPages([[{ col: 0, row: 0, txt: 'For the week: Tuesday - Monday' }]]), null);
});

// Rows copied from DOE's CALABARZON report for Dec 22-28, 2026.
function block(city: string, top: number, rows: Record<string, [string[], string]>) {
  const names = ['RON 100', 'RON 97', 'RON 95', 'RON 91', 'DIESEL', 'DIESEL PLUS', 'KEROSENE'];
  return [
    { col: 85, row: top - 33, txt: city },
    ...names.flatMap((name, i) => {
      const row = top - i * 11.5;
      const [stations, common] = rows[name] ?? [[], 'None'];
      return [
        { col: 142, row, txt: name },
        ...stations.map((txt, n) => ({ col: 205 + n * 28, row, txt })),
        { col: 862, row, txt: common },
      ];
    }),
  ];
}

test('parseDoeCityPrices keeps cities apart and never invents a common price', () => {
  const page = [
    { col: 151, row: 543, txt: 'PRODUCT' },
    { col: 838, row: 543, txt: 'COMMON PRICE' },
    ...block('Batangas City', 524.5, {
      'RON 95': [['67.40', '75.80', '64.20'], 'None'],
      'RON 91': [['66.40', '73.70', '63.70'], 'None'],
      DIESEL: [['76.50', '78.25', '73.05'], 'None'],
    }),
    ...block('Lipa City', 440, {
      'RON 95': [['68.50', '64.7 - 66.9'], '68.50'],
      'RON 91': [['67.50', '66.10'], '67.50'],
      DIESEL: [['76.45', '71.50'], '76.45'],
      'DIESEL PLUS': [['81.45'], '81.45'],
    }),
  ];
  const parsed = parseDoeCityPrices(
    [page],
    [
      { id: 'batangas', cityRegex: /Batangas\s*City/i },
      { id: 'lipa', cityRegex: /Lipa/i },
      { id: 'missing', cityRegex: /Lucena/i },
    ],
    'Dec 22–28, 2026'
  );
  assert.equal(parsed.batangas.diesel.commonReported, false);
  assert.deepEqual([parsed.batangas.diesel.min, parsed.batangas.diesel.max], [73.05, 78.25]);
  assert.deepEqual(parsed.lipa.diesel, { common: 76.45, commonReported: true, min: 71.5, max: 76.45 });
  assert.equal(parsed.lipa.premium.min, 64.7);
  assert.equal(parsed.missing, undefined);
});
