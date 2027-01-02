import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyHeadlineSignal,
  extractPesoAdjustmentsFromText,
  isFuelRelevantTitle,
  NEWS_TOPIC_DEFINITIONS,
  parseGoogleNewsRss,
  outlookByFuel,
  readHeadlineClaims,
  summarizeHeadlinesDirection,
} from './newsParser';

test('classifyHeadlineSignal detects hike, rollback, and neutral headlines', () => {
  assert.equal(classifyHeadlineSignal('Oil firms announce fuel price hike on Tuesday'), 'up');
  assert.equal(classifyHeadlineSignal('Diesel and gasoline rollback expected next week'), 'down');
  assert.equal(classifyHeadlineSignal('DOE monitors Luzon retail stations'), 'hold');
});

test('isFuelRelevantTitle filters out non-fuel articles', () => {
  assert.equal(isFuelRelevantTitle('Taal Vista Hotel to become part of Radisson Group'), false);
  assert.equal(isFuelRelevantTitle('OIL PRICE WATCH: Diesel, gasoline rollback set on Dec. 1'), true);
  assert.equal(isFuelRelevantTitle('Changes in domestic fuel prices now set within ranges again – DOE'), true);
});

test('extractPesoAdjustmentsFromText parses diesel and gasoline peso deltas', () => {
  const rollback = extractPesoAdjustmentsFromText(
    'DOE said gasoline prices will drop by P1.50 per liter, diesel by P3.80 per liter'
  );
  assert.equal(rollback.gasoline, -1.5);
  assert.equal(rollback.diesel, -3.8);

  const hike = extractPesoAdjustmentsFromText(
    'Fuel price hike set Tuesday: diesel up by ₱0.85/L, gasoline by ₱0.55/L'
  );
  assert.equal(hike.diesel, 0.85);
  assert.equal(hike.gasoline, 0.55);
});

test('parseGoogleNewsRss filters spam, deduplicates, decodes entities, and sorts newest first', () => {
  const sampleRss = `
    <rss><channel>
      <item>
        <title>Taal Vista Hotel expansion announced - ABS-CBN</title>
        <link>https://example.com/irrelevant</link>
        <pubDate>Tue, 01 Dec 2026 09:00:00 GMT</pubDate>
      </item>
      <item>
        <title>Pump price rollback looms for diesel - GMA News</title>
        <link>https://example.com/news2</link>
        <pubDate>Mon, 30 Nov 2026 05:00:00 GMT</pubDate>
      </item>
      <item>
        <title><![CDATA[Big-time fuel price hike set for Tuesday &#8211; DOE - Philstar.com]]></title>
        <link>https://example.com/news1</link>
        <pubDate>Tue, 01 Dec 2026 08:00:00 GMT</pubDate>
        <source url="https://philstar.com">Philstar.com</source>
      </item>
      <item>
        <title>Big-time fuel price hike set for Tuesday – DOE - Inquirer.net</title>
        <link>https://example.com/news1-dup</link>
        <pubDate>Tue, 01 Dec 2026 07:00:00 GMT</pubDate>
      </item>
    </channel></rss>
  `;

  const parsed = parseGoogleNewsRss(sampleRss, 5, 'adjustments');
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].title, 'Big-time fuel price hike set for Tuesday – DOE');
  assert.equal(parsed[0].source, 'Philstar.com');
  assert.equal(parsed[0].signal, 'up');
  assert.equal(parsed[0].topicId, 'adjustments');
  assert.equal(parsed[1].title, 'Pump price rollback looms for diesel');
  assert.equal(parsed[1].source, 'GMA News');
  assert.equal(parsed[1].signal, 'down');
});

test('NEWS_TOPIC_DEFINITIONS covers all four fuel topics', () => {
  assert.equal(NEWS_TOPIC_DEFINITIONS.length, 4);
  assert.deepEqual(
    NEWS_TOPIC_DEFINITIONS.map((t) => t.id),
    ['adjustments', 'diesel', 'gasoline', 'doe-luzon']
  );
});

