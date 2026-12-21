import { useEffect, useRef, useState } from "react";
import { api, type AuthUser } from "./api";
import { AccessibilityMenu } from "./accessibility";
import tutorOwl from "./assets/media-generation-tutor-owl-0-7dc0a759-3689-4f2f-801b-f96fea9cdfae.webp";
import uxoraMarkDark from "./assets/uxora-mark-dark.svg";
import uxoraLogoDark from "./assets/uxora-logo-dark.svg";

export const GITHUB_REPO_URL = "https://github.com/hania-faisal/uxora";
export const GITHUB_PROFILE_URL = "https://github.com/hania-faisal";
export const LINKEDIN_URL =
  (import.meta.env.VITE_LINKEDIN_URL as string | undefined) ||
  "https://www.linkedin.com/in/hania-faisal-7314432a3/";

/* ------------------------------------------------------------------ */
/*  Note from the author, shown every time the landing page opens.   */
/*  Accessible modal: labelled dialog, focus trap, Esc / backdrop /   */
/*  X to close, focus returned to whatever opened it.                 */
/* ------------------------------------------------------------------ */

export function AuthorNoteModal({
  open,
  user,
  onClose,
  onContinue,
}: {
  open: boolean;
  user: AuthUser | null;
  onClose: () => void;
  onContinue: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const previouslyFocused = useRef<Element | null>(null);

  useEffect(() => {
    if (!open) return;
    previouslyFocused.current = document.activeElement;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // Move focus into the dialog so keyboard/screen-reader users
    // start at the note, not behind it. Focusing the dialog itself
    // (not the Continue button) avoids scrolling past the heading
    // on small screens.
    dialogRef.current?.focus();

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== "Tab" || !dialogRef.current) return;
      // Simple focus trap: keep Tab cycling inside the dialog.
      const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input, [tabindex]:not([tabindex="-1"])',
      );
      if (!focusable.length) return;
      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", onKeyDown, true);
      const prev = previouslyFocused.current;
      if (prev instanceof HTMLElement) prev.focus();
    };
  }, [open, onClose]);

  if (!open) return null;

  const linkBtn =
    "flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-sm font-bold text-white transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300";

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/70 p-3 backdrop-blur-sm sm:items-center sm:p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="uxora-author-note-title"
        aria-describedby="uxora-author-note-body"
        tabIndex={-1}
        className="uxora-note-in max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-white/10 bg-[#14161c] text-slate-100 shadow-2xl"
      >
        <div className="flex items-center gap-3 px-6 pt-5 sm:px-8">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/20 bg-white/10 shadow-lg backdrop-blur-md">
            <img src={uxoraMarkDark} alt="UXora logo" className="h-8 w-8 object-contain" />
          </span>
          <p className="text-sm tracking-wide text-slate-400">
            Note from the author
          </p>
          <button
            type="button"
            aria-label="Close note from the author"
            onClick={onClose}
            className="ml-auto flex h-9 w-9 items-center justify-center rounded-full text-xl leading-none text-slate-300 transition hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-amber-300"
          >
            ×
          </button>
        </div>

        <div className="px-6 pb-6 sm:px-8 sm:pb-8">
          <h2
            id="uxora-author-note-title"
            className="mt-3 text-2xl font-extrabold leading-snug text-white sm:text-[28px]"
          >
            Every good design deserves evidence, and every analyst deserves a hand
          </h2>
          <div
            id="uxora-author-note-body"
            className="mt-4 space-y-4 text-[15px] leading-relaxed text-slate-300"
          >
            <p>
              This started as my semester project. In HCI lab we kept doing
              the same long routine for every website: screenshots in one
              folder, heuristic tables in another, scores calculated by
              hand, and a report assembled at the end from all of it. I
              kept thinking, surely the measuring part can be automated,
              so analysts can spend their time on the actual design
              thinking.
            </p>
            <p>
              That is how <strong className="text-white">UXora</strong> was
              born. Give it a URL and it examines the rendered page through
              Nielsen's 10 heuristics, visual-design criteria and a
              cognitive walkthrough, marks the evidence directly on a
              screenshot, and hands you a scored report you can download.
              Ora, the owl tutor inside, reads your results and points to
              the fix that matters most. Your evaluated sites stay in your
              own private library.
            </p>
            <p>
              I am keeping UXora open for HCI analysts, designers,
              researchers and students to learn from and build on. If it
              makes your work a little easier, a star on GitHub or a
              connection on LinkedIn is a kind way to say thanks, and
              feedback is even better. Tell me what confused you; that is
              exactly the kind of evidence this tool exists for.
            </p>
            <p className="text-slate-400">
              Hania Faisal
              <span className="block">COMSATS University Islamabad, Abbottabad Campus</span>
            </p>
          </div>

          <div className="mt-6 grid gap-2.5 sm:grid-cols-3">
            <a
              className={linkBtn}
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noreferrer"
              aria-label="Star UXora on GitHub (opens in a new tab)"
            >
              <span aria-hidden="true">☆</span> Star on GitHub
            </a>
            <a
              className={linkBtn}
              href={GITHUB_PROFILE_URL}
              target="_blank"
              rel="noreferrer"
              aria-label="Follow Hania Faisal on GitHub (opens in a new tab)"
            >
              <span aria-hidden="true">◎</span> Follow on GitHub
            </a>
            <a
              className={linkBtn}
              href={LINKEDIN_URL}
              target="_blank"
              rel="noreferrer"
              aria-label="Connect with Hania Faisal on LinkedIn (opens in a new tab)"
            >
              <span aria-hidden="true">in</span> Connect on LinkedIn
            </a>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-white/10 pt-5">
            <p className="text-xs font-bold tracking-widest text-slate-400">
              <span className="bg-[linear-gradient(120deg,#2563EB,#22D3EE_55%,#1D4ED8)] bg-clip-text text-transparent">UX</span><span className="text-white">ora</span>
              <span className="ml-2 font-semibold normal-case tracking-normal text-slate-500">
                Learn HCI by measuring it
              </span>
            </p>
            <button
              type="button"
              onClick={onContinue}
              className="ml-auto rounded-full bg-white px-6 py-3 text-sm font-extrabold text-slate-900 transition hover:bg-amber-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
            >
              {user ? "Continue to UXora →" : "Continue to UXora"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Landing page, UXora practising the HCI it preaches: clear        */
/*  hierarchy, one primary action, visible system status, forgiving  */
/*  forms with labels + inline errors, keyboard focus everywhere.    */
/* ------------------------------------------------------------------ */

const FEATURES: [string, string, string][] = [
  ["✓", "Nielsen's 10 heuristics", "Every heuristic scored Fulfils / Partial / Not yet, with evidence taken from the real page, not a guess."],
  ["◐", "Graphics & visual design", "Colour and contrast, typography, hierarchy, layout, imagery and branding, the visual layer of HCI."],
  ["➤", "Cognitive walkthrough", "Four realistic tasks walked as a first-time user: will they know what to do, notice it, and understand the feedback?"],
  ["★", "Summative score & grade", "One honest overall score (55% heuristics, 25% graphics, 20% walkthrough) plus usability and accessibility measures."],
  ["◎", "Evidence screenshots", "A real screenshot of the page with numbered markers showing exactly where each heuristic is helped or hurt."],
  ["⬇", "PDF report", "One click downloads a multi-page A4 report, scores, evidence, Ora's fix-list, ready for your assignment."],
  ["🦉", "Ask Ora", "Chat with Ora the tutor about HCI or your open report. Generative AI when available, offline tutor when not, always labelled."],
  ["⇄", "Compare versions", "Put v1 beside v2 and prove your redesign worked with radar, bar and version-progress charts."],
];

const STEPS: [string, string][] = [
  ["Add a URL", "Paste any website, a live site, your course project, or a redesign labelled v2."],
  ["UXora evaluates", "It fetches the page, scores four lenses, and captures evidence screenshots with markers."],
  ["Fix with Ora", "Ora ranks what to fix first and explains the principle behind every score."],
  ["Compare & submit", "Re-evaluate after your redesign, compare versions, and download the PDF report."],
];

function SampleReport() {
  // Illustrative sample visual only, labelled as a sample, no real
  // site's data and no claim about any real website.
  const rows: [string, number][] = [
    ["Visibility of system status", 82],
    ["Recognition rather than recall", 64],
    ["Error prevention", 48],
    ["Aesthetic & minimalist design", 76],
  ];
  return (
    <figure
      aria-label="Sample UXora report card (illustrative example)"
      className="w-full max-w-md rounded-3xl border border-white/15 bg-white/[0.97] p-5 text-slate-800 shadow-2xl"
    >
      <div className="flex items-center gap-3">
        <div
          className="relative h-20 w-20 shrink-0"
          role="img"
          aria-label="Sample overall score 74 out of 100, grade C"
        >
          <svg viewBox="0 0 80 80" className="h-20 w-20 -rotate-90" aria-hidden="true">
            <circle cx="40" cy="40" r="34" fill="none" stroke="#F1E6D2" strokeWidth="8" />
            <circle
              cx="40" cy="40" r="34" fill="none" stroke="#0F766E" strokeWidth="8"
              strokeLinecap="round" strokeDasharray={2 * Math.PI * 34}
              strokeDashoffset={2 * Math.PI * 34 * (1 - 0.74)}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-2xl font-extrabold leading-none text-teal-700">74</span>
            <span className="text-[9px] font-bold tracking-wide text-slate-500">GRADE C</span>
          </div>
        </div>
        <div className="min-w-0">
          <p className="text-[11px] font-extrabold tracking-widest text-rose-500">
            SAMPLE REPORT
          </p>
          <p className="truncate text-lg font-extrabold">your-website.com · v1</p>
          <p className="text-xs font-semibold text-slate-500">
            Heuristics · Graphics · Walkthrough · Summative
          </p>
        </div>
      </div>
      <ul className="mt-4 space-y-3">
        {rows.map(([label, score]) => (
          <li key={label}>
            <div className="mb-1 flex justify-between text-xs font-bold">
              <span>{label}</span>
              <span style={{ color: score >= 75 ? "#0F766E" : score >= 55 ? "#B45309" : "#E11D48" }}>
                {score}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-[#F1E6D2]" aria-hidden="true">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${score}%`,
                  background: score >= 75 ? "#0F766E" : score >= 55 ? "#F59E0B" : "#FF6B6B",
                }}
              />
            </div>
          </li>
        ))}
      </ul>
      <figcaption className="mt-4 rounded-2xl bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900">
        🦉 Ora's fix-first: add labels to 3 form fields, Error prevention
        jumps fastest. <span className="font-normal">(Illustrative sample.)</span>
      </figcaption>
    </figure>
  );
}

