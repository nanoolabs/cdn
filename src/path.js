/**
 * Sanitize path: remove leading/trailing slashes
 * @param {string} pathname
 * @returns {string}
 */
export function sanitizePath(pathname) {
  // Remove leading slashes from path
  let path = pathname.replace(/^\/+/, '')
  // Remove trailing slashes
  path = path.replace(/\/+$/, '')
  return path
}

/**
 * Check if request is a bucket listing request.
 * Root path access (bucket listing) is rejected with 404
 * unless ALLOW_LIST_BUCKET=true.
 * @param {import('./config.js').Config} config
 * @param {string} path - sanitized path
 * @returns {boolean}
 */
export function isListBucketRequest(config, path) {
  const pathSegments = path.split('/')

  return (
    (config.bucketName === '$path' && pathSegments.length < 2) || // https://endpoint/bucket-name/
    (config.bucketName !== '$path' && path.length === 0)
  ) // https://bucket-name.endpoint/ or https://endpoint/
}
