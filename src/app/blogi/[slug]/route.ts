import config from '@payload-config'
import { getPayload } from 'payload'

import { cleanArticleHtml } from '@/lib/sanitize'
import { ctaBand, esc, page } from '@/lib/shell'

export const dynamic = 'force-dynamic'

const fmt = (d?: string | null) =>
  d ? new Date(d).toLocaleDateString('et-EE', { day: 'numeric', month: 'long', year: 'numeric' }) : ''

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const payload = await getPayload({ config })

  const { docs } = await payload.find({
    collection: 'posts',
    where: { slug: { equals: slug }, status: { equals: 'publish' } },
    limit: 1,
    depth: 0,
  })

  if (!docs.length) {
    return new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } })
  }

  const p = docs[0] as unknown as Record<string, string>
  const url = `https://ameerikaautod.ee/blogi/${p.slug}/`
  const safe = cleanArticleHtml(p.contentHtml || '')

  const body = `
<article class="sec sec--raise">
  <div class="wrap bwrap">
    <nav class="crumbs" aria-label="Asukoht lehel"><a href="/">Avaleht</a><span>/</span><a href="/blogi/">Blogi</a><span>/</span><em style="font-style:normal">${esc(p.title)}</em></nav>
    <h1 class="d2" style="margin-top:1.1rem">${esc(p.title)}</h1>
    <p class="bpost__meta" style="margin-top:.8rem">${esc(fmt(p.publishedAt))}${p.category ? ` &middot; ${esc(p.category)}` : ''}</p>
    ${p.featuredImageUrl ? `<div class="frame" style="margin-top:1.6rem"><img src="${esc(p.featuredImageUrl)}" alt="${esc(p.title)}" loading="eager" decoding="async"></div>` : ''}
    <div class="prose bprose">${safe}</div>
    <p style="margin-top:2rem"><a class="lnk" href="/blogi/">Kõik artiklid</a></p>
  </div>
</article>
${ctaBand()}`

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    '@id': `${url}#article`,
    headline: p.title,
    description: p.metaDescription || p.excerpt || '',
    url,
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    datePublished: p.publishedAt,
    dateModified: p.updatedAt || p.publishedAt,
    inLanguage: 'et',
    isPartOf: { '@id': 'https://ameerikaautod.ee/blogi/#blog' },
    publisher: { '@id': 'https://ameerikaautod.ee/#org' },
    author: { '@id': 'https://ameerikaautod.ee/#org' },
    ...(p.featuredImageUrl ? { image: p.featuredImageUrl } : {}),
    ...(p.focusKeyword ? { keywords: p.focusKeyword } : {}),
  }

  const html = page({
    path: `/blogi/${p.slug}/`,
    title: p.title.length > 60 ? `${p.title.slice(0, 57)}...` : p.title,
    description: p.metaDescription || p.excerpt || p.title,
    body,
    trail: [
      { href: '/', label: 'Avaleht' },
      { href: '/blogi/', label: 'Blogi' },
      { href: `/blogi/${p.slug}/`, label: p.title },
    ],
    ...(p.featuredImageUrl ? { ogImage: p.featuredImageUrl } : {}),
    extraLd: [ld],
  })

  return new Response(html, {
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=0, s-maxage=300' },
  })
}
