export type FuelKind = 'diesel' | 'unleaded' | 'premium';

export type TransportMode = 'car' | 'motorcycle' | 'commuter';

export type PriceDirection = 'up' | 'down' | 'hold';

export type IslandGroup = 'Luzon' | 'Visayas' | 'Mindanao';

export type PhilippineRegionId =
  | 'NCR'
  | 'CAR'
  | 'Region I'
  | 'Region II'
  | 'Region III'
  | 'Region IV-A'
  | 'Region IV-B'
  | 'Region V'
  | 'Region VI'
  | 'Region VII'
  | 'Region VIII'
  | 'Region IX'
  | 'Region X'
  | 'Region XI'
  | 'Region XII'
  | 'Region XIII';

export interface FuelPriceSnapshot {
  diesel: number;
  unleaded: number;
  premium: number;
  dieselRange: [number, number];
  unleadedRange: [number, number];
  premiumRange: [number, number];
  /** False when DOE printed only a station range, so the price is the middle of that range. */
  commonReported: { diesel: boolean; unleaded: boolean; premium: boolean };
  /** DOE report week, e.g. "DOE Dec 22–28, 2026". */
  lastUpdated: string;
  /** Last day of the report week (YYYY-MM-DD). */
  weekEndIso: string;
  /** The DOE PDF these prices were read from. */
  sourceUrl: string;
}

/** GlobalPetrolPrices national figures, shown as a cross-check of the DOE prices. */
export interface NationalBenchmark {
  dateLabel: string;
  gasoline: number | null;
  diesel: number | null;
}

/** The exact weekly change published by DOE, in pesos per liter. */
export interface PriceAnnouncement {
  gasoline: number;
  diesel: number;
  kerosene: number | null;
  /** The Tuesday the change takes effect (YYYY-MM-DD). */
  startIso: string;
  title: string;
  url: string;
}

export interface ForecastDriver {
  title: string;
  impact: PriceDirection;
  detail: string;
}

export type NewsTopicId = 'adjustments' | 'diesel' | 'gasoline' | 'doe-luzon';

export interface NewsHeadline {
  title: string;
  source: string;
  url: string;
  publishedAt: string;
  signal: PriceDirection;
  topicId?: NewsTopicId;
}

export interface NewsTopicGroup {
  id: NewsTopicId;
  label: string;
  description: string;
  items: NewsHeadline[];
}

export interface DeltaSource {
  fuels: Array<'diesel' | 'unleaded' | 'premium'>;
  amount: number;
  upTo: boolean;
  title: string;
  source: string;
  url: string;
  publishedAt: string;
}

export interface FuelForecast {
  direction: PriceDirection;
  confidence: 'high' | 'moderate' | 'low';
  confidencePercent: number;
  estimatedDeltaPhp: {
    diesel: number;
    unleaded: number;
    premium: number;
  };
  effectiveWindow: string;
  summary: string;
  drivers: ForecastDriver[];
  newsHeadlines: NewsHeadline[];
  /** False when no news article states a peso amount for that fuel. */
  deltaKnown?: { diesel: boolean; unleaded: boolean; premium: boolean };
  /** The news articles the peso amounts were taken from. */
  deltaSources?: DeltaSource[];
}

export interface CityInfo {
  id: string;
  city: string;
  province: string;
  island: IslandGroup;
  region: PhilippineRegionId;
  regionName: string;
  aliases: string[];
}

export interface CityFuelEntry extends CityInfo {
  prices: FuelPriceSnapshot;
  forecast: FuelForecast;
}

export type WorkspacePage = 'forecast' | 'calculator';

export type ViewMode = 'lite' | 'detailed';

export type ProviderPreference = 'rss' | 'gemini' | 'groq' | 'auto';

export interface LiveFuelResult {
  query: string;
  resolvedLocation: string;
  regionLabel: string;
  fetchedAt: string;
  providerUsed: 'groq' | 'gemini' | 'rss-live';
  priceSourceLabel: string;
  aiNotice?: string;
  prices: {
    diesel: number;
    unleaded: number;
    premium: number;
    dieselRange?: string;
    unleadedRange?: string;
    premiumRange?: string;
  };
  nationalBenchmark?: {
    dateLabel: string;
    gasoline: number | null;
    diesel: number | null;
  };
  forecast: {
    direction: PriceDirection;
    confidence: 'high' | 'moderate' | 'low';
    confidencePercent: number;
    estimatedDeltaPhp: {
      diesel: number;
      unleaded: number;
      premium: number;
    };
    deltaKnown?: { diesel: boolean; unleaded: boolean; premium: boolean };
    deltaSources?: DeltaSource[];
    effectiveWindow: string;
    summary: string;
    drivers: ForecastDriver[];
  };
  headlines: NewsHeadline[];
  topicFeeds: NewsTopicGroup[];
  sources: Array<{
    title: string;
    uri: string;
  }>;
}

export interface VehicleImpactInput {
  mode: TransportMode;
  fuelKind: FuelKind;
  currentPrice: number;
  deltaPhp: number;
  tankLiters: number;
  weeklyKm: number;
  kmPerLiter: number;
  commuterTripsPerWeek: number;
  baseFarePhp: number;
}

export interface VehicleImpactResult {
  mode: TransportMode;
  fuelKind: FuelKind;
  fullTankCost: number;
  projectedFullTankCost: number;
  fullTankDelta: number;
  weeklyLiters: number;
  weeklySpend: number;
  projectedWeeklySpend: number;
  weeklyDelta: number;
  monthlySpend: number;
  recommendation: string;
  commuterNote: string;
}
