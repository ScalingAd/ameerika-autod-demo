import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { getStore } from '@netlify/blobs'
import sanitizeHtml from 'sanitize-html'

/**
 * Renders the blog from whatever Soro has published, plus the sitemap so new
 * articles get indexed without a rebuild.
 *
 * The page shells come from scripts/build.mjs, which generates them with the
 * same page() the 14 static pages use. That is deliberate: the blog cannot
 * drift away from the rest of the site, because it is the same shell.
 */

const SITE = (process.env.SITE_ORIGIN || 'https://ameerikaautod.ee').replace(/\/$/, '')

// Netlify Blobs reads are eventually consistent by default, which handed the
// same post id to two articles published minutes apart. The index and the
// posts are both read straight after being written, so they need strong reads.
const posts = () => getStore({ name: 'soro-posts', consistency: 'strong' })
const meta = () => getStore({ name: 'soro-meta', consistency: 'strong' })

const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const fmt = (d) =>
  d ? new Date(d).toLocaleDateString('et-EE', { day: 'numeric', month: 'long', year: 'numeric' }) : ''

/** included_files land next to the function; try the usual roots. */
function shell(name) {
  for (const base of [process.cwd(), '/var/task', join(process.cwd(), '..')]) {
    try {
      return readFileSync(join(base, 'netlify', name), 'utf8')
    } catch {
      /* try the next one */
    }
  }
  throw new Error(`Cannot read shell ${name}`)
}

/** Soro's HTML arrives over the network. Allowlist only. */
const clean = (dirty) =>
  sanitizeHtml(dirty || '', {
    allowedTags: [
      'h2', 'h3', 'h4', 'p', 'ul', 'ol', 'li', 'blockquote', 'figure', 'figcaption',
      'strong', 'em', 'b', 'i', 'a', 'img', 'table', 'thead', 'tbody', 'tr', 'th',
      'td', 'br', 'hr', 'code', 'pre',
    ],
    allowedAttributes: {
      a: ['href', 'title', 'rel', 'target'],
      img: ['src', 'alt', 'width', 'height', 'loading', 'decoding'],
      th: ['scope'],
    },
    allowedSchemes: ['https', 'mailto'],
    transformTags: {
      a: (tag, attribs) => {
        const href = attribs.href || ''
        const external = /^https?:\/\//i.test(href) && !href.includes('ameerikaautod.ee')
        return {
          tagName: tag,
          attribs: external ? { ...attribs, rel: 'nofollow noopener', target: '_blank' } : attribs,
        }
      },
      img: (tag, attribs) => ({ tagName: tag, attribs: { ...attribs, loading: 'lazy', decoding: 'async' } }),
    },
  })

const html = (body, status = 200) =>
  new Response(body, {
    status,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'public, max-age=0, s-maxage=300',
    },
  })

async function published() {
  const index = (await meta().get('index', { type: 'json' })) || []
  return index.filter((p) => p.status === 'publish')
}

