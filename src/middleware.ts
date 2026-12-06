import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

/**
 * Next applies its own trailing-slash redirect before middleware runs, which
 * would answer Soro's POST to /wp-json/soro/v1/publish with a 308 — and whether
 * a POST body survives a redirect is up to the client. So that redirect is off
 * (skipTrailingSlashRedirect) and the normalisation happens here instead, where
 * the real path is still visible and the Soro routes can be exempted.
 */
export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl

  // IndexNow ownership file, served at the site root as <32-hex>.txt. Handled
  // here because a next.config rewrite with a literal .txt suffix never matched.
  // The target folder must not start with an underscore: Next treats _folder as
  // a private folder and excludes it from routing entirely.
  const indexNow = /^\/([a-f0-9]{32})\.txt$/.exec(pathname)
  if (indexNow) {
    const url = req.nextUrl.clone()
    url.pathname = `/indexnow/${indexNow[1]}/`
    return NextResponse.rewrite(url)
  }

  // Already canonical, or a real file (/css/site.css, /img/..., /abc123.txt).
  if (pathname.endsWith('/') || /\.[a-zA-Z0-9]+$/.test(pathname)) {
    return NextResponse.next()
  }

  // Built from req.url, not nextUrl: nextUrl re-normalises the path and strips
  // the slash straight back off, which loops.
  const dest = new URL(req.url)
  dest.pathname = `${pathname}/`

  // Soro and Payload's own REST API: rewrite internally, never redirect.
  // Both are called by machines that POST, PATCH and DELETE.
  if (pathname.startsWith('/wp-json/') || pathname.startsWith('/api/')) {
    const rewritten = req.nextUrl.clone()
    rewritten.pathname = `${pathname}/`
    return NextResponse.rewrite(rewritten)
  }

  // Everything else keeps the trailing-slash canonical the site has always used.
  return NextResponse.redirect(dest, 308)
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
}
