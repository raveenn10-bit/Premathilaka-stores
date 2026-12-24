-- Photo storage used when no R2 bucket is bound. Photos are cropped and compressed in the browser before upload.
CREATE TABLE media_files (key TEXT PRIMARY KEY, type TEXT NOT NULL, data TEXT NOT NULL, created_at TEXT NOT NULL);