export default async (req) => {
  const path = new URL(req.url).pathname

  if (path === '/sitemap.xml') {
    let pages = []
    try {
      pages = JSON.parse(shell('pages.json'))
    } catch {
      pages = ['/']
    }
    const today = new Date().toISOString().slice(0, 10)
    const urls = [
      ...pages.map((p) => ({ loc: `${SITE}${p}`, pri: p === '/' ? '1.0' : '0.8' })),
      { loc: `${SITE}/blogi/`, pri: '0.8' },
      ...(await published()).map((p) => ({ loc: `${SITE}/blogi/${p.slug}/`, pri: '0.6' })),
    ]
    return new Response(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
        .map((u) => `  <url>\n    <loc>${u.loc}</loc>\n    <lastmod>${today}</lastmod>\n    <priority>${u.pri}</priority>\n  </url>`)
        .join('\n')}\n</urlset>\n`,
      { status: 200, headers: { 'content-type': 'application/xml; charset=utf-8' } },
    )
  }

  const slug = (/^\/blogi\/([^/]+)\/?$/.exec(path) || [])[1]

  if (!slug) {
    const list = await published()
    const items = list
      .map(
        (p) => `
      <li class="bpost">
        <a href="/blogi/${esc(p.slug)}/">
          <span class="bpost__meta">${esc(fmt(p.publishedAt))}${p.category ? ` &middot; ${esc(p.category)}` : ''}</span>
          <h2 class="bpost__h">${esc(p.title)}</h2>
          ${p.excerpt ? `<p class="bpost__x">${esc(p.excerpt)}</p>` : ''}
        </a>
      </li>`,
      )
      .join('')
    const body = `
<section class="sec sec--raise">
  <div class="wrap">
    <nav class="crumbs" aria-label="Asukoht lehel"><a href="/">Avaleht</a><span>/</span><em style="font-style:normal">Blogi</em></nav>
    <h1 class="d1" style="margin-top:1.1rem">Ameerika autode<br><span class="mark">blogi</span></h1>
    <p class="lede" style="margin-top:1rem;max-width:56ch">Kulud, tollivormistus, mudelivalik ja tarneajad. Kirjutame sellest, mida inimesed enne USA-st auto tellimist tegelikult küsivad.</p>
    ${list.length ? `<ul class="blist">${items}</ul>` : '<p class="lede" style="margin-top:2rem">Esimesed artiklid ilmuvad peagi.</p>'}
  </div>
</section>`
    return html(shell('blog-index.html').replace('@@BODY@@', body))
  }

  const post = await posts().get(slug, { type: 'json' })
  if (!post || post.status !== 'publish') {
    return html('<!doctype html><title>404</title><h1>Artiklit ei leitud</h1>', 404)
  }

  const url = `${SITE}/blogi/${post.slug}/`
  const body = `
<article class="sec sec--raise">
  <div class="wrap bwrap">
    <nav class="crumbs" aria-label="Asukoht lehel"><a href="/">Avaleht</a><span>/</span><a href="/blogi/">Blogi</a><span>/</span><em style="font-style:normal">${esc(post.title)}</em></nav>
    <h1 class="d2" style="margin-top:1.1rem">${esc(post.title)}</h1>
    <p class="bpost__meta" style="margin-top:.8rem">${esc(fmt(post.publishedAt))}${post.category ? ` &middot; ${esc(post.category)}` : ''}</p>
    ${post.featuredImageUrl ? `<div class="frame" style="margin-top:1.6rem"><img src="${esc(post.featuredImageUrl)}" alt="${esc(post.title)}" decoding="async"></div>` : ''}
    <div class="prose bprose">${clean(post.contentHtml)}</div>
    <p style="margin-top:2rem"><a class="lnk" href="/blogi/">Kõik artiklid</a></p>
  </div>
</article>`

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    '@id': `${url}#article`,
    headline: post.title,
    description: post.metaDescription || post.excerpt || '',
    url,
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    datePublished: post.publishedAt,
    dateModified: post.updatedAt || post.publishedAt,
    inLanguage: 'et',
    publisher: { '@id': `${SITE}/#org` },
    // A real named person, as the SOP requires: an invented or corporate
    // author on machine-written copy is what Google calls deception.
    author: { '@type': 'Person', name: 'Rein Ebber', url: `${SITE}/meist/` },
    ...(post.featuredImageUrl ? { image: post.featuredImageUrl } : {}),
    ...(post.focusKeyword ? { keywords: post.focusKeyword } : {}),
  }

  const title = post.title.length > 60 ? `${post.title.slice(0, 57)}...` : post.title
  const page = shell('blog-post.html')
    .replaceAll('@@SLUG@@', esc(post.slug))
    .replaceAll('@@TITLE@@', esc(title))
    .replaceAll('@@DESC@@', esc(post.metaDescription || post.excerpt || post.title))
    .replace('@@BODY@@', body)
    .replace('</head>', `<script type="application/ld+json">${JSON.stringify(ld)}</script>\n</head>`)

  return html(page)
}
