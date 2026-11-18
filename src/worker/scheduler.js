import { hasDb } from './db.js';
import {
  claimStore, dueStores, markSyncFailure, MAX_PAGES_PER_RUN,
  releaseStore, syncStore,
} from './sync.js';
import { dispatchNotifications, queueDailySummaries } from './notifications.js';
import { sendMessage } from './telegram.js';

/** Per-invocation caps that keep a Free-plan cron well inside its budget. */
export const MAX_STORES_PER_RUN = 3;
export const MAX_PAGES_TOTAL = 4;
export const MAX_NOTIFICATION_USERS = 2;

/**
 * One bounded scheduler tick:
 * 1. sync the stores with the oldest last_sync_at,
 * 2. queue at most 20 daily summaries after 21:00 Istanbul,
 * 3. send at most two user digests.
 * Partial failures never stop the other stores.
 */
export async function runScheduled(env, _event, {
  now = Date.now(), adapterFactory = null, send = null, fetchImpl = fetch,
} = {}) {
  if (!hasDb(env)) {
    return { stores: 0, pages: 0, failed: 0, dailyQueued: 0, messages: 0 };
  }
  const at = now;
  const stats = {
    stores: 0, pages: 0, failed: 0, dailyQueued: 0, messages: 0,
  };

  const stores = await dueStores(env, at, MAX_STORES_PER_RUN);
  let pageBudget = MAX_PAGES_TOTAL;
  for (const store of stores) {
    if (pageBudget <= 0) break;
    if (!(await claimStore(env, store.id, at))) continue;
    try {
      const adapter = adapterFactory ? adapterFactory(store) : null;
      const result = await syncStore(env, store, {
        adapter,
        now: at,
        maxPages: Math.min(MAX_PAGES_PER_RUN, pageBudget),
      });
      stats.stores += 1;
      stats.pages += result.pages;
      pageBudget -= result.pages;
    } catch (error) {
      stats.failed += 1;
      await markSyncFailure(env, store, error, at);
    } finally {
      await releaseStore(env, store.id, at);
    }
  }

  try {
    stats.dailyQueued = await queueDailySummaries(env, at);
  } catch {
    stats.dailyQueued = 0;
  }
  try {
    const sent = await dispatchNotifications(env, {
      at,
      send: send || ((chatId, text) => sendMessage(env.TELEGRAM_BOT_TOKEN, chatId, text, { fetchImpl })),
      maxUsers: MAX_NOTIFICATION_USERS,
    });
    stats.messages = sent.messages;
  } catch {
    stats.messages = 0;
  }
  return stats;
}