test('summarizeHeadlinesDirection computes aggregate forecast direction and 1-100% confidence', () => {
  const summary = summarizeHeadlinesDirection([
    { title: 'Fuel price hike Tuesday', source: 'A', url: 'https://a', publishedAt: 'Dec 1', signal: 'up' },
    { title: 'Gasoline price increase expected', source: 'B', url: 'https://b', publishedAt: 'Dec 1', signal: 'up' },
    { title: 'DOE monitoring', source: 'C', url: 'https://c', publishedAt: 'Dec 1', signal: 'hold' },
  ]);

  assert.equal(summary.direction, 'up');
  // No peso amount in any headline: nothing is guessed.
  assert.equal(summary.deltaKnown.diesel, false);
  assert.equal(summary.estimatedDeltaPhp.diesel, 0);
  assert.ok(summary.confidencePercent >= 1 && summary.confidencePercent <= 100);

  const rollbackStrong = summarizeHeadlinesDirection([
    {
      title: 'Diesel rollback P1.50/L, gasoline rollback P0.80/L set Tuesday',
      source: 'A',
      url: 'https://a',
      publishedAt: 'Dec 1',
      signal: 'down',
    },
    { title: 'Oil firms set fuel rollback', source: 'B', url: 'https://b', publishedAt: 'Dec 1', signal: 'down' },
    { title: 'Fourth straight fuel price rollback looms', source: 'C', url: 'https://c', publishedAt: 'Dec 1', signal: 'down' },
  ]);
  const mixedHold = summarizeHeadlinesDirection([
    { title: 'Fuel hike looms', source: 'A', url: 'https://a', publishedAt: 'Dec 1', signal: 'up' },
    { title: 'Fuel rollback looms', source: 'B', url: 'https://b', publishedAt: 'Dec 1', signal: 'down' },
  ]);

  assert.equal(rollbackStrong.direction, 'down');
  assert.ok(rollbackStrong.confidencePercent >= 75);
  assert.ok(rollbackStrong.confidencePercent > mixedHold.confidencePercent);
  assert.match(rollbackStrong.drivers[1].detail, /-₱1\.50\/L/);
});

test('summarizeHeadlinesDirection ignores recaps of this Tuesday\'s change', () => {
  const wednesday = new Date('2026-12-30T05:00:00Z');
  const recap = { title: 'Fuel price hike today', source: 'A', url: 'https://a', publishedAt: 'Dec 29, 2026', signal: 'up' as const };
  const fresh = { title: 'Fuel rollback next week', source: 'B', url: 'https://b', publishedAt: 'Jan 1, 2027', signal: 'down' as const };
  assert.equal(summarizeHeadlinesDirection([recap], wednesday).direction, 'hold');
  assert.equal(summarizeHeadlinesDirection([recap, fresh], new Date('2027-01-02T05:00:00Z')).direction, 'down');
});

test('readHeadlineClaims keeps gasoline and diesel apart (real headlines)', () => {
  const read = (title: string) => {
    const { gasoline: g, diesel: d } = readHeadlineClaims(title);
    return [g && [g.direction, g.amount, g.upTo], d && [d.direction, d.amount, d.upTo]];
  };
  assert.deepEqual(read('Rollback for diesel, P2 hike for gasoline expected Jan. 5'), [['up', 2, false], ['down', null, false]]);
  assert.deepEqual(read('Gasoline prices to rise, diesel to drop by up to ₱2 per liter in the first week of 2027'), [['up', null, false], ['down', 2, true]]);
  assert.deepEqual(read('Gasoline may rise by ₱2 a liter on January 5 as diesel falls'), [['up', 2, false], ['down', null, false]]);
  assert.deepEqual(read('OIL PRICE WATCH: Gasoline, diesel hike looms in last week of December'), [['up', null, false], ['up', null, false]]);
  assert.deepEqual(read('Fuel prices slightly rise on December 29 after two rollbacks'), [['up', null, false], ['up', null, false]]);
  assert.deepEqual(read('Mixed fuel price adjustments expected in Philippines'), [undefined, undefined]);
  assert.deepEqual(read('DOE: ‘Worst is over’ as crude falls below $80 per barrel'), [undefined, undefined]);
});

test('outlookByFuel takes amounts from an article and stays empty when reports are split', () => {
  const h = (title: string, source = 'Inquirer.net') => ({ title, source, url: title, publishedAt: 'Jan 2, 2027', signal: 'hold' as const });
  const now = new Date('2027-01-02T05:00:00Z');
  const mixed = outlookByFuel([h('Higher gas prices seen next week; rollback for diesel'), h('Rollback for diesel, P2 hike for gasoline expected Jan. 5')], now);
  assert.equal(mixed.gasoline?.direction, 'up');
  assert.equal(mixed.gasoline?.amount, 2);
  assert.equal(mixed.diesel?.direction, 'down');
  assert.equal(mixed.diesel?.amount, null);
  assert.equal(outlookByFuel([h('Diesel hike looms'), h('Diesel rollback looms')], now).diesel, null);
  assert.equal(outlookByFuel([h('Diesel hike looms')], new Date('2027-01-06T05:00:00Z')).diesel, null);
});
