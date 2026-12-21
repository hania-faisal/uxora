import { useEffect, useRef, useState } from "react";

// Accessibility settings for UXora: colorblind-friendly palette, high
// contrast, larger text and reduced motion. Choices are remembered in
// this browser and applied as classes on <html> (see theme.css), so the
// landing page and the app pages share them.
export type A11ySettings = {
  colorblind: boolean;
  contrast: boolean;
  textSize: number; // 100, 112 or 125 (percent)
  reduceMotion: boolean;
};

const KEY = "uxora-accessibility";
const DEFAULTS: A11ySettings = { colorblind: false, contrast: false, textSize: 100, reduceMotion: false };

export function loadA11y(): A11ySettings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEFAULTS, ...JSON.parse(raw) };
  } catch { /* private mode */ }
  return DEFAULTS;
}

export function applyA11y(s: A11ySettings) {
  const root = document.documentElement;
  root.classList.toggle("cb", s.colorblind);
  root.classList.toggle("hc", s.contrast);
  root.classList.toggle("reduce-motion", s.reduceMotion);
  root.style.fontSize = `${s.textSize}%`;
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ }
}

export function AccessibilityMenu({ dark = false }: { dark?: boolean }) {
  const [settings, setSettings] = useState<A11ySettings>(() => loadA11y());
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => { applyA11y(settings); }, [settings]);
  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const toggle = (key: keyof A11ySettings) =>
    setSettings((s) => ({ ...s, [key]: !s[key] }));

  const row = "flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-sm font-semibold hover:bg-black/5 dark:hover:bg-white/10";
  const pill = (on: boolean) =>
    `shrink-0 rounded-full px-2.5 py-0.5 text-xs font-extrabold ${on ? "bg-[#0F766E] text-white" : "bg-slate-200 text-slate-600"}`;

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="true"
        aria-expanded={open}
        aria-label="Accessibility settings"
        title="Accessibility settings"
        className={`flex h-10 w-10 items-center justify-center rounded-full border text-lg shadow-sm backdrop-blur-md ${dark ? "border-white/20 bg-white/10 text-white" : "border-[var(--border)] bg-[var(--surface)]"}`}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="4.6" r="2.1" fill="currentColor" />
          <path d="M4.5 9.2c2.5.7 5 1 7.5 1s5-.3 7.5-1" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
          <path d="M12 10.2v4.3M12 14.5 9.2 20M12 14.5 14.8 20" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <div
          role="menu"
          aria-label="Accessibility settings"
          className="absolute right-0 z-50 mt-2 w-72 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 text-[var(--text)] shadow-2xl"
        >
          <p className="px-3 pb-2 text-xs font-extrabold tracking-widest text-[var(--dim)]">ACCESSIBILITY</p>
          <button type="button" role="menuitemcheckbox" aria-checked={settings.colorblind} className={row} onClick={() => toggle("colorblind")}>
            <span>Colorblind friendly colors</span><span className={pill(settings.colorblind)}>{settings.colorblind ? "ON" : "OFF"}</span>
          </button>
          <button type="button" role="menuitemcheckbox" aria-checked={settings.contrast} className={row} onClick={() => toggle("contrast")}>
            <span>High contrast</span><span className={pill(settings.contrast)}>{settings.contrast ? "ON" : "OFF"}</span>
          </button>
          <button type="button" role="menuitemcheckbox" aria-checked={settings.reduceMotion} className={row} onClick={() => toggle("reduceMotion")}>
            <span>Reduce motion</span><span className={pill(settings.reduceMotion)}>{settings.reduceMotion ? "ON" : "OFF"}</span>
          </button>
          <div className="px-3 py-2">
            <p className="text-sm font-semibold">Text size</p>
            <div className="mt-2 flex gap-2" role="group" aria-label="Text size">
              {[100, 112, 125].map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={settings.textSize === n}
                  onClick={() => setSettings((s) => ({ ...s, textSize: n }))}
                  className={`flex-1 rounded-full border px-3 py-1.5 font-extrabold ${settings.textSize === n ? "border-[#0F766E] bg-[#0F766E] text-white" : "border-[var(--border)]"}`}
                  style={{ fontSize: n === 100 ? 13 : n === 112 ? 15 : 17 }}
                >
                  A
                </button>
              ))}
            </div>
          </div>
          <p className="px-3 pt-1 text-xs leading-relaxed text-[var(--dim)]">
            Status is never shown by color alone. Icons and labels always say what a score means.
          </p>
        </div>
      )}
    </div>
  );
}
