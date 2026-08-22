// Simple in-memory per-IP rate limiter for the AI-backed API routes. This is approximate
// under Vercel's serverless model (each instance has its own memory, so a determined
// attacker spread across instances could exceed it), but it still blocks the realistic
// risk here — a casual visitor or script hammering the endpoint and burning the free
// Gemini/OpenAI quota. A shared store (e.g. Upstash Redis) would make it exact if needed later.

const WINDOW_MS = 60_000;
const MAX_REQUESTS = 10;

const hits = new Map<string, { count: number; resetAt: number }>();

// `now` is a parameter (rather than reading Date.now() internally) so tests can control
// time without mocking globals.
export function isRateLimited(ip: string, now: number = Date.now()): boolean {
  const entry = hits.get(ip);

  if (!entry || now > entry.resetAt) {
    hits.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return false;
  }

  entry.count += 1;
  return entry.count > MAX_REQUESTS;
}

export function getClientIp(req: Request): string {
  // Vercel (and most proxies) set this to "client, proxy1, proxy2..."; the first entry
  // is the original client.
  const forwardedFor = req.headers.get("x-forwarded-for");
  if (forwardedFor) return forwardedFor.split(",")[0].trim();
  return "unknown";
}