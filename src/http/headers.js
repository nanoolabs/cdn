// Headers that appear in the request but are never passed upstream
// to B2 (would break SigV4 signature validation).

const UNSIGNABLE_HEADERS = new Set([
  'authorization',
  'x-forwarded-proto',
  'x-real-ip',
  // We can't include accept-encoding in the signature because Cloudflare
  // sets the incoming accept-encoding header to "gzip, br", then modifies
  // the outgoing request to set accept-encoding to "gzip".
  // Not cool, Cloudflare!
  'accept-encoding',
  // Conditional headers are not consistently passed upstream
  'if-match',
  'if-modified-since',
  'if-none-match',
  'if-range',
  'if-unmodified-since',
])

/**
 * Filter out cf-* and other headers we don't want in the SigV4 signature
 * Only headers in config.allowedHeaders are forwarded (exact match)
 * @param {Headers} headers - incoming request headers
 * @param {import('../config.js').Config} config
 * @returns {Headers} filtered headers for upstream request
 */
export function filterHeaders(headers, config) {
  const allowed = config.allowedHeaders
  const result = new Headers()
  for (const [key, value] of headers) {
    if (UNSIGNABLE_HEADERS.has(key) || key.startsWith('cf-')) continue
    if (allowed && !allowed.includes(key)) continue
    result.append(key, value)
  }
  return result
}
