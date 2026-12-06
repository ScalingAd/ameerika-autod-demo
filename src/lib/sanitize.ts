import sanitizeHtml from 'sanitize-html'

/**
 * Soro's article body is third-party HTML arriving over the network. Their own
 * WordPress plugin runs it through wp_kses_post() before saving; this is the
 * equivalent, so a compromised or buggy upstream cannot inject script into the
 * page. Allowlist only — anything not named here is dropped.
 */
export function cleanArticleHtml(dirty: string): string {
  return sanitizeHtml(dirty, {
    allowedTags: [
      'h2', 'h3', 'h4', 'p', 'ul', 'ol', 'li', 'blockquote', 'figure',
      'figcaption', 'strong', 'em', 'b', 'i', 'a', 'img', 'table', 'thead',
      'tbody', 'tr', 'th', 'td', 'br', 'hr', 'code', 'pre',
    ],
    allowedAttributes: {
      a: ['href', 'title', 'rel', 'target'],
      img: ['src', 'alt', 'width', 'height', 'loading', 'decoding'],
      th: ['scope'],
    },
    allowedSchemes: ['https', 'mailto'],
    transformTags: {
      // Outbound links in machine-written copy get rel hardening.
      a: (tagName, attribs) => {
        const href = attribs.href || ''
        const external = /^https?:\/\//i.test(href) && !href.includes('ameerikaautod.ee')
        return {
          tagName,
          attribs: external
            ? { ...attribs, rel: 'nofollow noopener', target: '_blank' }
            : attribs,
        }
      },
      img: (tagName, attribs) => ({
        tagName,
        attribs: { ...attribs, loading: 'lazy', decoding: 'async' },
      }),
    },
  })
}
