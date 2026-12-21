// UXora PDF report — one website's evaluation as a downloadable PDF.
//
// Generated on the server with PDFKit from the SAVED evaluation, so it
// works fully offline: no internet and no API key are needed to
// download a report for a site already in the library. If a visual
// evidence screenshot was captured during evaluation, it is embedded
// with numbered markers and a legend.

import PDFDocument from "pdfkit";
import fs from "node:fs";

const TEAL = "#0F766E";
const CORAL = "#FF6B6B";
const SLATE = "#1E293B";
const DIM = "#64748B";
const LIGHT = "#F0FDF9";
const AMBER_BG = "#FFFBEB";

// Helvetica (built into PDF) only covers Latin-1, so swap fancy
// characters for plain equivalents instead of broken glyphs.
function clean(s) {
  return String(s ?? "")
    .replace(/&amp;/gi, "&").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"').replace(/&#0?39;|&apos;/gi, "'").replace(/&nbsp;/gi, " ")
    .replace(/[✓✔]/g, "Yes").replace(/[✕✗]/g, "No").replace(/◐/g, "Partial")
    .replace(/[—–]/g, "-").replace(/[“”]/g, '"').replace(/[‘’]/g, "'")
    .replace(/•/g, "-").replace(/→/g, "->").replace(/≥/g, ">=").replace(/≤/g, "<=")
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, "")
    .replace(/[ \t]+/g, " ")
    .trim();
}

