import crypto from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@/db";

export function hashClientIp(ip: string, salt?: string): string {
  const effectiveSalt =
    salt ?? process.env.RATE_LIMIT_SALT ?? "trabajos_oruro_dev_salt";
  return crypto
    .createHash("sha256")
    .update(`${ip}:${effectiveSalt}`)
    .digest("hex");
}

export function extractClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "127.0.0.1";
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: Date;
}

export async function checkRateLimit(
  request: Request,
  bucket: string,
  limit = 10,
  windowSeconds = 3600
): Promise<RateLimitResult> {
  const ip = extractClientIp(request);
  const ipHash = hashClientIp(ip);
  const key = `${bucket}:${ipHash}`.slice(0, 128);
  const now = new Date();
  const nextReset = new Date(now.getTime() + windowSeconds * 1000);
  const nextResetIso = nextReset.toISOString();

  const rows = await db.execute<{ count: number; reset_at: string | Date }>(sql`
    INSERT INTO rate_limits (key, count, reset_at)
    VALUES (${key}, 1, ${nextResetIso}::timestamptz)
    ON CONFLICT (key) DO UPDATE
    SET
      count = CASE
        WHEN rate_limits.reset_at <= NOW() THEN 1
        ELSE rate_limits.count + 1
      END,
      reset_at = CASE
        WHEN rate_limits.reset_at <= NOW() THEN ${nextResetIso}::timestamptz
        ELSE rate_limits.reset_at
      END
    RETURNING count, reset_at;
  `);

  const row = rows[0];
  const count = Number(row?.count ?? 1);
  const resetAt = row?.reset_at ? new Date(row.reset_at) : nextReset;

  return {
    allowed: count <= limit,
    remaining: Math.max(0, limit - count),
    resetAt,
  };
}
