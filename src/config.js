/**
 * @typedef {Object} Config
 * @property {string[]} allowedOrigins
 * @property {boolean} isWildcard
 * @property {string} cdnVersion
 * @property {boolean} allowListBucket
 * @property {boolean} rcloneDownload
 * @property {string} bucketName
 * @property {string} b2Endpoint
 * @property {string} b2ApplicationKeyId
 * @property {string} b2ApplicationKey
 * @property {string[]} allowedHeaders
 * @property {boolean} debug
 */

/**
 * Normalize and validate environment variable
 * Centralizes all env reading and type coercion
 * @param {Record<string, string | string[] | undefined>} env; raw environment binding
 * @returns {Config}
 */
export function getConfig(env) {
  const getString = (key) => {
    const v = env[key]
    return Array.isArray(v) ? v[0] : v || ''
  }
  const getBool = (key) => String(getString(key)) === 'true'
  const getArray = (key) => {
    const v = env[key]
    if (!v) return []
    const arr = Array.isArray(v) ? v : [v]
    return arr
      .flatMap((s) => s.split(','))
      .map((s) => s.trim())
      .filter(Boolean)
  }

  const allowedOrigins = getArray('ALLOWED_ORIGINS')

  return {
    allowedOrigins,
    isWildcard: allowedOrigins.includes('*'),
    cdnVersion: getString('CDN_VERSION'),
    allowListBucket: getBool('ALLOW_LIST_BUCKET'),
    rcloneDownload: getBool('RCLONE_DOWNLOAD'),
    bucketName: getString('BUCKET_NAME'),
    b2Endpoint: getString('B2_ENDPOINT'),
    b2ApplicationKeyId: getString('B2_APPLICATION_KEY_ID'),
    b2ApplicationKey: getString('B2_APPLICATION_KEY'),
    allowedHeaders: getArray('ALLOWED_HEADERS'),
    debug: getBool('DEBUG'),
  }
}
