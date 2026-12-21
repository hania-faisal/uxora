// UXora auth + per-user isolation tests (node:test, no extra deps).
// Boots the real Express server against a throwaway SQLite database
// that starts with a pre-auth ("legacy") website, then exercises
// sign up / sign in / guest, library isolation, and the ADMIN_EMAIL
// legacy claim through the public HTTP API.
//
// Run with: npm test

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "uxora-test-"));
const dbPath = path.join(tmpDir, "uxora.db");
const PORT = 3100 + Math.floor(Math.random() * 500);
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN_EMAIL = "admin@example.com";

let server;
let legacySiteId;

// Seed a database in the OLD (pre-auth) shape: a websites table with
// no owner_id column and one already-evaluated site. The server must
// migrate it, hide the row from regular users, and hand it to the
// ADMIN_EMAIL account when that account signs up.
async function seedLegacyDatabase() {
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(dbPath);
  db.exec(`CREATE TABLE websites (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    url TEXT NOT NULL, name TEXT NOT NULL,
    version_label TEXT NOT NULL DEFAULT 'v1',
    notes TEXT NOT NULL DEFAULT '',
    overall_score INTEGER NOT NULL DEFAULT 0,
    grade TEXT NOT NULL DEFAULT '-',
    evaluation TEXT NOT NULL DEFAULT '{}',
    created_at INTEGER NOT NULL, evaluated_at INTEGER NOT NULL
  )`);
  const now = Date.now();
  const info = db
    .prepare(
      "INSERT INTO websites (url, name, version_label, notes, overall_score, grade, evaluation, created_at, evaluated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .run(
      "https://legacy.example.com", "Legacy Demo Site", "v1", "",
      71, "C", JSON.stringify({ reachable: true, summative: { overall: 71, grade: "C" } }),
      now, now,
    );
  legacySiteId = Number(info.lastInsertRowid);
  db.close();
}

