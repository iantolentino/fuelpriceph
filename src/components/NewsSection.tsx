import React, { useState } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import type { NewsHeadline, NewsTopicGroup, NewsTopicId } from '../types/fuel';
import type { FuelOutlook } from '../utils/newsParser';
import { Change, SourceLink, shortDate } from './ui';

interface NewsSectionProps {
  outlook: { gasoline: FuelOutlook | null; diesel: FuelOutlook | null };
  isAi: boolean;
  headlines: NewsHeadline[];
  topicFeeds: NewsTopicGroup[];
  isLoading: boolean;
}

const TOPIC_LABELS: Record<NewsTopicId, string> = {
  adjustments: 'Price changes',
  diesel: 'Diesel',
  gasoline: 'Gasoline',
  'doe-luzon': 'DOE',
};

/** The next price change day in Manila (YYYY-MM-DD). On a Tuesday this is the following week. */
function nextTuesday(): string {
  const manila = new Date(Date.now() + 8 * 3_600_000);
  manila.setUTCDate(manila.getUTCDate() + (((2 - manila.getUTCDay() + 7) % 7) || 7));
  return manila.toISOString().slice(0, 10);
}

const OutlookRow: React.FC<{ label: string; outlook: FuelOutlook | null; isAi: boolean }> = ({
  label,
  outlook,
  isAi,
}) => (
  <div className="py-4 border-t border-line first:border-t-0">
    <h3 className="font-bold">{label}</h3>
    {!outlook ? (
      <p className="text-muted">No clear news yet</p>
    ) : (
      <>
        <p className="text-2xl font-extrabold">
          {outlook.amount ? (
            <Change amount={outlook.direction === 'up' ? outlook.amount : -outlook.amount} upTo={outlook.upTo} />
          ) : (
            <span
              className={`inline-flex items-center gap-1 ${outlook.direction === 'up' ? 'text-up' : 'text-down'}`}
            >
              {outlook.direction === 'up' ? (
                <ArrowUp className="w-5 h-5" strokeWidth={3} aria-hidden="true" />
              ) : (
                <ArrowDown className="w-5 h-5" strokeWidth={3} aria-hidden="true" />
              )}
              {outlook.direction === 'up' ? 'Likely up' : 'Likely down'}
            </span>
          )}
        </p>
        <p className="text-sm text-muted">
          {isAi || !outlook.from ? (
            'AI estimate'
          ) : (
            <SourceLink href={outlook.from.url}>
              {outlook.from.source}, {outlook.from.publishedAt}
            </SourceLink>
          )}
        </p>
      </>
    )}
  </div>
);

export const NewsSection: React.FC<NewsSectionProps> = ({ outlook, isAi, headlines, topicFeeds, isLoading }) => {
  const [topicId, setTopicId] = useState<NewsTopicId>('adjustments');
  const topic = topicFeeds.find((t) => t.id === topicId) ?? topicFeeds[0];
  const news = (topic?.items.length ? topic.items : headlines).slice(0, 5);

  return (
    <section id="news" className="max-w-6xl mx-auto px-4 sm:px-6 py-10 lg:py-14 grid lg:grid-cols-[minmax(0,5fr)_minmax(0,8fr)] gap-x-14 gap-y-10">
      <div>
        <h2 className="text-3xl font-extrabold leading-tight">Next Tuesday, {shortDate(nextTuesday())}</h2>
        <p className="text-muted mt-1 mb-2">What news reports expect. Not official yet.</p>
        <OutlookRow label="Gasoline" outlook={outlook.gasoline} isAi={isAi} />
        <OutlookRow label="Diesel" outlook={outlook.diesel} isAi={isAi} />
      </div>

      <div>
        <h2 className="text-3xl font-extrabold leading-tight mb-3">Latest news</h2>
        {topicFeeds.length > 0 && (
          <div role="group" aria-label="News topic" className="flex flex-wrap gap-2 mb-2">
            {topicFeeds.map((t) => (
              <button
                key={t.id}
                type="button"
                aria-pressed={topic?.id === t.id}
                onClick={() => setTopicId(t.id)}
                className={`min-h-11 px-4 font-semibold rounded-full border ${
                  topic?.id === t.id ? 'bg-ink text-paper border-ink' : 'border-field hover:bg-card'
                }`}
              >
                {TOPIC_LABELS[t.id]}
              </button>
            ))}
          </div>
        )}

        {isLoading && news.length === 0 ? (
          <div role="status">
            <span className="sr-only">Loading news</span>
            {[0, 1, 2, 3, 4].map((n) => (
              <div key={n} className="h-12 my-4 bg-card rounded animate-pulse" />
            ))}
          </div>
        ) : news.length === 0 ? (
          <p className="text-muted">No recent news.</p>
        ) : (
          <ul className="divide-y divide-line">
            {news.map((item) => (
              <li key={item.url}>
                <a href={item.url} target="_blank" rel="noopener noreferrer" className="group block py-3.5">
                  <span className="block text-lg font-semibold leading-snug group-hover:underline underline-offset-2">
                    {item.title}
                  </span>
                  <span className="block text-sm text-muted mt-0.5">
                    {item.source.replace(/^https?:\/\/|\/$/g, '')}, {item.publishedAt}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
};