type AuthMode = "signup" | "signin";

export function Landing({
  user,
  authLoading,
  onAuthenticated,
  onEnterApp,
}: {
  user: AuthUser | null;
  authLoading: boolean;
  onAuthenticated: (user: AuthUser) => void;
  onEnterApp: () => void;
}) {
  const [noteOpen, setNoteOpen] = useState(() => {
    try { return sessionStorage.getItem("uxora-note-seen") !== "1"; } catch { return true; }
  });
  const [mode, setMode] = useState<AuthMode>("signup");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const authRef = useRef<HTMLElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);

  // The author's note greets the first landing-page open of a session
  // only. Returning Home from inside the app must not reopen it, or
  // Home -> note -> Continue -> app -> Home becomes a loop. The
  // "Note from the author" buttons can still open it any time.
  useEffect(() => {
    try {
      if (sessionStorage.getItem("uxora-note-seen") === "1") setNoteOpen(false);
      else sessionStorage.setItem("uxora-note-seen", "1");
    } catch { /* private mode */ }
  }, []);

  function goToAuth(nextMode?: AuthMode) {
    if (nextMode) setMode(nextMode);
    setNoteOpen(false);
    authRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    window.setTimeout(() => {
      (nextMode === "signin" || mode === "signin" ? emailRef : nameRef).current?.focus({
        preventScroll: true,
      });
    }, 450);
  }

  function continueFromNote() {
    if (user) {
      setNoteOpen(false);
      onEnterApp();
    } else {
      goToAuth("signup");
    }
  }

  async function submitAuth(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (mode === "signup" && !name.trim()) {
      setError("Please enter your name.");
      nameRef.current?.focus();
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Please enter a valid email address, like you@example.com.");
      emailRef.current?.focus();
      return;
    }
    if (password.length < 8) {
      setError("Please use a password of at least 8 characters.");
      return;
    }
    setBusy(true);
    try {
      const out =
        mode === "signup"
          ? await api.signUp({ name: name.trim(), email: email.trim(), password })
          : await api.signIn({ email: email.trim(), password });
      onAuthenticated(out.user);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function guest() {
    setError("");
    setBusy(true);
    try {
      const out = await api.continueAsGuest();
      onAuthenticated(out.user);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Guest mode failed. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }


  const [voiceStatus, setVoiceStatus] = useState("");
  const [listening, setListening] = useState(false);
  function startLandingVoice() {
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
    setVoiceStatus("Listening... speak naturally, like: sign me in, create my account, continue as guest, or open my library.");
    rec.onresult = (e) => {
      const said = e.results[0][0].transcript.toLowerCase().trim();
      setVoiceStatus(`Heard: "${said}"`);
      const has = (...ws: string[]) => ws.some((w) => said.includes(w));
      if (has("guest", "without account", "just try", "let me try", "just let me try")) { setVoiceStatus("Continuing as guest."); void guest(); }
      else if (has("sign in", "sign me in", "log in", "log me in", "login", "already have")) { setVoiceStatus("Opening sign in. Say your email and password fields are ready to type."); goToAuth("signin"); }
      else if (has("sign up", "sign me up", "create", "register", "new account", "join")) { setVoiceStatus("Opening sign up."); goToAuth("signup"); }
      else if (has("continue")) { setVoiceStatus("Continuing as guest."); void guest(); }
      else if (has("library", "my sites", "open app", "enter", "dashboard")) {
        if (user) onEnterApp();
        else { setVoiceStatus("Sign in first, or say continue as guest."); goToAuth("signin"); }
      }
      else if (has("note", "author", "hania")) setNoteOpen(true);
      else if (has("feature")) document.getElementById("features")?.scrollIntoView({ behavior: "smooth" });
      else if (has("how", "works", "steps")) document.getElementById("how")?.scrollIntoView({ behavior: "smooth" });
      else if (has("bigger", "larger text")) document.documentElement.style.fontSize = "125%";
      else if (has("colorblind", "colourblind", "color blind")) document.documentElement.classList.toggle("cb");
      else if (has("contrast")) document.documentElement.classList.toggle("hc");
      else if (has("help", "what can you do", "commands")) setVoiceStatus("Say: sign me in, create my account, continue as guest, open my library, show features, or read the author note.");
      else setVoiceStatus(`I heard "${said}". Try: sign me in, create my account, continue as guest, or help.`);
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => { setListening(false); setVoiceStatus("Voice control stopped. Check microphone permission and try again."); };
    try { rec.start(); } catch { setListening(false); }
  }

  const inputCls =
    "mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-[15px] text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-600/40";

  return (
    <div className="min-h-screen bg-[#0B1220] text-slate-100">
      <a
        href="#uxora-main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[80] focus:rounded-full focus:bg-amber-300 focus:px-4 focus:py-2 focus:font-extrabold focus:text-slate-900"
      >
        Skip to main content
      </a>

      <AuthorNoteModal
        open={noteOpen}
        user={user}
        onClose={() => setNoteOpen(false)}
        onContinue={continueFromNote}
      />

      <header className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-2 gap-y-2 px-3 py-3 sm:gap-3 sm:px-6 sm:py-4">
        <a href="#top" className="flex items-center gap-3 rounded-2xl focus-visible:outline-2 focus-visible:outline-amber-300" aria-label="UXora home">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-white/20 bg-white/10 shadow-lg backdrop-blur-md sm:h-12 sm:w-12"><img src={uxoraMarkDark} alt="UXora logo" className="h-8 w-8 object-contain sm:h-10 sm:w-10" /></span>
          <span className="leading-none">
            <span className="block text-2xl font-extrabold tracking-tight text-white">
              <span className="bg-[linear-gradient(120deg,#2563EB,#22D3EE_55%,#1D4ED8)] bg-clip-text text-transparent">UX</span><span className="text-white">ora</span>
            </span>
            <span className="mt-0.5 hidden text-[10px] font-bold tracking-widest text-slate-400 min-[420px]:block">
              WEBSITE HCI EVALUATOR
            </span>
          </span>
        </a>
        <nav aria-label="Landing page" className="ml-auto hidden items-center gap-2 md:flex">
          <a href="#features" className="hidden rounded-full px-3.5 py-2 text-sm font-bold text-slate-200 transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-amber-300 md:block">
            Features
          </a>
          <a href="#how" className="hidden rounded-full px-3.5 py-2 text-sm font-bold text-slate-200 transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-amber-300 md:block">
            How it works
          </a>
        </nav>
        <div className="order-2 ml-auto flex items-center gap-1.5 sm:order-none md:ml-0">
          <button type="button" onClick={startLandingVoice} aria-label="Voice control" title="Voice control" className={`flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-white/10 text-lg shadow-sm backdrop-blur-md ${listening ? "animate-pulse ring-2 ring-rose-400" : ""}`}>🎙️</button>
          <AccessibilityMenu dark />
        </div>
        <div className="order-4 flex w-full items-center gap-1.5 sm:order-none sm:w-auto">
          <button
            type="button"
            onClick={() => setNoteOpen(true)}
            className="mr-auto whitespace-nowrap rounded-full px-2 py-2 md:mr-0 text-xs font-bold text-slate-200 transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-amber-300 sm:px-3.5 sm:text-sm"
          >
            Note<span className="hidden sm:inline"> from the author</span>
          </button>
          {user ? (
            <button
              type="button"
              onClick={onEnterApp}
              className="whitespace-nowrap rounded-full bg-teal-600 px-3 py-2.5 text-xs font-extrabold text-white transition hover:bg-teal-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 sm:px-5 sm:text-sm"
            >
              Open my library →
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => goToAuth("signin")}
                className="whitespace-nowrap rounded-full border border-white/25 px-3 py-2.5 text-xs font-extrabold text-white transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-amber-300 sm:px-4 sm:text-sm"
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => goToAuth("signup")}
                className="whitespace-nowrap rounded-full bg-rose-500 px-3 py-2.5 text-xs font-extrabold text-white transition hover:bg-rose-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 sm:px-5 sm:text-sm"
              >
                Sign up free
              </button>
            </>
          )}
        </div>
      </header>

      {voiceStatus && (
        <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
          <p role="status" aria-live="polite" className="rounded-2xl border border-white/15 bg-white/10 px-4 py-2.5 text-sm font-semibold text-slate-100">🎙️ {voiceStatus}</p>
        </div>
      )}

      <main id="uxora-main">
        {/* Hero */}
        <section id="top" className="relative overflow-hidden" aria-labelledby="uxora-hero-title">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "radial-gradient(60rem 30rem at 15% -10%, rgba(15,118,110.55), transparent 60%), radial-gradient(50rem 26rem at 95% 10%, rgba(255,107,107.28), transparent 60%), radial-gradient(40rem 22rem at 55% 110%, rgba(245,158,11.20), transparent 60%)",
            }}
          />
          <div className="relative mx-auto grid w-full max-w-6xl items-center gap-10 px-4 pb-16 pt-8 sm:px-6 lg:grid-cols-[1.15fr_1fr] lg:pb-24 lg:pt-14">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full border border-teal-300/40 bg-teal-400/10 px-3.5 py-1.5 text-xs font-extrabold tracking-wide text-teal-200">
                🦉 FREE FOR EVERYONE · NO PAYWALL
              </p>
              <h1
                id="uxora-hero-title"
                className="mt-5 text-4xl font-extrabold leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-[56px]"
              >
                Is your website actually easy to use?{" "}
                <span className="text-teal-300">UXora will tell you</span>, kindly.
              </h1>
              <p className="mt-5 max-w-xl text-lg leading-relaxed text-slate-300">
                Paste any URL. UXora evaluates it against Nielsen's 10
                heuristics, computer-graphics and visual-design criteria, and
                a cognitive walkthrough, then Ora the owl tutor shows you
                the evidence and what to fix first.
              </p>

              {user ? (
                <div className="mt-8 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={onEnterApp}
                    className="rounded-full bg-rose-500 px-7 py-3.5 text-base font-extrabold text-white shadow-lg shadow-rose-500/25 transition hover:bg-rose-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
                  >
                    Continue to my library →
                  </button>
                  <p className="text-sm font-semibold text-slate-300" role="status">
                    {user.isGuest
                      ? "You're browsing as Guest, your library is private to this browser."
                      : `Welcome back, ${user.name.split(" ")[0]}, your library is ready.`}
                  </p>
                </div>
              ) : (
                <div className="mt-8 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => goToAuth("signup")}
                    className="rounded-full bg-rose-500 px-7 py-3.5 text-base font-extrabold text-white shadow-lg shadow-rose-500/25 transition hover:bg-rose-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
                  >
                    Evaluate my website, free
                  </button>
                  <button
                    type="button"
                    onClick={guest}
                    disabled={busy || authLoading}
                    className="rounded-full border border-white/30 px-7 py-3.5 text-base font-extrabold text-white transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-amber-300 disabled:opacity-60"
                  >
                    Continue as guest
                  </button>
                </div>
              )}
              <ul className="mt-7 flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold text-slate-300">
                <li>✓ Private library per account</li>
                <li>✓ Evidence screenshots</li>
                <li>✓ PDF report in one click</li>
                <li>✓ Honest, rule-based scoring</li>
              </ul>
            </div>
            <div className="flex justify-center lg:justify-end">
              <SampleReport />
            </div>
          </div>
        </section>

        {/* Features */}
        <section id="features" aria-labelledby="uxora-features-title" className="bg-[#FFFBF2] text-slate-800">
          <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 lg:py-20">
            <p className="text-xs font-extrabold tracking-widest text-teal-700">
              FOUR LENSES, ONE REPORT
            </p>
            <h2 id="uxora-features-title" className="mt-2 max-w-2xl text-3xl font-extrabold tracking-tight sm:text-4xl">
              Everything your HCI evaluation needs, in one place
            </h2>
            <p className="mt-3 max-w-2xl leading-relaxed text-slate-600">
              UXora practises what it preaches: clear status, recognition over
              recall, forgiving forms, and help exactly where you need it.
            </p>
            <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {FEATURES.map(([icon, title, body]) => (
                <li
                  key={title}
                  className="rounded-3xl border border-amber-100 bg-white p-5 shadow-sm transition hover:shadow-md"
                >
                  <span
                    aria-hidden="true"
                    className="flex h-11 w-11 items-center justify-center rounded-2xl bg-teal-700 text-lg font-extrabold text-white"
                  >
                    {icon}
                  </span>
                  <h3 className="mt-3.5 font-extrabold">{title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{body}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* How it works */}
        <section id="how" aria-labelledby="uxora-how-title" className="bg-[#0B1220]">
          <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 lg:py-20">
            <div className="flex flex-wrap items-end gap-6">
              <div>
                <p className="text-xs font-extrabold tracking-widest text-teal-300">
                  HOW IT WORKS
                </p>
                <h2 id="uxora-how-title" className="mt-2 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
                  From URL to report card in four steps
                </h2>
              </div>
              <div className="ml-auto flex items-center gap-3 rounded-3xl border border-white/10 bg-white/5 px-4 py-3">
                <img src={tutorOwl} alt="Ora the UXora tutor owl" className="h-12 w-12 rounded-2xl bg-white object-cover" />
                <p className="max-w-[240px] text-sm font-semibold text-slate-200">
                  “Fix one heuristic at a time, small wins stack up fast.”
                  <span className="block text-xs font-bold text-teal-300">- Ora, your tutor</span>
                </p>
              </div>
            </div>
            <ol className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              {STEPS.map(([title, body], i) => (
                <li key={title} className="rounded-3xl border border-white/10 bg-white/[0.04] p-5">
                  <span
                    aria-hidden="true"
                    className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-400 text-base font-extrabold text-amber-950"
                  >
                    {i + 1}
                  </span>
                  <h3 className="mt-3.5 font-extrabold text-white">
                    <span className="sr-only">Step {i + 1}: </span>
                    {title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-300">{body}</p>
                </li>
              ))}
            </ol>
            <p className="mt-8 max-w-3xl text-sm leading-relaxed text-slate-400">
              Honest by design: UXora's scoring is deterministic and rule-based
              from real page evidence, never dressed up as AI. Only Ora's chat
              explanations are generative, and the badge in the chat always
              tells you which mode answered. If a site blocks scanning, UXora
              labels it a “Limited scan” instead of pretending.
            </p>
          </div>
        </section>

        {/* Auth */}
        <section
          ref={authRef}
          id="get-started"
          aria-labelledby="uxora-auth-title"
          className="scroll-mt-6 bg-[#FFFBF2] text-slate-800"
        >
          <div className="mx-auto grid w-full max-w-6xl items-center gap-10 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:py-20">
            <div>
              <p className="text-xs font-extrabold tracking-widest text-teal-700">
                YOUR OWN PRIVATE LIBRARY
              </p>
              <h2 id="uxora-auth-title" className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">
                {user
                  ? user.isGuest
                    ? "Keep your guest library forever"
                    : "You're signed in"
                  : "Start evaluating in under a minute"}
              </h2>
              <p className="mt-3 max-w-lg leading-relaxed text-slate-600">
                Every account, and every guest, gets a separate library.
                Nobody else can see, open or delete your evaluated websites,
                screenshots or PDF reports.
              </p>
              <ul className="mt-6 space-y-3 text-[15px] font-semibold">
                <li>✓ &nbsp;Sign up to keep your library on any device</li>
                <li>✓ &nbsp;Continue as guest for a private, no-signup library in this browser</li>
                <li>✓ &nbsp;Passwords are hashed; sessions use secure httpOnly cookies</li>
              </ul>
              {user && !user.isGuest && (
                <button
                  type="button"
                  onClick={onEnterApp}
                  className="mt-8 rounded-full bg-teal-700 px-7 py-3.5 font-extrabold text-white transition hover:bg-teal-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
                >
                  Open my library →
                </button>
              )}
            </div>

            {(!user || user.isGuest) && (
              <div className="rounded-[28px] border border-amber-100 bg-white p-6 shadow-xl shadow-amber-100/60 sm:p-8">
                <div
                  role="tablist"
                  aria-label="Choose sign up or sign in"
                  className="grid grid-cols-2 gap-1 rounded-full bg-slate-100 p-1"
                >
                  {(["signup", "signin"] as AuthMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      role="tab"
                      aria-selected={mode === m}
                      onClick={() => {
                        setMode(m);
                        setError("");
                      }}
                      className={`rounded-full py-2.5 text-sm font-extrabold transition focus-visible:outline-2 focus-visible:outline-teal-700 ${
                        mode === m
                          ? "bg-teal-700 text-white shadow"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {m === "signup" ? "Sign up" : "Sign in"}
                    </button>
                  ))}
                </div>

                <form onSubmit={submitAuth} noValidate className="mt-6 space-y-4">
                  {mode === "signup" && (
                    <div>
                      <label htmlFor="uxora-auth-name" className="text-sm font-bold">
                        Your name
                      </label>
                      <input
                        ref={nameRef}
                        id="uxora-auth-name"
                        name="name"
                        autoComplete="name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Hania Faisal"
                        className={inputCls}
                      />
                    </div>
                  )}
                  <div>
                    <label htmlFor="uxora-auth-email" className="text-sm font-bold">
                      Email address
                    </label>
                    <input
                      ref={emailRef}
                      id="uxora-auth-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label htmlFor="uxora-auth-password" className="text-sm font-bold">
                      Password
                    </label>
                    <div className="relative">
                      <input
                        id="uxora-auth-password"
                        name="password"
                        type={showPassword ? "text" : "password"}
                        autoComplete={mode === "signup" ? "new-password" : "current-password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={mode === "signup" ? "At least 8 characters" : "Your password"}
                        aria-describedby={mode === "signup" ? "uxora-password-hint" : undefined}
                        className={`${inputCls} pr-20`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-pressed={showPassword}
                        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full px-3 py-1.5 text-xs font-extrabold text-teal-700 transition hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-teal-700"
                      >
                        {showPassword ? "Hide" : "Show"}
                      </button>
                    </div>
                    {mode === "signup" && (
                      <p id="uxora-password-hint" className="mt-1.5 text-xs font-semibold text-slate-500">
                        At least 8 characters. UXora stores only a secure hash, never your password itself.
                      </p>
                    )}
                  </div>

                  {error && (
                    <p
                      role="alert"
                      className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700"
                    >
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full rounded-full bg-rose-500 py-3.5 text-base font-extrabold text-white shadow-lg shadow-rose-500/20 transition hover:bg-rose-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-500 disabled:opacity-60"
                  >
                    {busy
                      ? "Please wait…"
                      : mode === "signup"
                        ? "Create my free account →"
                        : "Sign in to UXora →"}
                  </button>
                </form>

                <div className="my-5 flex items-center gap-3" aria-hidden="true">
                  <span className="h-px flex-1 bg-slate-200" />
                  <span className="text-xs font-extrabold tracking-widest text-slate-400">OR</span>
                  <span className="h-px flex-1 bg-slate-200" />
                </div>
                <button
                  type="button"
                  onClick={guest}
                  disabled={busy}
                  className="w-full rounded-full border-2 border-teal-700 py-3.5 text-base font-extrabold text-teal-800 transition hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:opacity-60"
                >
                  Continue as guest
                </button>
                <p className="mt-3.5 text-center text-xs leading-relaxed text-slate-500">
                  Guests get their own private library in this browser. Sign up
                  later and your guest websites move into your account.
                </p>
              </div>
            )}
          </div>
        </section>
      </main>

      <footer className="border-t border-white/10 bg-[#0B1220]">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-8 text-sm text-slate-400 sm:px-6">
          <span className="flex items-center justify-center rounded-2xl border border-white/15 bg-white/5 px-3 py-2 shadow-lg backdrop-blur-md">
            <img src={uxoraLogoDark} alt="UXora" className="h-12 w-auto object-contain" />
          </span>
          <p>- learn HCI by measuring it.</p>
          <nav aria-label="UXora links" className="ml-auto flex flex-wrap items-center gap-x-6 gap-y-2 font-bold">
            <a className="inline-flex h-10 items-center text-slate-200 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-amber-300" href={GITHUB_REPO_URL} target="_blank" rel="noreferrer">
              GitHub repo
            </a>
            <a className="inline-flex h-10 items-center text-slate-200 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-amber-300" href={LINKEDIN_URL} target="_blank" rel="noreferrer">
              LinkedIn
            </a>
            <button
              type="button"
              onClick={() => setNoteOpen(true)}
              className="inline-flex h-10 items-center text-slate-200 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-amber-300"
            >
              Note from the author
            </button>
          </nav>
        </div>
      </footer>
    </div>
  );
}
