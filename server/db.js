// UXora storage — accounts, sessions, per-user website libraries and
// screenshot evidence.
//
// Three modes, chosen automatically:
//   1. Turso / libSQL cloud database — when TURSO_DATABASE_URL is set
//      (the mode for Vercel, whose filesystem is ephemeral).
//   2. Local SQLite through Node's built-in `node:sqlite` (Node 22+),
//      database at data/uxora.db, screenshots as files in
//      data/screenshots/. The normal local mode.
//   3. JSON-file fallback (data/db.json) if node:sqlite is missing.
//
// Per-user isolation: every website and screenshot row carries an
// `owner_id`. Every read/write below is scoped to an owner, so one
// user can never list, read, update, delete or download another
// user's site — even by guessing its numeric id. Rows created before
// accounts existed get owner_id 'legacy' and stay hidden until the
// ADMIN_EMAIL account claims them (see server/index.js).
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

export const LEGACY_OWNER = "legacy";

const CREATE_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE,
    name TEXT NOT NULL DEFAULT '',
    password_hash TEXT,
    is_guest INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS websites (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id TEXT NOT NULL DEFAULT 'legacy',
    url TEXT NOT NULL,
    name TEXT NOT NULL,
    version_label TEXT NOT NULL DEFAULT 'v1',
    notes TEXT NOT NULL DEFAULT '',
    overall_score INTEGER NOT NULL DEFAULT 0,
    grade TEXT NOT NULL DEFAULT '-',
    evaluation TEXT NOT NULL DEFAULT '{}',
    created_at INTEGER NOT NULL,
    evaluated_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS screenshots (
    site_id INTEGER NOT NULL,
    owner_id TEXT NOT NULL DEFAULT 'legacy',
    kind TEXT NOT NULL,
    idx INTEGER NOT NULL DEFAULT 0,
    data BLOB NOT NULL,
    PRIMARY KEY (site_id, kind, idx)
  )`,
  // (owner index is created after the migration below, so databases
  // created before owner_id existed do not fail here)
  `CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions (user_id)`,
];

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

function userOut(r) {
  if (!r) return null;
  return {
    id: String(r.id),
    email: r.email ?? null,
    name: r.name ?? "",
    passwordHash: r.password_hash ?? null,
    isGuest: Number(r.is_guest) === 1,
    created_at: new Date(Number(r.created_at)).toISOString(),
  };
}

// Local screenshot files (SQLite and JSON modes). Ownership is checked
// against the websites table before any file is served or deleted.
const localShots = {
  async saveScreenshotFile(id, kind, idx, buffer) {
    fs.mkdirSync(shotsDir, { recursive: true });
    fs.writeFileSync(kind === "tour" ? tourFile(id, idx) : shotFile(id), buffer);
  },
  async getScreenshotFile(id, kind, idx) {
    const file = kind === "tour" ? tourFile(id, idx) : shotFile(id);
    try { return fs.readFileSync(file); } catch { return null; }
  },
  async deleteScreenshotFiles(id) {
    try { fs.unlinkSync(shotFile(id)); } catch { /* none captured */ }
    for (let i = 0; i < 12; i++) {
      try { fs.unlinkSync(tourFile(id, i)); } catch { break; }
    }
  },
};

// Shared SQL implementation for Turso/libSQL and local SQLite.
// `run(sql, args)` must resolve to { rows, lastInsertRowid, changes }.
function sqlStore(run, { kind, cloud }) {
  let ready = null;
  const ensure = () => {
    if (!ready) {
      ready = (async () => {
        for (const sql of CREATE_STATEMENTS) await run(sql);
        // Migration for databases created before accounts existed:
        // add owner_id to pre-existing tables. Existing rows default
        // to 'legacy' and stay hidden until claimed by ADMIN_EMAIL.
        for (const table of ["websites", "screenshots"]) {
          const { rows } = await run(`PRAGMA table_info(${table})`);
          const cols = rows.map((r) => r.name);
          if (!cols.includes("owner_id")) {
            await run(
              `ALTER TABLE ${table} ADD COLUMN owner_id TEXT NOT NULL DEFAULT 'legacy'`,
            );
          }
        }
        await run(
          "CREATE INDEX IF NOT EXISTS idx_websites_owner ON websites (owner_id, id)",
        );
      })();
    }
    return ready;
  };

  const store = {
    kind,
    cloud,

    // --- accounts & sessions ---
    async createUser({ id, email, name, passwordHash, isGuest }) {
      await ensure();
      await run(
        "INSERT INTO users (id, email, name, password_hash, is_guest, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        [id, email ?? null, name ?? "", passwordHash ?? null, isGuest ? 1 : 0, Date.now()],
      );
      return store.getUserById(id);
    },
    async getUserByEmail(email) {
      await ensure();
      const { rows } = await run("SELECT * FROM users WHERE email = ?", [email]);
      return userOut(rows[0]);
    },
    async getUserById(id) {
      await ensure();
      const { rows } = await run("SELECT * FROM users WHERE id = ?", [id]);
      return userOut(rows[0]);
    },
    async createSession(tokenHash, userId, expiresAt) {
      await ensure();
      await run(
        "INSERT OR REPLACE INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)",
        [tokenHash, userId, expiresAt, Date.now()],
      );
    },
    async getSessionUser(tokenHash) {
      await ensure();
      const { rows } = await run(
        `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ? AND s.expires_at > ?`,
        [tokenHash, Date.now()],
      );
      return userOut(rows[0]);
    },
    async deleteSession(tokenHash) {
      await ensure();
      await run("DELETE FROM sessions WHERE token_hash = ?", [tokenHash]);
    },
    async deleteUserSessions(userId) {
      await ensure();
      await run("DELETE FROM sessions WHERE user_id = ?", [userId]);
    },
    // Move every website + screenshot from one owner to another.
    // Used for the ADMIN_EMAIL legacy claim and for keeping a guest's
    // library when that guest signs up for a real account.
    async transferOwner(fromOwnerId, toOwnerId) {
      await ensure();
      const a = await run("UPDATE websites SET owner_id = ? WHERE owner_id = ?", [
        toOwnerId, fromOwnerId,
      ]);
      await run("UPDATE screenshots SET owner_id = ? WHERE owner_id = ?", [
        toOwnerId, fromOwnerId,
      ]);
      return a.changes ?? 0;
    },

    // --- websites (always owner-scoped) ---
    async list(ownerId, limit) {
      await ensure();
      const { rows } = await run(
        "SELECT * FROM websites WHERE owner_id = ? ORDER BY id DESC LIMIT ?",
        [ownerId, limit],
      );
      return rows.map(toOut);
    },
    async get(id, ownerId) {
      await ensure();
      const { rows } = await run(
        "SELECT * FROM websites WHERE id = ? AND owner_id = ?",
        [id, ownerId],
      );
      return rows[0] ? toOut(rows[0]) : null;
    },
    async insert(ownerId, v) {
      await ensure();
      const now = Date.now();
      const rs = await run(
        "INSERT INTO websites (owner_id, url, name, version_label, notes, overall_score, grade, evaluation, created_at, evaluated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [ownerId, v.url, v.name, v.versionLabel, v.notes, v.overallScore, v.grade, v.evaluation, now, now],
      );
      return Number(rs.lastInsertRowid);
    },
    async update(id, ownerId, v) {
      await ensure();
      const rs = await run(
        "UPDATE websites SET name = ?, overall_score = ?, grade = ?, evaluation = ?, evaluated_at = ? WHERE id = ? AND owner_id = ?",
        [v.name, v.overallScore, v.grade, v.evaluation, Date.now(), id, ownerId],
      );
      return (rs.changes ?? 0) > 0;
    },
    async remove(id, ownerId) {
      await ensure();
      const rs = await run("DELETE FROM websites WHERE id = ? AND owner_id = ?", [
        id, ownerId,
      ]);
      if ((rs.changes ?? 0) === 0) return false;
      await store.deleteScreenshots(id, ownerId);
      return true;
    },

    // --- screenshot evidence (owner-scoped) ---
    async saveScreenshot(id, ownerId, kind, idx, buffer) {
      await ensure();
      if (cloud) {
        await run(
          "INSERT OR REPLACE INTO screenshots (site_id, owner_id, kind, idx, data) VALUES (?, ?, ?, ?, ?)",
          [id, ownerId, kind, idx, new Uint8Array(buffer)],
        );
      } else {
        await localShots.saveScreenshotFile(id, kind, idx, buffer);
      }
    },
    async getScreenshot(id, ownerId, kind, idx) {
      await ensure();
      // Never serve evidence for a site the caller does not own.
      const site = await store.get(id, ownerId);
      if (!site) return null;
      if (cloud) {
        const { rows } = await run(
          "SELECT data FROM screenshots WHERE site_id = ? AND owner_id = ? AND kind = ? AND idx = ?",
          [id, ownerId, kind, idx],
        );
        const data = rows[0]?.data;
        if (!data) return null;
        return Buffer.from(data instanceof ArrayBuffer ? new Uint8Array(data) : data);
      }
      return localShots.getScreenshotFile(id, kind, idx);
    },
    async deleteScreenshots(id, ownerId) {
      await ensure();
      if (cloud) {
        await run("DELETE FROM screenshots WHERE site_id = ? AND owner_id = ?", [
          id, ownerId,
        ]);
      } else {
        await localShots.deleteScreenshotFiles(id);
      }
    },
  };
  return store;
}

let impl = null;

// --- Mode 1: Turso / libSQL cloud (Vercel) ---
const tursoUrl = process.env.TURSO_DATABASE_URL?.trim();
if (tursoUrl) {
  const { createClient } = await import("@libsql/client");
  const client = createClient({
    url: tursoUrl,
    authToken: process.env.TURSO_AUTH_TOKEN?.trim() || undefined,
  });
  impl = sqlStore(
    async (sql, args = []) => {
      const rs = await client.execute({ sql, args });
      return {
        rows: rs.rows,
        lastInsertRowid: rs.lastInsertRowid,
        changes: rs.rowsAffected,
      };
    },
    { kind: "Turso / libSQL cloud database", cloud: true },
  );
}

// --- Mode 2: local SQLite ---
// UXORA_FORCE_JSON=1 skips SQLite (used by tests of the fallback).
if (!impl && process.env.UXORA_FORCE_JSON !== "1") {
  try {
    fs.mkdirSync(dataDir, { recursive: true });
    const dbPath = process.env.UXORA_DB_PATH
      ? path.resolve(process.env.UXORA_DB_PATH)
      : path.join(dataDir, "uxora.db");
    const { DatabaseSync } = await import("node:sqlite");
    const db = new DatabaseSync(dbPath);
    impl = sqlStore(
      async (sql, args = []) => {
        const stmt = db.prepare(sql);
        if (/^\s*(SELECT|PRAGMA)/i.test(sql)) {
          return { rows: stmt.all(...args), changes: 0 };
        }
        const info = stmt.run(...args);
        return {
          rows: [],
          lastInsertRowid: info.lastInsertRowid,
          changes: Number(info.changes),
        };
      },
      { kind: `SQLite (${dbPath})`, cloud: false },
    );
  } catch {
    impl = null;
  }
}

// --- Mode 3: JSON-file fallback ---
if (!impl) {
  fs.mkdirSync(dataDir, { recursive: true });
  const jsonPath = process.env.UXORA_JSON_PATH
    ? path.resolve(process.env.UXORA_JSON_PATH)
    : path.join(dataDir, "db.json");
  const load = () => {
    try {
      const state = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
      state.nextId = state.nextId ?? 1;
      state.rows = state.rows ?? [];
      state.users = state.users ?? [];
      state.sessions = state.sessions ?? [];
      // Pre-auth rows become 'legacy' (hidden until claimed).
      for (const row of state.rows) row.owner_id = row.owner_id ?? LEGACY_OWNER;
      return state;
    } catch {
      return { nextId: 1, rows: [], users: [], sessions: [] };
    }
  };
  const save = (state) => fs.writeFileSync(jsonPath, JSON.stringify(state, null, 2));
  const findUser = (state, pred) => state.users.find(pred) ?? null;

  impl = {
    kind: `JSON file (${jsonPath}) — node:sqlite not available on this Node version`,
    cloud: false,
    async createUser({ id, email, name, passwordHash, isGuest }) {
      const state = load();
      if (email && state.users.some((u) => u.email === email)) {
        throw new Error("UNIQUE constraint failed: users.email");
      }
      const row = {
        id, email: email ?? null, name: name ?? "",
        password_hash: passwordHash ?? null, is_guest: isGuest ? 1 : 0,
        created_at: Date.now(),
      };
      state.users.push(row);
      save(state);
      return userOut(row);
    },
    async getUserByEmail(email) {
      return userOut(findUser(load(), (u) => u.email === email));
    },
    async getUserById(id) {
      return userOut(findUser(load(), (u) => u.id === id));
    },
    async createSession(tokenHash, userId, expiresAt) {
      const state = load();
      state.sessions = state.sessions.filter((s) => s.token_hash !== tokenHash);
      state.sessions.push({
        token_hash: tokenHash, user_id: userId,
        expires_at: expiresAt, created_at: Date.now(),
      });
      save(state);
    },
    async getSessionUser(tokenHash) {
      const state = load();
      const session = state.sessions.find(
        (s) => s.token_hash === tokenHash && s.expires_at > Date.now(),
      );
      if (!session) return null;
      return userOut(findUser(state, (u) => u.id === session.user_id));
    },
    async deleteSession(tokenHash) {
      const state = load();
      state.sessions = state.sessions.filter((s) => s.token_hash !== tokenHash);
      save(state);
    },
    async deleteUserSessions(userId) {
      const state = load();
      state.sessions = state.sessions.filter((s) => s.user_id !== userId);
      save(state);
    },
    async transferOwner(fromOwnerId, toOwnerId) {
      const state = load();
      let moved = 0;
      for (const row of state.rows) {
        if (row.owner_id === fromOwnerId) { row.owner_id = toOwnerId; moved++; }
      }
      save(state);
      return moved;
    },
    async list(ownerId, limit) {
      return load().rows
        .filter((r) => r.owner_id === ownerId)
        .slice().sort((a, b) => b.id - a.id).slice(0, limit).map(toOut);
    },
    async get(id, ownerId) {
      const row = load().rows.find((r) => r.id === id && r.owner_id === ownerId);
      return row ? toOut(row) : null;
    },
    async insert(ownerId, v) {
      const state = load();
      const now = Date.now();
      const row = {
        id: state.nextId++, owner_id: ownerId,
        url: v.url, name: v.name, version_label: v.versionLabel, notes: v.notes,
        overall_score: v.overallScore, grade: v.grade, evaluation: v.evaluation,
        created_at: now, evaluated_at: now,
      };
      state.rows.push(row);
      save(state);
      return row.id;
    },
    async update(id, ownerId, v) {
      const state = load();
      const row = state.rows.find((r) => r.id === id && r.owner_id === ownerId);
      if (!row) return false;
      row.name = v.name; row.overall_score = v.overallScore; row.grade = v.grade;
      row.evaluation = v.evaluation; row.evaluated_at = Date.now();
      save(state);
      return true;
    },
    async remove(id, ownerId) {
      const state = load();
      const before = state.rows.length;
      state.rows = state.rows.filter(
        (r) => !(r.id === id && r.owner_id === ownerId),
      );
      if (state.rows.length === before) return false;
      save(state);
      await localShots.deleteScreenshotFiles(id);
      return true;
    },
    async saveScreenshot(id, _ownerId, kind, idx, buffer) {
      await localShots.saveScreenshotFile(id, kind, idx, buffer);
    },
    async getScreenshot(id, ownerId, kind, idx) {
      const site = await impl.get(id, ownerId);
      if (!site) return null;
      return localShots.getScreenshotFile(id, kind, idx);
    },
    async deleteScreenshots(id, _ownerId) {
      await localShots.deleteScreenshotFiles(id);
    },
  };
}

console.log(`[uxora] Storage: ${impl.kind}`);
export const store = impl;
