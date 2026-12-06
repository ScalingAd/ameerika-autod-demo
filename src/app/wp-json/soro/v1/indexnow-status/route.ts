import config from '@payload-config'
import { getPayload } from 'payload'

import { siteUrl, soroKeyIsValid, unauthorized } from '@/lib/soro'

export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  if (!soroKeyIsValid(req)) return unauthorized()

  const payload = await getPayload({ config })
  const settings = await payload.findGlobal({ slug: 'settings', overrideAccess: true })
  const key = (settings as { indexNowKey?: string })?.indexNowKey
  const base = siteUrl()

  if (!key) return Response.json({ success: true, configured: false }, { status: 200 })

  return Response.json(
    { success: true, configured: true, key, key_location: `${base}/${key}.txt`, host: new URL(base).host },
    { status: 200 },
  )
}
