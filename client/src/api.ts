// Typed client for UXora's local REST API (server/index.js).
// Same calls the hosted version exposed, now plain fetch() — no platform SDK.

export interface Website {
  id: number;
  url: string;
  name: string;
  versionLabel: string;
  notes: string;
  overallScore: number;
  grade: string;
  evaluation: string; // JSON string with heuristics / graphics / cognitive / summative
  created_at: string; // ISO date string
  evaluated_at: string; // ISO date string
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  const data: unknown = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      data && typeof data === "object" && "error" in data
        ? String((data as { error: unknown }).error)
        : `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return data as T;
}

export const api = {
  listWebsites: ({ limit = 50 }: { limit?: number } = {}) =>
    request<{ websites: Website[] }>(`/api/websites?limit=${limit}`),

  addWebsite: (args: { url: string; name?: string; versionLabel?: string; notes?: string }) =>
    request<{ id: number; overallScore: number; grade: string }>("/api/websites", {
      method: "POST",
      body: JSON.stringify(args),
    }),

  reEvaluate: ({ id }: { id: number }) =>
    request<{ ok: true; overallScore: number }>(`/api/websites/${id}/re-evaluate`, {
      method: "POST",
    }),

  deleteWebsite: ({ id }: { id: number }) =>
    request<{ ok: true }>(`/api/websites/${id}`, { method: "DELETE" }),

  chatStatus: () =>
    request<{ configured: boolean; model: string; provider: string }>("/api/chat/status"),

  chat: (args: { message: string; history: { role: string; content: string }[]; siteId?: number | null }) =>
    request<{ reply: string; mode: "generative" | "fallback"; model: string | null }>("/api/chat", {
      method: "POST",
      body: JSON.stringify(args),
    }),
};
