import React, { useState } from 'react';
import { ArrowDownRight, ArrowUpRight, ExternalLink } from 'lucide-react';
import type { FuelForecast, LiveFuelResult, NewsHeadline, NewsTopicGroup, NewsTopicId } from '../types/fuel';
import { formatPhp } from '../utils/fuelCalculations';

interface ForecastPanelProps {
  forecast: FuelForecast | LiveFuelResult['forecast'];
  isAi: boolean;
  headlines: NewsHeadline[];
  topicFeeds: NewsTopicGroup[];
  isLoading: boolean;
}

export const ForecastPanel: React.FC<ForecastPanelProps> = ({
  forecast,
  isAi,
  headlines,
  topicFeeds,
  isLoading,
}) => {
  const [selectedTopicId, setSelectedTopicId] = useState<NewsTopicId>('adjustments');
  const { direction, deltaKnown, deltaSources = [], estimatedDeltaPhp } = forecast;
  const activeTopic = topicFeeds.find((t) => t.id === selectedTopicId) ?? topicFeeds[0] ?? null;
  const news = (activeTopic?.items.length ? activeTopic.items : headlines).slice(0, 5);
  const amounts = [
    deltaKnown?.diesel ? `Diesel ${formatPhp(estimatedDeltaPhp.diesel, true)}` : '',
    deltaKnown?.unleaded ? `Gasoline ${formatPhp(estimatedDeltaPhp.unleaded, true)}` : '',
  ].filter(Boolean);

  return (
    <section
      aria-labelledby="news-heading"
      className="bg-slate-900 border border-slate-800 rounded-xl p-3.5 sm:p-4 flex flex-col gap-3 lg:h-full lg:overflow-hidden"
    >
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 pb-3 border-b border-slate-800 text-sm shrink-0">
        <span className="font-semibold text-white">Next Tuesday</span>
        {direction === 'hold' ? (
          <span className="text-slate-400">No clear news yet</span>
        ) : (
          <>
            <span className={`font-semibold ${direction === 'up' ? 'text-red-300' : 'text-emerald-300'}`}>
              {direction === 'up' ? 'Likely up' : 'Likely down'}
            </span>
            {amounts.length > 0 && (
              <span className="font-mono tabular-nums text-slate-200">
                {deltaSources.some((d) => d.upTo) && 'up to '}
                {amounts.join(' · ')}
              </span>
            )}
            {isAi ? (
              <span className="text-xs text-slate-400">AI estimate</span>
            ) : (
              deltaSources.map((d) => (
                <a
                  key={d.url}
                  href={d.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-sky-300 hover:underline"
                >
                  {d.source}, {d.publishedAt}
                </a>
              ))
            )}
          </>
        )}
      </div>

      <h2 id="news-heading" className="sr-only">
        Fuel news
      </h2>

        {topicFeeds.length > 0 && (
          <div
            role="tablist"
            aria-label="Filter Philippine fuel news by topic"
            className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 bg-slate-950 border border-slate-800 rounded-lg shrink-0"
          >
            {topicFeeds.map((topic) => {
              const isSelected = (activeTopic?.id ?? 'adjustments') === topic.id;
              const count = Math.min(topic.items.length, 5);
              const shortLabel =
                topic.id === 'adjustments'
                  ? 'Price changes'
                  : topic.id === 'diesel'
                    ? 'Diesel'
                    : topic.id === 'gasoline'
                      ? 'Gasoline'
                      : 'DOE news';
              return (
                <button
                  key={topic.id}
                  type="button"
                  role="tab"
                  aria-label={`${topic.label} (${count})`}
                  aria-selected={isSelected}
                  onClick={() => setSelectedTopicId(topic.id)}
                  className={`min-h-[38px] lg:min-h-0 px-2 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap text-center cursor-pointer ${
                    isSelected
                      ? 'bg-amber-400 text-slate-950'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                  }`}
                >
                  {shortLabel}
                </button>
              );
            })}
          </div>
        )}

      <div className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto pr-1">
        {isLoading && news.length === 0 ? (
          <div className="space-y-3">
            {[0, 1, 2, 3].map((n) => (
              <div key={n} className="h-8 bg-slate-800 rounded animate-pulse" />
            ))}
          </div>
        ) : news.length === 0 ? (
          <p className="text-sm text-slate-400">No recent news.</p>
        ) : (
          <ul className="divide-y divide-slate-800">
            {news.map((item) => (
              <li key={item.url}>
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-start gap-2 py-2.5"
                >
                  <span className="w-4 shrink-0 mt-0.5">
                    {item.signal === 'up' && <ArrowUpRight className="w-4 h-4 text-red-300" aria-label="Price up" />}
                    {item.signal === 'down' && (
                      <ArrowDownRight className="w-4 h-4 text-emerald-300" aria-label="Price down" />
                    )}
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm text-slate-100 leading-snug line-clamp-2 group-hover:text-sky-300">
                      {item.title}
                    </span>
                    <span className="block text-xs text-slate-400 mt-0.5">
                      {item.source} · {item.publishedAt}
                    </span>
                  </span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0 mt-1 text-slate-500" aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
};
