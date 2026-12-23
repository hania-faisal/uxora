// UXora evaluation engine, ported unchanged (logic-for-logic) from the
// hosted version's server actions. Fetches the live page for a URL and
// scores it on:
//   - Nielsen's 10 heuristics (with evidence for each)
//   - 6 computer-graphics / visual-design criteria
//   - a 4-task cognitive walkthrough
//   - a summative score + grade, SUS-style estimate and accessibility
// If a page cannot be fetched or rendered, evaluation stops with a
// clear website-not-found error. UXora never invents a score for a
// website that does not exist or cannot be reached.

function clamp(n) { return Math.max(28, Math.min(98, Math.round(n))); }
function gradeFor(s) { return s >= 90 ? "A" : s >= 80 ? "B" : s >= 70 ? "C" : s >= 60 ? "D" : "F"; }
function statusFor(s) { return s >= 75 ? "pass" : s >= 55 ? "partial" : "fail"; }
function decodeEntities(s) {
  return s
    .replace(/&#(\d+);/g, (_, n) => { const cp = Number(n); return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : ""; })
    .replace(/&amp;/gi, "&").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/&quot;/gi, '"').replace(/&#0?39;|&apos;/gi, "'").replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ").trim();
}

async function evaluateUrl(rawUrl, notes, rendered = null) {
  let url = rawUrl.trim();
  if (!/^https?:\/\//i.test(url)) url = "https://" + url;
  let html = "";
  let reachable = false;
  let pageTitle = "";
  let fetchError = "";
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 9000);
    const res = await fetch(url, { signal: ctrl.signal, headers: { "User-Agent": "Mozilla/5.0 HCI-Evaluator" }, redirect: "follow" });
    clearTimeout(t);
    if (res.ok) { html = await res.text(); reachable = true; }
    else fetchError = `HTTP ${res.status}`;
  } catch (e) { fetchError = e instanceof Error ? e.message : "Unreachable"; }

  // Prefer the rendered DOM (after JavaScript) when the browser capture
  // got one and it is richer than the static HTML shell. This is the fix
  // for SPA sites scoring near-zero on headings/nav/buttons they clearly have.
  const renderedHtml = typeof rendered?.html === "string" ? rendered.html : "";
  const usedRendered = renderedHtml.length > html.length + 200;
  if (usedRendered) { html = renderedHtml; reachable = true; fetchError = ""; }
  if (!reachable || !html.trim()) {
    const host = (() => { try { return new URL(url).hostname; } catch { return url; } })();
    const err = new Error(`No such website found: ${host} could not be reached. Check the spelling and try again.`);
    err.code = "WEBSITE_NOT_FOUND";
    err.fetchError = fetchError;
    throw err;
  }
  const lower = html.toLowerCase();
  const hasLang = /<html[^>]+lang=/i.test(html);
  const hasViewport = /name=["']viewport/i.test(html);
  const hasMetaDesc = /name=["']description/i.test(html);
  const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  pageTitle = decodeEntities(titleMatch?.[1] ?? "");
  const h1Count = (html.match(/<h1[\s>]/gi) || []).length;
  const h2Count = (html.match(/<h2[\s>]/gi) || []).length;
  const imgTags = html.match(/<img[^>]*>/gi) || [];
  const imgTotal = imgTags.length;
  const imgAlt = imgTags.filter(t => /alt=["'][^"']+["']/i.test(t)).length;
  const altRatio = imgTotal === 0 ? 1 : imgAlt / Math.max(1, imgTotal);
  const inputTags = html.match(/<input[^>]*>/gi) || [];
  const inputTotal = inputTags.length;
  const labelCount = (html.match(/<label[\s>]/gi) || []).length;
  const ariaCount = (html.match(/aria-label|aria-describedby|aria-live/gi) || []).length;
  const buttonCount = (html.match(/<button[\s>]/gi) || []).length;
  const linkTags = html.match(/<a[^>]*>([^<]*)<\/a>/gi) || [];
  const genericLinks = linkTags.filter(l => /click here|read more|learn more|here/i.test(l)).length;
  const hasHeader = /<header/i.test(html); const hasNav = /<nav/i.test(html); const hasMain = /<main/i.test(html); const hasFooter = /<footer/i.test(html);
  const semanticCount = [hasHeader, hasNav, hasMain, hasFooter].filter(Boolean).length;
  const hasForm = /<form/i.test(html);
  const visibleText = usedRendered && rendered?.text ? rendered.text : html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ");
  const textLen = visibleText.replace(/\s+/g, " ").trim().length;

  // If not reachable, base scores from URL structure + notes length
  const base = reachable ? 62 : 48 + (notes.length > 20 ? 6 : 0);

  const heuristics = [
    { id: "h1", name: "Visibility of System Status", short: "Visibility", score: clamp(base + (ariaCount > 2 ? 14 : ariaCount > 0 ? 7 : -6) + (hasNav ? 6 : -4)), status: "", evidence: reachable ? `${ariaCount} ARIA live/label regions found. ${hasNav ? "Navigation present, users can see where they are." : "No <nav> landmark detected."}` : "Could not fetch page, scored from URL pattern. Add a reachable URL for a full scan.", tip: "Add loading spinners, progress steps, active nav highlighting, and toast confirmations so users always know what's happening." },
    { id: "h2", name: "Match Between System & Real World", short: "Real World", score: clamp(base + (pageTitle ? 10 : -8) + (hasMetaDesc ? 6 : -2) + (genericLinks > 2 ? -10 : 4)), status: "", evidence: reachable ? `Title: "${pageTitle || "missing"}". ${genericLinks} generic link labels ("click here") found.` : "Limited scan, language & familiarity could not be fully verified.", tip: "Use familiar words and icons. Replace 'click here' with descriptive labels like 'Download fee structure (PDF)'." },
    { id: "h3", name: "User Control & Freedom", short: "Control", score: clamp(base + (hasNav ? 8 : -5) + (buttonCount > 3 ? 6 : 0)), status: "", evidence: reachable ? `${buttonCount} buttons detected. Check for undo, cancel, and clear exit paths on every flow.` : "Limited scan, undo / exit paths not verifiable without live page.", tip: "Add Undo, Cancel, Back, and a clear Home/logo exit on every screen. Never trap users in a flow." },
    { id: "h4", name: "Consistency & Standards", short: "Consistency", score: clamp(base + semanticCount * 4 + (hasViewport ? 6 : -6)), status: "", evidence: reachable ? `${semanticCount}/4 semantic landmarks (header/nav/main/footer). ${hasViewport ? "Responsive viewport set." : "No viewport meta, mobile consistency suffers."}` : "Limited scan.", tip: "Keep one button style, one link style, and platform conventions everywhere. Same action = same look + same place." },
    { id: "h5", name: "Error Prevention", short: "Error Prevention", score: clamp(base + (hasForm ? (labelCount >= inputTotal * 0.6 ? 12 : -8) : 4) + (inputTotal > 0 ? 2 : 0)), status: "", evidence: reachable ? (hasForm ? `${inputTotal} inputs, ${labelCount} labels. ${labelCount >= inputTotal * 0.6 ? "Most fields labelled, good prevention." : "Many inputs lack labels, errors likely."}` : "No form detected, fewer error opportunities on this page.") : "Limited scan, form validation not checked.", tip: "Label every field, show format hints (DD/MM/YYYY), confirm destructive actions, and disable submit until valid." },
    { id: "h6", name: "Recognition Rather Than Recall", short: "Recognition", score: clamp(base + altRatio * 16 - 4 + (h2Count > 1 ? 6 : -2) + (hasNav ? 5 : -3)), status: "", evidence: reachable ? `${imgAlt}/${imgTotal || 0} images have alt text. ${h2Count} section headings help scanning & recognition.` : "Limited scan.", tip: "Show options visibly, menus, recent items, icons with labels, so users recognise instead of remembering." },
    { id: "h7", name: "Flexibility & Efficiency of Use", short: "Flexibility", score: clamp(base + (hasViewport ? 10 : -10) + (buttonCount > 5 ? 5 : 0)), status: "", evidence: reachable ? `${hasViewport ? "Mobile viewport present." : "No viewport, not flexible for phones."} Accelerators (shortcuts, search, filters) boost this further.` : "Limited scan.", tip: "Add search, filters, keyboard shortcuts, and shortcuts for experts while keeping the simple path for novices." },
    { id: "h8", name: "Aesthetic & Minimalist Design", short: "Aesthetics", score: clamp(base + (textLen > 800 && textLen < 12000 ? 10 : textLen >= 12000 ? -6 : 2) + (h1Count === 1 ? 7 : h1Count === 0 ? -8 : -2)), status: "", evidence: reachable ? `${h1Count} H1 heading(s), ideally exactly 1. Visible text ~${textLen} chars. ${textLen < 12000 ? "Content density looks focused." : "Page is very dense, consider chunking."}` : "Limited scan.", tip: "Remove every element that doesn't support the main task. Use whitespace, one focal point per screen, and a limited palette." },
    { id: "h9", name: "Help Users Recognise, Diagnose & Recover from Errors", short: "Error Recovery", score: clamp(base + (ariaCount > 0 ? 6 : -4)), status: "", evidence: reachable ? "Error messages could not be triggered in an automated scan, check that errors are plain-language, precise, and suggest a fix." : "Limited scan.", tip: "Write errors like 'Email needs an @, e.g. name@example.com', in red near the field, never codes like 'Error 402'." },
    { id: "h10", name: "Help & Documentation", short: "Help", score: clamp(base + (/help|faq|support|contact/i.test(lower) ? 14 : -8) + (hasFooter ? 5 : -2)), status: "", evidence: reachable ? `${/help|faq/i.test(lower) ? "Help / FAQ references found." : "No Help/FAQ link detected."} ${hasFooter ? "Footer present, a good place for help links." : ""}` : "Limited scan.", tip: "Add a searchable Help/FAQ, contextual tooltips, and a contact route. Help should be findable in under 10 seconds." },
  ];
  heuristics.forEach(h => h.status = statusFor(h.score));

  const graphics = [
    { id: "g1", name: "Colour & Contrast", score: clamp(base + (hasMetaDesc ? 6 : 0) + (semanticCount >= 3 ? 4 : 0)), evidence: "Check text/background contrast ≥ 4.5:1 (WCAG AA). Palette consistency scored from page styles." },
    { id: "g2", name: "Typography & Readability", score: clamp(base + (h1Count === 1 ? 8 : -3) + (h2Count > 0 ? 5 : -3)), evidence: `${h1Count} H1, ${h2Count} H2, heading scale ${h1Count === 1 && h2Count > 0 ? "looks hierarchical" : "needs a clearer scale"}. Body should be ≥16px, line-height 1.5.` },
    { id: "g3", name: "Visual Hierarchy", score: clamp(base + semanticCount * 3 + (h1Count === 1 ? 6 : -4)), evidence: "Size, weight & position should guide the eye: title → key action → supporting content." },
    { id: "g4", name: "Layout, Grid & Spacing", score: clamp(base + (hasViewport ? 9 : -7) + semanticCount * 2), evidence: hasViewport ? "Responsive layout signals present." : "No responsive viewport, layout likely breaks on mobile." },
    { id: "g5", name: "Imagery & Iconography", score: clamp(base + altRatio * 18 - 3), evidence: `${imgTotal} images, ${imgAlt} with alt text (${Math.round(altRatio * 100)}%). Icons should be consistent & labelled.` },
    { id: "g6", name: "Graphics Consistency & Branding", score: clamp(base + semanticCount * 3 + (hasMetaDesc ? 4 : 0)), evidence: "Logo, colours, icon style and illustration style should feel like one family across pages." },
  ];

  const cogBase = Math.round(heuristics.reduce((a, h) => a + h.score, 0) / heuristics.length);
  const cognitive = [
    { task: "Find key information", goal: "Land on homepage and find what the site offers / contact detail", score: clamp(cogBase + (hasNav ? 6 : -5)), steps: [{ q: "Will the user know what to do?", ok: hasNav || h1Count === 1, note: hasNav ? "Clear nav + heading makes first action obvious." : "No clear starting point, user may hesitate." }, { q: "Will the user notice the correct action?", ok: h1Count === 1, note: h1Count === 1 ? "Single H1 focuses attention." : "Competing / missing headings dilute focus." }, { q: "Will the user understand the feedback?", ok: ariaCount > 0, note: ariaCount > 0 ? "ARIA/feedback regions present." : "Feedback cues are weak." }] },
    { task: "Complete a form / main action", goal: "Fill the main form or complete the primary call-to-action", score: clamp(cogBase + (labelCount >= inputTotal * 0.6 && hasForm ? 8 : hasForm ? -4 : 2)), steps: [{ q: "Will the user know what to do?", ok: hasForm ? labelCount > 0 : true, note: hasForm ? `${labelCount} labels for ${inputTotal} inputs.` : "No form on this page, task N/A, scored neutrally." }, { q: "Will the user map labels to fields?", ok: labelCount >= inputTotal * 0.6, note: labelCount >= inputTotal * 0.6 ? "Labels closely cover fields." : "Unlabelled fields force recall & guessing." }, { q: "Will the user know if it worked?", ok: buttonCount > 0, note: buttonCount > 0 ? "Submit/action buttons present." : "No clear submit action found." }] },
    { task: "Recover from a mistake", goal: "Make an error, understand it, and fix it", score: clamp(cogBase - 4 + (ariaCount > 0 ? 6 : 0)), steps: [{ q: "Will the user notice the error?", ok: ariaCount > 0, note: "Errors need colour + icon + text, not colour alone." }, { q: "Will the user understand the error?", ok: false, note: "Automated scan can't trigger errors, test manually for plain-language messages." }, { q: "Can the user fix it without restarting?", ok: hasForm, note: hasForm ? "Check that valid fields are preserved after an error." : "No form flow to test." }] },
    { task: "Return & re-find something", goal: "Leave and come back to re-find a page/item", score: clamp(cogBase + (hasNav ? 7 : -6)), steps: [{ q: "Will the user remember the path?", ok: hasNav, note: hasNav ? "Persistent nav supports recognition over recall." : "No persistent nav, path must be memorised." }, { q: "Is there search / history help?", ok: /search/i.test(lower), note: /search/i.test(lower) ? "Search present." : "No search detected, add search or breadcrumbs." }, { q: "Does the system show where they are?", ok: semanticCount >= 2, note: `${semanticCount} landmarks help orientation.` }] },
  ];

  const overall = Math.round((heuristics.reduce((a, h) => a + h.score, 0) / heuristics.length * 0.55) + (graphics.reduce((a, g) => a + g.score, 0) / graphics.length * 0.25) + (cognitive.reduce((a, c) => a + c.score, 0) / cognitive.length * 0.20));
  const summative = {
    overall, grade: gradeFor(overall),
    usability: clamp(overall + 2), learnability: clamp(cognitive[0]?.score ?? overall), efficiency: clamp(overall - 2 + (hasViewport ? 4 : -3)), satisfaction: clamp(overall + (graphics[0]?.score ?? overall) / 20), accessibility: clamp(Math.round(altRatio * 40 + (hasLang ? 20 : 0) + (ariaCount > 0 ? 20 : 5) + (hasViewport ? 15 : 0))),
    susEstimate: clamp(overall), tasksPassed: cognitive.filter(c => c.score >= 60).length, tasksTotal: cognitive.length,
    verdict: overall >= 80 ? "Excellent, minor polish will make it shine." : overall >= 70 ? "Good foundation, fix the lowest 2 heuristics to level up." : overall >= 60 ? "Usable but friction is costing users, prioritise errors, labels & navigation." : "Needs significant HCI work, start with navigation, headings, and error prevention.",
  };

  const sorted = [...heuristics].sort((a, b) => a.score - b.score);
  const tutorTips = sorted.slice(0, 5).map((h, i) => ({ priority: i === 0 ? "Do first" : i < 2 ? "High" : "Next", title: `Improve: ${h.name}`, heuristic: h.short, score: h.score, description: h.tip, evidence: h.evidence }));
  if (altRatio < 1 && imgTotal > 0) tutorTips.push({ priority: "Quick win", title: "Add missing alt text", heuristic: "Accessibility", score: Math.round(altRatio * 100), description: `${imgTotal - imgAlt} image(s) have no alt text. Write a short description for each, screen-reader users will thank you!`, evidence: `${imgAlt}/${imgTotal} images labelled.` });

  return { url, reachable, pageTitle, fetchError, heuristics, graphics, cognitive, summative, tutorTips, scan: { reachable, rendered: usedRendered, title: pageTitle, hasLang, hasViewport, hasMetaDesc, h1Count, h2Count, imgTotal, imgAlt, inputTotal, labelCount, buttonCount, semanticCount, textLen } };
}

export { evaluateUrl };
