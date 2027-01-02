# FuelPricePH: project notes

Read this first instead of re-reading the code. Update "Status" and "Price check log" after each change.

## What it is
Philippine pump prices per city. React 19 + Vite + Tailwind front end, Express API, on Vercel (https://fuelpriceph.vercel.app).

## Rules
- Prices come only from DOE reports. Never from news, an AI, or a calculation.
- DOE prints "None" / "#N/A" / blank when there is no common price. Show the station range then, never one number. (The calculator uses the middle of the range and says so.)
- The weekly change comes from DOE's press release. It is shown next to the price, not added to it.
- Keep text short. Every number needs a source link.

- The owner is from Mabalacat / Angeles, Pampanga: check these two first. Angeles is the default city; cities in the same province are listed under the cards.

## How data flows
1. `src/server/liveLuzonService.ts` downloads 5 DOE listing pages, picks the newest PDF per region (up to 3, newest first), caches 10 minutes, keeps the last good data if DOE is down.
2. `src/server/pdfText.ts` gets text + positions with `unpdf`.
3. `src/utils/doePdfParser.ts` reads the week (the one printed in the PDF wins over the file name) and each city's block of rows.
4. `src/utils/doeAnnouncement.ts` reads the weekly change from DOE press releases; returns null if anything is unclear.
5. `src/utils/newsParser.ts` handles Google News. `outlookByFuel` reads gasoline and diesel separately from articles since Thursday; this is what the screen shows.
6. `scripts/snapshot.ts` runs in `npm run build` and saves the prices to `public/prices.json` (not in git). The page shows that copy, with a note, only if the live prices take over 0.8 s and the copy is under 8 days old; live prices then replace it.
7. `server.ts`: `GET /api/luzon/index` (prices) and `GET /api/news`. Both take no input and are cached by the CDN, so nobody can use the site to flood DOE or Google. Keep it that way.

Screen (one page, top to bottom): `Header`, `PriceBoard` (city picker, prices, same-province cities, sources), `NewsSection` (next Tuesday + news), `CommuterCalculator`, `Footer` (not a government site). Shared bits in `ui.tsx`. City list: `src/data/luzonFuelData.ts`; a city also needs a matcher in `liveLuzonService.ts`.

## Design (Jan 2, 2027)
Yellow road sign + black gas station price board. Font Archivo. Colors are tokens in `src/index.css`; the yellow and the board stay the same in dark mode.
Keep these, each from a standard:
- Prices first, one page, advanced options hidden until asked: https://www.nngroup.com/articles/progressive-disclosure/ and heuristic 8 in https://www.nngroup.com/articles/ten-usability-heuristics/
- Looks like a real price board, plain fuel names: heuristic 2 (match the real world)
- Light by default, dark follows the phone: https://www.nngroup.com/articles/dark-mode/
- Text contrast at least 4.5:1: https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html (lowest now 6.17)
- Never color alone: arrow + "Up"/"Down": https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html
- Buttons and inputs 44px, text links at least 24px: https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html
- Smallest text 14px. No sideways scroll down to 320px.
- Share image 1200x627 (`public/og.png`, prices on it are dated): https://www.linkedin.com/help/linkedin/answer/46687
No fare forecast in Commute: the old one used a made-up factor.

## DOE quirks
- DOE weeks run Tuesday to Monday. New reports appear around the end of the week they cover.
- File names use many date styles (`12.28.26`, `12222026`, `December-22-28-2026`) and can be wrong: "10-17 December 2026" is really Dec 1-7.
- The Visayas PDF does not print its week, so the file name is used.
- Some printed values look odd but are DOE's own (Iligan RON 91 ₱77.00, above RON 95).

- Some North Luzon pages are scanned images with no text (all Pampanga pages Dec 1-21, 2026). Prices read by eye go in `src/data/scannedReadings.ts`, exactly as printed; a newer readable report replaces them automatically.
- DOE surveys few stations in Pampanga: Dec 22-28 lists only Seaoil in Angeles and nothing in Mabalacat. Mabalacat uses Dec 15-21 (Rephil only: diesel 73.60, 91 62.40, 95 63.00).

## Commands
`npm run dev` (port 3000) · `npm test` · `npx tsc --noEmit` · `npm run build`

## Status (Jan 2, 2027)
Everything is pushed to main; Vercel deploys from there.
- Cleaned for public sharing: removed the AI option (it asked visitors for API keys, guessed amounts, and repeated the news outlook), the Refresh button (the page updates itself every 10 minutes) and about 1,900 lines of unused code. Safety headers are in `vercel.json`; a new outside script, font or API must be allowed in its Content-Security-Policy.
- Slow first load fixed: 17 s to 2-3 s. It was downloading 9 MB and 6 MB scans looking for Mabalacat, which is already in `scannedReadings.ts`. Reports from a hand-read week or older are now skipped for that city.
- Redesign: Simple/Detailed switch removed (one page now), outlook split per fuel (mixed weeks used to say "no clear news").

### Dec 30, 2026
- Fixed: "None" was replaced by the highest station price; newest South Luzon and Mindanao reports were skipped; home-made PDF reader replaced with `unpdf`; AI could overwrite prices; made-up "1 month ago" line and "% sure" removed; "₱0.00 no change expected" shown when nothing was known.
- Added: Davao City, Mabalacat City, same-province list, DOE weekly change (summed when a report is over a week old), source links, retry and CDN cache.
- Removed: week picker in Simple view (its "next week" price was an estimate).

## Price check log
### Dec 30, 2026
38 cities (all but Mabalacat): DOE week Dec 22-28, 2026. Prices compared with a second PDF engine (PyMuPDF).
Change from Dec 29: gasoline +1.20, diesel +0.30, kerosene -0.50 (announced, not a forecast).

Pages opened that state the Dec 29 change:
1. DOE https://doe.gov.ph/oil-price-adjustments-for-dec-29-jan-4-households-continue-to-benefit-from-lpg-and-kerosene-tax-relief
2. GMA News https://www.gmanetwork.com/news/money/companies/1013899/gasoline-and-diesel-prices-up-kerosene-down-tuesday-dec-29-2026/story/
3. Manila Bulletin https://mb.com.ph/2026/12/28/doe-fuel-price-adjustments-gasoline-up-12-diesel-up-030
4. Philstar (Dec 28) https://www.philstar.com/business/2026/12/28/2579631/motorists-face-higher-fuel-prices-last-days-2026
5. Philstar (Dec 29) https://www.philstar.com/headlines/2026/12/29/2579751/gasoline-diesel-prices-rise-today
6. SunStar Davao https://www.sunstar.com.ph/davao/gasoline-diesel-prices-increase-while-kerosene-continues-to-drop
7. Power Philippines https://powerphilippines.com/gasoline-diesel-prices-rise-for-dec-29-jan-4-kerosene-down/
8. Logistics News PH https://logisticsnews.ph/2026/12/28/doe-announces-fuel-price-adjustments-for-december-29-to-january-4-as-global-supply-concerns-persist/
9. Imperyo Manila https://imperyomanila.com/2026/12/28/business/doe-sets-dec-29-fuel-limits-gasoline-hikes-up-to-p1-20-l-kerosene-cuts-at-least-p0-50-l-1a15725648e69de3
10. InfoHandle https://infohandle.net/2026/12/28/philippines-doe-fuel-hike-dec-29-2026/ (AI-assisted, weakest source)
11. FuelPrice.ph https://www.fuelprice.ph/fuel-price-next-week

GMA and Imperyo describe the hikes as DOE maximums, so a station may raise less.

Price levels (Metro Manila / national, Dec 22-28):
- Expressway.ph https://www.expressway.ph/fuel-prices : RON 95 67.50, RON 91 67.50, diesel 76.40
- GlobalPetrolPrices https://www.globalpetrolprices.com/Philippines/gasoline_prices/ : gasoline 67.50, diesel 76.40 (Dec 28)
- App, Metro Manila cities: RON 95 67.50-68.50, RON 91 66.50-67.50, diesel 74.00-76.40
Both sites also take their figures from DOE, so they confirm the reading, not DOE itself.

Not used: Zigwheels (diesel 56.74, far off), MetroFuelTracker (crowd-sourced), forecasts. Rappler, BusinessWorld, Inquirer and AutoIndustriya blocked the reader.
