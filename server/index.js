// UXora server, a small Express app.
//
// API (used by client/src/api.ts):
//   POST   /api/auth/signup              create account (name, email, password)
//   POST   /api/auth/signin              sign in (email, password)
//   POST   /api/auth/guest               continue as guest (own private library)
//   POST   /api/auth/signout             sign out
//   GET    /api/auth/me                  current user or { user: null }
//   GET    /api/websites                 list YOUR evaluated websites, newest first
//   POST   /api/websites                 add a URL, evaluate it, store it
//   POST   /api/websites/:id/re-evaluate re-run the evaluation for one entry
//   DELETE /api/websites/:id             delete one entry
//   GET    /api/health                   { ok: true }
//   GET    /api/chat/status              Ora chatbot: generative AI configured?
//   POST   /api/chat                     ask Ora (generative AI, offline fallback)
//   GET    /api/websites/:id/report.pdf  download one report as a PDF
//   GET    /api/websites/:id/screenshot  visual-evidence screenshot (PNG)
//   GET    /api/websites/:id/tour/:n     scroll-tour frame n (PNG)
//
// Local production (`npm run build` then `npm start`): this server also
// serves the built frontend from dist/client/ on the same port, one
// command, one URL: http://localhost:3001
// On Vercel, api/index.js imports this app as a serverless function and
// Vercel serves the frontend itself; nothing listens on a port there.

import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { evaluateUrl } from "./evaluate.js";
import { store, LEGACY_OWNER } from "./db.js";
import {
  hashPassword, verifyPassword, dummyPasswordHash, newUserId,
  newSessionToken, hashSessionToken, parseCookies, SESSION_COOKIE,
  SESSION_DAYS, setSessionCookie, clearSessionCookie, rateLimit, publicUser,
} from "./auth.js";
import { chatStatus, chatWithOra } from "./chat.js";
import { captureEvidence } from "./screenshot.js";
import { streamReportPdf, reportFilename } from "./reportPdf.js";

// Screenshot evidence is stored through server/db.js: files in
// data/screenshots/ locally, rows in the Turso cloud database on Vercel.

// Capture screenshot evidence for one saved site and store the marker
// metadata inside its evaluation JSON. Never fails the evaluation:
// captureEvidence itself returns "unavailable" instead of throwing.
async function attachScreenshot(id, ownerId, ev, preCaptured = null) {
  const shot = preCaptured || await captureEvidence(ev.url);
  if (shot.status === "captured") {
    await store.saveScreenshot(id, ownerId, "main", 0, shot.screenshot);
    for (let i = 0; i < shot.tourFrames.length; i++) {
      await store.saveScreenshot(id, ownerId, "tour", i, shot.tourFrames[i]);
    }
    ev.screenshot = {
      status: "captured",
      width: shot.width, height: shot.height,
      pageWidth: shot.pageWidth, pageHeight: shot.pageHeight,
      truncated: shot.truncated, markers: shot.markers,
      tourFrames: shot.tourFrames.length, capturedAt: shot.capturedAt,
    };
  } else {
    ev.screenshot = { status: "unavailable", reason: shot.reason, markers: [], tourFrames: 0 };
  }
  return ev;
}

// Fair scoring: render the page in a real browser first, then score the
// rendered DOM. Without this, React/Vue/Angular sites are judged on their
// empty HTML shell and score near-zero on things they clearly have.
// If capture fails, scoring falls back to the static HTML fetch.
async function evaluateWithEvidence(url, notes) {
  const shot = await captureEvidence(url.startsWith("http") ? url : `https://${url}`);
  const rendered = shot.renderedHtml
    ? { html: shot.renderedHtml, text: shot.renderedText || "" }
    : null;
  const ev = await evaluateUrl(url, notes, rendered);
  return { ev, shot };
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3001;

const app = express();
if (process.env.VERCEL) app.set("trust proxy", 1);
app.disable("x-powered-by");
app.use(express.json({ limit: "1mb" }));
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  next();
});

