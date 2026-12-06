export type Trail = { href: string; label: string }
export type Faq = { q: string; a: string }

export type PageArgs = {
  path: string
  title: string
  description: string
  body: string
  trail?: Trail[]
  faq?: Faq[] | null
  ogImage?: string
  extraLd?: unknown[]
  noindex?: boolean
}

export function page(args: PageArgs): string
export function esc(s: unknown): string
export function btn(label: string, href: string, variant?: string, icon?: string, extra?: string): string
export function lnk(label: string, href: string): string
export function crumbs(trail: Trail[]): string
export function faqBlock(items: Faq[]): string
export const ico: Record<string, string>
