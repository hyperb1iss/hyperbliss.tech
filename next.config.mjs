/** @type {import('next').NextConfig} */
const nextConfig = {
  compress: true,

  // Environment variables for analytics
  env: {
    GA_DEBUG_MODE: process.env.NODE_ENV === 'development' ? 'true' : 'false',
    GA_MEASUREMENT_ID: 'G-2R4MW5X5SE',
    NEXT_PUBLIC_TERMINAL_HERO: process.env.NEXT_PUBLIC_TERMINAL_HERO ?? 'true',
    NEXT_PUBLIC_WEBMCP: process.env.NEXT_PUBLIC_WEBMCP ?? 'true',
    // Agent-driven shell exec is opt-in: a remote-exec-shaped tool should never
    // default on, even though it runs in the just-bash wasm sandbox.
    NEXT_PUBLIC_WEBMCP_SHELL: process.env.NEXT_PUBLIC_WEBMCP_SHELL ?? 'false',
  },
  experimental: {
    // TypeScript 7's native compiler ships no JS API; this backend invokes the
    // local tsc CLI instead. Requires next 16.3 — drop the canary pin once
    // 16.3 goes stable.
    useTypeScriptCli: true,
  },
  generateEtags: false,

  // Configure headers for security and privacy
  async headers() {
    const immutableAssetHeaders =
      process.env.NODE_ENV === 'production'
        ? ['/images/:path*', '/fonts/:path*'].map((source) => ({
            headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
            source,
          }))
        : []
    return [
      {
        headers: [
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'X-DNS-Prefetch-Control',
            value: 'on',
          },
          {
            key: 'X-Frame-Options',
            value: 'SAMEORIGIN',
          },
          {
            key: 'X-XSS-Protection',
            value: '1; mode=block',
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=()',
          },
        ],
        source: '/(.*)',
      },
      ...immutableAssetHeaders,
    ]
  },

  // Image optimization configuration
  images: {
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048],
    formats: ['image/avif', 'image/webp'],
    imageSizes: [16, 32, 48, 64, 96, 128, 256],
    remotePatterns: [
      // Add patterns for any remote images
      {
        hostname: '**',
        protocol: 'https',
      },
    ],
  },
  output: 'standalone',
  poweredByHeader: false,
  reactStrictMode: true,

  async redirects() {
    return [
      // Essay URLs used to carry the file's date prefix
      // (/blog/2026.07.21_loop-engineering). The slug is the name after it.
      // The explicit slug pattern matters: a bare :slug after a literal "_"
      // is compiled to exclude underscores, which developing_cyberscape has.
      {
        destination: '/blog/:slug/',
        permanent: true,
        source: '/blog/:date(\\d{4}\\.\\d{2}\\.\\d{1,2})_:slug([^/]+)',
      },
      // The nav says Products and Writing while the pages live at /projects and
      // /blog, so the names people read also work as addresses. Temporary on
      // purpose: a cached permanent redirect would loop if the pages ever move.
      { destination: '/projects/:slug*/', permanent: false, source: '/products/:slug*' },
      { destination: '/blog/:slug*/', permanent: false, source: '/writing/:slug*' },
      { destination: '/about/', permanent: false, source: '/company' },
      // The addresses a feed reader guesses.
      { destination: '/api/rss/', permanent: false, source: '/:feed(feed|rss|feed\\.xml|rss\\.xml)' },
    ]
  },

  // Ensure consistent URL format (with or without trailing slashes)
  trailingSlash: true,

  turbopack: {},
}

export default nextConfig
