import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type AuthUser, type Website } from "./api";
import { Landing } from "./Landing";
import { AccessibilityMenu } from "./accessibility";
import tutorOwl from "./assets/media-generation-tutor-owl-0-7dc0a759-3689-4f2f-801b-f96fea9cdfae.webp";
import uxoraMarkLight from "./assets/uxora-mark-light.svg";
import uxoraMarkDark from "./assets/uxora-mark-dark.svg";
import {
RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
LineChart, Line,
} from "recharts";
type Ev = {
  reachable?: boolean; pageTitle?: string; fetchError?: string;
  heuristics?: { id: string; name: string; short: string; score: number; status: string; evidence: string; tip: string }[];
  graphics?: { id: string; name: string; score: number; evidence: string }[];
  cognitive?: { task: string; goal: string; score: number; steps: { q: string; ok: boolean; note: string }[] }[];
  summative?: { overall: number; grade: string; usability: number; learnability: number; efficiency: number; satisfaction: number; accessibility: number; susEstimate: number; tasksPassed: number; tasksTotal: number; verdict: string };
  tutorTips?: { priority: string; title: string; heuristic: string; score: number; description: string; evidence: string }[];
  scan?: { reachable: boolean; hasLang: boolean; hasViewport: boolean; hasMetaDesc: boolean; h1Count: number; h2Count: number; imgTotal: number; imgAlt: number; inputTotal: number; labelCount: number; buttonCount: number; semanticCount: number; textLen: number };
  screenshot?: { status: string; reason?: string; width?: number; height?: number; truncated?: boolean; tourFrames?: number; capturedAt?: string; markers?: { n: number; x: number; y: number; w: number; h: number; heuristicId: string; heuristic: string; status: string; label: string; evidence: string; fix: string }[] };
};
function cleanText(s: string) {
  return s.replace(/&amp;/gi, "&").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/&quot;/gi, '"').replace(/&#0?39;|&apos;/gi, "'").replace(/&nbsp;/gi, " ");
}
function parseEv(w: Website): Ev { try { return JSON.parse(cleanText(w.evaluation)) as Ev; } catch { return {}; } }
function scoreColor(s: number) { return s >= 75 ? "var(--score-good)" : s >= 55 ? "var(--score-mid)" : "var(--score-bad)"; }
function scoreBg(s: number) { return s >= 75 ? "bg-emerald-100 text-emerald-800" : s >= 55 ? "bg-amber-100 text-amber-800" : "bg-rose-100 text-rose-700"; }
function statusLabel(st: string) { return st === "pass" ? "✓ Fulfils" : st === "partial" ? "◐ Partial" : "✕ Not yet"; }

function ScoreDial({ score, grade, size = 148 }: { score: number; grade: string; size?: number }) {
  const stroke = size < 120 ? 9 : 11;
  const r = (size / 2) - stroke; const c = 2 * Math.PI * r; const off = c - (score / 100) * c;
  const numSize = Math.round(size * 0.34);
  const labelSize = Math.max(8, Math.round(size * 0.085));
  const label = `GRADE ${grade}`;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`UXora overall score ${score} out of 100, grade ${grade}`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="#F1E6D2" strokeWidth={stroke} />
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={scoreColor(score)} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={off} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center px-1">
        <span className="font-extrabold leading-none" style={{ color: scoreColor(score), fontSize: numSize }}>{score}<span className="font-bold text-[var(--dim)]" style={{ fontSize: Math.max(9, Math.round(size * 0.11)) }}>/100</span></span>
        <span className="mt-1 max-w-[72%] text-center font-bold leading-tight tracking-wide text-[var(--dim)]" style={{ fontSize: labelSize }}>{label}</span>
      </div>
    </div>
  );
}
function MiniBar({ label, score }: { label: string; score: number }) {
  return (
    <div>
      <div className="flex justify-between text-xs font-semibold mb-1"><span>{label}</span><span style={{ color: scoreColor(score) }}>{score}</span></div>
      <div className="h-2.5 rounded-full bg-[#F1E6D2] overflow-hidden"><div className="h-full rounded-full transition-all" style={{ width: `${score}%`, background: scoreColor(score) }} /></div>
    </div>
  );
}

// Visual evidence: real screenshot of the evaluated page with numbered
// markers showing WHERE each heuristic is helped (green) or hurt (red).
// Clicking a marker or list item highlights that region. The scroll
// tour plays viewport frames captured while scrolling (not a video).
function EvidenceScreenshots({ site, ev }: { site: Website; ev: Ev }) {
  const shot = ev.screenshot;
  const markers = shot?.markers ?? [];
  const [active, setActive] = useState<number | null>(null);
  const [tourFrame, setTourFrame] = useState(0);
  const [tourPlaying, setTourPlaying] = useState(false);
  const tourCount = shot?.tourFrames ?? 0;
  useEffect(() => { setActive(null); setTourFrame(0); setTourPlaying(false); }, [site.id]);
  useEffect(() => {
    if (!tourPlaying || tourCount < 2) return;
    const t = setInterval(() => setTourFrame(f => (f + 1) % tourCount), 1000);
    return () => clearInterval(t);
  }, [tourPlaying, tourCount]);
  const activeMarker = markers.find(m => m.n === active) ?? null;
  const markerColor = (st: string) => st === "issue" ? "var(--score-bad)" : st === "good" ? "var(--score-good)" : "var(--score-mid)";
  return (
    <article className="bg-[var(--surface)] rounded-3xl p-5 border border-[var(--border)]" aria-label={`Visual evidence screenshots for ${site.name}`}>
      <h3 className="font-extrabold text-lg">📸 Evidence screenshots, where heuristics are affected</h3>
      {shot?.status === "captured" ? (
        <>
          <p className="text-sm text-[var(--dim)] mt-1">Real screenshot of the page{shot.truncated ? " (first part, page is very tall)" : ""}. Tap a numbered marker to see the heuristic, evidence and fix. <span className="font-bold" style={{ color: "var(--score-good)" }}>✓ good</span>, <span className="font-bold" style={{ color: "var(--score-bad)" }}>✕ issue</span>, <span className="font-bold" style={{ color: "var(--score-mid)" }}>◐ check</span>.</p>
          <div className="grid lg:grid-cols-[1.5fr_1fr] gap-4 mt-4 items-start">
            <div className="relative rounded-2xl overflow-hidden border border-[var(--border)] bg-white">
              <img src={`/api/websites/${site.id}/screenshot`} alt={`Screenshot of ${site.name} with numbered heuristic evidence markers`} className="w-full block" />
              {markers.map(m => (
                <button key={m.n} aria-label={`Marker ${m.n}: ${m.label} (${m.heuristic})`} aria-pressed={active === m.n} onClick={() => setActive(active === m.n ? null : m.n)}
                  className="absolute rounded-md transition-all"
                  style={{ left: `${(m.x / (shot.width || 1280)) * 100}%`, top: `${(m.y / (shot.height || 800)) * 100}%`, width: `${Math.max(2.5, (m.w / (shot.width || 1280)) * 100)}%`, height: `${Math.max(2, (m.h / (shot.height || 800)) * 100)}%`, border: `${active === m.n ? 3 : 2}px solid ${markerColor(m.status)}`, background: active === m.n ? `${markerColor(m.status)}33` : "transparent" }}>
                  <span className="absolute top-0.5 left-0.5 w-5 h-5 rounded-full text-white text-[11px] font-extrabold flex items-center justify-center shadow" style={{ background: markerColor(m.status) }}>{m.n}</span>
                </button>
              ))}
            </div>
            <div>
              {activeMarker ? (
                <div className="rounded-2xl p-4 border-2" style={{ borderColor: markerColor(activeMarker.status), background: "var(--bg)" }}>
                  <p className="text-xs font-extrabold tracking-widest" style={{ color: markerColor(activeMarker.status) }}>MARKER {activeMarker.n} • {activeMarker.status === "issue" ? "ISSUE" : activeMarker.status === "good" ? "GOOD" : "CHECK"}</p>
                  <h4 className="font-extrabold mt-1">{activeMarker.label}</h4>
                  <p className="text-sm font-bold text-teal-700 mt-0.5">{activeMarker.heuristic}</p>
                  <p className="text-sm mt-2 leading-relaxed"><strong>Evidence:</strong> {activeMarker.evidence}</p>
                  <p className="text-sm mt-1.5 leading-relaxed"><strong>Fix:</strong> {activeMarker.fix}</p>
                </div>
              ) : (
                <p className="text-sm text-[var(--dim)] bg-[var(--bg)] rounded-2xl p-4">Tap any numbered marker on the screenshot, or an item below, and Ora will explain which heuristic it affects and how to fix it.</p>
              )}
              <ol className="mt-3 space-y-1.5 max-h-72 overflow-y-auto pr-1">
                {markers.map(m => (
                  <li key={m.n}><button aria-label={`Show marker ${m.n}: ${m.label}`} onClick={() => setActive(m.n)} className={`w-full text-left text-sm rounded-xl px-3 py-2 border font-semibold ${active === m.n ? "border-teal-600 bg-teal-50 text-[#1E293B]" : "border-[var(--border)] bg-white text-[#1E293B]"}`}><span className="inline-flex w-5 h-5 rounded-full text-white text-[11px] font-extrabold items-center justify-center mr-2 align-middle" style={{ background: markerColor(m.status) }}>{m.n}</span>{m.label} <span className="text-[var(--dim)] font-normal">- {m.heuristic}</span></button></li>
                ))}
              </ol>
            </div>
          </div>
          {tourCount > 1 && (
            <div className="mt-5 bg-[var(--bg)] rounded-2xl p-4">
              <div className="flex items-center gap-3 flex-wrap"><h4 className="font-extrabold">🎞️ Scroll tour</h4><span className="text-xs text-[var(--dim)] font-semibold">Viewport frames captured while scrolling, a tour, not a video recording</span>
                <button aria-label={tourPlaying ? "Pause scroll tour" : "Play scroll tour"} onClick={() => setTourPlaying(p => !p)} className="ml-auto bg-[#0F766E] text-white text-sm font-bold px-4 py-2 rounded-full">{tourPlaying ? "⏸ Pause" : "▶ Play tour"}</button>
                <span className="text-xs font-bold">Frame {tourFrame + 1}/{tourCount}</span></div>
              <img src={`/api/websites/${site.id}/tour/${tourFrame}`} alt={`Scroll tour frame ${tourFrame + 1} of ${site.name}`} className="w-full rounded-xl border border-[var(--border)] mt-3 bg-white" />
              <div className="flex gap-1.5 mt-2 justify-center">{Array.from({ length: tourCount }).map((_, i) => (<button key={i} aria-label={`Scroll tour frame ${i + 1}`} onClick={() => { setTourFrame(i); setTourPlaying(false); }} className={`h-2.5 rounded-full transition-all ${i === tourFrame ? "w-7 bg-teal-700" : "w-2.5 bg-slate-300"}`} />))}</div>
            </div>
          )}
        </>
      ) : (
        <p className="text-sm text-[var(--dim)] mt-2 leading-relaxed">{shot?.reason || "This report was evaluated before screenshot capture was added. Re-evaluate the site (internet + Chrome/Edge on this computer) and UXora will capture a screenshot with heuristic markers here."}</p>
      )}
    </article>
  );
}

