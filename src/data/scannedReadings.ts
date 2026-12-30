/**
 * Prices read by eye from DOE report pages that are scanned images, which the app cannot parse.
 * Used only until DOE publishes a newer readable price for the city. Copy numbers exactly.
 */
export interface ScannedReading {
  weekEndIso: string;
  sourceUrl: string;
  /** [lowest, highest, common price or null when DOE prints none] */
  diesel: [number, number, number | null];
  unleaded: [number, number, number | null];
  premium: [number, number, number | null];
}

export const SCANNED_READINGS: Record<string, ScannedReading> = {
  // Page 17, Region III, Pampanga. Rephil is the only brand listed.
  'r3-mabalacat': {
    weekEndIso: '2026-12-21',
    sourceUrl:
      'https://d24qbtp4vooyzi.cloudfront.net/api/media/file/Northern%20Luzon%20LF%20Price%20Monitoring%2015-21%20Dec%202026.pdf',
    diesel: [73.6, 73.6, 73.6],
    unleaded: [62.4, 62.4, 62.4],
    premium: [63.0, 63.0, 63.0],
  },
};
