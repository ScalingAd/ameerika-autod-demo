import config from '@payload-config'
import { getPayload } from 'payload'

export const dynamic = 'force-dynamic'

/** Serves the IndexNow ownership file at /<key>.txt (rewritten in next.config). */
export async function GET(_req: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params
  const payload = await getPayload({ config })
  const settings = await payload.findGlobal({ slug: 'settings', overrideAccess: true })

  if ((settings as { indexNowKey?: string })?.indexNowKey !== key) {
    return new Response('Not found', { status: 404 })
  }
  return new Response(key, {
    status: 200,
    headers: { 'content-type': 'text/plain; charset=utf-8' },
  })
}
