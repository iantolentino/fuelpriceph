import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  fetchForecastSignalHeadlines,
  fetchTopicFuelNews,
  getLiveDoeLuzonSnapshot,
} from './src/server/liveLuzonService.js';
import type { CityFuelEntry } from './src/types/fuel.js';
import { computeDirectionFromDeltas, searchLuzonCities } from './src/utils/fuelCalculations.js';
import { summarizeHeadlinesDirection } from './src/utils/newsParser.js';
import type {
  LiveFuelResult,
  NewsHeadline,
  PriceDirection,
  ProviderPreference,
} from './src/types/fuel.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function extractJsonBlock(rawText: string): Record<string, unknown> | null {
  const trimmed = rawText.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fencedMatch ? fencedMatch[1].trim() : trimmed;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    return null;
  }
  try {
    return JSON.parse(candidate.slice(firstBrace, lastBrace + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function normalizeDirection(
  val: unknown,
  deltas: { diesel: number; unleaded: number; premium: number }
): PriceDirection {
  if (val === 'up' || val === 'down' || val === 'hold') {
    return val;
  }
  return computeDirectionFromDeltas(deltas);
}

function toFiniteNumber(val: unknown, fallback: number): number {
  const num = typeof val === 'number' ? val : Number(val);
  return Number.isFinite(num) ? Number(num.toFixed(2)) : fallback;
}

function clampConfidencePercent(val: unknown, fallbackTier: 'high' | 'moderate' | 'low'): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (Number.isFinite(num) && num >= 1 && num <= 100) {
    return Math.round(num);
  }
  return fallbackTier === 'high' ? 85 : fallbackTier === 'moderate' ? 68 : 42;
}

function formatAiErrorNotice(error: unknown, providerName: string): string {
  const rawMessage = error instanceof Error ? error.message : String(error);
  if (rawMessage.includes('RESOURCE_EXHAUSTED') || rawMessage.includes('"code":429') || rawMessage.includes('429')) {
    return `${providerName} quota reached. Showing live DOE pump prices and PH fuel news feed.`;
  }
  if (
    rawMessage.includes('PERMISSION_DENIED') ||
    rawMessage.includes('API_KEY_INVALID') ||
    rawMessage.includes('401') ||
    rawMessage.includes('403')
  ) {
    return `${providerName} is temporarily unavailable; showing live DOE & PH news feed meanwhile.`;
  }
  return `${providerName} synthesis temporarily unavailable. Showing live DOE & PH news feed.`;
}

async function synthesizeWithGroq(
  apiKey: string,
  query: string,
  headlines: NewsHeadline[],
  baselineCity: CityFuelEntry
): Promise<Record<string, unknown>> {
  const headlineList = headlines
    .slice(0, 8)
    .map((h, i) => `${i + 1}. [${h.publishedAt}] ${h.title} (${h.source})`)
    .join('\n');

  const prompt = `You are a Philippine fuel market analyst. Analyze these live Philippine fuel news headlines for "${query}" across Luzon, Visayas, and Mindanao:
${headlineList || 'Use latest DOE Philippine pump monitoring conditions.'}

Official DOE / Live pump baseline for ${baselineCity.city} (${baselineCity.island} · ${baselineCity.regionName}, ${baselineCity.prices.lastUpdated}):
Diesel: ₱${baselineCity.prices.diesel}/L (range ₱${baselineCity.prices.dieselRange[0]}–₱${baselineCity.prices.dieselRange[1]}), Unleaded RON 91: ₱${baselineCity.prices.unleaded}/L (range ₱${baselineCity.prices.unleadedRange[0]}–₱${baselineCity.prices.unleadedRange[1]}), Premium RON 95: ₱${baselineCity.prices.premium}/L (range ₱${baselineCity.prices.premiumRange[0]}–₱${baselineCity.prices.premiumRange[1]}).

Keep prices aligned with the official DOE baseline above unless the news explicitly confirms an effective pump adjustment already applied. Return ONLY valid JSON with up to 5 market drivers:
{
  "resolvedLocation": "${baselineCity.city}",
  "regionLabel": "${baselineCity.province} · ${baselineCity.regionName}",
  "prices": {
    "diesel": ${baselineCity.prices.diesel},
    "unleaded": ${baselineCity.prices.unleaded},
    "premium": ${baselineCity.prices.premium},
    "dieselRange": "₱${baselineCity.prices.dieselRange[0].toFixed(2)}–₱${baselineCity.prices.dieselRange[1].toFixed(2)}",
    "unleadedRange": "₱${baselineCity.prices.unleadedRange[0].toFixed(2)}–₱${baselineCity.prices.unleadedRange[1].toFixed(2)}",
    "premiumRange": "₱${baselineCity.prices.premiumRange[0].toFixed(2)}–₱${baselineCity.prices.premiumRange[1].toFixed(2)}"
  },
  "forecast": {
    "direction": "down",
    "confidence": "moderate",
    "confidencePercent": 78,
    "estimatedDeltaPhp": { "diesel": -0.65, "unleaded": -0.45, "premium": -0.50 },
    "effectiveWindow": "Next Tuesday, 6:00 AM",
    "summary": "2-sentence forecast grounded in the headlines above.",
    "drivers": [
      { "title": "Short driver", "impact": "down", "detail": "1-sentence driver summary." }
    ]
  }
}`;

  const resp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'llama-3.3-70b-versatile',
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: 'Respond strictly with valid JSON.' },
        { role: 'user', content: prompt },
      ],
    }),
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Groq HTTP ${resp.status}: ${errText}`);
  }

  const json = (await resp.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = json.choices?.[0]?.message?.content ?? '';
  const parsed = extractJsonBlock(content);
  if (!parsed) {
    throw new Error('Groq returned unparseable JSON');
  }
  return parsed;
}

async function synthesizeWithGemini(
  apiKey: string,
  query: string,
  baselineCity: CityFuelEntry
): Promise<{ parsed: Record<string, unknown>; sources: Array<{ title: string; uri: string }> }> {
  const prompt = `You are a Philippine fuel market analyst. Search the latest Philippine Department of Energy (DOE) pump price monitoring reports and Philippine oil industry news for "${query}" across Luzon, Visayas, or Mindanao. Official DOE baseline for ${baselineCity.city} (${baselineCity.island}, ${baselineCity.prices.lastUpdated}): Diesel ₱${baselineCity.prices.diesel}/L, Unleaded ₱${baselineCity.prices.unleaded}/L, Premium ₱${baselineCity.prices.premium}/L.

