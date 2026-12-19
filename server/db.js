// UXora storage — one `websites` table plus screenshot evidence.
//
// Three modes, chosen automatically:
//   1. Turso / libSQL cloud database — when TURSO_DATABASE_URL is set
//      (plus TURSO_AUTH_TOKEN for a cloud database). This is the mode
//      for Vercel, whose filesystem is ephemeral: saved websites AND
//      screenshot PNGs live in the cloud database, so they survive
//      redeploys. Turso's free plan is plenty for UXora.
//   2. Local SQLite through Node's built-in `node:sqlite` (Node 22+),
//      database at data/uxora.db, screenshots as files in
//      data/screenshots/. This is the normal local mode.
//   3. JSON-file fallback (data/db.json) if node:sqlite is missing.
//
// All store methods are async so the same code works in every mode.

import "./env.js";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = path.join(rootDir, "data");
const shotsDir = path.join(dataDir, "screenshots");
const shotFile = (id) => path.join(shotsDir, `site-${id}.png`);
const tourFile = (id, n) => path.join(shotsDir, `site-${id}-tour-${n}.png`);

const CREATE_WEBSITES = `CREATE TABLE IF NOT EXISTS websites (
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
const CREATE_SCREENSHOTS = `CREATE TABLE IF NOT EXISTS screenshots (
  site_id INTEGER NOT NULL,
  kind TEXT NOT NULL,
  idx INTEGER NOT NULL DEFAULT 0,
  data BLOB NOT NULL,
  PRIMARY KEY (site_id, kind, idx)
)`;

function toOut(r) {
  return {
    id: Number(r.id),
    url: r.url,
    name: r.name,
    versionLabel: r.version_label,
    notes: r.notes,
    overallScore: Number(r.overall_score),
    grade: r.grade,
    evaluation: r.evaluation,
    created_at: new Date(Number(r.created_at)).toISOString(),
    evaluated_at: new Date(Number(r.evaluated_at)).toISOString(),
  };
}

// Local screenshot files (modes 2 and 3).
const localShots = {
  async saveScreenshot(id, kind, idx, buffer) {
    fs.mkdirSync(shotsDir, { recursive: true });
    fs.writeFileSync(kind === "tour" ? tourFile(id, idx) : shotFile(id), buffer);
  },
  async getScreenshot(id, kind, idx) {
    const file = kind === "tour" ? tourFile(id, idx) : shotFile(id);
    try { return fs.readFileSync(file); } catch { return null; }
  },
  async deleteScreenshots(id) {
    try { fs.unlinkSync(shotFile(id)); } catch { /* none captured */ }
    for (let i = 0; i < 12; i++) {
      try { fs.unlinkSync(tourFile(id, i)); } catch { break; }
    }
  },
};

let impl = null;

// --- Mode 1: Turso / libSQL cloud (Vercel) ---
const tursoUrl = process.env.TURSO_DATABASE_URL?.trim();
if (tursoUrl) {
  const { createClient } = await import("@libsql/client");
  const client = createClient({
    url: tursoUrl,
    authToken: process.env.TURSO_AUTH_TOKEN?.trim() || undefined,
  });
  let ready = null;
  const ensure = () => {
    if (!ready) {
      ready = (async () => {
        await client.execute(CREATE_WEBSITES);
        await client.execute(CREATE_SCREENSHOTS);
      })();
    }
    return ready;
  };
  impl = {
    kind: "Turso / libSQL cloud database",
    cloud: true,
    async list(limit) {
      await ensure();
      const rs = await client.execute({
        sql: "SELECT * FROM websites ORDER BY id DESC LIMIT ?",
        args: [limit],
      });
      return rs.rows.map(toOut);
    },
    async get(id) {
      await ensure();
      const rs = await client.execute({
        sql: "SELECT * FROM websites WHERE id = ?",
        args: [id],
      });
      return rs.rows[0] ? toOut(rs.rows[0]) : null;
    },
    async insert(v) {
      await ensure();
      const now = Date.now();
      const rs = await client.execute({
        sql: "INSERT INTO websites (url, name, version_label, notes, overall_score, grade, evaluation, created_at, evaluated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        args: [v.url, v.name, v.versionLabel, v.notes, v.overallScore, v.grade, v.evaluation, now, now],
      });
      return Number(rs.lastInsertRowid);
    },
    async update(id, v) {
      await ensure();
      await client.execute({
        sql: "UPDATE websites SET name = ?, overall_score = ?, grade = ?, evaluation = ?, evaluated_at = ? WHERE id = ?",
        args: [v.name, v.overallScore, v.grade, v.evaluation, Date.now(), id],
      });
    },
    async remove(id) {
      await ensure();
      await client.execute({ sql: "DELETE FROM websites WHERE id = ?", args: [id] });
      await client.execute({ sql: "DELETE FROM screenshots WHERE site_id = ?", args: [id] });
    },
    async saveScreenshot(id, kind, idx, buffer) {
      await ensure();
      await client.execute({
        sql: "INSERT OR REPLACE INTO screenshots (site_id, kind, idx, data) VALUES (?, ?, ?, ?)",
        args: [id, kind, idx, new Uint8Array(buffer)],
      });
    },
    async getScreenshot(id, kind, idx) {
      await ensure();
      const rs = await client.execute({
        sql: "SELECT data FROM screenshots WHERE site_id = ? AND kind = ? AND idx = ?",
        args: [id, kind, idx],
      });
      const data = rs.rows[0]?.data;
      if (!data) return null;
      return Buffer.from(data instanceof ArrayBuffer ? new Uint8Array(data) : data);
    },
    async deleteScreenshots(id) {
      await ensure();
      await client.execute({ sql: "DELETE FROM screenshots WHERE site_id = ?", args: [id] });
    },
  };
}

// --- Mode 2: local SQLite ---
if (!impl) {
  try {
    fs.mkdirSync(dataDir, { recursive: true });
    const dbPath = process.env.UXORA_DB_PATH
      ? path.resolve(process.env.UXORA_DB_PATH)
      : path.join(dataDir, "uxora.db");
    const { DatabaseSync } = await import("node:sqlite");
    const db = new DatabaseSync(dbPath);
    db.exec(CREATE_WEBSITES);
    impl = {
      kind: `SQLite (${dbPath})`,
      cloud: false,
      ...localShots,
      async list(limit) {
        return db.prepare("SELECT * FROM websites ORDER BY id DESC LIMIT ?").all(limit).map(toOut);
      },
      async get(id) {
        const row = db.prepare("SELECT * FROM websites WHERE id = ?").get(id);
        return row ? toOut(row) : null;
      },
      async insert(v) {
        const now = Date.now();
        const info = db
          .prepare(
            "INSERT INTO websites (url, name, version_label, notes, overall_score, grade, evaluation, created_at, evaluated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
          )
          .run(v.url, v.name, v.versionLabel, v.notes, v.overallScore, v.grade, v.evaluation, now, now);
        return Number(info.lastInsertRowid);
      },
      async update(id, v) {
        db.prepare(
          "UPDATE websites SET name = ?, overall_score = ?, grade = ?, evaluation = ?, evaluated_at = ? WHERE id = ?",
        ).run(v.name, v.overallScore, v.grade, v.evaluation, Date.now(), id);
      },
      async remove(id) {
        db.prepare("DELETE FROM websites WHERE id = ?").run(id);
      },
    };
  } catch {
    impl = null;
  }
}

// --- Mode 3: JSON-file fallback ---
if (!impl) {
  fs.mkdirSync(dataDir, { recursive: true });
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
    cloud: false,
    ...localShots,
    async list(limit) {
      return load().rows.slice().sort((a, b) => b.id - a.id).slice(0, limit).map(toOut);
    },
    async get(id) {
      const row = load().rows.find((r) => r.id === id);
      return row ? toOut(row) : null;
    },
    async insert(v) {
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
    async update(id, v) {
      const state = load();
      const row = state.rows.find((r) => r.id === id);
      if (!row) return;
      row.name = v.name; row.overall_score = v.overallScore; row.grade = v.grade;
      row.evaluation = v.evaluation; row.evaluated_at = Date.now();
      save(state);
    },
    async remove(id) {
      const state = load();
      state.rows = state.rows.filter((r) => r.id !== id);
      save(state);
    },
  };
}

console.log(`[uxora] Storage: ${impl.kind}`);
export const store = impl;
