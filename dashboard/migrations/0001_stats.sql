-- Page views, one row per Nairobi day per page.
CREATE TABLE IF NOT EXISTS views (day TEXT NOT NULL, path TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, path));
-- One row per visitor per day. `id` is a hash salted with the day, so the same person on two
-- days is two unrelated ids, and nothing here leads back to an address.
CREATE TABLE IF NOT EXISTS visitors (day TEXT NOT NULL, id TEXT NOT NULL, PRIMARY KEY (day, id));
