import config from '@payload-config'
import { randomUUID } from 'crypto'
import { getPayload } from 'payload'
import { Resend } from 'resend'

export const dynamic = 'force-dynamic'

const esc = (s: string) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Best-effort in-memory throttle. One instance, so this is a speed bump, not a wall. */
const hits = new Map<string, number[]>()
const LIMIT = 5
const WINDOW_MS = 10 * 60 * 1000

function rateLimited(ip: string): boolean {
  const now = Date.now()
  const recent = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS)
  recent.push(now)
  hits.set(ip, recent)
  if (hits.size > 5000) hits.clear()
  return recent.length > LIMIT
}

/**
 * 303 so the browser follows with GET and a refresh cannot resubmit. The
 * Location is relative on purpose: req.url is the internal origin behind
 * Railway's proxy, so an absolute URL built from it points at localhost.
 */
const thanks = () => new Response(null, { status: 303, headers: { Location: '/aitah/' } })

const FIELDS: [string, string][] = [
  ['nimi', 'Nimi'],
  ['telefon', 'Telefon'],
  ['email', 'E-post'],
  ['kategooria', 'Sõiduki tüüp'],
  ['eelarve', 'Eelarve'],
  ['soov', 'Soov'],
]

export async function POST(req: Request) {
  const ip =
    req.headers.get('x-forwarded-for')?.split(',')[0].trim() ||
    req.headers.get('x-real-ip') ||
    'unknown'

  const ct = req.headers.get('content-type') || ''
  let data: Record<string, string> = {}
  try {
    data = ct.includes('application/json')
      ? await req.json()
      : (Object.fromEntries((await req.formData()).entries()) as Record<string, string>)
  } catch {
    return Response.json({ ok: false, error: 'Vigane päring.' }, { status: 400 })
  }

  const wantsJson = ct.includes('application/json') || req.headers.get('accept')?.includes('json')
  const fail = (status: number, msg: string) =>
    wantsJson
      ? Response.json({ ok: false, error: msg }, { status })
      : new Response(msg, { status, headers: { 'content-type': 'text/plain; charset=utf-8' } })

  // Honeypot: a real person never fills this, bots fill everything.
  if (data.company) return wantsJson ? Response.json({ ok: true }) : thanks()

  if (rateLimited(ip)) return fail(429, 'Liiga palju päringuid. Proovi mõne minuti pärast uuesti.')

  const nimi = (data.nimi || '').trim()
  const telefon = (data.telefon || '').trim()
  if (!nimi || !telefon) return fail(400, 'Nimi ja telefon on kohustuslikud.')
  if (nimi.length > 200 || telefon.length > 60) return fail(400, 'Väli on liiga pikk.')

  const payload = await getPayload({ config })

  // Persist first. An email that fails must not take the lead with it.
  let leadId: string | number | null = null
  try {
    const lead = await payload.create({
      collection: 'leads',
      overrideAccess: true,
      data: {
        nimi,
        telefon,
        email: (data.email || '').trim() || undefined,
        soov: (data.soov || '').trim() || undefined,
        eelarve: (data.eelarve || '').trim() || undefined,
        kategooria: (data.kategooria || '').trim() || undefined,
        vorm: data['form-name'] || 'vorm',
        lehekulg: req.headers.get('referer') || undefined,
        emailStatus: 'pending',
      } as never,
    })
    leadId = lead.id
  } catch (err) {
    console.error('[vorm] could not store lead', err)
  }

  const key = process.env.RESEND_API_KEY
  // LEAD_TO_EMAIL takes a comma or semicolon separated list, so the client and
  // the agency both get the enquiry without anyone having to forward it on.
  const to = (process.env.LEAD_TO_EMAIL || '')
    .split(/[,;]/)
    .map((a) => a.trim())
    .filter(Boolean)
  const from = process.env.LEAD_FROM_EMAIL

  if (key && to.length && from) {
    const rows = FIELDS.filter(([k]) => (data[k] || '').trim())
      .map(([k, label]) => `${label}: ${String(data[k]).trim()}`)
      .join('\n')

    const html = `<div style="font-family:system-ui,sans-serif;font-size:15px;line-height:1.6">
<h2 style="margin:0 0 .6rem">Uus päring saidilt ameerikaautod.ee</h2>
<table cellpadding="6" style="border-collapse:collapse">
${FIELDS.filter(([k]) => (data[k] || '').trim())
  .map(
    ([k, label]) =>
      `<tr><td style="border-bottom:1px solid #eee"><b>${esc(label)}</b></td><td style="border-bottom:1px solid #eee">${esc(String(data[k]).trim())}</td></tr>`,
  )
  .join('')}
</table>
<p style="color:#666;font-size:13px;margin-top:1rem">Vorm: ${esc(data['form-name'] || 'vorm')}${leadId ? ` &middot; Lead #${leadId}` : ''}</p>
</div>`

    try {
      const resend = new Resend(key)
      const { error } = await resend.emails.send(
        {
          from,
          to,
          subject: `Uus päring: ${nimi}${data.soov ? ` — ${String(data.soov).slice(0, 60)}` : ''}`,
          text: `Uus päring saidilt ameerikaautod.ee\n\n${rows}\n`,
          html,
          ...(data.email?.trim() ? { replyTo: [String(data.email).trim()] } : {}),
        },
        // Unique per submission. A lead id alone collides across environments
        // that share one Resend account; the database is what stops duplicates.
        { idempotencyKey: randomUUID() },
      )
      if (leadId) {
        await payload.update({
          collection: 'leads',
          id: leadId,
          overrideAccess: true,
          data: error
            ? ({ emailStatus: 'failed', emailError: String(error.message).slice(0, 250) } as never)
            : ({ emailStatus: 'sent' } as never),
        })
      }
      if (error) console.error('[vorm] resend error', error)
    } catch (err) {
      console.error('[vorm] resend threw', err)
      if (leadId) {
        await payload.update({
          collection: 'leads',
          id: leadId,
          overrideAccess: true,
          data: { emailStatus: 'failed', emailError: String(err).slice(0, 250) } as never,
        })
      }
    }
  } else {
    console.warn('[vorm] RESEND_API_KEY / LEAD_TO_EMAIL / LEAD_FROM_EMAIL not set; lead stored only')
  }

  return wantsJson ? Response.json({ ok: true, id: leadId }) : thanks()
}