Return ONLY a valid JSON object with 5 market drivers:
{
  "resolvedLocation": "City / Municipality name",
  "regionLabel": "Philippine region",
  "prices": {
    "diesel": ${baselineCity.prices.diesel},
    "unleaded": ${baselineCity.prices.unleaded},
    "premium": ${baselineCity.prices.premium},
    "dieselRange": "₱${baselineCity.prices.dieselRange[0].toFixed(2)}–₱${baselineCity.prices.dieselRange[1].toFixed(2)}",
    "unleadedRange": "₱${baselineCity.prices.unleadedRange[0].toFixed(2)}–₱${baselineCity.prices.unleadedRange[1].toFixed(2)}",
    "premiumRange": "₱${baselineCity.prices.premiumRange[0].toFixed(2)}–₱${baselineCity.prices.premiumRange[1].toFixed(2)}"
  },
  "forecast": {
    "direction": "down",
    "confidence": "moderate",
    "confidencePercent": 78,
    "estimatedDeltaPhp": { "diesel": -0.65, "unleaded": -0.45, "premium": -0.50 },
    "effectiveWindow": "Next Tuesday, 6:00 AM",
    "summary": "2-sentence forecast explaining whether Diesel, Unleaded, and Premium are expected to go up, down, or hold based on the latest Philippine oil price news.",
    "drivers": [
      { "title": "Short driver headline", "impact": "down", "detail": "1-sentence explanation grounded in recent news." }
    ]
  }
}`;

  const resp = await fetch(
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:generateContent',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        tools: [{ google_search: {} }],
      }),
    }
  );
  if (!resp.ok) {
    throw new Error(`Gemini ${resp.status}: ${await resp.text()}`);
  }
  type GeminiResponse = {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
      groundingMetadata?: { groundingChunks?: Array<{ web?: { uri?: string; title?: string } }> };
    }>;
  };
  const response = (await resp.json()) as GeminiResponse;
  const text = response.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';

  const parsed = extractJsonBlock(text);
  if (!parsed) {
    throw new Error('Gemini returned unparseable JSON');
  }

  const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const sources: Array<{ title: string; uri: string }> = [];
  const seenUris = new Set<string>();
  for (const chunk of chunks) {
    const web = chunk.web;
    if (web?.uri && !seenUris.has(web.uri)) {
      seenUris.add(web.uri);
      sources.push({ title: web.title || web.uri, uri: web.uri });
    }
  }

  return { parsed, sources };
}

export function createApp() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Warm DOE + GlobalPetrolPrices cache in the background without blocking startup
  void getLiveDoeLuzonSnapshot(false).catch(() => {
    // Will retry lazily on request
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      groqConfigured: Boolean(process.env.GROQ_API_KEY),
    });
  });

  app.get('/api/luzon/index', async (req: Request, res: Response) => {
    try {
      const forceRefresh = req.query?.refresh === '1' || req.query?.refresh === 'true';
      const snapshot = await getLiveDoeLuzonSnapshot(forceRefresh);
      res.json(snapshot);
    } catch {
      res.status(500).json({ error: 'Unable to load live DOE Philippine fuel index.' });
    }
  });

  app.post('/api/fuel/live', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
    const forceRefresh = Boolean(req.body?.refresh);
    const providerPref: ProviderPreference =
      req.body?.provider === 'groq' ||
      req.body?.provider === 'gemini' ||
      req.body?.provider === 'rss'
        ? req.body.provider
        : 'rss';

    if (!rawQuery) {
      res.status(400).json({ error: 'Please enter a Philippine city or region to search.' });
      return;
    }
    if (rawQuery.length > 100) {
      res.status(400).json({ error: 'Search query must be 100 characters or fewer.' });
      return;
    }

    const [snapshot, newsBundle, signalHeadlines] = await Promise.all([
      getLiveDoeLuzonSnapshot(forceRefresh),
      fetchTopicFuelNews(rawQuery, 5),
      fetchForecastSignalHeadlines(),
    ]);

    if (snapshot.cities.length === 0) {
      res.status(503).json({ error: 'Latest DOE pump prices are unavailable right now. Please try again shortly.' });
      return;
    }

    const matches = searchLuzonCities(snapshot.cities, rawQuery);
    const baselineCity = matches[0] ?? snapshot.cities[0];
    const { topicFeeds, combinedHeadlines } = newsBundle;

    // Prioritize Rollbacks & Hikes + Diesel + Gasoline headlines for directional consensus
    const signalPool = [
      ...signalHeadlines,
      ...topicFeeds.flatMap((t) => t.items),
      ...combinedHeadlines,
    ];
    const headlines = combinedHeadlines;
    const priceSourceLabel = baselineCity.prices.lastUpdated;

    // A key pasted by the visitor (stored only in their browser) wins over the server's env key.
    // Never logged or stored server-side.
    const userKey =
      typeof req.body?.apiKey === 'string' && /^[\w.-]{20,200}$/.test(req.body.apiKey.trim())
        ? req.body.apiKey.trim()
        : '';
    const groqKey = (providerPref === 'groq' && userKey) || process.env.GROQ_API_KEY;
    const geminiKey = (providerPref === 'gemini' && userKey) || process.env.GEMINI_API_KEY;

    let parsed: Record<string, unknown> | null = null;
    let sources: Array<{ title: string; uri: string }> = headlines.map((h) => ({
      title: `${h.title} (${h.source})`,
      uri: h.url,
    }));
    let providerUsed: LiveFuelResult['providerUsed'] = 'rss-live';
    let aiNotice: string | undefined;

    if (providerPref === 'groq') {
      if (!groqKey) {
        aiNotice = 'Add a Groq API key to use Groq. Showing the news-based forecast.';
      } else {
        try {
          parsed = await synthesizeWithGroq(groqKey, rawQuery, headlines, baselineCity);
          providerUsed = 'groq';
        } catch (err) {
          aiNotice = formatAiErrorNotice(err, 'Groq');
        }
      }
    } else if (providerPref === 'gemini') {
      if (!geminiKey) {
        aiNotice = 'Add a Gemini API key to use Gemini. Showing the news-based forecast.';
      } else {
        try {
          const geminiRes = await synthesizeWithGemini(geminiKey, rawQuery, baselineCity);
          parsed = geminiRes.parsed;
          if (geminiRes.sources.length > 0) {
            sources = geminiRes.sources;
          }
          providerUsed = 'gemini';
        } catch (err) {
          aiNotice = formatAiErrorNotice(err, 'Gemini');
        }
      }
    }

    const rssSummary =
      signalPool.length > 0
        ? summarizeHeadlinesDirection(signalPool)
        : {
            direction: 'hold' as const,
            confidence: 'low' as const,
            confidencePercent: 0,
            estimatedDeltaPhp: { diesel: 0, unleaded: 0, premium: 0 },
            deltaKnown: { diesel: false, unleaded: false, premium: false },
            deltaSources: [],
            summary: 'No recent Philippine fuel price news found, so no forecast is available yet.',
            drivers: [],
          };

    if (parsed) {
      const rawPrices = (parsed.prices ?? {}) as Record<string, unknown>;
      const rawForecast = (parsed.forecast ?? {}) as Record<string, unknown>;
      const rawDeltas = (rawForecast.estimatedDeltaPhp ?? {}) as Record<string, unknown>;
      const deltas = {
        diesel: toFiniteNumber(rawDeltas.diesel, baselineCity.forecast.estimatedDeltaPhp.diesel),
        unleaded: toFiniteNumber(rawDeltas.unleaded, baselineCity.forecast.estimatedDeltaPhp.unleaded),
        premium: toFiniteNumber(rawDeltas.premium, baselineCity.forecast.estimatedDeltaPhp.premium),
      };

      const rawDrivers = Array.isArray(rawForecast.drivers) ? rawForecast.drivers : [];
      const parsedDrivers = rawDrivers.slice(0, 5).map((d: unknown) => {
        const item = (d ?? {}) as Record<string, unknown>;
        const impact =
          item.impact === 'up' || item.impact === 'down' || item.impact === 'hold'
            ? item.impact
            : normalizeDirection(rawForecast.direction, deltas);
        return {
          title: typeof item.title === 'string' && item.title.trim() ? item.title.trim() : 'Market driver',
          impact,
          detail: typeof item.detail === 'string' ? item.detail.trim() : '',
        };
      });

      const mergedDrivers = [...parsedDrivers];
      for (const fallbackDriver of rssSummary.drivers) {
        if (mergedDrivers.length >= 5) break;
        mergedDrivers.push(fallbackDriver);
      }

      const payload: LiveFuelResult = {
        query: rawQuery,
        resolvedLocation:
          typeof parsed.resolvedLocation === 'string' && parsed.resolvedLocation.trim()
            ? parsed.resolvedLocation.trim()
            : baselineCity.city,
        regionLabel:
          typeof parsed.regionLabel === 'string' && parsed.regionLabel.trim()
            ? parsed.regionLabel.trim()
            : `${baselineCity.province} · ${baselineCity.regionName}`,
        fetchedAt: new Date().toISOString(),
        providerUsed,
        priceSourceLabel,
        aiNotice,
        prices: {
          diesel: toFiniteNumber(rawPrices.diesel, baselineCity.prices.diesel),
          unleaded: toFiniteNumber(rawPrices.unleaded, baselineCity.prices.unleaded),
          premium: toFiniteNumber(rawPrices.premium, baselineCity.prices.premium),
          dieselRange:
            typeof rawPrices.dieselRange === 'string'
              ? rawPrices.dieselRange
              : `₱${baselineCity.prices.dieselRange[0].toFixed(2)}–₱${baselineCity.prices.dieselRange[1].toFixed(2)}`,
          unleadedRange:
            typeof rawPrices.unleadedRange === 'string'
              ? rawPrices.unleadedRange
              : `₱${baselineCity.prices.unleadedRange[0].toFixed(2)}–₱${baselineCity.prices.unleadedRange[1].toFixed(2)}`,
          premiumRange:
            typeof rawPrices.premiumRange === 'string'
              ? rawPrices.premiumRange
              : `₱${baselineCity.prices.premiumRange[0].toFixed(2)}–₱${baselineCity.prices.premiumRange[1].toFixed(2)}`,
        },
        nationalBenchmark: snapshot.nationalBenchmark ?? undefined,
        forecast: {
          direction: normalizeDirection(rawForecast.direction, deltas),
          confidence:
            rawForecast.confidence === 'high' ||
            rawForecast.confidence === 'moderate' ||
            rawForecast.confidence === 'low'
              ? rawForecast.confidence
              : 'moderate',
          confidencePercent: clampConfidencePercent(
            rawForecast.confidencePercent,
            rawForecast.confidence === 'high' ||
              rawForecast.confidence === 'moderate' ||
              rawForecast.confidence === 'low'
              ? rawForecast.confidence
              : 'moderate'
          ),
          estimatedDeltaPhp: deltas,
          deltaKnown: { diesel: true, unleaded: true, premium: true },
          effectiveWindow:
            typeof rawForecast.effectiveWindow === 'string' && rawForecast.effectiveWindow.trim()
              ? rawForecast.effectiveWindow.trim()
              : 'Next Tuesday, 6:00 AM',
          summary:
            typeof rawForecast.summary === 'string' && rawForecast.summary.trim()
              ? rawForecast.summary.trim()
              : baselineCity.forecast.summary,
          drivers: mergedDrivers.slice(0, 5),
        },
        headlines,
        topicFeeds,
        sources: sources.slice(0, 8),
      };

      res.json(payload);
      return;
    }

    // Option 1 (Default / Fallback): real DOE official pump prices + multi-topic live PH Google News RSS
    const rssPayload: LiveFuelResult = {
      query: rawQuery,
      resolvedLocation: matches.length > 0 ? baselineCity.city : rawQuery,
      regionLabel:
        matches.length > 0
          ? `${baselineCity.province} · ${baselineCity.regionName}`
          : 'Philippines · National DOE Monitor',
      fetchedAt: new Date().toISOString(),
      providerUsed: 'rss-live',
      priceSourceLabel,
      aiNotice,
      prices: {
        diesel: baselineCity.prices.diesel,
        unleaded: baselineCity.prices.unleaded,
        premium: baselineCity.prices.premium,
        dieselRange: `₱${baselineCity.prices.dieselRange[0].toFixed(2)}–₱${baselineCity.prices.dieselRange[1].toFixed(2)}`,
        unleadedRange: `₱${baselineCity.prices.unleadedRange[0].toFixed(2)}–₱${baselineCity.prices.unleadedRange[1].toFixed(2)}`,
        premiumRange: `₱${baselineCity.prices.premiumRange[0].toFixed(2)}–₱${baselineCity.prices.premiumRange[1].toFixed(2)}`,
      },
      nationalBenchmark: snapshot.nationalBenchmark ?? undefined,
      forecast: {
        direction: rssSummary.direction,
        confidence: rssSummary.confidence,
        confidencePercent: rssSummary.confidencePercent,
        estimatedDeltaPhp: rssSummary.estimatedDeltaPhp,
        deltaKnown: rssSummary.deltaKnown,
        deltaSources: rssSummary.deltaSources,
        effectiveWindow: 'Next Tuesday, 6:00 AM',
        summary: rssSummary.summary,
        drivers: rssSummary.drivers.slice(0, 5),
      },
      headlines,
      topicFeeds,
      sources: sources.slice(0, 8),
    };

    res.json(rssPayload);
  });

  return app;
}

async function startServer() {
  const app = createApp();

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FuelPricePH server listening on http://0.0.0.0:${PORT}`);
  });
}

// On Vercel the app is served by api/index.ts as a serverless function.
if (!process.env.VERCEL) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
