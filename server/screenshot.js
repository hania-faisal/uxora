// UXora visual evidence — real rendered screenshots with heuristic markers.
//
// During evaluation (which already needs internet to fetch the page),
// UXora also opens the page in a real browser — the Chrome or Edge
// already installed on the computer, driven by puppeteer-core. That
// avoids downloading a huge bundled Chromium: we just borrow the
// browser that is already there. If no browser is found, or capture
// fails for any reason, evaluation still succeeds and the report
// simply says screenshot evidence is unavailable.
//
// What is captured:
//   - one full-page screenshot (height capped, see MAX_HEIGHT)
//   - numbered markers: bounding boxes of elements that matter for
//     Nielsen heuristics (nav, headings, search/help, buttons, form
//     fields, images without alt text, generic "click here" links...)
//   - a short scroll tour: a few viewport screenshots taken while
//     scrolling down the page (honestly labelled a scroll tour,
//     not a video recording)
//
// Screenshots are stored through server/db.js (files in
// data/screenshots/ locally, cloud-database rows on Vercel) and work
// fully offline afterwards locally, like the rest of the saved report.
//
// On Vercel there is no installed Chrome/Edge, so UXora uses
// @sparticuz/chromium — a Chromium build packaged for serverless
// functions. It is only loaded when process.env.VERCEL is set, so
// local Windows behaviour is unchanged.

import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const MAX_HEIGHT = 3200; // cap full-page screenshot height (px)
const VIEWPORT = { width: 1280, height: 800 };

