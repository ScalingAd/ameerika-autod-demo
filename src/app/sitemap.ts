import config from '@payload-config'
import { readFileSync } from 'fs'
import type { MetadataRoute } from 'next'
import { join } from 'path'
import { getPayload } from 'payload'

export const dynamic = 'force-dynamic'

const ORIGIN = 'https://ameerikaautod.ee'

const priority = (p: string) =>
  p === '/' ? 1.0 : p === '/telli-auto-ameerikast/' || p === '/ameerika-autod/' ? 0.9
  : p.split('/').length > 3 ? 0.7 : 0.8

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // The generated marketing pages, as recorded by scripts/build.mjs.
  let pages: string[] = []
  try {
    pages = JSON.parse(readFileSync(join(process.cwd(), 'sitemap-pages.json'), 'utf8'))
  } catch {
    pages = ['/']
  }

  const entries: MetadataRoute.Sitemap = pages.map((p) => ({
    url: `${ORIGIN}${p}`,
    lastModified: new Date(),
    changeFrequency: p === '/' ? 'weekly' : 'monthly',
    priority: priority(p),
  }))

  entries.push({
    url: `${ORIGIN}/blogi/`,
    lastModified: new Date(),
    changeFrequency: 'weekly',
    priority: 0.8,
  })

  try {
    const payload = await getPayload({ config })
    const { docs } = await payload.find({
      collection: 'posts',
      where: { status: { equals: 'publish' } },
      sort: '-publishedAt',
      limit: 2000,
      depth: 0,
    })
    for (const p of docs as unknown as Record<string, string>[]) {
      entries.push({
        url: `${ORIGIN}/blogi/${p.slug}/`,
        lastModified: new Date(p.updatedAt || p.publishedAt || Date.now()),
        changeFrequency: 'monthly',
        priority: 0.6,
      })
    }
  } catch {
    // A database hiccup must not take the sitemap down with it.
  }

  return entries
}
