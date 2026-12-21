// UXora authentication helpers — no extra dependencies.
//
// Passwords: Node crypto scrypt with a random per-user salt, stored
// as "scrypt$N$r$p$salt$hash" (base64). Plaintext passwords are never
// stored or logged. Verification uses a constant-time comparison.
//
// Sessions: a random 32-byte token goes in an httpOnly cookie; only
// the SHA-256 hash of the token is stored in the database, so a
// database leak does not hand out usable session tokens.

import crypto from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(crypto.scrypt);

export const SESSION_COOKIE = "uxora_session";
export const SESSION_DAYS = 30;

const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const derived = await scrypt(password, salt, SCRYPT.keylen, {
    N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p,
  });
  return [
    "scrypt", SCRYPT.N, SCRYPT.r, SCRYPT.p,
    salt.toString("base64"), Buffer.from(derived).toString("base64"),
  ].join("$");
}

export async function verifyPassword(password, stored) {
  try {
    const [scheme, n, r, p, saltB64, hashB64] = String(stored ?? "").split("$");
    if (scheme !== "scrypt" || !saltB64 || !hashB64) return false;
    const expected = Buffer.from(hashB64, "base64");
    const derived = Buffer.from(
      await scrypt(password, Buffer.from(saltB64, "base64"), expected.length, {
        N: Number(n), r: Number(r), p: Number(p),
      }),
    );
    return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

// A real scrypt hash of a throwaway password. Sign-in verifies against
// this when the email does not exist, so response timing does not
// reveal whether an account exists.
let dummyHashPromise = null;
export function dummyPasswordHash() {
  if (!dummyHashPromise) {
    dummyHashPromise = hashPassword(crypto.randomBytes(18).toString("base64"));
  }
  return dummyHashPromise;
}

export function newUserId() {
  return crypto.randomUUID();
}

export function newSessionToken() {
  return crypto.randomBytes(32).toString("base64url");
}

export function hashSessionToken(token) {
  return crypto.createHash("sha256").update(String(token)).digest("hex");
}

export function parseCookies(req) {
  const header = req.headers?.cookie ?? "";
  const out = {};
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    const name = part.slice(0, eq).trim();
    if (name) out[name] = decodeURIComponent(part.slice(eq + 1).trim());
  }
  return out;
}

function isSecureRequest(req) {
  return Boolean(
    process.env.VERCEL ||
      req.secure ||
      req.headers?.["x-forwarded-proto"] === "https",
  );
}

export function setSessionCookie(req, res, token) {
  const maxAge = SESSION_DAYS * 24 * 60 * 60;
  const parts = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    "Path=/",
    `Max-Age=${maxAge}`,
    "HttpOnly",
    "SameSite=Lax",
  ];
  if (isSecureRequest(req)) parts.push("Secure");
  res.setHeader("Set-Cookie", parts.join("; "));
}

export function clearSessionCookie(req, res) {
  const parts = [
    `${SESSION_COOKIE}=`,
    "Path=/",
    "Max-Age=0",
    "HttpOnly",
    "SameSite=Lax",
  ];
  if (isSecureRequest(req)) parts.push("Secure");
  res.setHeader("Set-Cookie", parts.join("; "));
}

// Small in-memory rate limiter (per server instance). Enough to slow
// down password guessing and abuse of the evaluate/chat endpoints on
// a student deployment; set UXORA_RATE_LIMIT=off only for local tests.
const buckets = new Map();

export function rateLimit({ windowMs, max, key }) {
  return (req, res, next) => {
    if (process.env.UXORA_RATE_LIMIT === "off") return next();
    const id = `${key}:${req.ip ?? req.socket?.remoteAddress ?? "unknown"}`;
    const now = Date.now();
    const bucket = (buckets.get(id) ?? []).filter((t) => now - t < windowMs);
    if (bucket.length >= max) {
      res.setHeader("Retry-After", String(Math.ceil(windowMs / 1000)));
      return res.status(429).json({
        error: "Too many attempts. Please wait a little and try again.",
      });
    }
    bucket.push(now);
    buckets.set(id, bucket);
    // Keep the map from growing forever on a long-running server.
    if (buckets.size > 5000) {
      for (const [k, v] of buckets) {
        if (!v.length || now - v[v.length - 1] > windowMs) buckets.delete(k);
      }
    }
    return next();
  };
}

export function publicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    isGuest: user.isGuest,
  };
}
