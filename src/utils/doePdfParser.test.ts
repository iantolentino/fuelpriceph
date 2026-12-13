import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'zlib';
import {
  discoverDoePdfUrls,
  extractDateScoreFromPdfName,
  extractPdfTextTokens,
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

test('extractPdfTextTokens and parseDoeCityPrices parse both normal and UTF-16BE rotated streams', () => {
  const streamText = `
    BT 1 0 0 1 46 443 Tm [(Caloocan City)] TJ ET
    BT 1 0 0 1 87 432 Tm [(DIESEL)] TJ ET
    BT 1 0 0 1 579 432 Tm (79.40) Tj ET
    BT 1 0 0 1 615 432 Tm (87.20) Tj ET
    BT 1 0 0 1 651 432 Tm (85.60) Tj ET
    BT 1 0 0 1 47 379 Tm [(Quezon City)] TJ ET
    BT 1 0 0 1 87 386 Tm [(RON 95)] TJ ET
    BT 1 0 0 1 134 387 Tm (65.10) Tj ET
    BT 1 0 0 1 579 386 Tm (63.69) Tj ET
    BT 1 0 0 1 615 386 Tm (81.90) Tj ET
    BT 1 0 0 1 651 386 Tm (78.30) Tj ET
    BT 1 0 0 1 87 377 Tm [(RON 91)] TJ ET
    BT 1 0 0 1 134 378 Tm (64.10) Tj ET
    BT 1 0 0 1 615 377 Tm (72.80) Tj ET
    BT 1 0 0 1 651 377 Tm (65.90) Tj ET
    BT 1 0 0 1 87 368 Tm [(DIESEL)] TJ ET
    BT 1 0 0 1 134 368 Tm (78.20) Tj ET
    BT 1 0 0 1 615 368 Tm (86.40) Tj ET
    BT 1 0 0 1 651 368 Tm (85.40) Tj ET
  `;
  const deflated = zlib.deflateSync(Buffer.from(streamText, 'latin1'));
  const fakePdf = Buffer.concat([
    Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nstream\n', 'latin1'),
    deflated,
    Buffer.from('\nendstream\nendobj\n%%EOF', 'latin1'),
  ]);

  const pages = extractPdfTextTokens(fakePdf);
  assert.equal(pages.length, 1);

  const parsed = parseDoeCityPrices(
    pages,
    [{ id: 'ncr-quezon-city', cityRegex: /Quezon\s+City/i }],
    'Nov 24–30, 2026'
  );

  assert.equal(parsed['ncr-quezon-city'].diesel.common, 85.4);
  assert.equal(parsed['ncr-quezon-city'].diesel.min, 78.2);
  assert.equal(parsed['ncr-quezon-city'].diesel.max, 86.4);
  assert.equal(parsed['ncr-quezon-city'].unleaded.common, 65.9);
  assert.equal(parsed['ncr-quezon-city'].premium.common, 78.3);
});

test('extractDateScoreFromPdfName handles MMDDYY Visayas filenames cleanly', () => {
  const oct = extractDateScoreFromPdfName('NEW%20VFO%20PRICE%20MONITORING%20102726_%20with%20LGU.pdf');
  const nov = extractDateScoreFromPdfName('NEW%20VFO%20PRICE%20MONITORING%20112426_%20with%20LGU.pdf');
  assert.ok(nov.timestamp > oct.timestamp);
  assert.match(nov.periodLabel, /Nov 24, 2026/i);
});

test('parseDoeCityPrices recovers rotated North Luzon dropped DIESEL label and ignores tilted RON91 common outliers', () => {
  const tokens = [
    { col: 176, row: 468.3, txt: 'PRODUCT', rotated: true },
    { col: 816, row: 465.8, txt: 'OVERALL', rotated: true },
    { col: 123, row: 435.5, txt: 'ANGELES', rotated: true },
    { col: 170, row: 441.7, txt: 'RON 95', rotated: true },
    { col: 213, row: 441.7, txt: '66.40', rotated: true },
    { col: 857, row: 436.6, txt: '66.40', rotated: true },
    { col: 170, row: 435.1, txt: 'RON 91', rotated: true },
    { col: 213, row: 435.1, txt: '65.40', rotated: true },
    { col: 857, row: 429.5, txt: '65.40', rotated: true },
    // OCR dropped "DIESEL" word, leaving 83.10 between RON 91 and DIESEL PLUS
    { col: 213, row: 430.1, txt: '83.10', rotated: true },
    { col: 598, row: 424.3, txt: '81.99', rotated: true },
    { col: 857, row: 423.4, txt: '83.10', rotated: true },
    { col: 170, row: 420.9, txt: 'DIESEL', rotated: true },
    { col: 189, row: 420.7, txt: 'PLUS', rotated: true },
    { col: 213, row: 420.1, txt: '85.10', rotated: true },
  ];

  const parsed = parseDoeCityPrices(
    [tokens],
    [{ id: 'r3-angeles', cityRegex: /ANGELES/i }],
    'Nov 24–30, 2026'
  );
  assert.equal(parsed['r3-angeles'].diesel.common, 83.1);
  assert.equal(parsed['r3-angeles'].unleaded.common, 65.4);
  assert.equal(parsed['r3-angeles'].premium.common, 66.4);
});

test('extractPdfTextTokens combines /Type /Page streams and decodes +29 CID hex glyphs for Mindanao', () => {
  const encodeCid = (str: string) =>
    `<${[...str]
      .map((ch) => (ch.charCodeAt(0) - 29).toString(16).padStart(4, '0'))
      .join('')}>`;

  const s1 = zlib.deflateSync(
    Buffer.from(
      `BT 1 0 0 -1 140 205 Tm [${encodeCid('RON 95')}] TJ ET\n` +
        `BT 1 0 0 -1 200 205 Tm [${encodeCid('66.10')}] TJ ET\n` +
        `BT 1 0 0 -1 750 205 Tm [${encodeCid('66.10')}] TJ ET\n` +
        `BT 1 0 0 -1 140 215 Tm [${encodeCid('RON 91')}] TJ ET\n` +
        `BT 1 0 0 -1 200 215 Tm [${encodeCid('65.10')}] TJ ET\n` +
        `BT 1 0 0 -1 750 215 Tm [${encodeCid('65.10')}] TJ ET\n` +
        `BT 1 0 0 -1 140 225 Tm [${encodeCid('DIESEL')}] TJ ET\n` +
        `BT 1 0 0 -1 200 225 Tm [${encodeCid('82.60 - 85.30')}] TJ ET\n` +
        `BT 1 0 0 -1 750 225 Tm [${encodeCid('82.90')}] TJ ET`,
      'latin1'
    )
  );
  const s2 = zlib.deflateSync(
    Buffer.from(`BT 1 0 0 -1 86 209 Tm [${encodeCid('Cagayan de Oro')}] TJ ET`, 'latin1')
  );

  const pdf = Buffer.concat([
    Buffer.from('%PDF-1.4\n1 0 obj\n<</Type /Page /Contents [2 0 R 3 0 R]>>\nendobj\n', 'latin1'),
    Buffer.from('2 0 obj\n<<>>\nstream\n', 'latin1'),
    s1,
    Buffer.from('\nendstream\nendobj\n3 0 obj\n<<>>\nstream\n', 'latin1'),
    s2,
    Buffer.from('\nendstream\nendobj\n%%EOF', 'latin1'),
  ]);

  const pages = extractPdfTextTokens(pdf);
  assert.equal(pages.length, 1);

  const parsed = parseDoeCityPrices(
    pages,
    [{ id: 'r10-cdo', cityRegex: /Cagayan\s*de\s*Oro/i }],
    'Nov 24–30, 2026'
  );
  assert.equal(parsed['r10-cdo'].diesel.common, 82.9);
  assert.equal(parsed['r10-cdo'].unleaded.common, 65.1);
  assert.equal(parsed['r10-cdo'].premium.common, 66.1);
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

test('parseDoeCityPrices reads one-decimal station ranges and skips a heading match', () => {
  const t = (col: number, row: number, txt: string) => ({ col, row, txt, rotated: false });
  // Visayas-style wide page: a province heading "Bacolod City" far from the rows, then the real row block.
  const page = [
    t(254, 1990, 'Bacolod City'),
    t(377, 1923, 'Bacolod City'),
    t(478, 1937, 'RON 95'), t(617, 1937, '68.6 - 82.4'), t(1424, 1937, '65.40'), t(1664, 1937, '68.20'),
    t(478, 1923, 'RON 91'), t(617, 1923, '67.6 - 68.5'), t(1424, 1923, '64.80'), t(1664, 1923, '68.50'),
    t(478, 1909, 'DIESEL'), t(617, 1909, '67.5 - 83.5'), t(797, 1909, '84.6 - 85.5'), t(1424, 1909, '67.50'), t(1664, 1909, '85.50'),
  ];
  const parsed = parseDoeCityPrices([page], [{ id: 'bac', cityRegex: /^Bacolod\s*City/i }], 'X');
  assert.equal(parsed.bac.diesel.common, 85.5);
  assert.equal(parsed.bac.unleaded.common, 68.5);
});

test('discoverDoePdfUrls ranks a future-dated (mistyped) DOE file below real ones', () => {
  const base = 'https://d24qbtp4vooyzi.cloudfront.net/api/media/file/';
  const html = `${base}MFO%20LFRO%2010-17%20December%202099.pdf ${base}MFO%20LFRO%20for%208-14%20December%202026.pdf`;
  const list = discoverDoePdfUrls(html);
  assert.match(list[0].url, /8-14/);
});
