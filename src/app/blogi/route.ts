import config from '@payload-config'
import { getPayload } from 'payload'

import { esc, page } from '@/lib/shell'

export const dynamic = 'force-dynamic'

const TRAIL = [
  { href: '/', label: 'Avaleht' },
  { href: '/blogi/', label: 'Blogi' },
]

const fmt = (d?: string | null) =>
  d ? new Date(d).toLocaleDateString('et-EE', { day: 'numeric', month: 'long', year: 'numeric' }) : ''

export async function GET() {
  const payload = await getPayload({ config })
  const { docs } = await payload.find({
    collection: 'posts',
    where: { status: { equals: 'publish' } },
    sort: '-publishedAt',
    limit: 60,
    depth: 0,
  })

  const items = (docs as unknown as Record<string, string>[])
    .map(
      (p) => `
      <li class="bpost">
        <a href="/blogi/${esc(p.slug)}/">
          <span class="bpost__meta">${esc(fmt(p.publishedAt))}${p.category ? ` &middot; ${esc(p.category)}` : ''}</span>
          <h2 class="bpost__h">${esc(p.title)}</h2>
          ${p.excerpt || p.metaDescription ? `<p class="bpost__x">${esc(p.excerpt || p.metaDescription)}</p>` : ''}
        </a>
      </li>`,
    )
    .join('')

  const empty = `<p class="lede">Esimesed artiklid ilmuvad peagi.</p>`

  const body = `
<section class="sec sec--raise">
  <div class="wrap">
    <nav class="crumbs" aria-label="Asukoht lehel"><a href="/">Avaleht</a><span>/</span><em style="font-style:normal">Blogi</em></nav>
    <h1 class="d1" style="margin-top:1.1rem">Ameerika autode<br><span class="mark">blogi</span></h1>
    <p class="lede" style="margin-top:1rem;max-width:56ch">Kulud, tollivormistus, mudelivalik ja tarneajad. Kirjutame sellest, mida inimesed enne USA-st auto tellimist tegelikult küsivad.</p>
    ${docs.length ? `<ul class="blist">${items}</ul>` : empty}
  </div>
</section>`

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'Blog',
    '@id': 'https://ameerikaautod.ee/blogi/#blog',
    name: 'Ameerika autode blogi',
    url: 'https://ameerikaautod.ee/blogi/',
    inLanguage: 'et',
    publisher: { '@id': 'https://ameerikaautod.ee/#org' },
    blogPost: (docs as unknown as Record<string, string>[]).map((p) => ({
      '@type': 'BlogPosting',
      headline: p.title,
      url: `https://ameerikaautod.ee/blogi/${p.slug}/`,
      datePublished: p.publishedAt,
    })),
  }

  const html = page({
    path: '/blogi/',
    title: 'Blogi · Ameerika autode toomine Eestisse',
    description:
      'Artiklid Ameerikast auto toomisest: kulud, tollimaks, oksjonid, mudelivalik ja tarneajad. Praktilised vastused enne USA-st auto tellimist.',
    body,
    trail: TRAIL,
    extraLd: [ld],
  })

  return new Response(html, {
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=0, s-maxage=300' },
  })
}
