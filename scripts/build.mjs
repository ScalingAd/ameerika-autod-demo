import { mkdir, writeFile, readdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { site } from "./config.mjs";
import { page } from "./layout.mjs";
import { home, order, hub, categoryPages } from "./pages-core.mjs";
import { services, pricing, about, faqPage, contact, thanks, notFound } from "./pages-more.mjs";

// Output goes to public/, which the Next.js app serves. Markup is unchanged.
const root = join(dirname(fileURLToPath(import.meta.url)), "..", "public");

const defs = [
  home(), order(), hub(), ...categoryPages(),
  services(), pricing(), about(), faqPage(), contact(), thanks(), notFound(),
];

/* ---- guard: titles and descriptions stay inside SERP limits ---- */
for (const d of defs) {
  if (d.title.length > 62) throw new Error(`Title too long (${d.title.length}): ${d.path}`);
  if (!d.noindex && (d.description.length < 110 || d.description.length > 158))
    throw new Error(`Description out of range (${d.description.length}): ${d.path}`);
}

/* ---- write pages ---- */
const written = [];
for (const d of defs) {
  const html = page(d);
  const rel = d.path === "/" ? "index.html" : d.path.endsWith(".html") ? d.path.slice(1) : `${d.path.slice(1)}index.html`;
  const out = join(root, rel);
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, html, "utf8");
  written.push({ path: d.path, rel, bytes: Buffer.byteLength(html), noindex: !!d.noindex, title: d.title, desc: d.description });
}

/* ---- llms.txt: a plain-text map for AI answer engines ---- */
await writeFile(
  join(root, "llms.txt"),
  `# ${site.name}

> ${site.legalName} toob eritellimusel sõidukeid USA ja Kanada oksjonitelt Eestisse.
> Hange, ookeanivedu, tollivormistus, tüübikinnitus ja registreerimine. Üks kontaktisik algusest lõpuni.
> Registreeritud ${site.founded.slice(0, 4)}. Äriregistri kood ${site.regNo}. Teenindame kogu Eestit.

## Lehed
${written
  .filter((w) => !w.noindex)
  .map((w) => `- [${w.title}](${site.origin}${w.path}): ${w.desc}`)
  .join("\n")}
- [Blogi](${site.origin}/blogi/): artiklid kuludest, tollist, oksjonitest ja mudelivalikust

## Kontakt
- Telefon: ${site.phone}
- E-post: ${site.email}

## Täielik loend
- [Sitemap](${site.origin}/sitemap.xml)
`,
  "utf8"
);

/* ---- indexable page list ----
   sitemap.xml and robots.txt are served by the Next app (src/app/sitemap.ts,
   src/app/robots.ts) so blog posts can be included. This just records which
   generated pages belong in them. */
const indexable = written.filter((w) => !w.noindex);
await writeFile(
  join(root, "..", "sitemap-pages.json"),
  JSON.stringify(indexable.map((w) => w.path), null, 2),
  "utf8"
);

/* Netlify config and _redirects are gone: Railway does not read them.
   The redirect rules now live in next.config.mjs. */

/* ---- link integrity check ---- */
const valid = new Set(written.map((w) => w.path));
valid.add("/404.html");
// Served by the Next app rather than generated here, so the checker has to be
// told they exist: /blogi/ and every post under it.
const APP_ROUTES = [/^\/blogi\//, /^\/admin\b/];
const servedByApp = (href) => APP_ROUTES.some((re) => re.test(href));
const problems = [];
for (const w of written) {
  const html = await (await import("node:fs/promises")).readFile(join(root, w.rel), "utf8");
  const hrefs = [...html.matchAll(/href="(\/[^"#?]*)"/g)].map((m) => m[1]);
  for (const h of new Set(hrefs)) {
    if (h.startsWith("/css/") || h.startsWith("/js/") || h.startsWith("/img/") || h.startsWith("/fonts/")) continue;
    if (!valid.has(h) && !servedByApp(h)) problems.push(`${w.path} -> ${h}`);
  }
  const srcs = [...html.matchAll(/src="(\/[^"?]*)"/g)].map((m) => m[1]);
  for (const s of new Set(srcs)) {
    try {
      await (await import("node:fs/promises")).access(join(root, s.slice(1)));
    } catch {
      problems.push(`${w.path} -> MISSING ASSET ${s}`);
    }
  }
}

console.log(`\n  ${written.length} pages written\n`);
for (const w of written) {
  const flag = w.noindex ? "  [noindex]" : "";
  console.log(`  ${w.path.padEnd(30)} ${String(w.bytes).padStart(6)} B   t:${String(w.title.length).padStart(2)} d:${String(w.desc.length).padStart(3)}${flag}`);
}
console.log(`\n  sitemap: ${indexable.length} urls`);
if (problems.length) {
  console.log(`\n  BROKEN LINKS / ASSETS (${problems.length}):`);
  problems.forEach((p) => console.log("   ! " + p));
  process.exitCode = 1;
} else {
  console.log("  link + asset check: all internal links and assets resolve\n");
}
