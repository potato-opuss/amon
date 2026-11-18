-- Amon Phase 2 schema. All money is INTEGER minor units (kuruş). All times are
-- UTC epoch milliseconds. Never store customer names, addresses, phones,
-- emails or tax numbers from marketplace orders.

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  telegram_chat_id TEXT NOT NULL UNIQUE,
  telegram_username TEXT,
  locale TEXT NOT NULL DEFAULT 'tr',
  plan TEXT NOT NULL DEFAULT 'free',
  trial_ends_at INTEGER,
  quiet_start INTEGER NOT NULL DEFAULT 22,
  quiet_end INTEGER NOT NULL DEFAULT 8,
  alerts_muted INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS login_codes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code_hash TEXT NOT NULL,
  chat_id TEXT NOT NULL,
  username TEXT,
  expires_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  ip_hash TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_login_codes_chat ON login_codes (chat_id, created_at);
CREATE INDEX IF NOT EXISTS idx_login_codes_expiry ON login_codes (expires_at);

CREATE TABLE IF NOT EXISTS sessions (
  id_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  ip_hash TEXT
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions (user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON sessions (expires_at);

CREATE TABLE IF NOT EXISTS stores (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  marketplace TEXT NOT NULL DEFAULT 'trendyol',
  seller_id TEXT NOT NULL,
  name TEXT NOT NULL,
  environment TEXT NOT NULL DEFAULT 'prod',
  credentials_cipher TEXT NOT NULL,
  credentials_iv TEXT NOT NULL,
  key_version INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'active',
  last_sync_at INTEGER,
  last_error TEXT,
  backfill_start INTEGER,
  backfill_done INTEGER NOT NULL DEFAULT 0,
  sync_lock_until INTEGER,
  backoff_until INTEGER NOT NULL DEFAULT 0,
  failure_count INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (user_id, marketplace, seller_id)
);
CREATE INDEX IF NOT EXISTS idx_stores_user ON stores (user_id);
CREATE INDEX IF NOT EXISTS idx_stores_scheduler ON stores (status, sync_lock_until, last_sync_at);

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL,
  barcode TEXT,
  merchant_sku TEXT,
  name TEXT NOT NULL,
  cost_minor INTEGER,
  shipping_minor INTEGER NOT NULL DEFAULT 0,
  ad_minor INTEGER NOT NULL DEFAULT 0,
  other_minor INTEGER NOT NULL DEFAULT 0,
  vat_on INTEGER NOT NULL DEFAULT 0,
  vat_rate_bp INTEGER NOT NULL DEFAULT 2000,
  return_rate_bp INTEGER NOT NULL DEFAULT 0,
  stock INTEGER NOT NULL DEFAULT 0,
  low_stock_at INTEGER NOT NULL DEFAULT 5,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (store_id, barcode)
);
CREATE INDEX IF NOT EXISTS idx_products_store ON products (store_id);
CREATE INDEX IF NOT EXISTS idx_products_sku ON products (store_id, merchant_sku);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL,
  package_id TEXT NOT NULL,
  order_number TEXT,
  status TEXT,
  status_mapped TEXT NOT NULL DEFAULT 'pending',
  order_date INTEGER,
  last_modified_at INTEGER,
  gross_minor INTEGER NOT NULL DEFAULT 0,
  seller_discount_minor INTEGER NOT NULL DEFAULT 0,
  ty_discount_minor INTEGER NOT NULL DEFAULT 0,
  total_price_minor INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (store_id, package_id)
);
CREATE INDEX IF NOT EXISTS idx_orders_store_date ON orders (store_id, order_date);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders (store_id, status_mapped);

CREATE TABLE IF NOT EXISTS order_lines (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  line_id TEXT NOT NULL,
  product_id TEXT,
  barcode TEXT,
  sku TEXT,
  name TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1,
  unit_gross_minor INTEGER NOT NULL DEFAULT 0,
  unit_seller_discount_minor INTEGER NOT NULL DEFAULT 0,
  unit_ty_discount_minor INTEGER NOT NULL DEFAULT 0,
  unit_net_minor INTEGER NOT NULL DEFAULT 0,
  commission_rate_bp INTEGER NOT NULL DEFAULT 0,
  status TEXT,
  status_mapped TEXT NOT NULL DEFAULT 'pending',
  revenue_minor INTEGER NOT NULL DEFAULT 0,
  commission_minor INTEGER NOT NULL DEFAULT 0,
  cost_minor INTEGER NOT NULL DEFAULT 0,
  shipping_minor INTEGER NOT NULL DEFAULT 0,
  ad_minor INTEGER NOT NULL DEFAULT 0,
  other_minor INTEGER NOT NULL DEFAULT 0,
  profit_minor INTEGER NOT NULL DEFAULT 0,
  cost_missing INTEGER NOT NULL DEFAULT 0,
  excluded INTEGER NOT NULL DEFAULT 0,
  calc_version INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL,
  UNIQUE (order_id, line_id)
);
CREATE INDEX IF NOT EXISTS idx_lines_order ON order_lines (order_id);
CREATE INDEX IF NOT EXISTS idx_lines_product ON order_lines (product_id);
CREATE INDEX IF NOT EXISTS idx_lines_barcode ON order_lines (barcode);
CREATE INDEX IF NOT EXISTS idx_lines_missing ON order_lines (cost_missing, updated_at);

CREATE TABLE IF NOT EXISTS sync_state (
  store_id TEXT PRIMARY KEY,
  mode TEXT NOT NULL DEFAULT 'backfill',
  cursor TEXT,
  window_start INTEGER,
  window_end INTEGER,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  store_id TEXT,
  dedupe_key TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL,
  order_id TEXT,
  created_at INTEGER NOT NULL,
  sent_at INTEGER,
  attempts INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_notifications_pending ON notifications (user_id, sent_at, created_at);

CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
