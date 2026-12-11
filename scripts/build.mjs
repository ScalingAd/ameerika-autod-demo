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
  // The SOP wants roughly 200 characters: the first ~60 are what Google shows,
  // the rest is keyword coverage. The old guard capped titles at 62 and so
  // enforced the opposite of the playbook.
  if (d.title.length > 250) throw new Error(`Title too long (${d.title.length}): ${d.path}`);
  if (!d.noindex && d.title.length < 120)
    console.log(`  ! lühike pealkiri (${d.title.length}, siht ~200): ${d.path}`);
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

/* ---- netlify config (repo root, not the publish dir) ---- */
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://www.clarity.ms https://*.clarity.ms",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https:",
  "font-src 'self'",
  "connect-src 'self' https://*.clarity.ms",
  "frame-ancestors 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

await writeFile(
  join(root, "..", "netlify.toml"),
  `# Autod Ameerikast. Static pages are generated into public/ by scripts/build.mjs.
# Two functions handle everything that cannot be static: Soro's publishing
# endpoints and the blog they fill.
[build]
  publish = "public"
  command = "node scripts/build.mjs"
  functions = "netlify/functions"

[functions]
  node_bundler = "esbuild"
  included_files = ["netlify/blog-post.html", "netlify/blog-index.html", "netlify/pages.json", "public/404.html"]

[[headers]]
  for = "/img/*"
  [headers.values]
    Cache-Control = "public, max-age=31536000, immutable"

[[headers]]
  for = "/fonts/*"
  [headers.values]
    Cache-Control = "public, max-age=31536000, immutable"
    Access-Control-Allow-Origin = "*"

[[headers]]
  for = "/css/*"
  [headers.values]
    Cache-Control = "public, max-age=604800"

[[headers]]
  for = "/js/*"
  [headers.values]
    Cache-Control = "public, max-age=604800"

[[headers]]
  for = "/*"
  [headers.values]
    X-Content-Type-Options = "nosniff"
    Referrer-Policy = "strict-origin-when-cross-origin"
    X-Frame-Options = "SAMEORIGIN"
    Permissions-Policy = "camera=(), microphone=(), geolocation=(), interest-cohort=()"
    Strict-Transport-Security = "max-age=31536000; includeSubDomains"
    Content-Security-Policy = "${CSP}"
`,
  "utf8"
);

/* ---- redirects. First match wins, so the 404 catch-all stays last.
       None of these are forced, so a real file in public/ always wins:
       that is what keeps robots.txt and llms.txt static while an
       IndexNow <key>.txt falls through to the function. ---- */
await writeFile(
  join(root, "_redirects"),
  `# Soro publishing endpoints
/wp-json/soro/v1/*       /.netlify/functions/soro    200

# Blog, rendered from what Soro has published
/blogi                   /.netlify/functions/blog    200
/blogi/*                 /.netlify/functions/blog    200
/sitemap.xml             /.netlify/functions/blog    200

# Legacy URLs
/index.html              /                              301!
/telli-auto/             /telli-auto-ameerikast/        301
/telli-autod-ameerikast/ /telli-auto-ameerikast/        301
/autod-ameerikast/       /ameerika-autod/               301
/ameerika-auto/          /ameerika-autod/               301
/maasturid/              /ameerika-autod/maasturid/     301
/pikapid/                /ameerika-autod/pikapid/       301
/lihasautod/             /ameerika-autod/muskelautod/   301
/muskelautod/            /ameerika-autod/muskelautod/   301
/ameerika-autod/lihasautod/ /ameerika-autod/muskelautod/ 301
/elektriautod/           /ameerika-autod/elektriautod/  301
/hinnad/                 /hinnakiri/                    301
/faq/                    /kkk/                          301
/about/                  /meist/                        301
/contact/                /kontakt/                      301

# Last resort. Netlify has no redirect pattern that matches "<key>.txt" in a
# single segment, so anything still unmatched goes to the function: it serves
# the IndexNow key file, or the real 404 page for everything else. Unforced,
# so every file that exists in public/ is still served straight from the CDN.
/*                       /.netlify/functions/soro       200
`,
  "utf8"
);

/* ---- robots.txt ---- */
const AI_BOTS = [
  "GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-User",
  "anthropic-ai", "PerplexityBot", "Perplexity-User", "Google-Extended",
  "Applebot-Extended", "CCBot", "meta-externalagent",
];
await writeFile(
  join(root, "robots.txt"),
  site.staging
    ? `User-agent: *\nDisallow: /\n`
    : [
        ...["*", ...AI_BOTS].map(
          (ua) => `User-agent: ${ua}\nAllow: /\nDisallow: /aitah/\n`
        ),
        `Sitemap: ${site.origin}/sitemap.xml\n`,
      ].join("\n"),
  "utf8"
);

/* ---- page shells the blog function fills in, so the blog can never drift
       away from the rest of the site ---- */
await mkdir(join(root, "..", "netlify"), { recursive: true });
await writeFile(
  join(root, "..", "netlify", "blog-post.html"),
  page({
    path: "/blogi/@@SLUG@@/",
    title: "@@TITLE@@",
    description: "@@DESC@@",
    body: "@@BODY@@",
    trail: [
      { href: "/", label: "Avaleht" },
      { href: "/blogi/", label: "Blogi" },
      { href: "/blogi/@@SLUG@@/", label: "@@TITLE@@" },
    ],
  }),
  "utf8"
);
await writeFile(
  join(root, "..", "netlify", "blog-index.html"),
  page({
    path: "/blogi/",
    title: "Blogi · Ameerika autode toomine Eestisse",
    description:
      "Artiklid Ameerikast auto toomisest: kulud, tollimaks, oksjonid, mudelivalik ja tarneajad. Praktilised vastused enne USA-st auto tellimist.",
    body: "@@BODY@@",
    trail: [
      { href: "/", label: "Avaleht" },
      { href: "/blogi/", label: "Blogi" },
    ],
  }),
  "utf8"
);

/* ---- indexable page list ----
   sitemap.xml and robots.txt are served by the Next app (src/app/sitemap.ts,
   src/app/robots.ts) so blog posts can be included. This just records which
   generated pages belong in them. */
const indexable = written.filter((w) => !w.noindex);
await writeFile(
  join(root, "..", "netlify", "pages.json"),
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
