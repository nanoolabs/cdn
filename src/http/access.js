/**
 * Check if request origin/referer is allowed
 * Direct access (no Origin/Referer) is allowed
 * Only blocked when a non-allowed origin/referer is present
 * @param {import('../config.js').Config} config
 * @param {Request} request
 * @returns {{ allowed: boolean, origin: string | null, isWildcard: boolean }}
 */
export function checkAccess(config, request) {
  const origin = request.headers.get('Origin')
  const referer = request.headers.get('Referer')
  let refererOrigin = null
  try {
    refererOrigin = referer ? new URL(referer).origin : null
  } catch (e) {
    // Ignore invalid referer URL
  }

  const allowed =
    config.isWildcard ||
    (origin && config.allowedOrigins.includes(origin)) ||
    (refererOrigin && config.allowedOrigins.includes(refererOrigin)) ||
    (!origin && !referer) // Allow direct access

  return { allowed, origin, isWildcard: config.isWildcard }
}

/**
 * Handle OPTIONS preflight request
 * @param {import('../config.js').Config} config
 * @param {Request} request
 * @param {boolean} allowed
 * @param {string | null} origin
 * @returns {Response | null}
 */
export function handleOptions(config, request, allowed, origin) {
  if (request.method !== 'OPTIONS') return null

  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': allowed
        ? origin || '*'
        : config.allowedOrigins[0] || '*',
      'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Range',
      'Access-Control-Max-Age': '86400',
    },
  })
}

/**
 * Check if HTTP method is allowed (GET, HEAD only)
 * @param {Request} request
 * @returns {Response | null}
 */
export function checkMethod(request) {
  if (!['GET', 'HEAD'].includes(request.method)) {
    return new Response(null, {
      status: 405,
      statusText: 'Method Not Allowed',
    })
  }
  return null
}