// Resolve the session cookie (if any) to req.user for every API call.
app.use(async (req, _res, next) => {
  req.user = null;
  req.sessionToken = parseCookies(req)[SESSION_COOKIE] ?? null;
  if (req.sessionToken) {
    try {
      req.user = await store.getSessionUser(hashSessionToken(req.sessionToken));
    } catch (err) {
      console.error("[uxora] session lookup failed:", err);
    }
  }
  next();
});

function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: "Please sign in or continue as guest first." });
  }
  return next();
}

async function startSession(req, res, user) {
  const token = newSessionToken();
  const expiresAt = Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000;
  await store.createSession(hashSessionToken(token), user.id, expiresAt);
  setSessionCookie(req, res, token);
}

// If ADMIN_EMAIL is set and this account's email matches it, the
// account claims every pre-auth ('legacy') website. This is how
// Hania takes ownership of sites evaluated before accounts existed
// (including rows copied in by the Turso migration script).
async function claimLegacyIfAdmin(user) {
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  if (adminEmail && user.email && user.email.toLowerCase() === adminEmail) {
    const moved = await store.transferOwner(LEGACY_OWNER, user.id);
    if (moved) console.log(`[uxora] ADMIN_EMAIL claimed ${moved} legacy website(s).`);
  }
}

const authLimit = rateLimit({ windowMs: 15 * 60 * 1000, max: 30, key: "auth" });
const evaluateLimit = rateLimit({ windowMs: 60 * 60 * 1000, max: 60, key: "evaluate" });
const chatLimit = rateLimit({ windowMs: 60 * 60 * 1000, max: 120, key: "chat" });

app.get("/api/health", (_req, res) => res.json({ ok: true, app: "UXora" }));


// --- Accounts: sign up / sign in / guest / sign out ---
// Error messages are deliberately generic so responses never reveal
// whether an email is registered.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

app.get("/api/auth/me", (req, res) => res.json({ user: publicUser(req.user) }));

app.post("/api/auth/signup", authLimit, async (req, res) => {
  try {
    const name = clean(req.body, "name", 80);
    const email = clean(req.body, "email", 254).toLowerCase();
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    if (!name) return res.status(400).json({ error: "Please enter your name." });
    if (!EMAIL_RE.test(email)) return res.status(400).json({ error: "Please enter a valid email address." });
    if (password.length < 8) return res.status(400).json({ error: "Please choose a password of at least 8 characters." });
    if (password.length > 200) return res.status(400).json({ error: "That password is too long (maximum 200 characters)." });

    const existing = await store.getUserByEmail(email);
    if (existing) {
      return res.status(400).json({ error: "We could not create that account. Try signing in instead, or use a different email." });
    }
    let user;
    try {
      user = await store.createUser({
        id: newUserId(), email, name,
        passwordHash: await hashPassword(password), isGuest: false,
      });
    } catch {
      return res.status(400).json({ error: "We could not create that account. Try signing in instead, or use a different email." });
    }
    // Signing up while browsing as a guest keeps the guest library:
    // its websites move into the new account.
    if (req.user?.isGuest) {
      await store.transferOwner(req.user.id, user.id);
      await store.deleteUserSessions(req.user.id);
    }
    await claimLegacyIfAdmin(user);
    await startSession(req, res, user);
    return res.json({ user: publicUser(user) });
  } catch (err) {
    console.error("[uxora] signup failed:", err);
    return res.status(500).json({ error: "Sign up failed. Please try again." });
  }
});