// Ora generative AI mini chatbot. Answers come from the server
// (/api/chat): a real LLM when an API key + internet are available,
// otherwise Ora's rule-based offline tutor answers from the saved
// report. The badge in the panel always shows which mode answered.
type ChatMsg = { role: "user" | "assistant"; content: string; mode?: string };

function OraChat({ selected }: { selected: Website | null }) {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<ChatMsg[]>([
    { role: "assistant", content: "Hi! I'm Ora, your UXora design tutor. Ask me anything about HCI, or open a website report and ask me why its score is low and what to fix first." },
  ]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [mode, setMode] = useState<string>("");
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [msgs, open, sending]);

  const chips = [
    "Why is this score low?",
    "What should I fix first?",
    "How is the score calculated?",
    "Which of my sites is best?",
    "Explain recognition rather than recall",
  ];

  async function ask(text: string) {
    const message = text.trim();
    if (!message || sending) return;
    const history = msgs.map(m => ({ role: m.role, content: m.content }));
    setMsgs(prev => [...prev, { role: "user", content: message }]);
    setInput("");
    setSending(true);
    try {
      const out = await api.chat({ message, history, siteId: selected?.id ?? null });
      setMode(out.mode);
      setMsgs(prev => [...prev, { role: "assistant", content: out.reply, mode: out.mode }]);
    } catch {
      setMsgs(prev => [...prev, { role: "assistant", content: "Sorry, I could not reach the UXora server just now. Check that UXora is still running, then ask me again." }]);
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <button
        aria-label={open ? "Close Ora chatbot" : "Open Ora chatbot"}
        aria-expanded={open}
        onClick={() => setOpen(o => !o)}
        className="fixed bottom-5 right-5 z-50 flex items-center gap-2 bg-[#0F766E] hover:bg-[#115E59] text-white font-extrabold pl-2 pr-4 py-2 rounded-full shadow-xl"
      >
        <img src={tutorOwl} alt="" className="w-9 h-9 rounded-full object-cover bg-white" />
        {open ? "Close Ora" : "Ask Ora"}
      </button>

      {open && (
        <section aria-label="Ora generative AI chatbot" className="fixed bottom-24 right-4 sm:right-5 z-50 w-[min(92vw,380px)] bg-[var(--surface)] text-[#1E293B] border border-[var(--border)] rounded-3xl shadow-2xl overflow-hidden flex flex-col">
          <header className="bg-[#0F766E] text-white px-4 py-3 flex items-center gap-3">
            <img src={tutorOwl} alt="Ora the UXora tutor owl" className="w-10 h-10 rounded-2xl object-cover bg-white" />
            <div className="min-w-0 flex-1">
              <p className="font-extrabold leading-tight">Ora, UXora tutor</p>
              <p className="text-[11px] text-teal-50/90 truncate">
                {selected ? `Talking about: ${selected.name} (${selected.overallScore}/100)` : "Open a report for site-specific answers"}
              </p>
            </div>
            <span className={`shrink-0 text-[10px] font-extrabold px-2 py-1 rounded-full ${mode === "generative" ? "bg-amber-400 text-amber-950" : "bg-white/20 text-white"}`}>
              {mode === "generative" ? "GENERATIVE AI" : mode === "fallback" ? "OFFLINE TUTOR" : "AI TUTOR"}
            </span>
          </header>

          <div ref={scrollRef} className="h-[320px] overflow-y-auto px-3.5 py-3 space-y-2.5 bg-[#FFF9EE]">
            {msgs.map((m, i) => (
              <div key={i} className={m.role === "user" ? "flex justify-end" : "flex justify-start"}>
                <p className={`max-w-[86%] whitespace-pre-wrap text-sm leading-relaxed px-3.5 py-2.5 rounded-2xl ${m.role === "user" ? "bg-[#0F766E] text-white rounded-br-md" : "bg-white border border-amber-100 rounded-bl-md"}`}>
                  {m.content}
                </p>
              </div>
            ))}
            {sending && <p className="text-xs font-bold text-[#64748B] px-1">Ora is thinking…</p>}
          </div>

          <div className="px-3 pt-2.5 pb-1 flex flex-wrap gap-1.5 bg-[var(--surface)]">
            {chips.map(c => (
              <button key={c} aria-label={`Ask Ora: ${c}`} disabled={sending} onClick={() => ask(c)} className="text-[11px] font-bold bg-amber-100 hover:bg-amber-200 text-amber-900 px-2.5 py-1.5 rounded-full disabled:opacity-50">
                {c}
              </button>
            ))}
          </div>

          <form
            className="flex gap-2 p-3 bg-[var(--surface)]"
            onSubmit={e => { e.preventDefault(); ask(input); }}
          >
            <input
              aria-label="Ask Ora a question"
              value={input}
              onChange={e => setInput(e.target.value)}
              placeholder="Ask Ora about HCI or this report…"
              className="flex-1 min-w-0 border border-[var(--border)] rounded-full px-4 py-2.5 text-sm bg-white text-[#1E293B] outline-none focus:ring-2 ring-teal-600"
            />
            <button type="submit" aria-label="Send question to Ora" disabled={sending || !input.trim()} className="shrink-0 bg-[#FF6B6B] hover:bg-[#f05252] disabled:opacity-50 text-white font-extrabold px-4 py-2.5 rounded-full text-sm">
              Send
            </button>
          </form>
          <p className="px-4 pb-3 text-[10px] leading-relaxed text-[#64748B] bg-[var(--surface)]">
            Ora's chat is generative AI when an API key and internet are available, with an offline tutor fallback. UXora's scoring stays rule-based.
          </p>
        </section>
      )}
    </>
  );
}

type View = "library" | "compare" | "guide";

export function App() {
  const qc = useQueryClient();
  // Every fresh load opens on the landing page (with the author's
  // note); a remembered session lets Continue go straight to the
  // library without signing in again.
  const [screen, setScreen] = useState<"landing" | "app">("landing");
  const [theme, setTheme] = useState<"light" | "dark">(() =>
    typeof document !== "undefined" && document.documentElement.classList.contains("dark") ? "dark" : "light",
  );
  const [voiceStatus, setVoiceStatus] = useState("");
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  function speak(text: string) {
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.onend = () => setSpeaking(false);
      utter.onerror = () => setSpeaking(false);
      setSpeaking(true);
      window.speechSynthesis.resume();
      window.speechSynthesis.speak(utter);
    } catch { setSpeaking(false); }
  }
  function stopSpeaking() {
    try { window.speechSynthesis.cancel(); } catch { /* ignore */ }
    setSpeaking(false);
  }
  function startVoiceControl() {
    const SR = (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown }).SpeechRecognition
      || (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition;
    if (!SR) { setVoiceStatus("Voice control is not supported in this browser. Try Chrome."); return; }
    const rec = new (SR as new () => {
      lang: string; interimResults: boolean;
      onresult: ((e: { results: { [i: number]: { [j: number]: { transcript: string } } } }) => void) | null;
      onend: (() => void) | null; onerror: (() => void) | null; start: () => void;
    })();
    rec.lang = "en-US"; rec.interimResults = false;
    setListening(true);
    setVoiceStatus("Listening... speak naturally, like: open my website, read my fix list, make text bigger, or help.");
    rec.onresult = (e) => {
      const said = e.results[0][0].transcript.toLowerCase().trim();
      setVoiceStatus(`Heard: "${said}"`);
      // Natural phrasing, not fixed commands: match the intent and any
      // website name mentioned, in whatever words she uses.
      const words = said.replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
      const has = (...ws: string[]) => ws.some((w) => words.includes(w) || said.includes(w));
      const genericNameWords = ["website", "site", "web", "app", "online", "platform", "evaluator", "evaluation", "hci", "the", "and", "for"];
      const siteMentioned = sites.find((s) => {
        const name = s.name.toLowerCase().replace(/[^a-z0-9 ]/g, " ").trim();
        return name && (said.includes(name) || name.split(/\s+/).some((part) => part.length > 2 && !genericNameWords.includes(part) && words.includes(part)));
      });
      const domain = said.match(/([a-z0-9-]+\s*(dot|\.)\s*[a-z]{2,})/)?.[1]?.replace(/\s*dot\s*/g, ".").replace(/\s/g, "");
      if (has("stop", "quiet", "silence", "shut up")) stopSpeaking();
      else if (has("help", "commands", "what can you do")) {
        setVoiceStatus("Try: open my website, download PDF, re-evaluate, read my fix list, dark theme, bigger text, colorblind mode, stop.");
        speak("You can say open my website, open compare, evaluate a website, read my fix list, dark theme, bigger text, or stop.");
      }
      else if (has("download", "pdf", "save report", "get report")) {
        const target = siteMentioned ?? selected;
        if (target) {
          const a = document.createElement("a");
          a.href = `/api/websites/${target.id}/report.pdf`;
          a.download = "";
          document.body.appendChild(a); a.click(); a.remove();
          setVoiceStatus(`Downloading the PDF report for ${target.name}.`);
        } else setVoiceStatus("Open a website report first, then say download PDF.");
      }
      else if (has("re-evaluate", "re evaluate", "reevaluate", "re-check", "re check", "recheck", "evaluate again", "check again", "run again", "refresh score")) {
        const target = siteMentioned ?? selected;
        if (target) { reMut.mutate(target.id); setVoiceStatus(`Re-evaluating ${target.name}.`); }
        else setVoiceStatus("Open a website report first, then say re-evaluate.");
      }
      else if (has("score", "grade", "result")) {
        speak(selected ? `${selected.name} scored ${selected.overallScore} out of 100, grade ${selected.grade}.` : "Open a website report and I will tell you its score.");
      }
      else if (has("fix", "fixes") || (has("read", "listen", "speak", "tell me") && has("ora", "list", "tips", "advice"))) {
        const tips = selectedEv?.tutorTips ?? [];
        speak(tips.length ? `Ora's fix list. ${tips.map((tip, i) => `${i + 1}. ${tip.title}. ${tip.description}`).join(" ")}` : "Open a website report first, then ask me to read the fix list.");
      }
      else if (domain || has("evaluate", "check", "test", "analyse", "analyze", "scan")) {
        if (domain) { setUrl(domain); setView("library"); setSelectedId(null); setVoiceStatus(`Filled in ${domain}. Press Evaluate to start.`); }
        else if (siteMentioned) { reMut.mutate(siteMentioned.id); setVoiceStatus(`Re-evaluating ${siteMentioned.name}.`); }
        else if (selected && has("this", "it")) { reMut.mutate(selected.id); setVoiceStatus(`Re-evaluating ${selected.name}.`); }
        else setVoiceStatus("Which website? Say: evaluate example dot com.");
      }
      else if (siteMentioned && has("open", "show", "view", "website", "site", "report", "my")) {
        setView("library"); setSelectedId(siteMentioned.id);
        setVoiceStatus(`Opening ${siteMentioned.name}.`);
      }
      else if (has("open", "show", "view") && has("website", "site", "websites", "sites")) { setView("library"); setSelectedId(null); setVoiceStatus("Here are your websites. Say open and the website name."); }
      else if (has("compare", "comparison", "versus", "against")) setView("compare");
      else if (has("guide", "learn", "tutorial", "heuristics")) setView("guide");
      else if (has("library", "sites", "home", "back", "list")) { setView("library"); setSelectedId(null); }
      else if (has("dark", "night", "light", "bright")) {
        // The last theme word wins, so "switch from dark to light" works.
        const wantDark = Math.max(said.lastIndexOf("dark"), said.lastIndexOf("night")) > Math.max(said.lastIndexOf("light"), said.lastIndexOf("bright"));
        if ((wantDark && theme !== "dark") || (!wantDark && theme !== "light")) toggleTheme();
        setVoiceStatus(wantDark ? "Dark theme is on." : "Light theme is on.");
      }
      else if (has("bigger", "larger", "increase text", "zoom")) {
        document.documentElement.style.fontSize = "125%";
        try { const a = JSON.parse(localStorage.getItem("uxora-accessibility") || "{}"); a.textSize = 125; localStorage.setItem("uxora-accessibility", JSON.stringify(a)); } catch { /* ignore */ }
        setVoiceStatus("Text is bigger now.");
      }
      else if (has("smaller", "decrease text")) {
        document.documentElement.style.fontSize = "100%";
        try { const a = JSON.parse(localStorage.getItem("uxora-accessibility") || "{}"); a.textSize = 100; localStorage.setItem("uxora-accessibility", JSON.stringify(a)); } catch { /* ignore */ }
        setVoiceStatus("Text is back to normal size.");
      }
      else if (has("colorblind", "colourblind", "color blind", "colour blind")) {
        const on = (words.includes("off") || words.includes("disable") || words.includes("remove")) ? (document.documentElement.classList.remove("cb"), false)
          : (words.includes("on") || words.includes("enable")) ? (document.documentElement.classList.add("cb"), true)
          : document.documentElement.classList.toggle("cb");
        try { const a = JSON.parse(localStorage.getItem("uxora-accessibility") || "{}"); a.colorblind = on; localStorage.setItem("uxora-accessibility", JSON.stringify(a)); } catch { /* ignore */ }
        setVoiceStatus(on ? "Colorblind friendly colors are on." : "Colorblind friendly colors are off.");
      }
      else if (has("contrast")) {
        const on = (words.includes("off") || words.includes("disable") || words.includes("remove")) ? (document.documentElement.classList.remove("hc"), false)
          : (words.includes("on") || words.includes("enable")) ? (document.documentElement.classList.add("hc"), true)
          : document.documentElement.classList.toggle("hc");
        try { const a = JSON.parse(localStorage.getItem("uxora-accessibility") || "{}"); a.contrast = on; localStorage.setItem("uxora-accessibility", JSON.stringify(a)); } catch { /* ignore */ }
        setVoiceStatus(on ? "High contrast is on." : "High contrast is off.");
      }
      else if (has("sign out", "logout", "log out")) handleSignOut();
      else {
        setVoiceStatus(`I heard "${said}". Try saying: open my website, open compare, read my fix list, or help.`);
      }
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => { setListening(false); setVoiceStatus("Voice control stopped. Check microphone permission and try again."); };
    try { rec.start(); } catch { setListening(false); }
  }
  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.classList.toggle("dark", next === "dark");
    try { localStorage.setItem("uxora-theme", next); } catch { /* ignore */ }
  }
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  useEffect(() => {
    let alive = true;
    api.me()
      .then((out) => { if (alive) setUser(out.user); })
      .catch(() => { if (alive) setUser(null); })
      .finally(() => { if (alive) setAuthLoading(false); });
    return () => { alive = false; };
  }, []);
  const [view, setView] = useState<View>("library");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  // Every new screen/page starts at the top, not where the last page was scrolled.
  useEffect(() => { window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior }); }, [screen, view, selectedId]);
  const [compareIds, setCompareIds] = useState<number[]>([]);
  const [url, setUrl] = useState(""); const [name, setName] = useState(""); const [versionLabel, setVersionLabel] = useState("v1"); const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState(""); const [search, setSearch] = useState("");
  const [tutorMsg, setTutorMsg] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState(false); const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const sitesQ = useQuery({ queryKey: ["websites", user?.id ?? "anon"], queryFn: () => api.listWebsites({ limit: 50 }), enabled: screen === "app" && Boolean(user) });
  const sites = (sitesQ.data?.websites ?? []).map(s => ({ ...s, name: cleanText(s.name) }));
  const selected = sites.find(s => s.id === selectedId) ?? null;
  const selectedEv = selected ? parseEv(selected) : null;

  const addMut = useMutation({
    mutationFn: async () => await api.addWebsite({ url: url.trim(), name: name.trim(), versionLabel: versionLabel.trim() || "v1", notes: notes.trim() }),
    onSuccess: (d) => { qc.invalidateQueries({ queryKey: ["websites"] }); setUrl(""); setName(""); setNotes(""); setSelectedId(d.id); setView("library"); },
    onError: (e) => setFormError(e instanceof Error ? e.message : "UXora could not evaluate that URL. Check it and try again."),
  });
  const delMut = useMutation({ mutationFn: async (id: number) => await api.deleteWebsite({ id }), onSuccess: () => { qc.invalidateQueries({ queryKey: ["websites"] }); setSelectedId(null); } });
  const reMut = useMutation({ mutationFn: async (id: number) => await api.reEvaluate({ id }), onSuccess: () => qc.invalidateQueries({ queryKey: ["websites"] }) });

  const filtered = useMemo(() => sites.filter(s => !search || (s.name + s.url + s.versionLabel).toLowerCase().includes(search.toLowerCase())), [sites, search]);
  const avg = sites.length ? Math.round(sites.reduce((a, s) => a + s.overallScore, 0) / sites.length) : 0;
  const best = sites.length ? sites.reduce((a, b) => (b.overallScore > a.overallScore ? b : a)) : null;
  const needsWork = sites.filter(s => s.overallScore < 70).length;
  const compareSites = sites.filter(s => compareIds.includes(s.id));
  const tutorLines = [
    "Hi! I'm Ora, your UXora design tutor. Paste any URL and I'll check all 10 Nielsen heuristics for you, kindly, but honestly!",
    "Tip from Ora: Fix ONE heuristic at a time. Start with your lowest score, small wins stack up fast in UXora.",
    "Ora says: Labels are love letters to your users. Every form field, icon and image deserves one.",
    "Comparing v1 vs v2 in UXora? Look at the radar shape, not just the total, a balanced shape beats a spiky one!",
  ];

  const toggleCompare = (id: number) => setCompareIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : prev.length >= 4 ? prev : [...prev, id]);

  // Compare chart data
  const compareRadarData = useMemo(() => {
    if (!compareSites.length) return [];
    const first = parseEv(compareSites[0]!);
    return (first.heuristics ?? []).map((h, i) => {
      const row: Record<string, string | number> = { subject: h.short };
      compareSites.forEach(s => { const ev = parseEv(s); row[`${s.name} ${s.versionLabel}`] = ev.heuristics?.[i]?.score ?? 0; });
      return row;
    });
  }, [compareSites]);
  const compareBarData = useMemo(() => compareSites.map(s => { const ev = parseEv(s); return { name: `${s.versionLabel}`, full: s.name, Overall: s.overallScore, Usability: ev.summative?.usability ?? 0, Learnability: ev.summative?.learnability ?? 0, Accessibility: ev.summative?.accessibility ?? 0 }; }), [compareSites]);
  const versionLineData = useMemo(() => [...compareSites].reverse().map(s => ({ version: s.versionLabel, score: s.overallScore, name: s.name })), [compareSites]);
  const radarData = useMemo(() => (selectedEv?.heuristics ?? []).map(h => ({ subject: h.short, score: h.score })), [selectedEv]);

  function handleAuthenticated(nextUser: AuthUser) {
    setUser(nextUser);
    setSelectedId(null);
    setCompareIds([]);
    setScreen("app");
    qc.invalidateQueries({ queryKey: ["websites"] });
  }
  async function handleSignOut() {
    try { await api.signOut(); } catch { /* cookie cleared server-side or already gone */ }
    setUser(null);
    setSelectedId(null);
    setCompareIds([]);
    qc.removeQueries({ queryKey: ["websites"] });
    setScreen("landing");
  }

  if (screen === "landing") {
    return (
      <Landing
        user={user}
        authLoading={authLoading}
        onAuthenticated={handleAuthenticated}
        onEnterApp={() => setScreen("app")}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)] pb-10">
      {/* UXora Header */}
      <header className="sticky top-0 z-40 pt-safe bg-[var(--bg)]/95 backdrop-blur border-b border-[var(--border)]">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center gap-x-2 gap-y-2 px-3 py-2.5 sm:gap-3 sm:px-4 sm:py-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--surface)]/60 shadow-lg backdrop-blur-md sm:h-12 sm:w-12"><img src={uxoraMarkLight} alt="UXora logo" className="h-8 w-8 object-contain dark:hidden sm:h-10 sm:w-10" /><img src={uxoraMarkDark} alt="" aria-hidden="true" className="hidden h-8 w-8 object-contain dark:block sm:h-10 sm:w-10" /></span>
          <div className="leading-none">
            <p className="text-[22px] font-extrabold tracking-tight sm:text-[26px]"><span className="bg-[linear-gradient(120deg,#2563EB,#22D3EE_55%,#1D4ED8)] bg-clip-text text-transparent">UX</span><span className="text-[var(--text)]">ora</span></p>
            <p className="hidden text-[11px] font-semibold tracking-wide text-[var(--dim)] min-[420px]:block">WEBSITE HCI EVALUATOR</p>
          </div>
          <nav className="order-3 flex min-w-0 flex-[1_1_200px] gap-1.5 sm:order-none sm:ml-auto sm:flex-none" aria-label="UXora main navigation">
            {(["library", "compare", "guide"] as View[]).map(v => (
              <button key={v} aria-label={`UXora ${v} view`} onClick={() => setView(v)} className={`flex-1 whitespace-nowrap px-1.5 py-2 rounded-full text-xs font-bold capitalize sm:flex-none sm:px-3.5 sm:text-sm ${view === v ? "bg-[#0F766E] text-white" : "bg-white text-[#1E293B] border border-[var(--border)]"}`}>{v === "library" ? "My Sites" : v === "compare" ? "Compare" : "Guide"}</button>
            ))}
          </nav>
          <div className="order-2 ml-auto flex items-center gap-1.5 sm:order-none sm:ml-0">
            <span className="hidden lg:inline-flex items-center gap-1.5 text-xs font-extrabold bg-[var(--surface)] border border-[var(--border)] rounded-full px-3 py-2" role="status">
              {user?.isGuest ? "👤 Guest" : `👋 ${user?.name?.split(" ")[0] ?? ""}`}
            </span>
            <button type="button" onClick={toggleTheme} aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"} title={theme === "dark" ? "Light theme" : "Dark theme"} className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-lg shadow-sm backdrop-blur-md">{theme === "dark" ? "☀️" : "🌙"}</button>
            <button type="button" onClick={startVoiceControl} aria-label="Voice control" title="Voice control" className={`flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-lg shadow-sm backdrop-blur-md ${listening ? "animate-pulse ring-2 ring-rose-400" : ""}`}>🎙️</button>
            <AccessibilityMenu />
          </div>
          <div className="order-4 flex shrink-0 items-center gap-1.5 sm:order-none">
            <button aria-label="Back to UXora landing page" onClick={() => setScreen("landing")} className="whitespace-nowrap px-2 py-2 rounded-full text-xs font-bold bg-white text-[#1E293B] border border-[var(--border)] sm:px-3 sm:text-sm">Home</button>
            <button aria-label="Sign out of UXora" onClick={handleSignOut} className="whitespace-nowrap px-2 py-2 rounded-full text-xs font-bold bg-white text-rose-600 border border-rose-200 sm:px-3 sm:text-sm">Sign out</button>
          </div>
        </div>
        {(voiceStatus || speaking) && (
          <div className="max-w-6xl mx-auto px-4 pb-3">
            <p role="status" aria-live="polite" className="text-xs sm:text-sm font-semibold bg-[var(--surface)] border border-[var(--border)] rounded-2xl px-4 py-2.5 flex flex-wrap items-center gap-2"><span>🎙️ {speaking ? "Ora is speaking..." : voiceStatus}</span>{speaking && <button type="button" onClick={stopSpeaking} aria-label="Stop Ora speaking" className="ml-auto shrink-0 bg-rose-600 text-white font-extrabold px-4 py-1.5 rounded-full">⏹ Stop speaking</button>}</p>
          </div>
        )}
      </header>

      {user?.isGuest && (
        <div className="max-w-6xl mx-auto px-3 pt-3 sm:px-4">
          <p className="text-xs sm:text-sm font-semibold bg-amber-100 text-amber-900 border border-amber-200 rounded-2xl px-4 py-2.5 flex flex-wrap items-center gap-2">
            <span>You're browsing as <strong>Guest</strong>, this library is private to this browser. Sign up to keep it permanently and use it on any device; your guest websites will move into your account.</span>
            <button aria-label="Sign up to keep your guest library" onClick={() => setScreen("landing")} className="ml-auto shrink-0 bg-amber-400 hover:bg-amber-500 text-amber-950 font-extrabold px-4 py-1.5 rounded-full">Sign up free</button>
          </p>
        </div>
      )}

      <main className="max-w-6xl mx-auto px-4">
        {view === "guide" && (
          <section className="py-6 space-y-5" aria-label="UXora guide">
            <h1 className="text-3xl font-extrabold">How UXora evaluates a website</h1>
            <p className="text-[var(--dim)] leading-relaxed max-w-2xl">UXora runs four lenses on every URL you add. Together they cover what your HCI course, your users, and your examiner care about.</p>
            <div className="grid md:grid-cols-2 gap-4">
              {[
                ["1 · Heuristic Evaluation", "Nielsen's 10 heuristics, scored one by one with evidence from the real page, headings, labels, alt text, landmarks, navigation and more. Each shows ✓ Fulfils, ◐ Partial or ✕ Not yet."],
                ["2 · Computer Graphics Evaluation", "Colour & contrast, typography, visual hierarchy, layout & grid, imagery & icons, and branding consistency, the visual layer of HCI."],
                ["3 · Cognitive Walkthrough", "Four realistic tasks walked step-by-step: Will the user know what to do? Notice the right action? Understand the feedback? UXora answers each question."],
                ["4 · Summative Evaluation", "One overall UXora score & grade, a SUS-style estimate, plus usability, learnability, efficiency, satisfaction and accessibility, the numbers for your report."],
              ].map(([t, d]) => (<article key={t} className="bg-[var(--surface)] rounded-3xl p-5 border border-[var(--border)]"><h2 className="font-extrabold text-lg mb-2">{t}</h2><p className="text-sm leading-relaxed text-[var(--dim)]">{d}</p></article>))}
            </div>
            <div className="bg-teal-50 text-[#1E293B] border border-teal-100 rounded-3xl p-5 flex gap-4 items-start">
              <img src={tutorOwl} alt="Ora the UXora owl tutor" className="w-20 h-20 rounded-2xl object-cover bg-white" />
              <div><h2 className="font-extrabold">Meet Ora, your UXora tutor</h2><p className="text-sm text-[#475569] leading-relaxed mt-1">Ora turns your lowest scores into a friendly, ordered fix-list. Ora never just says "bad design", Ora shows the evidence, explains the principle, and gives you the exact change to try next. Add the same site as v1 and v2, then use Compare to prove your redesign worked.</p></div>
            </div>
          </section>
        )}

        {view === "compare" && (
          <section className="py-6 space-y-5" aria-label="UXora compare websites">
            <div><h1 className="text-3xl font-extrabold">Compare with UXora</h1><p className="text-[var(--dim)] mt-1">Pick 2–4 websites or versions (v1 vs v2 vs v3) to compare side by side.</p></div>
            {sites.length < 2 ? (
              <div className="bg-[var(--surface)] rounded-3xl p-8 text-center border border-[var(--border)]"><img src={tutorOwl} alt="Ora waiting to compare" className="w-28 h-28 mx-auto rounded-3xl object-cover bg-white" /><p className="font-bold mt-4">Ora needs at least 2 evaluated sites to compare.</p><p className="text-sm text-[var(--dim)] mt-1">Add another website or a new version of the same site from My Sites.</p><button aria-label="Go to My Sites to add a website" onClick={() => setView("library")} className="mt-4 bg-[#0F766E] text-white font-bold px-5 py-2.5 rounded-full">Add a website</button></div>
            ) : (
              <>
                <div className="flex flex-wrap gap-2" role="group" aria-label="Choose websites to compare in UXora">
                  {sites.map(s => (<button key={s.id} aria-label={`Compare ${s.name} ${s.versionLabel}`} aria-pressed={compareIds.includes(s.id)} onClick={() => toggleCompare(s.id)} className={`px-4 py-2.5 rounded-full text-sm font-bold border ${compareIds.includes(s.id) ? "bg-[#0F766E] text-white border-[#0F766E]" : "bg-white text-[#1E293B] border-[var(--border)]"}`}>{compareIds.includes(s.id) ? "✓ " : ""}{s.name} · {s.versionLabel} · {s.overallScore}</button>))}
                </div>
                {compareSites.length >= 2 ? (
                  <div className="space-y-5">
                    <div className="grid md:grid-cols-2 gap-4">
                      {compareSites.map(s => (<article key={s.id} className="bg-[var(--surface)] rounded-3xl p-5 border border-[var(--border)] flex items-center gap-4"><ScoreDial score={s.overallScore} grade={s.grade} size={96} /><div><h2 className="font-extrabold">{s.name}</h2><p className="text-xs font-bold text-teal-700 bg-teal-50 inline-block px-2 py-0.5 rounded-full mt-1">{s.versionLabel}</p><p className="text-xs text-[var(--dim)] mt-2 break-all">{s.url}</p></div></article>))}
                    </div>
                    <article className="bg-[var(--surface)] rounded-3xl p-5 border border-[var(--border)]"><h2 className="font-extrabold mb-3">UXora Heuristic Radar, overlay</h2><div className="h-[340px]"><ResponsiveContainer width="100%" height="100%"><RadarChart data={compareRadarData}><PolarGrid /><PolarAngleAxis dataKey="subject" tick={{ fontSize: 11 }} /><PolarRadiusAxis domain={[0, 100]} tick={{ fontSize: 10 }} />{compareSites.map((s, i) => (<Radar key={s.id} name={`${s.name} ${s.versionLabel}`} dataKey={`${s.name} ${s.versionLabel}`} stroke={["#0F766E", "#FF6B6B", "#F59E0B", "#6366F1"][i]} fill={["#0F766E", "#FF6B6B", "#F59E0B", "#6366F1"][i]} fillOpacity={0.18} />))}<Legend /><Tooltip /></RadarChart></ResponsiveContainer></div></article>
                    <div className="grid md:grid-cols-2 gap-4">
                      <article className="bg-[var(--surface)] rounded-3xl p-5 border border-[var(--border)]"><h2 className="font-extrabold mb-3">Summative scores</h2><div className="h-[280px]"><ResponsiveContainer width="100%" height="100%"><BarChart data={compareBarData}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" /><YAxis domain={[0, 100]} /><Tooltip /><Legend /><Bar dataKey="Overall" fill="#0F766E" radius={[6, 6, 0, 0]} /><Bar dataKey="Usability" fill="#F59E0B" radius={[6, 6, 0, 0]} /><Bar dataKey="Accessibility" fill="#FF6B6B" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div></article>
                      <article className="bg-[var(--surface)] rounded-3xl p-5 border border-[var(--border)]"><h2 className="font-extrabold mb-3">Version progress</h2><div className="h-[280px]"><ResponsiveContainer width="100%" height="100%"><LineChart data={versionLineData}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="version" /><YAxis domain={[0, 100]} /><Tooltip /><Line type="monotone" dataKey="score" name="UXora score" stroke="#0F766E" strokeWidth={3} dot={{ r: 6 }} /></LineChart></ResponsiveContainer></div><p className="text-xs text-[var(--dim)]">Winner: <strong>{compareSites.reduce((a, b) => b.overallScore > a.overallScore ? b : a).name} ({compareSites.reduce((a, b) => b.overallScore > a.overallScore ? b : a).versionLabel})</strong> with {Math.max(...compareSites.map(s => s.overallScore))}/100, Ora approves of measuring, not guessing!</p></article>
                    </div>
                    <article className="bg-[var(--surface)] rounded-3xl p-5 border border-[var(--border)] overflow-x-auto"><h2 className="font-extrabold mb-3">Heuristic-by-heuristic table</h2><table className="w-full text-sm min-w-[520px]"><thead><tr className="text-left text-[var(--dim)]"><th className="py-2">Heuristic</th>{compareSites.map(s => (<th key={s.id} className="py-2">{s.name} {s.versionLabel}</th>))}</tr></thead><tbody>{(parseEv(compareSites[0]!).heuristics ?? []).map((h, i) => (<tr key={h.id} className="border-t border-[var(--border)]"><td className="py-2 font-semibold">{h.name}</td>{compareSites.map(s => { const sc = parseEv(s).heuristics?.[i]?.score ?? 0; return (<td key={s.id} className="py-2"><span className={`px-2 py-1 rounded-full text-xs font-bold ${scoreBg(sc)}`}>{sc} · {statusLabel(parseEv(s).heuristics?.[i]?.status ?? "")}</span></td>); })}</tr>))}</tbody></table></article>
                  </div>
                ) : (<p className="text-center font-semibold text-[var(--dim)] py-6">Select at least 2 sites above to see UXora comparison graphs.</p>)}
              </>
            )}
          </section>
        )}

        {view === "library" && (
          <>
            {/* Hero + Tutor */}
            <section className="py-6 grid md:grid-cols-[1.35fr_1fr] gap-4 items-stretch">
              <div className="bg-[#0F766E] text-white rounded-[28px] p-6 md:p-8 relative overflow-hidden">
                <p className="text-xs font-extrabold tracking-widest text-teal-100">UXORA • DESIGN • HCI • GRAPHICS</p>
                <h1 className="text-3xl md:text-4xl font-extrabold leading-tight mt-2">Is your website actually easy to use? UXora will tell you, kindly.</h1>
                <p className="text-teal-50/90 mt-3 leading-relaxed max-w-lg">Add any website by URL. UXora checks all 10 Nielsen heuristics, graphics & visual design, a cognitive walkthrough, and a summative score, then Ora suggests exactly what to fix first.</p>
                <div className="flex gap-4 mt-5 text-center">
                  <div className="bg-white/15 rounded-2xl px-4 py-3"><p className="text-2xl font-extrabold">{sites.length}</p><p className="text-[11px] font-bold">SITES IN UXORA</p></div>
                  <div className="bg-white/15 rounded-2xl px-4 py-3"><p className="text-2xl font-extrabold">{sites.length ? avg : "-"}</p><p className="text-[11px] font-bold">AVERAGE SCORE</p></div>
                  <div className="bg-white/15 rounded-2xl px-4 py-3"><p className="text-2xl font-extrabold">{needsWork}</p><p className="text-[11px] font-bold">NEED LOVE (&lt;70)</p></div>
                </div>
                {best && <p className="mt-4 text-sm">🏆 Best in UXora so far: <strong>{best.name} ({best.versionLabel})</strong>, {best.overallScore}/100</p>}
              </div>
              <div className="bg-[var(--surface)] rounded-[28px] p-5 border-2 border-dashed border-amber-300 flex gap-4">
                <img src={tutorOwl} alt="Ora, the cute UXora design tutor owl" className="w-28 h-28 md:w-32 md:h-32 rounded-3xl object-cover bg-white shrink-0" />
                <div>
                  <p className="text-xs font-extrabold tracking-widest text-[#FF6B6B]">ORA • YOUR UXORA TUTOR</p>
                  <p className="font-semibold leading-snug mt-1.5 text-[15px]">{tutorLines[tutorMsg % tutorLines.length]}</p>
                  <button aria-label="Hear another tip from Ora the UXora tutor" onClick={() => setTutorMsg(m => m + 1)} className="mt-3 bg-amber-400 hover:bg-amber-500 text-amber-950 font-extrabold text-sm px-4 py-2 rounded-full">Another tip, Ora →</button>
                </div>
              </div>
            </section>

            {/* Add website */}
            <section className="bg-[var(--surface)] rounded-[28px] p-5 md:p-6 border border-[var(--border)] shadow-sm" aria-label="Add a website to UXora">
              <h2 className="text-xl font-extrabold">＋ Add a website to UXora</h2>
              <p className="text-sm text-[var(--dim)] mt-1">Paste a URL, a live site, your course project, or a new version (v2, Redesign…) of one you've already added.</p>
              <form className="grid md:grid-cols-[2fr_1fr_0.7fr] gap-3 mt-4" onSubmit={(e) => { e.preventDefault(); if (!url.trim()) { setFormError("Please paste a website URL first, e.g. https://example.com"); return; } setFormError(""); addMut.mutate(); }}>
                <div><label htmlFor="uxora-url" className="text-xs font-bold">Website URL *</label><input name="url" id="uxora-url" aria-label="Website URL to evaluate in UXora" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://your-website.com" className="w-full mt-1 border border-[var(--border)] rounded-xl px-3.5 py-2.5 bg-[var(--bg)] outline-none focus:ring-2 ring-teal-600" /></div>
                <div><label htmlFor="uxora-name" className="text-xs font-bold">Site name (optional)</label><input name="name" id="uxora-name" aria-label="Site name" value={name} onChange={e => setName(e.target.value)} placeholder="My Portfolio" className="w-full mt-1 border border-[var(--border)] rounded-xl px-3.5 py-2.5 bg-[var(--bg)] outline-none focus:ring-2 ring-teal-600" /></div>
                <div><label htmlFor="uxora-version" className="text-xs font-bold">Version label</label><input name="versionLabel" id="uxora-version" aria-label="Version label" value={versionLabel} onChange={e => setVersionLabel(e.target.value)} placeholder="v1" className="w-full mt-1 border border-[var(--border)] rounded-xl px-3.5 py-2.5 bg-[var(--bg)] outline-none focus:ring-2 ring-teal-600" /></div>
                <div className="md:col-span-2"><label htmlFor="uxora-notes" className="text-xs font-bold">Notes for Ora (optional)</label><input name="notes" id="uxora-notes" aria-label="Notes for the evaluation" value={notes} onChange={e => setNotes(e.target.value)} placeholder="e.g. Redesign after heuristic class, focus on forms & navigation" className="w-full mt-1 border border-[var(--border)] rounded-xl px-3.5 py-2.5 bg-[var(--bg)] outline-none focus:ring-2 ring-teal-600" /></div>
                <div className="flex items-end"><button type="submit" aria-label="Evaluate website with UXora" disabled={addMut.isPending} className="w-full bg-[#FF6B6B] hover:bg-[#f05252] disabled:opacity-60 text-white font-extrabold py-3 rounded-xl">{addMut.isPending ? "🔍 UXora is evaluating…" : "Evaluate with UXora →"}</button></div>
              </form>
              {formError && <p role="alert" className="mt-3 text-sm font-semibold text-rose-600 bg-rose-50 border border-rose-100 rounded-xl px-3 py-2">{formError}</p>}
              <p className="text-xs text-[var(--dim)] mt-3">UXora fetches the live page and scores real evidence (headings, labels, alt text, landmarks…). If a site blocks fetching, UXora marks it “Limited scan”, never pretend otherwise.</p>
            </section>

            {/* Search + list / detail */}
            {!selected && (
              <section className="mt-6" aria-label="Websites evaluated by UXora">
                <div className="flex items-center gap-3 flex-wrap"><h2 className="text-xl font-extrabold">Your UXora library</h2><input aria-label="Search your UXora library" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search sites…" className="ml-auto border border-[var(--border)] rounded-full px-4 py-2 bg-white text-[#1E293B] text-sm outline-none focus:ring-2 ring-teal-600 w-52" /></div>
                {sitesQ.isPending ? <p className="py-10 text-center font-semibold text-[var(--dim)]">UXora is loading your sites…</p> : filtered.length === 0 ? (
                  <div className="bg-[var(--surface)] rounded-3xl border border-[var(--border)] p-10 text-center mt-4"><img src={tutorOwl} alt="Ora waiting for your first website in UXora" className="w-32 h-32 mx-auto rounded-3xl object-cover" /><h3 className="font-extrabold text-lg mt-4">No websites in UXora yet</h3><p className="text-sm text-[var(--dim)] mt-1 max-w-md mx-auto">Paste your first URL above, try your portfolio, a class project, or a favourite site, and Ora will give it a full HCI report card in seconds.</p></div>
                ) : (
                  <div className="grid md:grid-cols-2 gap-4 mt-4">
                    {filtered.map(s => { const ev = parseEv(s); const low = [...(ev.heuristics ?? [])].sort((a, b) => a.score - b.score)[0]; return (
                      <article key={s.id} className="bg-[var(--surface)] rounded-3xl p-5 border border-[var(--border)] hover:shadow-md transition-shadow">
                        <div className="flex gap-4"><ScoreDial score={s.overallScore} grade={s.grade} size={104} /><div className="min-w-0 flex-1"><div className="flex items-start gap-2"><h3 className="font-extrabold text-lg leading-tight truncate">{s.name}</h3><span className="shrink-0 text-[11px] font-extrabold bg-teal-700 text-white px-2 py-1 rounded-full">{s.versionLabel}</span></div><a href={s.url} target="_blank" rel="noreferrer" className="text-xs text-teal-700 underline break-all">{s.url}</a><p className="text-xs mt-1.5"><span className={`px-2 py-0.5 rounded-full font-bold ${ev.reachable ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>{ev.reachable ? "● Live scan" : "● Limited scan"}</span> <span className="text-[var(--dim)]">{new Date(s.evaluated_at).toLocaleDateString()}</span></p>{low && <p className="text-xs mt-2 bg-amber-50 text-[#1E293B] border border-amber-100 rounded-xl px-2.5 py-2"><strong>Ora's focus:</strong> {low.name} ({low.score}), fix this first.</p>}</div></div>
                        <div className="grid grid-cols-3 gap-2 mt-4 text-center text-xs font-bold"><span className="bg-[var(--bg)] rounded-xl py-2">Usability<br /><span className="text-base" style={{ color: scoreColor(ev.summative?.usability ?? 0) }}>{ev.summative?.usability ?? "-"}</span></span><span className="bg-[var(--bg)] rounded-xl py-2">Learnability<br /><span className="text-base" style={{ color: scoreColor(ev.summative?.learnability ?? 0) }}>{ev.summative?.learnability ?? "-"}</span></span><span className="bg-[var(--bg)] rounded-xl py-2">Accessibility<br /><span className="text-base" style={{ color: scoreColor(ev.summative?.accessibility ?? 0) }}>{ev.summative?.accessibility ?? "-"}</span></span></div>
                        <div className="flex gap-2 mt-4"><button aria-label={`View full UXora report for ${s.name}`} onClick={() => setSelectedId(s.id)} className="flex-1 bg-[#0F766E] text-white font-bold py-2.5 rounded-xl">Full UXora report →</button><button aria-label={`Add ${s.name} to UXora comparison`} aria-pressed={compareIds.includes(s.id)} onClick={() => { toggleCompare(s.id); }} className={`px-4 rounded-xl font-bold border ${compareIds.includes(s.id) ? "bg-amber-400 text-amber-950 border-amber-400" : "bg-white text-[#1E293B] border-[var(--border)]"}`}>{compareIds.includes(s.id) ? "✓ Compare" : "Compare"}</button><a href={`/api/websites/${s.id}/report.pdf`} download aria-label={`Download PDF report for ${s.name}`} title="Download PDF report" className="px-4 py-2.5 rounded-xl font-bold border bg-white text-[#1E293B] border-[var(--border)] flex items-center">⬇ PDF</a>{confirmDeleteId === s.id ? <><button aria-label={`Confirm delete ${s.name} from UXora library`} onClick={() => { delMut.mutate(s.id); setConfirmDeleteId(null); }} className="px-4 py-2.5 rounded-xl font-bold bg-rose-600 text-white">Confirm delete?</button><button aria-label="Cancel delete" onClick={() => setConfirmDeleteId(null)} className="px-4 py-2.5 rounded-xl font-bold border bg-white text-[#1E293B] border-[var(--border)]">Cancel</button></> : <button aria-label={`Delete ${s.name} from UXora library`} onClick={() => setConfirmDeleteId(s.id)} className="px-4 py-2.5 rounded-xl font-bold border bg-white text-rose-600 border-rose-200">Delete</button>}</div>
                        {compareIds.length >= 2 && <button aria-label="Open UXora comparison" onClick={() => setView("compare")} className="w-full mt-2 text-sm font-bold text-teal-700 underline py-1">Open UXora comparison ({compareIds.length} selected) →</button>}
                      </article>); })}
                  </div>
                )}
              </section>
            )}

            {selected && selectedEv && (
              <section className="mt-6 space-y-5" aria-label={`UXora report for ${selected.name}`}>
                <button aria-label="Back to UXora library" onClick={() => setSelectedId(null)} className="font-bold text-teal-700 bg-white border border-[var(--border)] px-4 py-2 rounded-full">← Back to UXora library</button>
                <div className="bg-[var(--surface)] rounded-[28px] p-6 border border-[var(--border)] flex flex-col md:flex-row gap-6 items-center">
                  <ScoreDial score={selected.overallScore} grade={selected.grade} size={168} />
                  <div className="flex-1 text-center md:text-left">
                    <p className="text-xs font-extrabold tracking-widest text-[#FF6B6B]">UXORA REPORT • {selected.versionLabel}</p>
                    <h2 className="text-3xl font-extrabold mt-1">{selected.name}</h2>
                    <a href={selected.url} target="_blank" rel="noreferrer" className="text-sm text-teal-700 underline break-all">{selected.url}</a>
                    <p className="mt-3 font-semibold leading-relaxed">{selectedEv.summative?.verdict}</p>
                    <p className="text-sm text-[var(--dim)] mt-1">{selectedEv.reachable ? "Live scan of the real page" : `Limited scan${selectedEv.fetchError ? ` (${selectedEv.fetchError})` : ""}, re-evaluate when the site is reachable for full evidence.`} • Evaluated {new Date(selected.evaluated_at).toLocaleString()}</p>
                    {selected.notes && <p className="text-sm mt-2 bg-[var(--bg)] rounded-xl px-3 py-2">📝 {selected.notes}</p>}
                    <div className="flex gap-2 mt-4 justify-center md:justify-start flex-wrap"><a href={`/api/websites/${selected.id}/report.pdf`} download aria-label={`Download PDF report for ${selected.name}`} className="bg-[#FF6B6B] hover:bg-[#f05252] text-white font-extrabold px-4 py-2.5 rounded-full">⬇ Download PDF report</a><button aria-label={`Re-evaluate ${selected.name} in UXora`} onClick={() => reMut.mutate(selected.id)} disabled={reMut.isPending} className="bg-[#0F766E] text-white font-bold px-4 py-2.5 rounded-full disabled:opacity-60">{reMut.isPending ? <><span aria-hidden="true" className="mr-1 inline-block animate-spin">↻</span>Re-evaluating…</> : <><span aria-hidden="true" className="mr-1 inline-block -rotate-45">↻</span>Re-evaluate</>}</button>{confirmDelete ? <><button aria-label={`Confirm delete ${selected.name} from UXora`} onClick={() => delMut.mutate(selected.id)} className="bg-rose-600 text-white font-bold px-4 py-2.5 rounded-full">Confirm delete?</button><button aria-label="Cancel delete" onClick={() => setConfirmDelete(false)} className="bg-white text-[#1E293B] border border-[var(--border)] font-bold px-4 py-2.5 rounded-full">Cancel</button></> : <button aria-label={`Delete ${selected.name} from UXora`} onClick={() => setConfirmDelete(true)} className="bg-white border border-rose-200 text-rose-600 font-bold px-4 py-2.5 rounded-full">Delete</button>}</div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 w-full md:w-64">
                    {[["Usability", selectedEv.summative?.usability], ["Learnability", selectedEv.summative?.learnability], ["Efficiency", selectedEv.summative?.efficiency], ["Satisfaction", selectedEv.summative?.satisfaction], ["Accessibility", selectedEv.summative?.accessibility], ["SUS estimate", selectedEv.summative?.susEstimate]].map(([l, v]) => (<div key={l as string} className="bg-[var(--bg)] rounded-2xl p-3 text-center"><p className="text-[11px] font-extrabold text-[var(--dim)]">{l}</p><p className="text-2xl font-extrabold" style={{ color: scoreColor((v as number) ?? 0) }}>{v ?? "-"}</p></div>))}
                    <p className="col-span-2 text-xs text-center font-semibold">Cognitive tasks passed: {selectedEv.summative?.tasksPassed}/{selectedEv.summative?.tasksTotal}</p>
                  </div>
                </div>

                <EvidenceScreenshots site={selected} ev={selectedEv} />

                <div className="grid lg:grid-cols-2 gap-4">
                  <article className="bg-[var(--surface)] rounded-3xl p-5 border border-[var(--border)]"><h3 className="font-extrabold text-lg">Heuristic radar</h3><div className="h-[320px]"><ResponsiveContainer width="100%" height="100%"><RadarChart data={radarData}><PolarGrid /><PolarAngleAxis dataKey="subject" tick={{ fontSize: 11 }} /><PolarRadiusAxis domain={[0, 100]} tick={{ fontSize: 10 }} /><Radar name="UXora score" dataKey="score" stroke="#0F766E" fill="#0F766E" fillOpacity={0.25} /><Tooltip /></RadarChart></ResponsiveContainer></div></article>
                  <article className="bg-[var(--surface)] rounded-3xl p-5 border border-[var(--border)]"><h3 className="font-extrabold text-lg mb-3">Graphics & visual design</h3><div className="space-y-3.5">{(selectedEv.graphics ?? []).map(g => (<div key={g.id}><MiniBar label={g.name} score={g.score} /><p className="text-xs text-[var(--dim)] mt-1">{g.evidence}</p></div>))}</div>
                    {selectedEv.scan && <div className="mt-5 bg-[var(--bg)] rounded-2xl p-3.5 text-xs leading-relaxed"><strong>UXora scan evidence:</strong> {selectedEv.scan.semanticCount}/4 landmarks • {selectedEv.scan.h1Count} H1, {selectedEv.scan.h2Count} H2 • Images {selectedEv.scan.imgAlt}/{selectedEv.scan.imgTotal} with alt • {selectedEv.scan.inputTotal} inputs, {selectedEv.scan.labelCount} labels • {selectedEv.scan.buttonCount} buttons • Lang {selectedEv.scan.hasLang ? "✓" : "✕"} • Viewport {selectedEv.scan.hasViewport ? "✓" : "✕"} • Meta description {selectedEv.scan.hasMetaDesc ? "✓" : "✕"}</div>}
                  </article>
                </div>

                <article className="bg-[var(--surface)] rounded-3xl p-5 border border-[var(--border)]"><h3 className="font-extrabold text-lg">Nielsen's 10 Heuristics, does it fulfil them?</h3><p className="text-sm text-[var(--dim)]">Every guideline, scored by UXora with evidence. ✓ = fulfils, ◐ = partial, ✕ = not yet.</p><div className="grid md:grid-cols-2 gap-3 mt-4">{(selectedEv.heuristics ?? []).map((h, i) => (<div key={h.id} className="border border-[var(--border)] rounded-2xl p-4"><div className="flex items-start justify-between gap-2"><h4 className="font-bold leading-snug">{i + 1}. {h.name}</h4><span className={`shrink-0 px-2.5 py-1 rounded-full text-xs font-extrabold ${scoreBg(h.score)}`}>{h.score} · {statusLabel(h.status)}</span></div><div className="h-2 rounded-full bg-[#F1E6D2] mt-2.5 overflow-hidden"><div className="h-full rounded-full" style={{ width: `${h.score}%`, background: scoreColor(h.score) }} /></div><p className="text-xs text-[var(--dim)] mt-2 leading-relaxed"><strong>Evidence:</strong> {h.evidence}</p></div>))}</div></article>

                <div className="grid lg:grid-cols-[1.4fr_1fr] gap-4 items-start">
                  <article className="bg-[var(--surface)] rounded-3xl p-5 border border-[var(--border)]"><h3 className="font-extrabold text-lg">Cognitive walkthrough</h3><p className="text-sm text-[var(--dim)] mb-4">UXora walks 4 tasks as a first-time user would.</p><div className="space-y-4">{(selectedEv.cognitive ?? []).map(c => (<div key={c.task} className="bg-[var(--bg)] rounded-2xl p-4"><div className="flex justify-between gap-2"><h4 className="font-bold">{c.task} <span className="block text-xs font-semibold text-[var(--dim)]">{c.goal}</span></h4><span className={`h-fit px-2.5 py-1 rounded-full text-xs font-extrabold ${scoreBg(c.score)}`}>{c.score}</span></div><ul className="mt-3 space-y-2">{c.steps.map((st, j) => (<li key={j} className="text-sm flex gap-2"><span aria-hidden>{st.ok ? "✅" : "⚠️"}</span><span><strong>{st.q}</strong><br /><span className="text-[var(--dim)] text-xs">{st.note}</span></span></li>))}</ul></div>))}</div></article>

                  <article className="bg-amber-50 text-[#1E293B] rounded-3xl p-5 border-2 border-amber-200 lg:sticky lg:top-24"><div className="flex gap-3 items-center"><img src={tutorOwl} alt="Ora, UXora tutor" className="w-16 h-16 rounded-2xl object-cover bg-white" /><div><p className="text-xs font-extrabold tracking-widest text-[#FF6B6B]">ORA • UXORA TUTOR</p><h3 className="font-extrabold text-lg leading-tight">Ora's fix-list for {selected.name}</h3></div></div><p className="text-sm mt-2">Do these in order, {selected.name.split(" ")[0] || "friend"}, Ora ranked them by impact:</p><ol className="space-y-3 mt-3">{(selectedEv.tutorTips ?? []).map((t, i) => (<li key={i} className="bg-white rounded-2xl p-3.5 border border-amber-100"><div className="flex gap-2 items-center flex-wrap"><span className={`text-[11px] font-extrabold px-2 py-0.5 rounded-full ${t.priority === "Do first" ? "bg-[#FF6B6B] text-white" : "bg-amber-200 text-amber-900"}`}>{t.priority.toUpperCase()}</span><span className="text-[11px] font-bold text-[#64748B]">{t.heuristic} • {t.score}/100</span></div><p className="font-bold text-sm mt-1.5">{t.title}</p><p className="text-sm text-[#475569] leading-relaxed mt-0.5">{t.description}</p></li>))}</ol><button type="button" aria-label={speaking ? "Stop Ora speaking" : "Listen to Ora read the fix list"} onClick={() => speaking ? stopSpeaking() : speak(`Ora's fix list for ${selected.name}. ${(selectedEv.tutorTips ?? []).map((tip, i) => `${i + 1}. ${tip.title}. ${tip.description}`).join(" ")}`)} className={`mt-3 text-white text-sm font-bold px-4 py-2 rounded-full ${speaking ? "bg-rose-600" : "bg-[#0F766E]"}`}>{speaking ? "⏹ Stop speaking" : "🔊 Listen to Ora"}</button>
                    <p className="text-xs font-semibold mt-3">💛 Ora's promise: fix the top 2, re-evaluate in UXora, and watch your radar grow rounder.</p></article>
                </div>
              </section>
            )}
          </>
        )}
        <footer className="text-center text-xs text-[var(--dim)] pt-10">UXoraLearn HCI by measuring it. Heuristics by Nielsen • Cognitive walkthrough • Summative scoring • Tutor: Ora the Owl 🦉</footer>
      </main>
      <OraChat selected={selected} />
    </div>
  );
}
