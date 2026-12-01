function getCorsOrigin(origin) {
  if (!origin) return 'https://omni-arena.vercel.app';
  if (
    origin === 'https://omni-arena.vercel.app' ||
    /^https:\/\/omni-arena[a-z0-9-]*\.vercel\.app$/.test(origin) ||
    /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
  ) {
    return origin;
  }
  return 'https://omni-arena.vercel.app';
}

export default async function handler(req, res) {
  const origin = getCorsOrigin(req.headers?.origin);
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: { code: 'method-not-allowed', message: 'Method not allowed.' } });
  }

  let ApiErrorClass = null;
  try {
    const [{ handlers, verifyBearerAuth, ApiError }, { extractTrustedClientIp }] = await Promise.all([
      import('./_lib/handlers.js'),
      import('./_lib/rateLimiter.js')
    ]);
    ApiErrorClass = ApiError;

    let body = req.body;
    if (typeof body === 'string') {
      body = JSON.parse(body);
    } else if (!body && typeof req.on === 'function') {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      if (chunks.length > 0) {
        body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      }
    }
    const action = body?.action;
    const data = body?.data || {};

    if (!action || !Object.prototype.hasOwnProperty.call(handlers, action)) {
      return res.status(400).json({
        ok: false,
        error: { code: 'invalid-argument', message: `Unknown backend action: ${String(action || '')}` }
      });
    }

    const clientIp = extractTrustedClientIp(req);
    const auth = await verifyBearerAuth(req.headers?.authorization);
    const result = await handlers[action]({ auth, data, clientIp });

    return res.status(200).json({ ok: true, result });
  } catch (err) {
    if (ApiErrorClass && err instanceof ApiErrorClass) {
      if (err.retryAfterSec) {
        res.setHeader('Retry-After', String(err.retryAfterSec));
      }
      return res.status(err.statusCode || 400).json({
        ok: false,
        error: { code: err.code, message: err.message }
      });
    }
    console.error('Vercel RPC Error:', err);
    return res.status(500).json({
      ok: false,
      error: { code: err?.code || 'internal', message: err?.message || 'Internal server error.' }
    });
  }
}
