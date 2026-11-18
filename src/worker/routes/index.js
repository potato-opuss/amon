import { authRoutes } from './auth.js';
import { liveRoutes } from './live.js';

export const routes = [
  ...authRoutes,
  ...liveRoutes,
];
