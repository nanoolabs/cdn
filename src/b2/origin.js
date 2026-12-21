import { signRequest, getUpstreamHostname } from './signer.js'

// How many times to retry a range request where the response is missing content-range
const RANGE_RETRY_ATTEMPTS = 3

// retryable HTTP statuses (rate limit, server error)
const RETRYABLE_STATUSES = new Set([429, 500, 502, 503, 504])
const MAX_RETRY_ATTEMPTS = 3
const BASE_BACKOFF_MS = 100

/**
 * Build upstream URL for B2 request.
 * Handles RCLONE_DOWNLOAD path rewriting.
 * @param {import('../config.js').Config} config
 * @param {string} path - sanitized path
 * @param {URL} url - request URL (modified in place)
 */
export function buildUpstreamUrl(config, path, url) {
  // Set upstream target hostname.
  url.hostname = getUpstreamHostname(config, url.hostname)

  // Set RCLONE_DOWNLOAD to "true" to use rclone with --b2-download-url
  // See https://rclone.org/b2/#b2-download-url/
  if (config.rcloneDownload) {
    if (config.bucketName === '$path') {
      // Remove leading file/ prefix from the path
      url.pathname = path.replace(/^file\//, '')
    } else {
      // Remove leading file/{bucket_name}/ prefix from the path
      url.pathname = path.replace(/^file\/[^/]+\//, '')
    }
  }
}

/**
 * Fetch from B2 with SigV4 signing and range retry logic.
 * Cloudflare sometimes omits content-range header on range requests (known quirk).
 * @param {import('../config.js').Config} config
 * @param {Request} request
 * @param {URL} url - upstream URL
 * @param {Function} log - debug log function
 * @returns {Promise<Response>}
 */
export async function fetchFromB2(config, request, url, log) {
  // Sign the outgoing request
  log('[SIGN] Requesting:', url.toString())
  const signedRequest = await signRequest(request, config, url)
  log('[SIGN] Success')

  // For large files, Cloudflare will return the entire file, rather than the requested range
  // So, if there is a range header in the request, check that the response contains the
  // content-range header. If not, abort the request and try again.
  // See https://community.cloudflare.com/t/cloudflare-worker-fetch-ignores-byte-request-range-on-initial-request/395047/4
  if (signedRequest.headers.has('range')) {
    log('[B2] Fetching range request...')
    let attempts = RANGE_RETRY_ATTEMPTS
    let response
    const controller = new AbortController()
    do {
      response = await fetch(signedRequest.url, {
        method: signedRequest.method,
        headers: signedRequest.headers,
        signal: controller.signal,
      })
      log('[B2] Range response status:', response.status)
      if (response.headers.has('content-range')) {
        // Only log if it didn't work first time
        if (attempts < RANGE_RETRY_ATTEMPTS) {
          log(
            `[B2] Retry for ${signedRequest.url} succeeded - response has content-range header`,
          )
        }
        break
      } else if (response.ok) {
        attempts -= 1
        console.error(
          `[B2] Range header in request for ${signedRequest.url} but no content-range header in response. Will retry ${attempts} more times`,
        )
        if (attempts > 0) {
          controller.abort()
        }
      } else if (RETRYABLE_STATUSES.has(response.status) && attempts > 0) {
        // retry on rate limit / server error with exponential backoff
        const backoff =
          BASE_BACKOFF_MS * Math.pow(2, RANGE_RETRY_ATTEMPTS - attempts)
        console.error(
          `[B2] Range request returned ${response.status} for ${signedRequest.url}. Retrying in ${backoff}ms...`,
        )
        await new Promise((r) => setTimeout(r, backoff))
        attempts -= 1
      } else {
        // Response is not ok, so don't retry
        break
      }
    } while (attempts > 0)

    if (attempts <= 0) {
      console.error(
        `[B2] Tried range request for ${signedRequest.url} ${RANGE_RETRY_ATTEMPTS} times, but no content-range in response.`,
      )
    }
    return response
  } else {
    log('[B2] Fetching full request...')
    // Send the signed request to B2 with retry on rate limit / server error
    let attempts = MAX_RETRY_ATTEMPTS
    let response
    do {
      response = await fetch(signedRequest)
      log('[B2] Full response status:', response.status)
      if (RETRYABLE_STATUSES.has(response.status) && attempts > 1) {
        const backoff =
          BASE_BACKOFF_MS * Math.pow(2, MAX_RETRY_ATTEMPTS - attempts)
        console.error(
          `[B2] Full request returned ${response.status} for ${signedRequest.url}. Retrying in ${backoff}ms...`,
        )
        await new Promise((r) => setTimeout(r, backoff))
        attempts -= 1
      } else {
        break
      }
    } while (attempts > 0)
    return response
  }
}