app.post("/api/auth/signin", authLimit, async (req, res) => {
  try {
    const email = clean(req.body, "email", 254).toLowerCase();
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    const user = EMAIL_RE.test(email) ? await store.getUserByEmail(email) : null;
    const ok = await verifyPassword(
      password,
      user?.passwordHash ?? (await dummyPasswordHash()),
    );
    if (!user || user.isGuest || !ok) {
      return res.status(401).json({ error: "Email or password is incorrect. Please try again." });
    }
    await claimLegacyIfAdmin(user);
    await startSession(req, res, user);
    return res.json({ user: publicUser(user) });
  } catch (err) {
    console.error("[uxora] signin failed:", err);
    return res.status(500).json({ error: "Sign in failed. Please try again." });
  }
});

app.post("/api/auth/guest", authLimit, async (req, res) => {
  try {
    // Already signed in (or already a guest): keep the same library.
    if (req.user) return res.json({ user: publicUser(req.user) });
    const guest = await store.createUser({
      id: newUserId(), email: null, name: "Guest",
      passwordHash: null, isGuest: true,
    });
    await startSession(req, res, guest);
    return res.json({ user: publicUser(guest) });
  } catch (err) {
    console.error("[uxora] guest failed:", err);
    return res.status(500).json({ error: "Guest mode failed. Please try again." });
  }
});

app.post("/api/auth/signout", async (req, res) => {
  try {
    if (req.sessionToken) await store.deleteSession(hashSessionToken(req.sessionToken));
  } catch { /* cookie is cleared either way */ }
  clearSessionCookie(req, res);
  return res.json({ ok: true });
});

app.get("/api/websites", requireAuth, async (req, res) => {
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
  res.json({ websites: await store.list(req.user.id, limit) });
});

function clean(body, field, max, fallback = "") {
  const v = typeof body?.[field] === "string" ? body[field].trim() : "";
  return (v || fallback).slice(0, max);
}

app.post("/api/websites", requireAuth, evaluateLimit, async (req, res) => {
  try {
    const url = clean(req.body, "url", 500);
    if (url.length < 3) return res.status(400).json({ error: "Please provide a website URL (at least 3 characters)." });
    const name = clean(req.body, "name", 120);
    const versionLabel = clean(req.body, "versionLabel", 40, "v1") || "v1";
    const notes = clean(req.body, "notes", 1000);

    const { ev, shot } = await evaluateWithEvidence(url, notes);
    let siteName = name || ev.pageTitle;
    if (!siteName) {
      try { siteName = new URL(ev.url).hostname.replace("www.", ""); } catch { siteName = url; }
    }
    const id = await store.insert(req.user.id, {
      url: ev.url, name: siteName, versionLabel, notes,
      overallScore: ev.summative.overall, grade: ev.summative.grade,
      evaluation: JSON.stringify(ev),
    });
    // Visual evidence: screenshot + heuristic markers (best effort).
    await attachScreenshot(id, req.user.id, ev, shot);
    await store.update(id, req.user.id, {
      name: siteName, overallScore: ev.summative.overall,
      grade: ev.summative.grade, evaluation: JSON.stringify(ev),
    });
    res.json({ id, overallScore: ev.summative.overall, grade: ev.summative.grade });
  } catch (err) {
    if (err?.code === "WEBSITE_NOT_FOUND") return res.status(400).json({ error: err.message });
    console.error("[uxora] addWebsite failed:", err);
    res.status(500).json({ error: err instanceof Error ? err.message : "Evaluation failed. Please try again." });
  }
});

app.post("/api/websites/:id/re-evaluate", requireAuth, evaluateLimit, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const site = await store.get(id, req.user.id);
    if (!site) return res.status(404).json({ error: "Website not found" });
    const { ev, shot } = await evaluateWithEvidence(site.url, site.notes);
    await attachScreenshot(id, req.user.id, ev, shot);
    await store.update(id, req.user.id, {
      name: ev.pageTitle || site.name,
      overallScore: ev.summative.overall, grade: ev.summative.grade,
      evaluation: JSON.stringify(ev),
    });
    res.json({ ok: true, overallScore: ev.summative.overall });
  } catch (err) {
    if (err?.code === "WEBSITE_NOT_FOUND") return res.status(400).json({ error: err.message });
    console.error("[uxora] reEvaluate failed:", err);
    res.status(500).json({ error: err instanceof Error ? err.message : "Re-evaluation failed." });
  }
});

