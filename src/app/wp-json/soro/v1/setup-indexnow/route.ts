import config from '@payload-config'
import { randomBytes } from 'crypto'
import { getPayload } from 'payload'

import { siteUrl, soroKeyIsValid, unauthorized } from '@/lib/soro'

export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  if (!soroKeyIsValid(req)) return unauthorized()

  const key = randomBytes(16).toString('hex')
  const payload = await getPayload({ config })
  await payload.updateGlobal({ slug: 'settings', data: { indexNowKey: key }, overrideAccess: true })

  const base = siteUrl()
  return Response.json(
    { success: true, key, key_location: `${base}/${key}.txt`, host: new URL(base).host },
    { status: 200 },
  )
}
