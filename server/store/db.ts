import { DatabaseSync } from 'node:sqlite';

export type Db = DatabaseSync;

export const SCHEMA = `
CREATE TABLE IF NOT EXISTS course (
  id INTEGER PRIMARY KEY,
  dir_name TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'novo',
  last_scanned_at INTEGER,
  missing INTEGER NOT NULL DEFAULT 0,
  warnings_json TEXT NOT NULL DEFAULT '[]'
);
CREATE TABLE IF NOT EXISTS course_override (
  course_id INTEGER PRIMARY KEY REFERENCES course(id) ON DELETE CASCADE,
  rules_json TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS grp (
  id INTEGER PRIMARY KEY,
  course_id INTEGER NOT NULL REFERENCES course(id) ON DELETE CASCADE,
  parent_id INTEGER,
  path TEXT NOT NULL,
  name TEXT NOT NULL,
  sort_key INTEGER NOT NULL,
  kind TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS grp_course ON grp(course_id);
CREATE TABLE IF NOT EXISTS lesson (
  id INTEGER PRIMARY KEY,
  course_id INTEGER NOT NULL REFERENCES course(id) ON DELETE CASCADE,
  group_id INTEGER NOT NULL,
  path TEXT NOT NULL,
  title TEXT NOT NULL,
  sort_key INTEGER NOT NULL,
  size INTEGER NOT NULL,
  fingerprint TEXT NOT NULL,
  duration_sec REAL,
  bitrate INTEGER,
  warnings_json TEXT NOT NULL DEFAULT '[]',
  missing INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS lesson_course ON lesson(course_id);
CREATE TABLE IF NOT EXISTS attachment (
  id INTEGER PRIMARY KEY,
  course_id INTEGER NOT NULL REFERENCES course(id) ON DELETE CASCADE,
  lesson_id INTEGER,
  group_id INTEGER NOT NULL,
  path TEXT NOT NULL,
  name TEXT NOT NULL,
  size INTEGER NOT NULL,
  fingerprint TEXT NOT NULL,
  kind TEXT NOT NULL,
  sort_key INTEGER NOT NULL,
  missing INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS attachment_course ON attachment(course_id);
CREATE TABLE IF NOT EXISTS progress (
  lesson_id INTEGER PRIMARY KEY REFERENCES lesson(id) ON DELETE CASCADE,
  position_sec REAL NOT NULL DEFAULT 0,
  duration_sec REAL NOT NULL DEFAULT 0,
  completed INTEGER NOT NULL DEFAULT 0,
  auto_suppressed INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
`;

export function openDb(file: string): Db {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA);
  return db;
}

/** Executa `fn` dentro de uma transação (BEGIN IMMEDIATE); desfaz tudo se `fn` lançar. */
export function withTransaction<T>(db: Db, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  let result: T;
  try {
    result = fn();
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // não mascara o erro original
    }
    throw err;
  }
  try {
    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // idem
    }
    throw err;
  }
  return result;
}
