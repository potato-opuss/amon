import { authRoutes } from './auth.js';
import { liveRoutes } from './live.js';
import { telegramRoutes } from './telegram.js';

export const routes = [
  ...authRoutes,
  ...liveRoutes,
  ...telegramRoutes,
];
