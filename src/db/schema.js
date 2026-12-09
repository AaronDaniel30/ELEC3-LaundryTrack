export const schema = `
    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        full_name TEXT NOT NULL,
        email TEXT NOT NULL COLLATE NOCASE UNIQUE,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'customer'
            CHECK (role IN ('owner', 'staff', 'customer')),
        is_active INTEGER NOT NULL DEFAULT 1
            CHECK (is_active IN (0, 1)),
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id)
            ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_user
        ON sessions(user_id);

    CREATE INDEX IF NOT EXISTS idx_sessions_expiry
        ON sessions(expires_at);

    CREATE TRIGGER IF NOT EXISTS revoke_sessions_after_password_change
    AFTER UPDATE OF password_hash ON users
    WHEN OLD.password_hash <> NEW.password_hash
    BEGIN
        DELETE FROM sessions WHERE user_id = NEW.id;
    END;

CREATE TABLE IF NOT EXISTS service_rates(id TEXT PRIMARY KEY,name TEXT NOT NULL,rate INTEGER NOT NULL CHECK(rate BETWEEN 100 AND 1000000));
INSERT OR IGNORE INTO service_rates VALUES ('wash','Wash Only',3500),('wash-dry','Wash & Dry',5500),('fold','Wash, Dry & Fold',7000),('express','Express Laundry',9500);
CREATE TABLE IF NOT EXISTS orders(
 id INTEGER PRIMARY KEY AUTOINCREMENT, claim_code TEXT NOT NULL UNIQUE, customer_id INTEGER NOT NULL REFERENCES users(id), service_id TEXT NOT NULL REFERENCES service_rates(id), weight_units INTEGER NOT NULL CHECK(weight_units BETWEEN 1 AND 10000), rate INTEGER NOT NULL CHECK(rate>0), total INTEGER NOT NULL CHECK(total>=0), created_by INTEGER NOT NULL REFERENCES users(id), status TEXT NOT NULL DEFAULT 'received' CHECK(status IN ('received','washing','ready','claimed')), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, claimed_at TEXT, demo_key TEXT UNIQUE
);
CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders(customer_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE TABLE IF NOT EXISTS payments (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
 reference TEXT NOT NULL UNIQUE,
 amount INTEGER NOT NULL CHECK(amount>0),
 status TEXT NOT NULL CHECK(status IN ('creating','pending','review','paid','expired','failed')),
 session_id TEXT UNIQUE, checkout_url TEXT,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 paid_at TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_payment_active ON payments(order_id) WHERE status IN ('creating','pending','review','paid');
CREATE INDEX IF NOT EXISTS idx_payment_order ON payments(order_id);
`;
