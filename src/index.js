// Proxy Backblaze S3 compatible API requests, sending notifications to a webhook
// Adapted from https://github.com/obezuk/worker-signed-s3-template

import { getConfig } from './config.js'
import { checkAccess, handleOptions, checkMethod } from './http/access.js'
import { sanitizePath, isListBucketRequest } from './path.js'
import { createHeadResponse } from './utils.js'
import { buildUpstreamUrl, fetchFromB2 } from './b2/origin.js'
import {
  cleanHeaders,
  prepareSuccessfulResponse,
  createFinalResponse,
  createNotFoundResponse,
} from './http/response.js'
import { getCacheResponse, saveToCache } from './cache.js'

// Supress IntelliJ's "unused default export" warning
// noinspection JSUnusedGlobalSymbols
export default {
  async fetch(request, env, ctx) {
    const config = getConfig(env)
    const url = new URL(request.url)
    const path = sanitizePath(url.pathname)
    const log = config.debug ? console.log : () => {}

    // Check access (origin/referer)
    const { allowed, origin, isWildcard } = checkAccess(config, request)

    // Handle OPTIONS preflight
    const optionsResponse = handleOptions(config, request, allowed, origin)
    if (optionsResponse) return optionsResponse

    // Root path not served (home page removed)
    if (path === '' || path === '/') {
      return new Response(null, {
        status: 404,
        statusText: 'Not Found',
      })
    }

    // Health check. no CORS, no auth
    if (path === 'health') {
      return new Response(
        JSON.stringify({ status: 'ok', version: config.cdnVersion }),
        { headers: { 'Content-Type': 'application/json' } },
      )
    }

    // Block unauthorized origins/referers
    if (!allowed) {
      console.error(
        '[CORS] Unauthorized access attempt from:',
        origin || 'unknown',
      )
      return new Response(null, {
        status: 403,
        statusText: 'Forbidden',
      })
    }

    // Only allow GET and HEAD methods
    const methodResponse = checkMethod(request)
    if (methodResponse) return methodResponse

    // Edge Caching: Check if we have a HIT before doing any heavy lifting.
    const cachedResponse = await getCacheResponse(request)
    if (cachedResponse) {
      log('[CACHE] HIT:', new URL(request.url).pathname)
      const cleanedCachedHeaders = cleanHeaders(cachedResponse)
      const cleanCachedResponse = new Response(cachedResponse.body, {
        status: cachedResponse.status,
        statusText: cachedResponse.statusText,
        headers: cleanedCachedHeaders,
      })

      // Set CORS header for allowed origins
      if (allowed && origin) {
        cleanCachedResponse.headers.set('Access-Control-Allow-Origin', origin)
      } else if (allowed && isWildcard) {
        cleanCachedResponse.headers.set('Access-Control-Allow-Origin', '*')
      }

      // Original request was HEAD, so return a new Response without a body
      return request.method === 'HEAD'
        ? createHeadResponse(cleanCachedResponse)
        : cleanCachedResponse
    }
    log('[CACHE] MISS:', new URL(request.url).pathname)

    // Reject list bucket requests unless configuration allows it
    if (isListBucketRequest(config, path) && !config.allowListBucket) {
      return new Response(null, {
        status: 404,
        statusText: 'Not Found',
      })
    }

    // Build upstream URL (hostname + rclone path rewrite)
    buildUpstreamUrl(config, path, url)

    // Save the request method, so we can process responses for HEAD requests appropriately
    const requestMethod = request.method

    // Fetch from B2 with signing and range retry
    let response = await fetchFromB2(config, request, url, log)

    // Cache the response if it's successful (200 or 206)
    if (response.ok) {
      response = prepareSuccessfulResponse(response, path, log)
      await saveToCache(request, response, ctx)
    } else {
      // Unified 404: If response is not ok (403, 404, 500), return custom 404 page
      return createNotFoundResponse()
    }

    return createFinalResponse(
      response,
      requestMethod,
      allowed,
      origin,
      isWildcard,
    )
  },
}
