import { withPayload } from '@payloadcms/next/withPayload'

/** The 13 generated marketing pages, plus the root, served from public/. */
const STATIC_PAGES = [
  '/telli-auto-ameerikast',
  '/ameerika-autod',
  '/ameerika-autod/maasturid',
  '/ameerika-autod/pikapid',
  '/ameerika-autod/muskelautod',
  '/ameerika-autod/elektriautod',
  '/teenused',
  '/hinnakiri',
  '/meist',
  '/kkk',
  '/kontakt',
  '/aitah',
]

/** Legacy URLs carried over from the Netlify _redirects file. */
const LEGACY = [
  ['/index.html', '/'],
  ['/telli-auto/', '/telli-auto-ameerikast/'],
  ['/telli-autod-ameerikast/', '/telli-auto-ameerikast/'],
  ['/autod-ameerikast/', '/ameerika-autod/'],
  ['/ameerika-auto/', '/ameerika-autod/'],
  ['/maasturid/', '/ameerika-autod/maasturid/'],
  ['/pikapid/', '/ameerika-autod/pikapid/'],
  ['/lihasautod/', '/ameerika-autod/muskelautod/'],
  ['/muskelautod/', '/ameerika-autod/muskelautod/'],
  ['/ameerika-autod/lihasautod/', '/ameerika-autod/muskelautod/'],
  ['/elektriautod/', '/ameerika-autod/elektriautod/'],
  ['/hinnad/', '/hinnakiri/'],
  ['/faq/', '/kkk/'],
  ['/about/', '/meist/'],
  ['/contact/', '/kontakt/'],
]

/** @type {import('next').NextConfig} */
const nextConfig = {
  // The live site has always used trailing slashes and every canonical tag and
  // sitemap entry points there, so keep Next's canonical form the same.
  // /wp-json/* is exempted in middleware.ts: Soro POSTs there, and a 308 on a
  // POST depends on the client replaying the body.
  trailingSlash: true,
  skipTrailingSlashRedirect: true,


  // Netlify used to send X-Content-Type-Options and Referrer-Policy; that went
  // with netlify.toml. These restore them and add what was never there.
  poweredByHeader: false,

  async headers() {
    const base = [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), interest-cohort=()' },
      { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
    ]
    // Clarity needs an inline bootstrap and its own origin. Blog hero images
    // come from Soro's CDN, so img-src has to allow https.
    const csp = [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' https://www.clarity.ms https://*.clarity.ms",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: https:",
      "font-src 'self'",
      "connect-src 'self' https://*.clarity.ms",
      "frame-ancestors 'self'",
      "base-uri 'self'",
      "form-action 'self'",
      "object-src 'none'",
    ].join('; ')

    return [
      // Payload's admin is a React app of its own; a page CSP breaks it, so it
      // gets the hardening headers without the policy.
      { source: '/admin/:path*', headers: base },
      { source: '/api/:path*', headers: base },
      { source: '/:path*', headers: [...base, { key: 'Content-Security-Policy', value: csp }] },
      // Fingerprinted by content hash in the markup, so these can be immutable.
      { source: '/fonts/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
      { source: '/img/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
    ]
  },

  async redirects() {
    return [
      // Next adds the trailing-slash normalisation itself under
      // trailingSlash:true, so only the legacy URLs need listing here.
      ...LEGACY.map(([source, destination]) => ({ source, destination, permanent: true })),
    ]
  },

  async rewrites() {
    return {
      beforeFiles: [
      ],
      afterFiles: [
        // Reached only when no app route matched: the generated pages in
        // public/, byte-identical to what is live today.
        { source: '/', destination: '/index.html' },
        ...STATIC_PAGES.map((p) => ({ source: `${p}/`, destination: `${p}/index.html` })),
      ],
    }
  },
}

export default withPayload(nextConfig, { devBundleServerPackages: false })
