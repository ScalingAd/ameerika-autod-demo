import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { timingSafeEqual, randomBytes } from 'node:crypto'
import { getStore } from '@netlify/blobs'

/**
 * Soro's publishing endpoints, reimplemented from its open-source WordPress
 * plugin so the site needs no WordPress, no database and no CMS.
 *
 * In Soro, choose platform = WordPress, give the site URL and the key held in
 * the SORO_API_KEY environment variable. Do NOT choose FTP: Netlify has no FTP
 * server, so that mode cannot work here.
 *
 * The key must look like the plugin's own: "soro_" + 64 hex characters, which
 * is what `npm run soro:key` prints. Soro's form expects that shape.
 *
 *   POST /wp-json/soro/v1/publish
 *   GET  /wp-json/soro/v1/verify
 *   POST /wp-json/soro/v1/setup-indexnow
 *   GET  /wp-json/soro/v1/indexnow-status
 *   GET  /<32-hex>.txt                      IndexNow ownership file
 */

const SITE = (process.env.SITE_ORIGIN || 'https://ameerikaautod.ee').replace(/\/$/, '')

// Netlify Blobs reads are eventually consistent by default, which handed the
// same post id to two articles published minutes apart. The index and the
// posts are both read straight after being written, so they need strong reads.
const posts = () => getStore({ name: 'soro-posts', consistency: 'strong' })
const meta = () => getStore({ name: 'soro-meta', consistency: 'strong' })

function keyIsValid(req) {
  const expected = process.env.SORO_API_KEY
  if (!expected) return false
  let given = req.headers.get('x-soro-key')
  if (!given) {
    const auth = req.headers.get('authorization')
    if (auth?.startsWith('Bearer ')) given = auth.slice(7)
  }
  if (!given) return false
  const a = Buffer.from(given)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })

/** WordPress sanitize_title(): lowercase, strip accents, non-word to dashes. */
const slugify = (s) =>
  String(s)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 190)

/**
 * Soro stores our post_id in an integer column, exactly as WordPress would, so
 * it has to be a number. Returning the slug made Soro's own insert fail after
 * the article had already published here.
 *
 * Ids are derived from the index in memory rather than from a counter blob:
 * a separate blob is not reliably readable again within the same invocation,
 * which handed the same id out more than once.
 */
async function readIndex() {
  const index = (await meta().get('index', { type: 'json' })) || []
  let max = index.reduce((m, x) => Math.max(m, Number(x.postId) || 0), 0)
  let changed = false
  for (const entry of index) {
    if (typeof entry.postId !== 'number') {
      entry.postId = ++max
      changed = true
    }
  }
  if (changed) await meta().setJSON('index', index)
  return index
}

const nextIdFor = (index) =>
  index.reduce((m, x) => Math.max(m, Number(x.postId) || 0), 0) + 1

export default async (req) => {
  const url = new URL(req.url)
  const path = url.pathname

  // IndexNow ownership file, served at the site root as <key>.txt.
  const keyFile = /^\/([a-f0-9]{32})\.txt$/.exec(path)
  if (keyFile) {
    const stored = await meta().get('indexnow-key')
    if (stored === keyFile[1]) {
      return new Response(stored, { headers: { 'content-type': 'text/plain; charset=utf-8' } })
    }
  }

  // Anything else that reached the catch-all simply does not exist. Serve the
  // site's own 404 page rather than a bare message.
  if (!path.startsWith('/wp-json/soro/v1/')) {
    let body = '<!doctype html><title>404</title><h1>Lehte ei leitud</h1>'
    for (const base of [process.cwd(), '/var/task']) {
      try {
        body = readFileSync(join(base, 'public', '404.html'), 'utf8')
        break
      } catch {
        /* try the next one */
      }
    }
    return new Response(body, {
      status: 404,
      headers: { 'content-type': 'text/html; charset=utf-8' },
    })
  }

  if (!keyIsValid(req)) {
    return json({ code: 'rest_forbidden', message: 'Invalid API key.' }, 401)
  }

  if (path.endsWith('/verify')) {
    // Matches the version the real plugin reports, in case Soro checks it.
    return json({ success: true, site_name: 'Autod Ameerikast', site_url: SITE, version: '1.5.0' })
  }

  if (path.endsWith('/setup-indexnow')) {
    const key = randomBytes(16).toString('hex')
    await meta().set('indexnow-key', key)
    return json({
      success: true,
      key,
      key_location: `${SITE}/${key}.txt`,
      host: new URL(SITE).host,
    })
  }

  if (path.endsWith('/indexnow-status')) {
    const key = await meta().get('indexnow-key')
    if (!key) return json({ success: true, configured: false })
    return json({
      success: true,
      configured: true,
      key,
      key_location: `${SITE}/${key}.txt`,
      host: new URL(SITE).host,
    })
  }

  if (!path.endsWith('/publish')) return json({ message: 'Not found' }, 404)
  if (req.method !== 'POST') return json({ message: 'Method not allowed' }, 405)

  let p = {}
  try {
    const ct = req.headers.get('content-type') || ''
    p = ct.includes('form')
      ? Object.fromEntries((await req.formData()).entries())
      : await req.json()
  } catch {
    return json({ success: false, error: 'Malformed body' }, 400)
  }

  if (!p.title || !p.content) {
    return json({ success: false, error: 'Title and content are required' }, 400)
  }

  const index = await readIndex()
  const urls = (slug) => ({
    post_url: `${SITE}/blogi/${slug}/`,
    edit_url: `${SITE}/blogi/${slug}/`,
  })

  // Soro retries. Never create the same article twice.
  if (p.soro_article_id) {
    const seen = index.find((x) => x.soroArticleId === String(p.soro_article_id))
    if (seen) {
      return json({ success: true, post_id: seen.postId, ...urls(seen.slug), duplicate: true })
    }
  }

  // Slug clash: keep it as a draft rather than publishing a second page that
  // competes with the first for the same query. Same call the plugin makes.
  const wanted = slugify(p.slug || p.title)
  const clash = index.some((x) => x.slug === wanted)
  const slug = clash ? `${wanted}-${Date.now().toString(36)}` : wanted
  const allowed = ['draft', 'publish', 'pending', 'private']
  let status = allowed.includes(p.status) ? p.status : 'draft'
  if (clash) status = 'draft'

  const now = new Date().toISOString()
  const postId = nextIdFor(index)
  const record = {
    postId,
    slug,
    title: String(p.title),
    contentHtml: String(p.content),
    excerpt: p.excerpt ? String(p.excerpt) : '',
    metaDescription: p.meta_description ? String(p.meta_description) : '',
    focusKeyword: p.focus_keyword ? String(p.focus_keyword) : '',
    category: p.category ? String(p.category) : '',
    featuredImageUrl: p.featured_image_url ? String(p.featured_image_url) : '',
    soroArticleId: p.soro_article_id ? String(p.soro_article_id) : '',
    status,
    publishedAt: now,
    updatedAt: now,
  }

  await posts().setJSON(slug, record)
  index.unshift({
    postId,
    slug,
    title: record.title,
    excerpt: record.excerpt || record.metaDescription,
    category: record.category,
    status,
    publishedAt: now,
    soroArticleId: record.soroArticleId,
  })
  await meta().setJSON('index', index)

  return json(
    {
      success: true,
      post_id: postId,
      ...urls(slug),
      featured_image_id: null,
      ...(clash ? { slug_conflict: true, saved_as_draft: true } : {}),
    },
    201,
  )
}
