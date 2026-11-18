import { hasDb } from './db.js';
import { errorResponse, HttpError, json } from './http.js';
import { createRouter } from './router.js';
import { routes } from './routes/index.js';

const route = createRouter(routes);

function health(env) {
  return json({
    ok: true,
    app: 'amon',
    phase: 2,
    configured: {
      database: hasDb(env),
      encryption: Boolean(env.ENCRYPTION_KEY),
      telegram: Boolean(env.TELEGRAM_BOT_TOKEN),
      webhook: Boolean(env.TELEGRAM_WEBHOOK_SECRET),
    },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) {
      if (env.ASSETS && typeof env.ASSETS.fetch === 'function') {
        return env.ASSETS.fetch(request);
      }
      return new Response('Not found', { status: 404 });
    }

    if (url.pathname === '/api/health') return health(env);

    if (!hasDb(env)) {
      return json({
        error: 'backend_not_configured',
        message: 'Live mode is not configured on this deployment yet.',
      }, 503);
    }

    try {
      const response = await route({ request, env, url });
      if (response) return response;
      return json({ error: 'not_found' }, 404);
    } catch (error) {
      if (!(error instanceof HttpError)) {
        // Never log request bodies, credentials or headers.
        console.error('api_error', error?.name || 'Error');
      }
      return errorResponse(error);
    }
  },

  async scheduled(event, env) {
    if (!hasDb(env)) return;
    try {
      const { runScheduled } = await import('./scheduler.js');
      await runScheduled(env, event);
    } catch (error) {
      console.error('scheduled_error', error?.name || 'Error');
    }
  },
};
