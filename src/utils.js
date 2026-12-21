/**
 * Create a HEAD response (no body) from a full response
 * @param {Response} response
 * @returns {Response}
 */
export function createHeadResponse(response) {
  return new Response(null, {
    headers: response.headers,
    status: response.status,
    statusText: response.statusText,
  })
}
