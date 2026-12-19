// UXora server — a small Express app.
//
// API (used by client/src/api.ts):
//   GET    /api/websites                 list evaluated websites, newest first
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
// serves the built frontend from dist/client/ on the same port — one
// command, one URL: http://localhost:3001
// On Vercel, api/index.js imports this app as a serverless function and
// Vercel serves the frontend itself; nothing listens on a port there.

import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { evaluateUrl } from "./evaluate.js";
import { store } from "./db.js";
import { chatStatus, chatWithOra } from "./chat.js";
import { captureEvidence } from "./screenshot.js";
import { streamReportPdf, reportFilename } from "./reportPdf.js";

// Screenshot evidence is stored through server/db.js: files in
// data/screenshots/ locally, rows in the Turso cloud database on Vercel.

// Capture screenshot evidence for one saved site and store the marker
// metadata inside its evaluation JSON. Never fails the evaluation:
// captureEvidence itself returns "unavailable" instead of throwing.
async function attachScreenshot(id, ev) {
  const shot = await captureEvidence(ev.url);
  if (shot.status === "captured") {
    await store.saveScreenshot(id, "main", 0, shot.screenshot);
    for (let i = 0; i < shot.tourFrames.length; i++) {
      await store.saveScreenshot(id, "tour", i, shot.tourFrames[i]);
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

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3001;

const app = express();
app.use(express.json({ limit: "1mb" }));

app.get("/api/health", (_req, res) => res.json({ ok: true, app: "UXora" }));

app.get("/api/websites", async (req, res) => {
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
  res.json({ websites: await store.list(limit) });
});

function clean(body, field, max, fallback = "") {
  const v = typeof body?.[field] === "string" ? body[field].trim() : "";
  return (v || fallback).slice(0, max);
}

app.post("/api/websites", async (req, res) => {
  try {
    const url = clean(req.body, "url", 500);
    if (url.length < 3) return res.status(400).json({ error: "Please provide a website URL (at least 3 characters)." });
    const name = clean(req.body, "name", 120);
    const versionLabel = clean(req.body, "versionLabel", 40, "v1") || "v1";
    const notes = clean(req.body, "notes", 1000);

    const ev = await evaluateUrl(url, notes);
    let siteName = name || ev.pageTitle;
    if (!siteName) {
      try { siteName = new URL(ev.url).hostname.replace("www.", ""); } catch { siteName = url; }
    }
    const id = await store.insert({
      url: ev.url, name: siteName, versionLabel, notes,
      overallScore: ev.summative.overall, grade: ev.summative.grade,
      evaluation: JSON.stringify(ev),
    });
    // Visual evidence: screenshot + heuristic markers (best effort).
    await attachScreenshot(id, ev);
    await store.update(id, {
      name: siteName, overallScore: ev.summative.overall,
      grade: ev.summative.grade, evaluation: JSON.stringify(ev),
    });
    res.json({ id, overallScore: ev.summative.overall, grade: ev.summative.grade });
  } catch (err) {
    console.error("[uxora] addWebsite failed:", err);
    res.status(500).json({ error: err instanceof Error ? err.message : "Evaluation failed. Please try again." });
  }
});

app.post("/api/websites/:id/re-evaluate", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const site = await store.get(id);
    if (!site) return res.status(404).json({ error: "Website not found" });
    const ev = await evaluateUrl(site.url, site.notes);
    await attachScreenshot(id, ev);
    await store.update(id, {
      name: ev.pageTitle || site.name,
      overallScore: ev.summative.overall, grade: ev.summative.grade,
      evaluation: JSON.stringify(ev),
    });
    res.json({ ok: true, overallScore: ev.summative.overall });
  } catch (err) {
    console.error("[uxora] reEvaluate failed:", err);
    res.status(500).json({ error: err instanceof Error ? err.message : "Re-evaluation failed." });
  }
});

app.delete("/api/websites/:id", async (req, res) => {
  const id = Number(req.params.id);
  await store.remove(id);
  // Remove its screenshot evidence too (best effort).
  try { await store.deleteScreenshots(id); } catch { /* none captured */ }
  res.json({ ok: true });
});

// --- PDF report download + visual evidence (all from saved data,
//     so these work offline with no API key) ---
app.get("/api/websites/:id/report.pdf", async (req, res) => {
  const site = await store.get(Number(req.params.id));
  if (!site) return res.status(404).json({ error: "Website not found" });
  let ev = {};
  try { ev = JSON.parse(site.evaluation); } catch { /* empty report */ }
  const shot = await store.getScreenshot(site.id, "main", 0).catch(() => null);
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="${reportFilename(site)}"`);
  streamReportPdf(site, ev, shot, res);
});

app.get("/api/websites/:id/screenshot", async (req, res) => {
  const shot = await store.getScreenshot(Number(req.params.id), "main", 0).catch(() => null);
  if (!shot) return res.status(404).json({ error: "No screenshot captured for this website" });
  res.setHeader("Content-Type", "image/png");
  res.send(shot);
});

app.get("/api/websites/:id/tour/:n", async (req, res) => {
  const frame = await store.getScreenshot(Number(req.params.id), "tour", Number(req.params.n)).catch(() => null);
  if (!frame) return res.status(404).json({ error: "No scroll-tour frame" });
  res.setHeader("Content-Type", "image/png");
  res.send(frame);
});

// --- Ora generative AI mini chatbot (server/chat.js) ---
app.get("/api/chat/status", (_req, res) => res.json(chatStatus()));

app.post("/api/chat", async (req, res) => {
  try {
    const message = clean(req.body, "message", 2000);
    if (!message) return res.status(400).json({ error: "Please type a question for Ora." });
    const history = Array.isArray(req.body?.history) ? req.body.history : [];
    const siteId = Number(req.body?.siteId) || null;
    const site = siteId ? await store.get(siteId) : null;
    const sites = await store.list(50);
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
