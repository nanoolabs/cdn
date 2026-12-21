// Headers to strip from B2 responses to mask origin details

const HEADERS_TO_REMOVE = [
  'x-amz-request-id',
  'x-amz-id-2',
  'x-bz-content-sha1',
  'x-bz-upload-timestamp',
  'x-bz-upload-url',
  'x-bz-info-author',
  'Server',
]

// Static file extensions that get long-term immutable caching
// Exception: paths containing '/latest/' (mutable alias) get short TTL
const STATIC_EXTENSIONS = new Set([
  // Fonts
  'woff2',
  'woff',
  'ttf',
  'otf',
  // Images
  'png',
  'jpg',
  'jpeg',
  'svg',
  'webp',
  'ico',
  'avif',
  // Scripts, Styles & Runtimes
  'css',
  'js',
  'mjs',
  'map',
  'wasm',
  'astro',
  // Documents
  'pdf',
  'json',
  'xml',
  'txt',
  // Archives & Binaries
  'zip',
  'gz',
  'br',
  'tar',
  'apk',
  'exe',
  'AppImage',
  'dmg',
  // Media
  'mp4',
  'webm',
  'mp3',
  'wav',
  'flac',
  'ogg',
  'mpd',
  'm3u8',
])

/**
 * Strip sensitive B2/S3 headers from response
 * @param {Response} response
 * @returns {Headers}
 */
export function cleanHeaders(response) {
  const headers = new Headers(response.headers)
  HEADERS_TO_REMOVE.forEach((h) => headers.delete(h))
  return headers
}

/**
 * Determine Cache-Control header based on file extension and path
 * Static extensions (except /latest/): 1 year immutable
 * Everything else (including /latest/): 5 min must-revalidate
 * @param {string} path - sanitized request path
 * @returns {string} Cache-Control header value
 */
export function getCacheControl(path) {
  const extension = path.split('.').pop().toLowerCase()
  const isMutableAlias = path.includes('/latest/')

  if (STATIC_EXTENSIONS.has(extension) && !isMutableAlias) {
    return 'public, max-age=31536000, immutable'
  }
  return 'public, max-age=300, must-revalidate'
}

/**
 * Apply cache headers and clean B2 headers to a successful response
 * @param {Response} response - successful (200/206) response from B2
 * @param {string} path - sanitized request path
 * @param {Function} log - debug log function
 * @returns {Response} response with proper Cache-Control and cleaned headers
 */
export function prepareSuccessfulResponse(response, path, log) {
  // Clone response to modify headers (fetch responses have immutable headers)
  response = new Response(response.body, response)

  const cacheControl = getCacheControl(path)
  response.headers.set('Cache-Control', cacheControl)

  log('[CACHE] Saving with Cache-Control:', cacheControl)
  return response
}

/**
 * Create final response for client: clean headers, handle HEAD, set CORS
 * @param {Response} response - response from B2 (or cache)
 * @param {string} requestMethod - original request method (GET/HEAD)
 * @param {boolean} allowed - whether origin is allowed
 * @param {string | null} origin - request origin header
 * @param {boolean} isWildcard - whether CORS is wildcard
 * @returns {Response}
 */
export function createFinalResponse(
  response,
  requestMethod,
  allowed,
  origin,
  isWildcard,
) {
  const finalHeaders = cleanHeaders(response)

  if (requestMethod === 'HEAD') {
    // Original request was HEAD, return response without body
    return new Response(null, {
      headers: finalHeaders,
      status: response.status,
      statusText: response.statusText,
    })
  }

  const finalResponse = new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: finalHeaders,
  })

  // Set CORS header for allowed origins
  if (allowed && origin) {
    finalResponse.headers.set('Access-Control-Allow-Origin', origin)
  } else if (allowed && isWildcard) {
    finalResponse.headers.set('Access-Control-Allow-Origin', '*')
  }

  return finalResponse
}

/**
 * Create unified 404 error response (for any non-OK B2 response)
 * @returns {Response}
 */
export function createNotFoundResponse() {
  return new Response(null, {
    status: 404,
    statusText: 'Not Found',
  })
}