// Find an installed Chrome/Edge. CHROME_PATH in .env wins.
export function findBrowser() {
  const fromEnv = process.env.CHROME_PATH?.trim();
  if (fromEnv && fs.existsSync(fromEnv)) return fromEnv;

  const home = os.homedir();
  const candidates = [
    // Windows — Chrome, then Edge (Edge ships with Windows)
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    path.join(home, "AppData\\Local\\Google\\Chrome\\Application\\chrome.exe"),
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    // macOS
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    // Linux
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/microsoft-edge",
    "/snap/bin/chromium",
  ];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

// This function runs INSIDE the evaluated page (in the browser), so it
// must be self-contained. It collects bounding boxes for elements that
// are evidence for specific Nielsen heuristics.
function collectMarkersInPage(maxHeight) {
  const markers = [];
  const seen = new Set();
  function box(el) {
    const r = el.getBoundingClientRect();
    return {
      x: Math.round(r.left + window.scrollX),
      y: Math.round(r.top + window.scrollY),
      w: Math.round(r.width),
      h: Math.round(r.height),
    };
  }
  function visible(el) {
    const r = el.getBoundingClientRect();
    const style = window.getComputedStyle(el);
    return r.width >= 8 && r.height >= 8 && style.visibility !== "hidden" && style.display !== "none";
  }
  function add(el, heuristicId, heuristic, status, label, evidence, fix) {
    if (!el || markers.length >= 18 || !visible(el)) return;
    const b = box(el);
    if (b.y > maxHeight) return; // below the captured area
    const key = `${b.x},${b.y},${b.w},${b.h}`;
    if (seen.has(key)) return;
    seen.add(key);
    markers.push({ ...b, heuristicId, heuristic, status, label, evidence, fix });
  }
  const text = (el) => (el.innerText || el.getAttribute("aria-label") || "").trim().replace(/\s+/g, " ").slice(0, 60);

  // Issues first, so they win a marker slot over "good" evidence.
  document.querySelectorAll("img:not([alt]), img[alt='']").forEach((img) =>
    add(img, "h6", "Recognition Rather Than Recall", "issue", "Image without alt text",
      "This image has no alt text, so screen-reader users get no description and the image cannot be recognised by its label.",
      "Add a short alt description, e.g. alt=\"Students in the HCI lab\"."));
  document.querySelectorAll("a").forEach((a) => {
    if (/^(click here|here|read more|learn more|more)$/i.test(text(a)))
      add(a, "h2", "Match Between System & Real World", "issue", `Generic link: "${text(a)}"`,
        "The link text does not say where it goes, so users must guess from context.",
        "Rename it to describe the destination, e.g. \"Download fee structure (PDF)\".");
  });
  document.querySelectorAll("input, select, textarea").forEach((input) => {
    const id = input.getAttribute("id");
    const labelled = (id && document.querySelector(`label[for="${id}"]`)) || input.closest("label") || input.getAttribute("aria-label");
    if (!labelled && input.type !== "hidden" && input.type !== "submit" && input.type !== "button")
      add(input, "h5", "Error Prevention", "issue", "Form field without a label",
        "This field has no visible label, so users may enter the wrong thing and only find out after submitting.",
        "Add a permanent label above the field plus a format hint, e.g. DD/MM/YYYY.");
  });

  // Positive / orientation evidence.
  add(document.querySelector("header"), "h1", "Visibility of System Status", "good", "Header",
    "A header landmark helps users see where they are and what site this is.",
    "Keep the site name/logo and main actions here on every page.");
  add(document.querySelector("nav"), "h1", "Visibility of System Status", "good", "Navigation",
    "Visible navigation shows the main sections and the user's current location.",
    "Highlight the current section so users always know where they are.");
  add(document.querySelector("h1"), "h8", "Aesthetic & Minimalist Design", "good", "Main heading (H1)",
    "One clear main heading gives the page a single focal point.",
    "Keep exactly one H1 and a clear heading scale below it.");
  document.querySelectorAll("input[type='search'], [role='search'], form[action*='search' i]").forEach((el) =>
    add(el, "h7", "Flexibility & Efficiency of Use", "good", "Search",
      "Search lets experienced users jump straight to what they need.",
      "Keep search visible and forgiving of typos."));
  document.querySelectorAll("a, button").forEach((el) => {
    if (/^(help|faq|support|contact)/i.test(text(el)))
      add(el, "h10", "Help & Documentation", "good", `Help route: "${text(el)}"`,
        "A visible help/contact route means users can get unstuck.",
        "Keep help findable in under 10 seconds from any page.");
  });
  document.querySelectorAll("button, a[class*='btn' i], input[type='submit']").forEach((el, i) => {
    if (i < 3)
      add(el, "h3", "User Control & Freedom", "info", `Action: "${text(el) || el.value || "button"}"`,
        "A clear action button. Check there is also a way back/cancel from the flow it starts.",
        "Pair every main action with a clear exit: Back, Cancel or Undo.");
  });
  add(document.querySelector("main"), "h4", "Consistency & Standards", "info", "Main content landmark",
    "A <main> landmark follows web standards and helps assistive technology skip to the content.",
    "Use header/nav/main/footer landmarks consistently on every page.");
  add(document.querySelector("footer"), "h10", "Help & Documentation", "info", "Footer",
    "The footer is where users expect contact, help and policy links.",
    "Put help/contact links in the footer on every page.");

  return {
    markers,
    pageWidth: Math.max(document.documentElement.scrollWidth, window.innerWidth),
    pageHeight: Math.max(document.documentElement.scrollHeight, document.body?.scrollHeight || 0),
  };
}

// Capture screenshot + markers + scroll-tour frames for one URL.
// Never throws: returns { status: "unavailable", reason } on any failure.
export async function captureEvidence(url) {
  const onVercel = Boolean(process.env.VERCEL);
  let browser;
  let renderedHtml = "";
  let renderedText = "";
  try {
    const puppeteer = (await import("puppeteer-core")).default;
    let executablePath;
    let launchArgs = ["--no-sandbox", "--disable-dev-shm-usage"];
    let headless = true;
    if (onVercel) {
      // Serverless Chromium (decompresses into /tmp on cold start).
      const chromium = (await import("@sparticuz/chromium")).default;
      executablePath = await chromium.executablePath();
      launchArgs = [...chromium.args, "--disable-dev-shm-usage"];
      headless = "shell";
    } else {
      executablePath = findBrowser();
      if (!executablePath) {
        return {
          status: "unavailable",
          reason:
            "No Chrome or Edge browser was found on this computer, so no screenshot was captured. " +
            "Install Google Chrome, or set CHROME_PATH in .env to your browser's .exe path, then re-evaluate.",
        };
      }
    }
    // Respect a proxy if the computer/network uses one (HTTPS_PROXY).
    // Chrome cannot use authenticated proxies via this flag, so only
    // pass plain host:port proxies.
    let proxy = process.env.HTTPS_PROXY || process.env.https_proxy || "";
    try { if (new URL(proxy).username) proxy = ""; } catch { proxy = ""; }
    browser = await puppeteer.launch({
      executablePath,
      headless,
      args: [...launchArgs, ...(proxy ? [`--proxy-server=${proxy}`] : [])],
      timeout: 30000,
    });
    const page = await browser.newPage();
    await page.setViewport(VIEWPORT);
    await page.goto(url, { waitUntil: "networkidle2", timeout: 20000 }).catch(async () => {
      // Some pages never go fully idle; fall back to DOM-ready.
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 20000 });
    });
    await new Promise((r) => setTimeout(r, 700)); // let layout settle

    const { markers, pageWidth, pageHeight } = await page.evaluate(collectMarkersInPage, MAX_HEIGHT);
    // Rendered DOM after JavaScript ran — this is what scoring should use,
    // so React/Vue/Angular sites are judged on the page users actually see,
    // not the empty HTML shell the server first sends.
    renderedHtml = await page.content().catch(() => "");
    renderedText = await page.evaluate(() => (document.body?.innerText || "").slice(0, 60000)).catch(() => "");
    const shotHeight = Math.min(pageHeight || VIEWPORT.height, MAX_HEIGHT);
    const screenshot = await page.screenshot({
      type: "png",
      clip: { x: 0, y: 0, width: VIEWPORT.width, height: shotHeight },
      captureBeyondViewport: true,
    });

    // Scroll tour: viewport frames while scrolling down (max 6).
    const tourFrames = [];
    const steps = Math.min(6, Math.max(1, Math.ceil((pageHeight || VIEWPORT.height) / 700)));
    for (let i = 0; i < steps; i++) {
      await page.evaluate((y) => window.scrollTo(0, y), i * 700);
      await new Promise((r) => setTimeout(r, 350));
      tourFrames.push(await page.screenshot({ type: "png" }));
      const atBottom = await page.evaluate(
        () => window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 4,
      );
      if (atBottom) break;
    }

    return {
      status: "captured",
      screenshot: Buffer.from(screenshot),
      tourFrames: tourFrames.map((f) => Buffer.from(f)),
      width: VIEWPORT.width,
      height: shotHeight,
      pageWidth,
      pageHeight,
      truncated: (pageHeight || 0) > MAX_HEIGHT,
      markers: markers.map((m, i) => ({ n: i + 1, ...m })),
      renderedHtml, renderedText,
      capturedAt: new Date().toISOString(),
    };
  } catch (err) {
    return {
      status: "unavailable",
      reason: `Screenshot capture failed (${err instanceof Error ? err.message : "unknown error"}). The evaluation report itself is complete; re-evaluate to try capturing again.`,
      renderedHtml, renderedText,
    };
  } finally {
    try { await browser?.close(); } catch { /* already closed */ }
  }
}
