export type FuelKind = 'diesel' | 'unleaded' | 'premium';

export type TransportMode = 'car' | 'motorcycle' | 'commuter';

export type IslandGroup = 'Luzon' | 'Visayas' | 'Mindanao';

export interface CityInfo {
  id: string;
  city: string;
  province: string;
  island: IslandGroup;
}

export interface FuelPriceSnapshot {
  diesel: number;
  unleaded: number;
  premium: number;
  dieselRange: [number, number];
  unleadedRange: [number, number];
  premiumRange: [number, number];
  /** False when DOE printed only a station range, so the price is the middle of that range. */
  commonReported: Record<FuelKind, boolean>;
  /** DOE report week, e.g. "DOE Dec 22–28, 2026". */
  lastUpdated: string;
  /** Last day of the report week (YYYY-MM-DD). */
  weekEndIso: string;
  /** The DOE PDF these prices were read from. */
  sourceUrl: string;
}

export interface CityFuelEntry extends CityInfo {
  prices: FuelPriceSnapshot;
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

/** What GET /api/luzon/index returns. */
export interface PriceIndex {
  cities: CityFuelEntry[];
  /** Newest first. */
  announcements: PriceAnnouncement[];
  nationalBenchmark: NationalBenchmark | null;
  syncedAt: string;
}

export type NewsTopicId = 'adjustments' | 'diesel' | 'gasoline' | 'doe';

export interface NewsHeadline {
  title: string;
  source: string;
  url: string;
  publishedAt: string;
}

/** What GET /api/news returns, one per topic. */
export interface NewsTopic {
  id: NewsTopicId;
  items: NewsHeadline[];
}
