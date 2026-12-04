import React, { useState } from 'react';
import { ArrowDownRight, ArrowUpRight, ExternalLink, Minus } from 'lucide-react';
import type {
  DeltaSource,
  ForecastDriver,
  NewsHeadline,
  NewsTopicGroup,
  NewsTopicId,
  PriceDirection,
} from '../types/fuel';
import { formatPhp } from '../utils/fuelCalculations';

interface ForecastPanelProps {
  locationLabel: string;
  direction: PriceDirection;
  confidence: 'high' | 'moderate' | 'low';
  confidencePercent: number;
  effectiveWindow: string;
  summary: string;
  estimatedDeltaPhp: {
    diesel: number;
    unleaded: number;
    premium: number;
  };
  deltaKnown?: { diesel: boolean; unleaded: boolean; premium: boolean };
  deltaSources?: DeltaSource[];
  drivers: ForecastDriver[];
  headlines: NewsHeadline[];
  topicFeeds: NewsTopicGroup[];
  liveSources: Array<{ title: string; uri: string }>;
  sourceMode: 'live-web' | 'reference';
  isLoading: boolean;
}

function directionMeta(direction: PriceDirection) {
  if (direction === 'up') {
    return {
      label: 'Prices likely going up',
      confidenceLabel: 'Hike confidence',
      colorClass: 'text-red-300',
      barClass: 'bg-red-400',
      trackClass: 'bg-red-950/90',
      surfaceClass: 'bg-red-950/45 border-red-500/40',
      Icon: ArrowUpRight,
    };
  }
  if (direction === 'down') {
    return {
      label: 'Prices likely going down',
      confidenceLabel: 'Rollback confidence',
      colorClass: 'text-emerald-300',
      barClass: 'bg-emerald-400',
      trackClass: 'bg-emerald-950/90',
      surfaceClass: 'bg-emerald-950/45 border-emerald-500/40',
      Icon: ArrowDownRight,
    };
  }
  return {
    label: 'Prices likely staying the same',
    confidenceLabel: 'Hold confidence',
    colorClass: 'text-amber-300',
    barClass: 'bg-amber-400',
    trackClass: 'bg-amber-950/90',
    surfaceClass: 'bg-amber-950/45 border-amber-500/40',
    Icon: Minus,
  };
}

