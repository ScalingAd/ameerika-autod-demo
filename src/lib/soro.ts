import { timingSafeEqual } from 'crypto'

/**
 * Soro sends its key as X-Soro-Key, falling back to Authorization: Bearer.
 * Compared in constant time, exactly as the official WordPress plugin does.
 */
export function soroKeyIsValid(req: Request): boolean {
  const expected = process.env.SORO_API_KEY
  if (!expected) return false

  let presented = req.headers.get('x-soro-key')
  if (!presented) {
    const auth = req.headers.get('authorization')
    if (auth?.startsWith('Bearer ')) presented = auth.slice(7)
  }
  if (!presented) return false

  const a = Buffer.from(presented)
  const b = Buffer.from(expected)
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

export function unauthorized() {
  return Response.json(
    { code: 'rest_forbidden', message: 'Invalid API key.' },
    { status: 401 },
  )
}

export function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || 'https://ameerikaautod.ee').replace(/\/$/, '')
}

/** Soro may send JSON or form-encoded; the plugin merges both. */
export async function readParams(req: Request): Promise<Record<string, string>> {
  const type = req.headers.get('content-type') || ''
  try {
    if (type.includes('application/json')) return await req.json()
    if (type.includes('form')) {
      return Object.fromEntries((await req.formData()).entries()) as Record<string, string>
    }
    const text = await req.text()
    return text ? JSON.parse(text) : {}
  } catch {
    return {}
  }
}

/** WordPress sanitize_title(): lowercase, strip accents, non-word to dashes. */
export function slugify(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 190)
}
