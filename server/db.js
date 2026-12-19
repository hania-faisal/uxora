// UXora storage — one `websites` table, same shape as the hosted version.
//
// Primary: SQLite through Node's built-in `node:sqlite` module
// (Node 22+), so there is NO native dependency to compile.
// Fallback: if node:sqlite is unavailable (older Node), data is kept in
// data/db.json instead — the app behaves identically either way.
//
// The database file is created automatically on first run.
// Delete data/uxora.db (or data/db.json) to start again with an empty library.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dataDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data");
fs.mkdirSync(dataDir, { recursive: true });
const dbPath = process.env.UXORA_DB_PATH
  ? path.resolve(process.env.UXORA_DB_PATH)
  : path.join(dataDir, "uxora.db");

const CREATE_TABLE = `CREATE TABLE IF NOT EXISTS websites (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  url TEXT NOT NULL,
  name TEXT NOT NULL,
  version_label TEXT NOT NULL DEFAULT 'v1',
  notes TEXT NOT NULL DEFAULT '',
  overall_score INTEGER NOT NULL DEFAULT 0,
  grade TEXT NOT NULL DEFAULT '-',
  evaluation TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL,
  evaluated_at INTEGER NOT NULL
)`;

function toOut(r) {
  return {
    id: r.id,
    url: r.url,
    name: r.name,
    versionLabel: r.version_label,
    notes: r.notes,
    overallScore: r.overall_score,
    grade: r.grade,
    evaluation: r.evaluation,
    created_at: new Date(r.created_at).toISOString(),
    evaluated_at: new Date(r.evaluated_at).toISOString(),
  };
}

let impl = null;

// --- Try SQLite first ---
try {
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(dbPath);
  db.exec(CREATE_TABLE);
  impl = {
    kind: `SQLite (${dbPath})`,
    list(limit) {
      return db.prepare("SELECT * FROM websites ORDER BY id DESC LIMIT ?").all(limit).map(toOut);
    },
    get(id) {
      const row = db.prepare("SELECT * FROM websites WHERE id = ?").get(id);
      return row ? toOut(row) : null;
    },
    insert(v) {
      const now = Date.now();
      const info = db
        .prepare(
          "INSERT INTO websites (url, name, version_label, notes, overall_score, grade, evaluation, created_at, evaluated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .run(v.url, v.name, v.versionLabel, v.notes, v.overallScore, v.grade, v.evaluation, now, now);
      return Number(info.lastInsertRowid);
    },
    update(id, v) {
      db.prepare(
        "UPDATE websites SET name = ?, overall_score = ?, grade = ?, evaluation = ?, evaluated_at = ? WHERE id = ?",
      ).run(v.name, v.overallScore, v.grade, v.evaluation, Date.now(), id);
    },
    remove(id) {
      db.prepare("DELETE FROM websites WHERE id = ?").run(id);
    },
  };
} catch {
  impl = null;
}

// --- JSON-file fallback ---
if (!impl) {
  const jsonPath = path.join(dataDir, "db.json");
  const load = () => {
    try {
      return JSON.parse(fs.readFileSync(jsonPath, "utf8"));
    } catch {
      return { nextId: 1, rows: [] };
    }
  };
  const save = (state) => fs.writeFileSync(jsonPath, JSON.stringify(state, null, 2));
  impl = {
    kind: `JSON file (${jsonPath}) — node:sqlite not available on this Node version`,
    list(limit) {
      return load().rows.slice().sort((a, b) => b.id - a.id).slice(0, limit).map(toOut);
    },
    get(id) {
      const row = load().rows.find((r) => r.id === id);
      return row ? toOut(row) : null;
    },
    insert(v) {
      const state = load();
      const now = Date.now();
      const row = {
        id: state.nextId++,
        url: v.url, name: v.name, version_label: v.versionLabel, notes: v.notes,
        overall_score: v.overallScore, grade: v.grade, evaluation: v.evaluation,
        created_at: now, evaluated_at: now,
      };
      state.rows.push(row);
      save(state);
      return row.id;
    },
    update(id, v) {
      const state = load();
      const row = state.rows.find((r) => r.id === id);
      if (!row) return;
      row.name = v.name; row.overall_score = v.overallScore; row.grade = v.grade;
      row.evaluation = v.evaluation; row.evaluated_at = Date.now();
      save(state);
    },
    remove(id) {
      const state = load();
      state.rows = state.rows.filter((r) => r.id !== id);
      save(state);
    },
  };
}

console.log(`[uxora] Storage: ${impl.kind}`);
export const store = impl;
