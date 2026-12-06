import config from '@payload-config'
import { getPayload } from 'payload'

import { readParams, siteUrl, slugify, soroKeyIsValid, unauthorized } from '@/lib/soro'

export const dynamic = 'force-dynamic'

const ALLOWED_STATUSES = ['draft', 'publish', 'pending', 'private'] as const

export async function POST(req: Request) {
  if (!soroKeyIsValid(req)) return unauthorized()

  const p = await readParams(req)
  if (!p.title || !p.content) {
    return Response.json(
      { success: false, error: 'Title and content are required' },
      { status: 400 },
    )
  }

  const payload = await getPayload({ config })
  const base = siteUrl()
  const urls = (id: string | number, slug: string) => ({
    post_url: `${base}/blogi/${slug}/`,
    edit_url: `${base}/admin/collections/posts/${id}`,
  })

  // Idempotency: Soro retries. Never create the same article twice.
  if (p.soro_article_id) {
    const existing = await payload.find({
      collection: 'posts',
      where: { soroArticleId: { equals: String(p.soro_article_id) } },
      limit: 1,
      overrideAccess: true,
    })
    if (existing.docs.length) {
      const doc = existing.docs[0]
      return Response.json(
        { success: true, post_id: doc.id, ...urls(doc.id, doc.slug), duplicate: true },
        { status: 200 },
      )
    }
  }

  // Slug clash: save as a draft rather than publishing a second page that
  // competes with the first for the same query. Same call the Soro plugin makes.
  const wanted = slugify(String(p.slug || p.title))
  const clash = await payload.find({
    collection: 'posts',
    where: { slug: { equals: wanted } },
    limit: 1,
    overrideAccess: true,
  })
  const slugConflict = clash.docs.length > 0

  let status: string = ALLOWED_STATUSES.includes(p.status as never) ? p.status : 'draft'
  if (slugConflict) status = 'draft'
  const slug = slugConflict ? `${wanted}-${Date.now().toString(36)}` : wanted

  try {
    const doc = await payload.create({
      collection: 'posts',
      overrideAccess: true,
      data: {
        title: String(p.title),
        slug,
        status,
        contentHtml: String(p.content),
        excerpt: p.excerpt ? String(p.excerpt) : undefined,
        metaDescription: p.meta_description ? String(p.meta_description) : undefined,
        focusKeyword: p.focus_keyword ? String(p.focus_keyword) : undefined,
        category: p.category ? String(p.category) : undefined,
        featuredImageUrl: p.featured_image_url ? String(p.featured_image_url) : undefined,
        soroArticleId: p.soro_article_id ? String(p.soro_article_id) : undefined,
        source: 'soro',
      } as never,
    })

    return Response.json(
      {
        success: true,
        post_id: doc.id,
        ...urls(doc.id, slug),
        featured_image_id: null,
        ...(slugConflict ? { slug_conflict: true, saved_as_draft: true } : {}),
      },
      { status: 201 },
    )
  } catch (err) {
    return Response.json(
      { success: false, error: err instanceof Error ? err.message : 'Could not create post' },
      { status: 500 },
    )
  }
}
