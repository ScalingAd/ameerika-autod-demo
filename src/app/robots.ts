import type { MetadataRoute } from 'next'

const ORIGIN = 'https://ameerikaautod.ee'

/**
 * AI answer engines are named explicitly. They are allowed anyway by the
 * catch-all, but stating it keeps a future CDN rule or a cautious crawler from
 * treating the site as opted out — the whole point of the GEO work.
 */
const AI_CRAWLERS = [
  'GPTBot', 'OAI-SearchBot', 'ChatGPT-User',
  'ClaudeBot', 'Claude-User', 'anthropic-ai',
  'PerplexityBot', 'Perplexity-User',
  'Google-Extended', 'Applebot-Extended', 'Bingbot', 'CCBot', 'meta-externalagent',
]

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: '*', allow: '/', disallow: ['/aitah/', '/admin/', '/api/', '/wp-json/', '/vorm/'] },
      ...AI_CRAWLERS.map((userAgent) => ({ userAgent, allow: '/', disallow: ['/aitah/', '/admin/', '/api/', '/wp-json/', '/vorm/'] })),
    ],
    sitemap: `${ORIGIN}/sitemap.xml`,
    host: ORIGIN,
  }
}
