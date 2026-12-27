-- The dashboard's working state (2026-12-27), moved here from KV: the free plan allows 1,000 KV
-- writes a day and 100,000 D1 row writes. WITHOUT ROWID so that saving one record writes one row
-- (an ordinary TEXT primary key adds an index, and D1 bills the index write as well).
CREATE TABLE IF NOT EXISTS photos (key TEXT PRIMARY KEY NOT NULL, rec TEXT NOT NULL) WITHOUT ROWID;
-- content.json, one row per item. part: 'added' (a listing created in the dashboard),
-- 'listings' (edits over a hand-authored listing) or 'removed' (a hidden slug).
CREATE TABLE IF NOT EXISTS content (part TEXT NOT NULL, slug TEXT NOT NULL, pos INTEGER NOT NULL, body TEXT NOT NULL, PRIMARY KEY (part, slug)) WITHOUT ROWID;
