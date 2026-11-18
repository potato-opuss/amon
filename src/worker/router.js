import { authenticate } from './auth.js';

export function createRouter(routes) {
  return async function route(context) {
    const method = context.request.method.toUpperCase();
    for (const entry of routes) {
      if (entry.method !== method && entry.method !== '*') continue;
      const match = entry.path.exec(context.url.pathname);
      if (!match) continue;
      const next = { ...context, params: match.slice(1) };
      if (!entry.public) {
        next.auth = await authenticate(context.env, context.request);
      }
      return entry.handler(next);
    }
    return null;
  };
}
