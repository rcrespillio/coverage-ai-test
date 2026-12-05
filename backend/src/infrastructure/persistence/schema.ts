export const SCHEMA = `
CREATE TABLE IF NOT EXISTS coverage_snapshots (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  name TEXT NOT NULL,
  branch TEXT NOT NULL DEFAULT '',
  scanned_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS source_file_coverages (
  snapshot_id TEXT NOT NULL,
  file_path TEXT NOT NULL,
  percentage REAL NOT NULL,
  PRIMARY KEY (snapshot_id, file_path),
  FOREIGN KEY (snapshot_id) REFERENCES coverage_snapshots(id)
);

CREATE TABLE IF NOT EXISTS coverage_scans (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  name TEXT NOT NULL,
  branch TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL,
  error TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS improvement_jobs (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  name TEXT NOT NULL,
  file_path TEXT NOT NULL,
  branch TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL,
  step TEXT,
  pull_request_url TEXT,
  error TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;
