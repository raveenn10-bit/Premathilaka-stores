-- A 4-digit PIN that reopens a session already signed in with a password on that device. It can never start a session. Nothing existing is changed.
ALTER TABLE users ADD COLUMN pin_hash TEXT;
ALTER TABLE sessions ADD COLUMN locked_at TEXT;
ALTER TABLE sessions ADD COLUMN pin_fails INTEGER NOT NULL DEFAULT 0;