export const ForecastPanel: React.FC<ForecastPanelProps> = ({
  locationLabel,
  direction,
  confidence,
  confidencePercent,
  effectiveWindow,
  summary,
  estimatedDeltaPhp,
  deltaKnown,
  deltaSources = [],
  drivers,
  headlines,
  topicFeeds,
  liveSources,
  sourceMode,
  isLoading,
}) => {
  const [selectedTopicId, setSelectedTopicId] = useState<NewsTopicId>('adjustments');
  const meta = directionMeta(direction);
  const DirectionIcon = meta.Icon;
  const clampedConfidence = Math.max(1, Math.min(100, Math.round(confidencePercent || 68)));

  const activeTopic =
    topicFeeds.find((t) => t.id === selectedTopicId) ?? topicFeeds[0] ?? null;

  const displayedNews = (
    activeTopic && activeTopic.items.length > 0 ? activeTopic.items : headlines
  ).slice(0, 5);

  return (
    <section
      aria-labelledby="forecast-heading"
      className="bg-slate-900 border border-slate-800 rounded-xl p-3.5 sm:p-4 flex flex-col gap-3 lg:h-full lg:overflow-hidden"
    >
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3 pb-2.5 border-b border-slate-800 shrink-0">
        <div className="space-y-1 max-w-xl">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400">
            <span>{locationLabel}</span>
            <span aria-hidden="true" className="hidden sm:inline">·</span>
            <span>Changes take effect {effectiveWindow}</span>
          </div>
          <h2
            id="forecast-heading"
            className="font-display text-lg font-bold text-white leading-tight"
          >
            Next week's price outlook
          </h2>
          {isLoading ? (
            <div className="space-y-1 pt-0.5">
              <div className="h-3.5 w-full bg-slate-800 rounded animate-pulse" />
            </div>
          ) : (
            <p className="text-xs sm:text-[13px] text-slate-300 leading-snug line-clamp-2">{summary}</p>
          )}
        </div>

        <div className={`shrink-0 border rounded-xl px-3.5 py-2.5 sm:py-2 min-w-[235px] ${meta.surfaceClass}`}>
          <div className="flex items-center justify-between gap-2">
            <div className={`flex items-center gap-1.5 font-display text-sm font-bold ${meta.colorClass}`}>
              <DirectionIcon className="w-4 h-4" aria-hidden="true" />
              <span>{meta.label}</span>
            </div>
            <span
              aria-label={`${meta.confidenceLabel} ${clampedConfidence}%`}
              className={`font-mono tabular-nums text-xs font-bold ${meta.colorClass}`}
            >
              {clampedConfidence}% sure
            </span>
          </div>
          <div
            role="progressbar"
            aria-label={meta.confidenceLabel}
            aria-valuemin={1}
            aria-valuemax={100}
            aria-valuenow={clampedConfidence}
            className={`mt-1.5 h-1.5 w-full rounded-full overflow-hidden ${meta.trackClass}`}
          >
            <div
              className={`h-full rounded-full transition-all duration-300 ${meta.barClass}`}
              style={{ width: `${clampedConfidence}%` }}
            />
          </div>
          <div className="mt-1.5 text-[11px] text-slate-400">Expected change per liter</div>
          <div className="mt-0.5 grid grid-cols-3 gap-2 text-xs">
            <div>
              <div className="text-[11px] text-slate-400">Diesel</div>
              <div className="font-mono tabular-nums font-bold text-white">
                {deltaKnown && !deltaKnown.diesel ? <span className="font-sans font-normal text-slate-400">Not reported</span> : `${deltaSources.some((d) => d.upTo && d.fuels.includes('diesel')) ? 'up to ' : ''}${formatPhp(estimatedDeltaPhp.diesel, true)}`}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Unleaded</div>
              <div className="font-mono tabular-nums font-bold text-white">
                {deltaKnown && !deltaKnown.unleaded ? <span className="font-sans font-normal text-slate-400">Not reported</span> : `${deltaSources.some((d) => d.upTo && d.fuels.includes('unleaded')) ? 'up to ' : ''}${formatPhp(estimatedDeltaPhp.unleaded, true)}`}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Premium</div>
              <div className="font-mono tabular-nums font-bold text-white">
                {deltaKnown && !deltaKnown.premium ? <span className="font-sans font-normal text-slate-400">Not reported</span> : `${deltaSources.some((d) => d.upTo && d.fuels.includes('premium')) ? 'up to ' : ''}${formatPhp(estimatedDeltaPhp.premium, true)}`}
              </div>
            </div>
          </div>
          {deltaSources.length > 0 && (
            <div className="mt-2 pt-1.5 border-t border-white/10 text-[11px] text-slate-400 space-y-0.5">
              {deltaSources.map((d) => (
                <div key={d.url}>
                  From{' '}
                  <a
                    href={d.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sky-300 hover:underline"
                  >
                    “{d.title}”
                  </a>{' '}
                  · {d.source}, {d.publishedAt}
                  {d.fuels.length === 3 && ' (same amount for all fuels)'}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 lg:flex-1 lg:min-h-0 lg:overflow-hidden">
        <div className="md:col-span-5 flex flex-col gap-2 lg:min-h-0 lg:overflow-y-auto pr-1">
          <div className="flex items-baseline justify-between gap-2 shrink-0">
            <h3 className="font-display text-sm font-semibold text-white">
              Why we think so
            </h3>
          </div>
          <div className="divide-y divide-slate-800">
            {drivers.slice(0, 5).map((driver, index) => {
              const dMeta = directionMeta(driver.impact);
              const DriverIcon = dMeta.Icon;
              const impactText =
                driver.impact === 'up'
                  ? 'Pushes up'
                  : driver.impact === 'down'
                    ? 'Pushes down'
                    : 'No effect';

              return (
                <div key={`${driver.title}-${index}`} className="py-2 lg:py-1.5 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-100 truncate">
                      {driver.title}
                    </span>
                    <span
                      className={`inline-flex items-center gap-0.5 text-[11px] font-semibold shrink-0 ${dMeta.colorClass}`}
                    >
                      <DriverIcon className="w-3 h-3" aria-hidden="true" />
                      {impactText}
                    </span>
                  </div>
                  <p className="text-[11.5px] text-slate-400 mt-0.5 leading-snug line-clamp-2">
                    {driver.detail}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        <div className="md:col-span-7 flex flex-col gap-2 pt-3 md:pt-0 border-t md:border-t-0 md:border-l border-slate-800 md:pl-4 lg:min-h-0 lg:overflow-hidden">
          <div className="flex flex-wrap items-baseline justify-between gap-2 shrink-0">
            <h3 className="font-display text-sm font-semibold text-white">
              Latest fuel news
            </h3>
            <span className="text-[11px] text-slate-400">
              {sourceMode === 'live-web' ? '' : 'Loading news…'}
            </span>
          </div>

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
            {isLoading && displayedNews.length === 0 ? (
              <div className="space-y-2">
                {[0, 1, 2, 3, 4].map((idx) => (
                  <div key={idx} className="p-2 border border-slate-800 rounded-lg space-y-1">
                    <div className="h-3.5 w-11/12 bg-slate-800 rounded animate-pulse" />
                    <div className="h-3 w-1/2 bg-slate-800 rounded animate-pulse" />
                  </div>
                ))}
              </div>
            ) : (
              <ul className="divide-y divide-slate-800">
                {displayedNews.slice(0, 5).map((item, idx) => {
                  const sMeta = directionMeta(item.signal);
                  return (
                    <li key={`${item.title}-${idx}`} className="py-2 lg:py-1.5 first:pt-0 last:pb-0 text-xs">
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group block"
                      >
                        <div className="flex items-start justify-between gap-2 text-slate-100 group-hover:text-sky-300">
                          <span className="font-medium leading-snug group-hover:underline underline-offset-2 line-clamp-2">
                            {item.title}
                          </span>
                          <ExternalLink
                            className="w-3.5 h-3.5 shrink-0 mt-0.5 text-slate-500 group-hover:text-sky-300"
                            aria-hidden="true"
                          />
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400 mt-0.5">
                          <span className="font-medium text-slate-300">{item.source}</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.publishedAt}</span>
                          <span aria-hidden="true">·</span>
                          <span className={`font-medium ${sMeta.colorClass}`}>
                            {item.signal === 'up'
                              ? 'Hints at price increase'
                              : item.signal === 'down'
                                ? 'Hints at price drop'
                                : 'No clear direction'}
                          </span>
                        </div>
                      </a>
                    </li>
                  );
                })}

                {displayedNews.length === 0 &&
                  liveSources.slice(0, 5).map((src, idx) => (
                    <li key={`${src.uri}-${idx}`} className="py-2 lg:py-1.5 first:pt-0 last:pb-0 text-xs">
                      <a
                        href={src.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group flex items-start justify-between gap-2 text-slate-200 hover:text-sky-300"
                      >
                        <span className="group-hover:underline underline-offset-2 line-clamp-2">
                          {src.title}
                        </span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0 mt-0.5 text-slate-500" aria-hidden="true" />
                      </a>
                    </li>
                  ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
