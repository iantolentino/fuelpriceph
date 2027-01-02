import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isFuelRelevantTitle,
  parseGoogleNewsRss,
  outlookByFuel,
  readHeadlineClaims,
} from './newsParser';

test('isFuelRelevantTitle filters out non-fuel articles', () => {
  assert.equal(isFuelRelevantTitle('Taal Vista Hotel to become part of Radisson Group'), false);
  assert.equal(isFuelRelevantTitle('Airlines rethink fleet economics as fuel costs soar'), false);
  assert.equal(isFuelRelevantTitle('OIL PRICE WATCH: Diesel, gasoline rollback set on Dec. 1'), true);
  assert.equal(isFuelRelevantTitle('Changes in domestic fuel prices now set within ranges again – DOE'), true);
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
      <item>
        <title>Fuel price hike with a bad link - Nobody</title>
        <link>javascript:alert(1)</link>
        <pubDate>Tue, 01 Dec 2026 10:00:00 GMT</pubDate>
      </item>
    </channel></rss>
  `;

  const parsed = parseGoogleNewsRss(sampleRss, 5);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].title, 'Big-time fuel price hike set for Tuesday – DOE');
  assert.equal(parsed[0].source, 'Philstar.com');
  assert.equal(parsed[1].title, 'Pump price rollback looms for diesel');
  assert.equal(parsed[1].source, 'GMA News');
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
  const h = (title: string, source = 'Inquirer.net') => ({ title, source, url: title, publishedAt: 'Jan 2, 2027' });
  const now = new Date('2027-01-02T05:00:00Z');
  const mixed = outlookByFuel([h('Higher gas prices seen next week; rollback for diesel'), h('Rollback for diesel, P2 hike for gasoline expected Jan. 5')], now);
  assert.equal(mixed.gasoline?.direction, 'up');
  assert.equal(mixed.gasoline?.amount, 2);
  assert.equal(mixed.diesel?.direction, 'down');
  assert.equal(mixed.diesel?.amount, null);
  assert.equal(outlookByFuel([h('Diesel hike looms'), h('Diesel rollback looms')], now).diesel, null);
  assert.equal(outlookByFuel([h('Diesel hike looms')], new Date('2027-01-06T05:00:00Z')).diesel, null);
});
