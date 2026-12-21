// SQLite próprio do runtime (node:sqlite, embutido: sem dependências nem addons nativos).
import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import fs from "node:fs";
export function openRuntimeDb(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const db = new DatabaseSync(path.join(dir, "runtime.db"));
  db.exec(`
    PRAGMA busy_timeout=5000;
    PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT NOT NULL, origin TEXT NOT NULL, payload TEXT NOT NULL DEFAULT '{}',
      idem TEXT UNIQUE, priority INTEGER NOT NULL DEFAULT 5, status TEXT NOT NULL DEFAULT 'pendente',
      attempts INTEGER NOT NULL DEFAULT 0, max_attempts INTEGER NOT NULL DEFAULT 3, run_after INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL, started_at INTEGER, finished_at INTEGER, result TEXT, error TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status, run_after, priority);
    CREATE TABLE IF NOT EXISTS memory (
      id INTEGER PRIMARY KEY AUTOINCREMENT, scope TEXT NOT NULL, kind TEXT NOT NULL, text TEXT NOT NULL,
      origin TEXT NOT NULL, trust TEXT NOT NULL DEFAULT 'nao_confiavel', status TEXT NOT NULL DEFAULT 'proposta', created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS usage (day TEXT PRIMARY KEY, tasks INTEGER NOT NULL DEFAULT 0, cost_cents INTEGER NOT NULL DEFAULT 0, blocked INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT);
    CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, level TEXT NOT NULL, msg TEXT NOT NULL);
  `);
  return db;
}
