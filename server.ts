import express, { type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { getFuelNews, getLiveDoeLuzonSnapshot } from './src/server/liveLuzonService.js';

const PORT = Number(process.env.PORT) || 3000;

// Both routes are read-only and take no input, so Vercel's CDN can answer almost every visit
// and nobody can use the site to flood DOE or Google.
const setCdnCache = (res: Response) =>
  res.set('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=86400');

export function createApp() {
  const app = express();
  app.disable('x-powered-by');

  app.get('/api/luzon/index', async (_req, res) => {
    try {
      const snapshot = await getLiveDoeLuzonSnapshot();
      if (snapshot.cities.length > 0) setCdnCache(res);
      res.json(snapshot);
    } catch {
      res.status(500).json({ error: 'DOE prices are unavailable right now.' });
    }
  });

  app.get('/api/news', async (_req, res) => {
    try {
      const topics = await getFuelNews();
      if (topics.some((t) => t.items.length > 0)) setCdnCache(res);
      res.json({ topics });
    } catch {
      res.status(500).json({ error: 'News is unavailable right now.' });
    }
  });

  return app;
}

async function startServer() {
  const app = createApp();

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({ server: { middlewareMode: true }, appType: 'spa' });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'dist')));
  }

  app.listen(PORT, () => {
    console.log(`FuelPricePH: http://localhost:${PORT}`);
  });
}

// On Vercel the app is served by api/index.ts as a serverless function.
if (!process.env.VERCEL) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