export function reportFilename(site) {
  const slug = (s) =>
    clean(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "website";
  return `uxora-${slug(site.name)}-${slug(site.versionLabel || "v1")}-report.pdf`;
}

function statusText(h) {
  return h.status === "pass" ? "Fulfils" : h.status === "partial" ? "Partial" : "Not yet";
}
function scoreColor(s) {
  return s >= 75 ? TEAL : s >= 55 ? "#D97706" : "#E11D48";
}

// Build the PDF and pipe it to `out` (the HTTP response).
// screenshot: PNG Buffer to embed (local file bytes or cloud-database
// row), a local PNG file path, or null.
export function streamReportPdf(site, ev, screenshot, out) {
  const doc = new PDFDocument({
    size: "A4",
    margins: { top: 56, bottom: 56, left: 48, right: 48 },
    bufferPages: true,
    info: {
      Title: `UXora report - ${clean(site.name)} (${clean(site.versionLabel)})`,
      Author: "UXora - Website HCI Evaluation System",
    },
  });
  doc.pipe(out);

  const W = doc.page.width - 96; // usable width
  const left = 48;
  const bottom = () => doc.page.height - 64;

  function ensureSpace(h) {
    if (doc.y + h > bottom()) doc.addPage();
  }
  function heading(text) {
    ensureSpace(46);
    doc.moveDown(0.7);
    doc.font("Helvetica-Bold").fontSize(14).fillColor(TEAL).text(clean(text), left, doc.y);
    doc.moveDown(0.25);
    doc.strokeColor(TEAL).lineWidth(1.2).moveTo(left, doc.y).lineTo(left + W, doc.y).stroke();
    doc.moveDown(0.45);
    doc.fillColor(SLATE);
  }
  function para(text, opts = {}) {
    doc.font(opts.bold ? "Helvetica-Bold" : "Helvetica").fontSize(opts.size || 10)
      .fillColor(opts.color || SLATE)
      .text(clean(text), left, doc.y, { width: W, lineGap: 2.5 });
    doc.moveDown(opts.after ?? 0.35);
  }
  // Simple table with wrapped cells; repeats its header on new pages.
  function table(headers, rows, widths) {
    const drawHeader = () => {
      ensureSpace(24);
      const y = doc.y;
      doc.rect(left, y, W, 20).fill(TEAL);
      let x = left;
      headers.forEach((h, i) => {
        doc.font("Helvetica-Bold").fontSize(8.5).fillColor("#FFFFFF")
          .text(clean(h), x + 5, y + 5.5, { width: widths[i] - 10 });
        x += widths[i];
      });
      doc.y = y + 20;
      doc.fillColor(SLATE);
    };
    drawHeader();
    rows.forEach((row, ri) => {
      const cells = row.map((c) => clean(c));
      doc.font("Helvetica").fontSize(9);
      const heights = cells.map((c, i) => doc.heightOfString(c, { width: widths[i] - 10, lineGap: 1.5 }));
      const rowH = Math.max(...heights) + 9;
      if (doc.y + rowH > bottom()) {
        doc.addPage();
        drawHeader();
      }
      const y = doc.y;
      if (ri % 2 === 0) doc.rect(left, y, W, rowH).fill(LIGHT);
      let x = left;
      cells.forEach((c, i) => {
        const bold = i === 0 || /^\d+$/.test(c);
        doc.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(9).fillColor(SLATE)
          .text(c, x + 5, y + 4.5, { width: widths[i] - 10, lineGap: 1.5 });
        x += widths[i];
      });
      doc.strokeColor("#E2E8F0").lineWidth(0.6).moveTo(left, y + rowH).lineTo(left + W, y + rowH).stroke();
      doc.y = y + rowH;
    });
    doc.moveDown(0.4);
  }

  const sum = ev.summative || {};
  const evaluated = site.evaluated_at ? new Date(site.evaluated_at) : new Date();

  // ---------- Cover header ----------
  doc.rect(0, 0, doc.page.width, 92).fill(TEAL);
  doc.font("Helvetica-Bold").fontSize(26).fillColor("#FFFFFF").text("UXora", left, 24);
  doc.font("Helvetica").fontSize(11.5).fillColor("#CCFBF1")
    .text("Website HCI Evaluation Report", left, 58);
  doc.font("Helvetica-Bold").fontSize(11).fillColor("#FFFFFF")
    .text(`${site.overallScore} / 100`, doc.page.width - 148, 28, { width: 100, align: "right" });
  doc.font("Helvetica").fontSize(11).fillColor("#CCFBF1")
    .text(`Grade ${clean(site.grade)}`, doc.page.width - 148, 48, { width: 100, align: "right" });
  doc.y = 112;

  doc.font("Helvetica-Bold").fontSize(19).fillColor(SLATE)
    .text(clean(site.name), left, doc.y, { width: W });
  doc.moveDown(0.2);
  para(site.url, { color: TEAL, size: 10.5 });
  para(
    `Version: ${site.versionLabel}    |    Evaluated: ${evaluated.toLocaleString("en-GB")}    |    ` +
    (ev.reachable ? "Live scan of the real page" : `LIMITED SCAN${ev.fetchError ? ` (${ev.fetchError})` : ""} - page could not be fetched, scores are based on the URL and notes`),
    { size: 9.5, color: DIM },
  );
  if (site.notes) para(`Notes: ${site.notes}`, { size: 9.5 });
  if (sum.verdict) {
    ensureSpace(44);
    const y = doc.y;
    doc.roundedRect(left, y, W, 38, 8).fill(AMBER_BG);
    doc.font("Helvetica-Bold").fontSize(10.5).fillColor(SLATE)
      .text(`Ora's verdict: ${clean(sum.verdict)}`, left + 12, y + 11, { width: W - 24 });
    doc.y = y + 46;
  }

  // ---------- Summative ----------
  heading("Summative evaluation");
  para(
    `Overall score ${site.overallScore}/100 (Grade ${site.grade}). ` +
    `Formula: 55% heuristics average + 25% computer-graphics average + 20% cognitive-walkthrough average. ` +
    `Grades: A 90+, B 80+, C 70+, D 60+, F below 60.`,
  );
  table(
    ["Measure", "Score", "Measure", "Score"],
    [
      ["Usability", sum.usability ?? "-", "Learnability", sum.learnability ?? "-"],
      ["Efficiency", sum.efficiency ?? "-", "Satisfaction", sum.satisfaction ?? "-"],
      ["Accessibility", sum.accessibility ?? "-", "SUS estimate*", sum.susEstimate ?? "-"],
      ["Cognitive tasks passed", `${sum.tasksPassed ?? "-"}/${sum.tasksTotal ?? "-"}`, "Overall", `${site.overallScore} (${clean(site.grade)})`],
    ],
    [W * 0.36, W * 0.14, W * 0.36, W * 0.14],
  );
  para("* SUS figure is a modelled estimate from the scan signals, not a real System Usability Scale questionnaire with users.", { size: 8.5, color: DIM });

  // ---------- Visual evidence screenshot ----------
  const shot = ev.screenshot;
  heading("Visual evidence - where heuristics are affected");
  if (shot?.status === "captured" && screenshot && (Buffer.isBuffer(screenshot) || fs.existsSync(screenshot))) {
    para(
      "Real rendered screenshot of the evaluated page. Numbered markers show where specific " +
      "Nielsen heuristics are helped (green) or hurt (red); the legend below explains each marker. " +
      (shot.truncated ? "The page was very tall, so the screenshot shows its first part. " : "") +
      "A scroll tour of the page is available in the UXora app report.",
      { size: 9.5 },
    );
    // Draw the screenshot in horizontal slices so a tall page flows
    // across PDF pages instead of being shrunk to unreadable size.
    const scale = W / (shot.width || 1280);
    const imgH = (shot.height || 800) * scale;
    let drawn = 0;
    while (drawn < imgH) {
      const remaining = imgH - drawn;
      const sliceH = Math.min(remaining, bottom() - doc.y);
      // Page-break only when the rest does not fit AND this slice would
      // be a sliver. (A small FINAL slice that fits must be drawn, or
      // this loop page-breaks forever at the top of a fresh page.)
      if (sliceH < 60 && remaining > sliceH) { doc.addPage(); continue; }
      const y = doc.y;
      doc.save();
      doc.rect(left, y, W, sliceH).clip();
      doc.image(screenshot, left, y - drawn, { width: W, height: imgH });
      // Markers that fall inside this slice.
      (shot.markers || []).forEach((m) => {
        const mx = left + m.x * scale;
        const my = y + m.y * scale - drawn;
        const mw = Math.max(14, m.w * scale);
        const mh = Math.max(12, m.h * scale);
        if (my + mh < y || my > y + sliceH) return;
        const color = m.status === "issue" ? "#E11D48" : m.status === "good" ? TEAL : "#D97706";
        doc.strokeColor(color).lineWidth(1.6).rect(mx, my, mw, mh).stroke();
        const cx = Math.max(mx, left + 8); // keep badge inside the image
        const cy = Math.max(my, y + 8);
        doc.circle(cx, cy, 8).fill(color);
        doc.font("Helvetica-Bold").fontSize(8).fillColor("#FFFFFF")
          .text(String(m.n), cx - 8, cy - 3, { width: 16, align: "center", lineBreak: false });
      });
      doc.restore();
      doc.strokeColor("#CBD5E1").lineWidth(0.7).rect(left, y, W, sliceH).stroke();
      doc.y = y + sliceH + 8;
      drawn += sliceH;
      if (drawn < imgH) doc.addPage();
    }
    if (shot.markers?.length) {
      table(
        ["#", "Heuristic", "Finding", "Evidence and fix"],
        shot.markers.map((m) => [
          String(m.n),
          m.heuristic,
          `${m.status === "issue" ? "Issue" : m.status === "good" ? "Good" : "Check"}: ${m.label}`,
          `${m.evidence} Fix: ${m.fix}`,
        ]),
        [26, W * 0.24, W * 0.26, W - 26 - W * 0.5],
      );
    }
  } else {
    para(
      `No screenshot evidence for this evaluation. ${shot?.reason || "This report was evaluated before screenshot capture was added - re-evaluate the site in UXora to capture visual evidence."}`,
      { size: 9.5 },
    );
  }

  // ---------- Heuristics ----------
  heading("Nielsen's 10 usability heuristics");
  para("Status: Fulfils = 75+, Partial = 55-74, Not yet = below 55. Evidence is scanned from the rendered page.", { size: 9.5, color: DIM });
  table(
    ["#", "Heuristic", "Score", "Status", "Evidence"],
    (ev.heuristics || []).map((h, i) => [String(i + 1), h.name, String(h.score), statusText(h), h.evidence]),
    [24, W * 0.27, 44, 62, W - 24 - W * 0.27 - 44 - 62],
  );

  // ---------- Graphics ----------
  heading("Computer graphics & visual design");
  table(
    ["Criterion", "Score", "Evidence"],
    (ev.graphics || []).map((g) => [g.name, String(g.score), g.evidence]),
    [W * 0.3, 48, W * 0.7 - 48],
  );

  // ---------- Cognitive walkthrough ----------
  heading("Cognitive walkthrough (first-time user, 4 tasks)");
  (ev.cognitive || []).forEach((c) => {
    ensureSpace(58);
    doc.font("Helvetica-Bold").fontSize(10.5).fillColor(SLATE)
      .text(`${clean(c.task)}  -  ${c.score}/100`, left, doc.y, { width: W });
    doc.moveDown(0.12);
    para(`Goal: ${c.goal}`, { size: 9, color: DIM, after: 0.2 });
    (c.steps || []).forEach((st) => {
      ensureSpace(30);
      doc.font("Helvetica-Bold").fontSize(9.5).fillColor(st.ok ? TEAL : "#E11D48")
        .text(st.ok ? "PASS" : "ATTENTION", left + 8, doc.y, { width: 72 });
      const y = doc.y - 12;
      doc.font("Helvetica").fontSize(9.5).fillColor(SLATE)
        .text(`${clean(st.q)} ${clean(st.note)}`, left + 86, y, { width: W - 86, lineGap: 1.5 });
      doc.moveDown(0.3);
    });
    doc.moveDown(0.25);
  });

  // ---------- Ora fix-list ----------
  heading("Ora's ranked fix-list");
  para("Ora the design tutor ranks the weakest heuristics first. Do these in order, then re-evaluate in UXora to prove the improvement.", { size: 9.5, color: DIM });
  (ev.tutorTips || []).forEach((t, i) => {
    ensureSpace(52);
    doc.font("Helvetica-Bold").fontSize(10.5).fillColor(SLATE)
      .text(`${i + 1}. [${clean(t.priority)}] ${clean(t.title)} (${clean(t.heuristic)}, ${t.score}/100)`, left, doc.y, { width: W });
    doc.moveDown(0.15);
    para(t.description, { size: 9.5, after: 0.15 });
    if (t.evidence) para(`Evidence: ${t.evidence}`, { size: 8.5, color: DIM, after: 0.45 });
  });

  // ---------- Methodology ----------
  heading("Methodology, disclosure and limitations");
  para(
    "UXora renders the live page in a real browser and scores the rendered page users actually see: headings, image alt text, form labels, " +
    "ARIA labels, semantic landmarks, navigation, viewport and help/search presence. Evaluation scoring " +
    "and Ora's fix-list ranking are deterministic and rule-based - the same page signals always produce " +
    "the same scores, and every score is shown with its evidence. Only Ora's chat explanations in the " +
    "UXora app are generative AI, grounded in this saved report, with a rule-based offline fallback. " +
    "This PDF was generated from the saved evaluation and needed no API key.",
    { size: 9.5 },
  );
  para(
    "Limitations: an automated scan cannot trigger real error states, and some graphics criteria are " +
    "inferred from page structure rather than measured pixel by pixel (for example rendered contrast). " +
    "The SUS figure is an estimate, not a user study. Future work: headless-browser rendering checks, " +
    "multi-page crawling and real user testing.",
    { size: 9.5 },
  );
  if (ev.scan) {
    const s = ev.scan;
    para(
      `Scan evidence: ${s.semanticCount}/4 landmarks, ${s.h1Count} H1, ${s.h2Count} H2, ` +
      `images with alt text ${s.imgAlt}/${s.imgTotal}, ${s.inputTotal} inputs, ${s.labelCount} labels, ` +
      `${s.buttonCount} buttons, lang ${s.hasLang ? "yes" : "no"}, viewport ${s.hasViewport ? "yes" : "no"}, ` +
      `meta description ${s.hasMetaDesc ? "yes" : "no"}.`,
      { size: 8.5, color: DIM },
    );
  }

  // ---------- Footers with page numbers ----------
  const pages = doc.bufferedPageRange();
  for (let i = 0; i < pages.count; i++) {
    doc.switchToPage(pages.start + i);
    doc.page.margins.bottom = 0; // footer sits in the margin; don't paginate
    doc.strokeColor("#E2E8F0").lineWidth(0.7)
      .moveTo(left, doc.page.height - 44).lineTo(left + W, doc.page.height - 44).stroke();
    // lineBreak: false stops the footer (inside the bottom margin)
    // from triggering automatic extra pages.
    doc.font("Helvetica").fontSize(8).fillColor(DIM)
      .text(`UXora report - ${clean(site.name)} (${clean(site.versionLabel)})`, left, doc.page.height - 36, { width: W * 0.75, lineBreak: false });
    doc.text(`Page ${i + 1} of ${pages.count}`, left + W * 0.75, doc.page.height - 36, { width: W * 0.25, align: "right", lineBreak: false });
  }

  doc.end();
}
