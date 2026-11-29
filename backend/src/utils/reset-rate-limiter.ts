/**
 * Rate limiter trong bộ nhớ cho luồng đặt lại mật khẩu.
 * Không lưu email/token thật vào key: email đã được chuẩn hóa, IP chỉ dùng để giới hạn.
 */

interface Bucket {
  count: number
  resetAt: number
  lastAt: number
}

const HOUR_MS = 60 * 60 * 1000
const EMAIL_COOLDOWN_MS = 60 * 1000
const MAX_PER_IP = 10
const MAX_PER_EMAIL = 5
const MAX_ATTEMPTS_PER_IP = 10

const requestBuckets = new Map<string, Bucket>()
const attemptBuckets = new Map<string, Bucket>()

function pruneExpired(buckets: Map<string, Bucket>, now: number): void {
  if (buckets.size < 1000) return
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key)
  }
}

function consume(
  buckets: Map<string, Bucket>,
  key: string,
  limit: number,
  windowMs: number,
  cooldownMs: number,
  now: number,
): boolean {
  pruneExpired(buckets, now)
  const current = buckets.get(key)
  if (!current || current.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs, lastAt: now })
    return true
  }
  if (cooldownMs > 0 && now - current.lastAt < cooldownMs) return false
  if (current.count >= limit) return false
  current.count += 1
  current.lastAt = now
  return true
}

/** Giới hạn yêu cầu gửi thư theo IP và email đã chuẩn hóa (kèm cooldown ngắn). */
export function consumeResetRequest(ip: string, normalizedEmail: string): boolean {
  const now = Date.now()
  const byIp = consume(requestBuckets, `ip:${ip}`, MAX_PER_IP, HOUR_MS, 0, now)
  const byEmail = consume(
    requestBuckets,
    `email:${normalizedEmail}`,
    MAX_PER_EMAIL,
    HOUR_MS,
    EMAIL_COOLDOWN_MS,
    now,
  )
  return byIp && byEmail
}

/** Giới hạn số lần thử token theo IP; không dùng token làm key để tránh lộ dữ liệu. */
export function consumeResetAttempt(ip: string): boolean {
  return consume(attemptBuckets, `ip:${ip}`, MAX_ATTEMPTS_PER_IP, HOUR_MS, 0, Date.now())
}

/** Chỉ dùng trong test để tránh ô nhiễm giữa các ca. */
export function resetRateLimiterForTests(): void {
  requestBuckets.clear()
  attemptBuckets.clear()
}
