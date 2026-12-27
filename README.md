# Nanoo CDN [⌐■_■]

> Edge caching proxy for Nanoo Labs static assets. Serves a private Backblaze B2 bucket through Cloudflare Workers with AWS SigV4 signing, edge cache control, and zero egress fees.

## Request Flow

```text
Client -> Cloudflare Worker (CORS + Cache API + SigV4) -> Backblaze B2 (Private)
```

- **Runtime:** Cloudflare worker (V8 Isolate)
- **Auth:** AWS SigV4 via `aws4fetch`
- **Storage:** Backblaze B2 (S3-compatible)
- **Cache:** Cloudflare Cache API

## Caching

Path-aware `Cache-Control`, set per request:

| Path                                                              | Header                                 |
| ----------------------------------------------------------------- | -------------------------------------- |
| Static ext (image, font, css, js, archive, media), versioned path | `public, max-age=31536000, immutable`  |
| Contains `/latest/` (mutable alias, rebuilt each release)         | `public, max-age=300, must-revalidate` |
| Everything else                                                   | `public, max-age=300, must-revalidate` |

`saveToCache` store response with caller `Cache-Control` intact,
Default edge TTL `s-maxage=3600` only applies when no header is set.
404s are never cached.

## Local & Deployment

```bash
pnpm install
pnpm run setup

```

Configure `.dev.vars` for local development:

```env
B2_APPLICATION_KEY="your-b2-key"
ALLOWED_ORIGINS="http://localhost:8787,http://localhost:5173"
```

Commands:

```bash
pnpm run dev      # Start local Wrangler server
pnpm run format   # Format code (Prettier, no-semi)
pnpm run deploy   # Manual deploy to Cloudflare

```

Production deployments run automatically on push to `main` via GitHub Actions. Set production secrets via Wrangler:

```bash
pnpm exec wrangler secret put B2_APPLICATION_KEY
pnpm exec wrangler secret put ALLOWED_ORIGINS

```

## License

MIT and Apache 2.0.

_Based on [cloudflare-b2](https://github.com/backblaze-b2-samples/cloudflare-b2) template by Pat Patterson (@backblaze). Refactored and extended by Nanoo Labs._
