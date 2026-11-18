import { accountRoutes } from './account.js';
import { authRoutes } from './auth.js';
import { liveRoutes } from './live.js';
import { productRoutes } from './products.js';
import { storeRoutes } from './stores.js';
import { telegramRoutes } from './telegram.js';

export const routes = [
  ...authRoutes,
  ...liveRoutes,
  ...storeRoutes,
  ...productRoutes,
  ...accountRoutes,
  ...telegramRoutes,
];
