// Simple in-memory rate limiter for the upload endpoint (per-user).
// For production behind multiple instances, swap for Redis.

type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();

export function rateLimit(key: string, max = 10, windowMs = 60_000): { ok: boolean; remaining: number; resetAt: number } {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || now > b.resetAt) {
    const nb = { count: 1, resetAt: now + windowMs };
    buckets.set(key, nb);
    return { ok: true, remaining: max - 1, resetAt: nb.resetAt };
  }
  if (b.count >= max) {
    return { ok: false, remaining: 0, resetAt: b.resetAt };
  }
  b.count += 1;
  return { ok: true, remaining: max - b.count, resetAt: b.resetAt };
}
