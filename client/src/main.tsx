import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./theme.css";

// Apply the saved theme (or the device preference) before first paint.
try {
  const saved = localStorage.getItem("uxora-theme");
  const dark = saved ? saved === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
  document.documentElement.classList.toggle("dark", dark);
} catch { /* private mode: fall back to light */ }
try {
  const a11y = JSON.parse(localStorage.getItem("uxora-accessibility") || "{}");
  const root = document.documentElement;
  root.classList.toggle("cb", Boolean(a11y.colorblind));
  root.classList.toggle("hc", Boolean(a11y.contrast));
  root.classList.toggle("reduce-motion", Boolean(a11y.reduceMotion));
  if (a11y.textSize) root.style.fontSize = `${a11y.textSize}%`;
} catch { /* ignore */ }

const queryClient = new QueryClient();

const rootEl = document.getElementById("root");
if (!rootEl) throw new Error("Missing #root element in index.html");

createRoot(rootEl).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
);
