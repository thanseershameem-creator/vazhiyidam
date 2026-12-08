CREATE TABLE members (
 id TEXT PRIMARY KEY, secret_hash TEXT NOT NULL UNIQUE, points INTEGER NOT NULL DEFAULT 0 CHECK(points >= 0), created_at TEXT NOT NULL
);
CREATE TABLE orders (
 id TEXT PRIMARY KEY, reference TEXT NOT NULL UNIQUE, member_id TEXT NOT NULL REFERENCES members(id), request_key TEXT NOT NULL, fingerprint TEXT NOT NULL,
 name TEXT NOT NULL, phone TEXT NOT NULL, fulfillment TEXT NOT NULL, address TEXT NOT NULL, notes TEXT NOT NULL, payment TEXT NOT NULL,
 status TEXT NOT NULL, subtotal INTEGER NOT NULL, discount INTEGER NOT NULL, delivery_fee INTEGER, redeemed_points INTEGER NOT NULL,
 earned_points INTEGER NOT NULL DEFAULT 0, paid INTEGER NOT NULL DEFAULT 0, estimate TEXT NOT NULL DEFAULT '', version INTEGER NOT NULL DEFAULT 1,
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE(member_id, request_key)
);
CREATE TABLE order_items (order_id TEXT NOT NULL REFERENCES orders(id), item_id TEXT NOT NULL, name TEXT NOT NULL, quantity INTEGER NOT NULL, price INTEGER NOT NULL, PRIMARY KEY(order_id,item_id));
CREATE TABLE loyalty_ledger (id TEXT PRIMARY KEY, member_id TEXT NOT NULL REFERENCES members(id), order_id TEXT NOT NULL REFERENCES orders(id), kind TEXT NOT NULL, points INTEGER NOT NULL, created_at TEXT NOT NULL, UNIQUE(order_id,kind));
CREATE TABLE staff_sessions (secret_hash TEXT PRIMARY KEY, expires_at TEXT NOT NULL, credential_hash TEXT NOT NULL);
CREATE TABLE rate_limits (key TEXT PRIMARY KEY, attempts INTEGER NOT NULL, expires_at TEXT NOT NULL);
CREATE TABLE menu_state (item_id TEXT PRIMARY KEY, available INTEGER NOT NULL DEFAULT 1, price INTEGER);
CREATE INDEX orders_member_date ON orders(member_id, created_at);
CREATE INDEX orders_status_date ON orders(status, created_at);
CREATE INDEX loyalty_member_date ON loyalty_ledger(member_id, created_at);
CREATE INDEX staff_sessions_expiry ON staff_sessions(expires_at);