app.delete("/api/websites/:id", requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  const removed = await store.remove(id, req.user.id);
  if (!removed) return res.status(404).json({ error: "Website not found" });
  return res.json({ ok: true });
});

// --- PDF report download + visual evidence (all from saved data,
//     so these work offline with no API key) ---
app.get("/api/websites/:id/report.pdf", requireAuth, async (req, res) => {
  const site = await store.get(Number(req.params.id), req.user.id);
  if (!site) return res.status(404).json({ error: "Website not found" });
  let ev = {};
  try { ev = JSON.parse(site.evaluation); } catch { /* empty report */ }
  const shot = await store.getScreenshot(site.id, req.user.id, "main", 0).catch(() => null);
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="${reportFilename(site)}"`);
  streamReportPdf(site, ev, shot, res);
});

app.get("/api/websites/:id/screenshot", requireAuth, async (req, res) => {
  const shot = await store.getScreenshot(Number(req.params.id), req.user.id, "main", 0).catch(() => null);
  if (!shot) return res.status(404).json({ error: "No screenshot captured for this website" });
  res.setHeader("Content-Type", "image/png");
  res.send(shot);
});

app.get("/api/websites/:id/tour/:n", requireAuth, async (req, res) => {
  const frame = await store.getScreenshot(Number(req.params.id), req.user.id, "tour", Number(req.params.n)).catch(() => null);
  if (!frame) return res.status(404).json({ error: "No scroll-tour frame" });
  res.setHeader("Content-Type", "image/png");
  res.send(frame);
});

// --- Ora generative AI mini chatbot (server/chat.js) ---
app.get("/api/chat/status", (_req, res) => res.json(chatStatus()));

app.post("/api/chat", requireAuth, chatLimit, async (req, res) => {
  try {
    const message = clean(req.body, "message", 2000);
    if (!message) return res.status(400).json({ error: "Please type a question for Ora." });
    const history = Array.isArray(req.body?.history) ? req.body.history : [];
    const siteId = Number(req.body?.siteId) || null;
    const site = siteId ? await store.get(siteId, req.user.id) : null;
    if (siteId && !site) return res.status(404).json({ error: "Website not found" });
    const sites = await store.list(req.user.id, 50);
    const out = await chatWithOra({ message, history, site, sites });
    res.json(out);
  } catch (err) {
    console.error("[uxora] chat failed:", err);
    res.status(500).json({ error: "Ora could not answer just now. Please try again." });
  }
});

// --- Local production: serve the built frontend (npm run build first).
// On Vercel the frontend is served by Vercel itself, so skip this. ---
const distDir = path.join(__dirname, "..", "dist", "client");
const onVercel = Boolean(process.env.VERCEL);
if (!onVercel && fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.use((req, res, next) => {
    if (req.method !== "GET" || req.path.startsWith("/api/")) return next();
    res.sendFile(path.join(distDir, "index.html"));
  });
} else if (!onVercel) {
  app.get("/", (_req, res) =>
    res
      .status(200)
      .send("UXora API is running. For the full app either run <code>npm run dev</code> (development, http://localhost:5173) or <code>npm run build</code> then restart this server (production, this port)."),
  );
}

// Exported for Vercel (api/index.js). Locally, `npm start` listens.
export default app;

const isMainModule =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMainModule && !onVercel) {
  app.listen(PORT, () => {
    console.log(`[uxora] UXora is running at http://localhost:${PORT}`);
    if (!fs.existsSync(distDir)) {
      console.log("[uxora] No production build found (dist/client). Dev UI: run `npm run dev` and open http://localhost:5173");
    }
  });
}
