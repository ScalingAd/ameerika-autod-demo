import { soroKeyIsValid, unauthorized, siteUrl } from '@/lib/soro'

export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  if (!soroKeyIsValid(req)) return unauthorized()
  return Response.json(
    { success: true, site_name: 'Autod Ameerikast', site_url: siteUrl(), version: '1.0.0' },
    { status: 200 },
  )
}