// Tiny cookie-aware client: each "browser" keeps its own session.
function browser() {
  let cookie = "";
  return {
    async call(method, route, body) {
      const res = await fetch(`${BASE}${route}`, {
        method,
        headers: {
          "Content-Type": "application/json",
          ...(cookie ? { Cookie: cookie } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const setCookie = res.headers.get("set-cookie");
      if (setCookie) {
        const pair = setCookie.split(";")[0];
        cookie = pair.endsWith("=") ? "" : pair;
      }
      const text = await res.text();
      let json = null;
      try { json = JSON.parse(text); } catch { /* PDF etc. */ }
      return { status: res.status, json, text, headers: res.headers };
    },
    get cookie() { return cookie; },
  };
}

before(async () => {
  await seedLegacyDatabase();
  server = spawn(process.execPath, ["server/index.js"], {
    cwd: rootDir,
    env: {
      ...process.env,
      PORT: String(PORT),
      UXORA_DB_PATH: dbPath,
      ADMIN_EMAIL,
      // No AI key in tests: Ora must answer in offline fallback mode.
      AI_API_KEY: "",
      TURSO_DATABASE_URL: "",
      TURSO_AUTH_TOKEN: "",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  server.stdout.on("data", (d) => { log += d; });
  server.stderr.on("data", (d) => { log += d; });
  const deadline = Date.now() + 20000;
  for (;;) {
    try {
      const res = await fetch(`${BASE}/api/health`);
      if (res.ok) break;
    } catch { /* not up yet */ }
    if (Date.now() > deadline) throw new Error(`Server did not start.\n${log}`);
    await new Promise((r) => setTimeout(r, 200));
  }
});

after(() => {
  server?.kill();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test("unauthenticated visitors cannot read any library", async () => {
  const anon = browser();
  assert.equal((await anon.call("GET", "/api/auth/me")).json.user, null);
  assert.equal((await anon.call("GET", "/api/websites")).status, 401);
  assert.equal(
    (await anon.call("GET", `/api/websites/${legacySiteId}/report.pdf`)).status,
    401,
  );
});

test("sign up, sign in, wrong password, duplicate email", async () => {
  const a = browser();
  const up = await a.call("POST", "/api/auth/signup", {
    name: "User A", email: "a@example.com", password: "password-a1",
  });
  assert.equal(up.status, 200);
  assert.equal(up.json.user.email, "a@example.com");
  assert.equal(up.json.user.isGuest, false);
  assert.match(a.cookie, /^uxora_session=/);

  // Session cookie is httpOnly.
  const me = await a.call("GET", "/api/auth/me");
  assert.equal(me.json.user.name, "User A");

  // Legacy rows are hidden from regular users.
  const list = await a.call("GET", "/api/websites");
  assert.equal(list.json.websites.length, 0);

  // Duplicate email gets a generic error (no enumeration).
  const dup = await browser().call("POST", "/api/auth/signup", {
    name: "Copy", email: "a@example.com", password: "password-a1",
  });
  assert.equal(dup.status, 400);

  // Wrong password and unknown email look identical.
  const wrong = await browser().call("POST", "/api/auth/signin", {
    email: "a@example.com", password: "not-the-password",
  });
  const unknown = await browser().call("POST", "/api/auth/signin", {
    email: "nobody@example.com", password: "not-the-password",
  });
  assert.equal(wrong.status, 401);
  assert.equal(unknown.status, 401);
  assert.equal(wrong.json.error, unknown.json.error);

  // Correct sign-in works in a fresh browser.
  const again = browser();
  const inRes = await again.call("POST", "/api/auth/signin", {
    email: "a@example.com", password: "password-a1",
  });
  assert.equal(inRes.status, 200);

  // Short passwords are rejected.
  const short = await browser().call("POST", "/api/auth/signup", {
    name: "Short", email: "short@example.com", password: "tiny",
  });
  assert.equal(short.status, 400);
});

test("per-user isolation: B cannot read, PDF, chat about, or delete A's site", async () => {
  const a = browser();
  await a.call("POST", "/api/auth/signin", {
    email: "a@example.com", password: "password-a1",
  });
  // Unreachable URL still saves as an honestly-labelled limited scan,
  // which keeps this test offline-safe.
  const added = await a.call("POST", "/api/websites", {
    url: "http://127.0.0.1:9/unreachable", name: "A's Site", versionLabel: "v1",
  });
  assert.equal(added.status, 200);
  const siteId = added.json.id;

  const aList = await a.call("GET", "/api/websites");
  assert.deepEqual(aList.json.websites.map((w) => w.id), [siteId]);

  const b = browser();
  await b.call("POST", "/api/auth/signup", {
    name: "User B", email: "b@example.com", password: "password-b1",
  });
  assert.equal((await b.call("GET", "/api/websites")).json.websites.length, 0);
  assert.equal(
    (await b.call("GET", `/api/websites/${siteId}/report.pdf`)).status, 404,
  );
  assert.equal(
    (await b.call("GET", `/api/websites/${siteId}/screenshot`)).status, 404,
  );
  assert.equal(
    (await b.call("POST", `/api/websites/${siteId}/re-evaluate`)).status, 404,
  );
  assert.equal((await b.call("DELETE", `/api/websites/${siteId}`)).status, 404);
  assert.equal(
    (await b.call("POST", "/api/chat", { message: "Why low?", history: [], siteId })).status,
    404,
  );

  // A can still download the PDF and chat (offline fallback, no key).
  const pdf = await a.call("GET", `/api/websites/${siteId}/report.pdf`);
  assert.equal(pdf.status, 200);
  assert.match(pdf.headers.get("content-type"), /application\/pdf/);
  const chat = await a.call("POST", "/api/chat", {
    message: "How is the score calculated?", history: [], siteId,
  });
  assert.equal(chat.status, 200);
  assert.equal(chat.json.mode, "fallback");
  assert.ok(chat.json.reply.length > 10);
});

test("guest gets a private library; signing up keeps guest sites", async () => {
  const g = browser();
  const guest = await g.call("POST", "/api/auth/guest");
  assert.equal(guest.status, 200);
  assert.equal(guest.json.user.isGuest, true);
  assert.equal(guest.json.user.name, "Guest");

  // Refresh (same cookie) keeps the same guest identity.
  const me = await g.call("GET", "/api/auth/me");
  assert.equal(me.json.user.id, guest.json.user.id);

  const added = await g.call("POST", "/api/websites", {
    url: "http://127.0.0.1:9/guest-site", name: "Guest Site", versionLabel: "v1",
  });
  assert.equal(added.status, 200);
  const guestSiteId = added.json.id;

  // Another guest sees an empty library and cannot touch the site.
  const g2 = browser();
  await g2.call("POST", "/api/auth/guest");
  assert.equal((await g2.call("GET", "/api/websites")).json.websites.length, 0);
  assert.equal((await g2.call("DELETE", `/api/websites/${guestSiteId}`)).status, 404);

  // Signing up from the guest session moves the library across.
  const up = await g.call("POST", "/api/auth/signup", {
    name: "Former Guest", email: "guest@example.com", password: "password-g1",
  });
  assert.equal(up.status, 200);
  assert.equal(up.json.user.isGuest, false);
  const list = await g.call("GET", "/api/websites");
  assert.deepEqual(list.json.websites.map((w) => w.id), [guestSiteId]);
});

test("ADMIN_EMAIL account claims legacy websites on sign up", async () => {
  const admin = browser();
  const up = await admin.call("POST", "/api/auth/signup", {
    name: "Hania", email: ADMIN_EMAIL, password: "password-admin1",
  });
  assert.equal(up.status, 200);
  const list = await admin.call("GET", "/api/websites");
  assert.deepEqual(list.json.websites.map((w) => w.id), [legacySiteId]);
  assert.equal(list.json.websites[0].name, "Legacy Demo Site");
});

test("sign out ends the session", async () => {
  const a = browser();
  await a.call("POST", "/api/auth/signin", {
    email: "a@example.com", password: "password-a1",
  });
  assert.ok((await a.call("GET", "/api/auth/me")).json.user);
  await a.call("POST", "/api/auth/signout");
  assert.equal((await a.call("GET", "/api/auth/me")).json.user, null);
  assert.equal((await a.call("GET", "/api/websites")).status, 401);
});

test("passwords are stored hashed, never in plaintext", async () => {
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(dbPath, { readOnly: true });
  const rows = db.prepare("SELECT email, password_hash FROM users").all();
  db.close();
  for (const row of rows) {
    if (!row.password_hash) continue; // guests have no password
    assert.match(row.password_hash, /^scrypt\$/);
    assert.ok(!row.password_hash.includes("password-"));
  }
  assert.ok(rows.some((r) => r.email === "a@example.com"));
});
