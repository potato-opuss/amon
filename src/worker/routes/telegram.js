import { handleUpdate } from '../bot.js';
import { constantTimeEqual } from '../crypto.js';
import { HttpError, json, readJson } from '../http.js';

const SECRET_HEADER = 'x-telegram-bot-api-secret-token';

export const telegramRoutes = [
  {
    method: 'POST',
    path: /^\/api\/telegram\/webhook$/,
    public: true,
    async handler({ request, env }) {
      const expected = env.TELEGRAM_WEBHOOK_SECRET;
      if (!expected) throw new HttpError(503, 'backend_not_configured');
      const supplied = request.headers.get(SECRET_HEADER) || '';
      if (!constantTimeEqual(supplied, expected)) {
        throw new HttpError(401, 'forbidden');
      }
      let update;
      try {
        update = await readJson(request, 64 * 1024);
      } catch {
        return json({ ok: true });
      }
      try {
        await handleUpdate(env, update);
      } catch {
        // Never log update contents: they contain chat text and identifiers.
        console.error('telegram_update_failed');
      }
      return json({ ok: true });
    },
  },
];
