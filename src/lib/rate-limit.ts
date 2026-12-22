export interface RateLimitOptions {
  maxAttempts: number;
  windowMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export function createRateLimiter(options: RateLimitOptions) {
  const hits = new Map<string, number[]>();

  return {
    check(key: string, now = Date.now()): RateLimitResult {
      const windowStart = now - options.windowMs;
      const existing = hits.get(key) ?? [];
      const recent = existing.filter((ts) => ts > windowStart);

      if (recent.length >= options.maxAttempts) {
        const oldest = recent[0] ?? now;
        const retryAfterMs = Math.max(1000, oldest + options.windowMs - now);
        hits.set(key, recent);
        return {
          allowed: false,
          remaining: 0,
          retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
        };
      }

      recent.push(now);
      hits.set(key, recent);

      // Предотвращаем неограниченный рост карты в памяти
      if (hits.size > 5000) {
        const firstKey = hits.keys().next().value;
        if (firstKey) hits.delete(firstKey);
      }

      return {
        allowed: true,
        remaining: Math.max(0, options.maxAttempts - recent.length),
        retryAfterSeconds: 0,
      };
    },
  };
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0].trim() || "unknown";
  }
  return request.headers.get("x-real-ip")?.trim() || "local";
}

export const authRateLimiter = createRateLimiter({
  maxAttempts: 20,
  windowMs: 15 * 60 * 1000, // 20 попыток за 15 минут
});
