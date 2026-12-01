import crypto from 'node:crypto';

const RATE_LIMIT_COLLECTION = 'rateLimits';
const KEY_SALT = process.env.RATE_LIMIT_SALT || 'omni_arena_rl_v1';

function sanitizeIpToken(raw) {
  if (!raw || typeof raw !== 'string') return '';
  let candidate = raw.split(',')[0].trim();
  if (candidate.startsWith('::ffff:')) {
    candidate = candidate.slice(7);
  }
  if (!candidate || candidate.length > 64) return '';
  if (!/^[a-fA-F0-9.:-]+$/.test(candidate)) return '';
  return candidate;
}

/**
 * Extracts client IP from trusted Vercel Edge proxy headers or direct socket.
 * Never trusts client body payloads or arbitrary spoofable forwarding chains.
 */
export function extractTrustedClientIp(req) {
  const headers = req?.headers || {};

  // Emulator-only test hook for deterministic multi-IP testing
  if (
    (process.env.FIRESTORE_EMULATOR_HOST || process.env.FIREBASE_AUTH_EMULATOR_HOST) &&
    process.env.RATE_LIMIT_TEST_IP_HEADER === '1'
  ) {
    const testIp = sanitizeIpToken(headers['x-test-client-ip']);
    if (testIp) return testIp;
  }

  // On Vercel Edge/Serverless, x-vercel-forwarded-for is set/overwritten by Vercel infrastructure.
  const vercelIp = sanitizeIpToken(headers['x-vercel-forwarded-for']);
  if (vercelIp) return vercelIp;

  const socketIp = sanitizeIpToken(req?.socket?.remoteAddress || req?.connection?.remoteAddress);
  if (socketIp && socketIp !== '::1' && socketIp !== '127.0.0.1') {
    return socketIp;
  }

  const realIp = sanitizeIpToken(headers['x-real-ip']);
  if (realIp) return realIp;

  return socketIp || '127.0.0.1';
}

export function hashRateLimitKey(rawKey) {
  return crypto
    .createHash('sha256')
    .update(`${KEY_SALT}:${String(rawKey || '')}`)
    .digest('hex')
    .slice(0, 24);
}

/**
 * Enforces one or more fixed-window rate limits atomically inside a single Firestore transaction.
 * Lazily resets expired windows in-place (reusing deterministic document IDs so no cron/cleanup is needed).
 * Skips Firestore writes once a bucket is already over its limit to preserve Spark write quota.
 */
export async function enforceRateLimits(db, buckets, ApiErrorClass) {
  if (!Array.isArray(buckets) || buckets.length === 0) return;

  const now = Date.now();
  const refs = buckets.map((b) => {
    const safeBucket = String(b.bucket || 'rl').replace(/[^a-zA-Z0-9_-]/g, '_');
    const hashed = hashRateLimitKey(b.key);
    return {
      ...b,
      docId: `${safeBucket}_${hashed}`,
      ref: db.collection(RATE_LIMIT_COLLECTION).doc(`${safeBucket}_${hashed}`)
    };
  });

  let blockedRetryAfterSec = 0;

  await db.runTransaction(async (tx) => {
    const snaps = await Promise.all(refs.map((item) => tx.get(item.ref)));
    const updates = [];

    for (let i = 0; i < refs.length; i++) {
      const rule = refs[i];
      const snap = snaps[i];
      const data = snap.exists ? snap.data() : null;
      const isExpired = !data || typeof data.resetAtMs !== 'number' || data.resetAtMs <= now;

      if (isExpired) {
        const resetAtMs = now + rule.windowMs;
        updates.push({
          ref: rule.ref,
          payload: {
            bucket: rule.bucket,
            count: 1,
            windowMs: rule.windowMs,
            resetAtMs,
            updatedAtMs: now
          }
        });
      } else {
        const currentCount = Number(data.count) || 0;
        if (currentCount >= rule.max) {
          const retryMs = Math.max(1000, data.resetAtMs - now);
          const retrySec = Math.ceil(retryMs / 1000);
          if (retrySec > blockedRetryAfterSec) {
            blockedRetryAfterSec = retrySec;
          }
        } else {
          updates.push({
            ref: rule.ref,
            payload: {
              bucket: rule.bucket,
              count: currentCount + 1,
              windowMs: rule.windowMs,
              resetAtMs: data.resetAtMs,
              updatedAtMs: now
            }
          });
        }
      }
    }

    if (blockedRetryAfterSec > 0) {
      return;
    }

    for (const u of updates) {
      tx.set(u.ref, u.payload);
    }
  });

  if (blockedRetryAfterSec > 0) {
    const err = new ApiErrorClass(
      'resource-exhausted',
      `Too many requests. Please wait ${blockedRetryAfterSec} seconds before trying again.`,
      429
    );
    err.retryAfterSec = blockedRetryAfterSec;
    throw err;
  }
}
