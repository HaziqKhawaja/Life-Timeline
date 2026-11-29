/**
 * Shared-password gate. Runs in both the proxy and server actions, so it only
 * uses Web Crypto (no Node APIs).
 *
 * The session cookie holds HMAC(AUTH_SECRET, password), so changing either
 * APP_PASSWORD or AUTH_SECRET signs everyone out.
 */

export const AUTH_COOKIE = "lt_session";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 90; // 90 days

export type AuthMode = "enabled" | "disabled" | "misconfigured";

/** No password in development means no gate; no password in production means locked shut. */
export function authMode(): AuthMode {
  if (process.env.APP_PASSWORD) return "enabled";
  return process.env.NODE_ENV === "production" ? "misconfigured" : "disabled";
}

const enc = new TextEncoder();

async function hmacHex(key: string, message: string): Promise<string> {
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", k, enc.encode(message));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}

function secret(): string {
  // AUTH_SECRET is recommended; falling back to the password still yields an unguessable token.
  return process.env.AUTH_SECRET || `life-timeline:${process.env.APP_PASSWORD ?? ""}`;
}

/** Constant-time string comparison. */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function sessionToken(): Promise<string> {
  return hmacHex(secret(), `session:${process.env.APP_PASSWORD ?? ""}`);
}

export async function isValidSession(cookieValue: string | undefined): Promise<boolean> {
  const mode = authMode();
  if (mode === "disabled") return true;
  if (mode === "misconfigured" || !cookieValue) return false;
  return safeEqual(cookieValue, await sessionToken());
}

/** Compares HMACs rather than raw strings so timing doesn't leak the password length. */
export async function checkPassword(attempt: string): Promise<boolean> {
  const expected = process.env.APP_PASSWORD;
  if (!expected) return false;
  const [a, b] = await Promise.all([hmacHex(secret(), `pw:${attempt}`), hmacHex(secret(), `pw:${expected}`)]);
  return safeEqual(a, b);
}
