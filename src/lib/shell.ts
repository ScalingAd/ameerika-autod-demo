// The static generator owns the page shell (header, footer, canonical, OG,
// JSON-LD, Clarity, asset hashes). The blog renders through the same function
// so it cannot drift from the rest of the site. Types live in scripts/*.d.mts.
export { btn, crumbs, esc, ico, page } from '../../scripts/layout.mjs'
export { ctaBand } from '../../scripts/blocks.mjs'
export type { PageArgs, Trail } from '../../scripts/layout.mjs'
