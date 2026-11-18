/**
 * Scheduled entry point. The full sync/notification scheduler lands in a later
 * milestone; until then this is intentionally a no-op after the DB guard.
 */
export async function runScheduled() {
  return { stores: 0, pages: 0 };
}
