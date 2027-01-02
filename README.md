# FuelPricePH

Weekly pump prices and next-week price outlook for cities across the Philippines.

Live site: https://fuelpriceph.vercel.app

![FuelPricePH on desktop](docs/screenshots/desktop.png)

<img src="docs/screenshots/mobile.png" alt="FuelPricePH on a phone" width="300" />

## Features

- **City pump prices** for Diesel, Unleaded 91 and Premium 95, read from the Department of Energy (DOE) weekly price monitoring PDFs. Where DOE prints no common price, the app shows the station range instead.
- **This week's change**, the exact amount from DOE's own press release, with a link.
- **Next Tuesday**, gasoline and diesel separately, from news published since Thursday. No amount is shown unless an article states one.
- **Latest fuel news** grouped by price changes, diesel, gasoline and DOE announcements.
- **Fuel budget calculator** for motorcycles, cars and commuters: weekly and monthly spend and full-tank cost.
- **Easy to read**: large text, light and dark, built for phones, checked against WCAG 2.2 AA contrast and target size.

## Data sources

| Data | Source |
| --- | --- |
| City pump prices | DOE weekly price monitoring reports (doe.gov.ph) |
| Weekly change | DOE press releases (doe.gov.ph) | 
| National cross-check | GlobalPetrolPrices |
| Next-week outlook and news | Google News RSS (Inquirer, Philstar, GMA, ABS-CBN, PNA and others) |
| Optional AI summary | Gemini or Groq, only when an API key is set |

No mock prices are used. If DOE's newest report leaves a city out, the app uses the most recent earlier DOE report that includes it and labels the week. A few DOE pages are scanned images, so those prices are copied by hand into `src/data/scannedReadings.ts` with a link to the report. Data is cached for 10 minutes.

Each build also saves a dated copy of the prices. Visitors see it, with a note, when the live prices are slow or DOE's site is down. It is not used once it is 8 days old.

## Tech stack

- React 19, TypeScript, Vite, Tailwind CSS v4
- Express API (`server.ts`), deployed on Vercel as a serverless function (`api/index.ts`)

## Run locally

Requires Node.js 20 or later.

```bash
npm install
npm run dev
```

The app runs at http://localhost:3000.

Optional: copy `.env.example` to `.env.local` and set `GEMINI_API_KEY` or `GROQ_API_KEY` to enable the AI forecast option. The app works without them.

## Tests

```bash
npx tsx --test src/utils/*.test.ts
npx tsc --noEmit
```

## Deploy

Pushing to `main` deploys to Vercel. The build (`npm run build`) saves the current prices, then builds the site. Build settings are in `vercel.json`.

## Project structure

```
api/index.ts                  Vercel serverless entry
server.ts                     Express app and API routes
src/server/liveLuzonService.ts  DOE and news fetching, caching
src/server/pdfText.ts         Reads text from the PDFs
src/utils/doePdfParser.ts     DOE PDF discovery and parsing
src/utils/doeAnnouncement.ts  DOE weekly price change
src/utils/newsParser.ts       Headline classification and outlook
src/utils/fuelCalculations.ts Budget calculator
src/components/               UI components
scripts/snapshot.ts           Saves prices with each build
```

## Disclaimer

Prices are DOE monitoring figures and may differ from your local station. The outlook is based on news reports and is not an official announcement.
