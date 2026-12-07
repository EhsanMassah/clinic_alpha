/**
 * Runs after `vite build`.
 *
 * The site is a client-rendered single-page app, so without this every URL would be served
 * the homepage's HTML (same title, description and canonical). This script writes a real
 * HTML file for each route into dist/ with its own head tags, structured data and a plain
 * HTML copy of the main content (replaced by React on load), then writes sitemap.xml.
 *
 * Articles come from Contentful when VITE_CONTENTFUL_* variables are set at build time,
 * otherwise from src/data/articles.ts. Articles published after a build are still reachable
 * (vercel.json falls back to the app shell) but only get static HTML on the next deploy.
 *
 * Site mode (scripts/site-mode.mjs):
 * - preview: every page noindex, robots.txt disallows everything, empty sitemap.
 * - production: public routes indexable; /book and held articles noindex and out of the
 *   sitemap. Structured data includes only verified facts. Then the release check runs over
 *   dist/ and fails the build on any blocker.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { transform } from 'esbuild'
import { loadEnv } from 'vite'
import { resolveSiteMode } from './site-mode.mjs'
import { isVerified, loadClinic } from './load-clinic.mjs'
import { runReleaseCheck } from './release-check.mjs'

const siteMode = resolveSiteMode()
const clinic = await loadClinic()

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const dist = resolve(root, 'dist')
const seo = JSON.parse(readFileSync(resolve(root, 'src/config/seo.json'), 'utf8'))
const template = readFileSync(resolve(dist, 'index.html'), 'utf8')

const escapeHtml = (value) =>
  String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const absolute = (pathOrUrl) =>
  /^https?:\/\//.test(pathOrUrl) ? pathOrUrl : `${seo.siteUrl}${pathOrUrl === '/' ? '/' : pathOrUrl.replace(/\/+$/, '')}`

const truncate = (text, max = 160) => {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim()
  return clean.length <= max ? clean : `${clean.slice(0, max - 1).replace(/\s+\S*$/, '')}…`
}

// ---------------------------------------------------------------- articles

async function loadLocalArticles() {
  const source = readFileSync(resolve(root, 'src/data/articles.ts'), 'utf8')
  const { code } = await transform(source, { loader: 'ts', format: 'esm' })
  const module = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`)
  return module.articles.map((a) => ({
    slug: a.slug,
    title: a.title,
    excerpt: a.excerpt,
    body: a.content,
    image: a.image,
    publishDate: a.publishDate,
    updated: a.review?.reviewedOn || a.publishDate,
    author: a.author,
    approved: a.review?.status === 'approved' && Boolean(a.author && a.review.reviewedBy && a.review.reviewedOn),
  }))
}

async function loadContentfulArticles(env) {
  const space = env.VITE_CONTENTFUL_SPACE_ID
  const token = env.VITE_CONTENTFUL_DELIVERY_TOKEN
  if (!space || !token) return null
  const environment = env.VITE_CONTENTFUL_ENVIRONMENT || 'master'
  const url = `https://cdn.contentful.com/spaces/${space}/environments/${environment}/entries?content_type=article&include=1&limit=1000`
  const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } })
  if (!response.ok) throw new Error(`Contentful responded ${response.status}`)
  const data = await response.json()
  const assets = new Map((data.includes?.Asset ?? []).map((asset) => [asset.sys.id, asset.fields?.file?.url]))
  return data.items
    .filter((item) => item.fields?.slug && item.fields?.title)
    .map((item) => {
      const assetId = (item.fields.coverImage ?? item.fields.heroImage)?.sys?.id
      const file = assetId ? assets.get(assetId) : undefined
      return {
        slug: item.fields.slug,
        title: item.fields.title,
        excerpt: item.fields.excerpt,
        body: item.fields.body,
        image: file ? `https:${file}` : undefined,
        publishDate: item.fields.publishDate,
        updated: item.sys?.updatedAt,
        author: item.fields.author,
        approved: item.fields.reviewStatus === 'approved' && Boolean(item.fields.author && item.fields.reviewedBy && item.fields.reviewedOn),
      }
    })
}

async function loadArticles() {
  const env = { ...loadEnv('production', root, 'VITE_'), ...process.env }
  try {
    const cms = await loadContentfulArticles(env)
    if (cms) {
      console.log(`[seo] ${cms.length} articles from Contentful`)
      return cms
    }
  } catch (error) {
    console.warn(`[seo] Contentful unavailable (${error.message}); using local articles`)
  }
  const local = await loadLocalArticles()
  console.log(`[seo] ${local.length} articles from src/data/articles.ts`)
  return local
}

// ---------------------------------------------------------------- html

function setTag(html, pattern, replacement) {
  if (!pattern.test(html)) throw new Error(`[seo] index.html is missing a tag matching ${pattern}`)
  return html.replace(pattern, replacement)
}

function renderPage({ path, title, description, image, type = 'website', jsonLd, content, noindex = false }) {
  const url = escapeHtml(absolute(path))
  const img = escapeHtml(absolute(image || seo.defaultImage))
  const t = escapeHtml(title)
  const d = escapeHtml(description)
  let html = template
  html = setTag(html, /<title>[\s\S]*?<\/title>/, `<title>${t}</title>`)
  html = setTag(html, /<meta\s+name="description"[\s\S]*?\/>/, `<meta name="description" content="${d}" />`)
  html = setTag(html, /<link\s+rel="canonical"[\s\S]*?\/>/, `<link rel="canonical" href="${url}" />`)
  const robots = siteMode !== 'production' ? 'noindex, nofollow' : noindex ? 'noindex, follow' : 'index, follow, max-image-preview:large'
  html = setTag(html, /<meta\s+name="robots"[\s\S]*?\/>/, `<meta name="robots" content="${robots}" />`)
  html = setTag(html, /<meta\s+property="og:title"[\s\S]*?\/>/, `<meta property="og:title" content="${t}" />`)
  html = setTag(html, /<meta\s+property="og:description"[\s\S]*?\/>/, `<meta property="og:description" content="${d}" />`)
  html = setTag(html, /<meta\s+property="og:type"[\s\S]*?\/>/, `<meta property="og:type" content="${type}" />`)
  html = setTag(html, /<meta\s+property="og:url"[\s\S]*?\/>/, `<meta property="og:url" content="${url}" />`)
  html = setTag(html, /<meta\s+property="og:image"[\s\S]*?\/>/, `<meta property="og:image" content="${img}" />`)
  html = setTag(html, /<meta\s+name="twitter:title"[\s\S]*?\/>/, `<meta name="twitter:title" content="${t}" />`)
  html = setTag(html, /<meta\s+name="twitter:description"[\s\S]*?\/>/, `<meta name="twitter:description" content="${d}" />`)
  html = setTag(html, /<meta\s+name="twitter:image"[\s\S]*?\/>/, `<meta name="twitter:image" content="${img}" />`)
  if (jsonLd) {
    const safe = JSON.stringify(jsonLd).replace(/</g, '\\u003c')
    html = html.replace('</head>', `  <script type="application/ld+json" id="ld-page">${safe}</script>\n  </head>`)
  }
  html = setTag(
    html,
    /<div id="root"><\/div>/,
    `<div id="root"><div style="max-width:720px;margin:0 auto;padding:56px 24px;font-family:system-ui,sans-serif;color:#192433;line-height:1.6">${content}</div></div>`
  )
  return html
}

function writeRoute(path, html) {
  const file = path === '/' ? resolve(dist, 'index.html') : resolve(dist, `.${path}`, 'index.html')
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, html)
}

const siteNav = `<nav aria-label="Site"><p>${[
  ['/', 'Home'],
  ['/menopause-consultation', 'Private consultations'],
  ['/fees', 'Fees'],
  ['/about', 'Meet your clinician'],
  ['/menopause-assessment', 'Free symptom report'],
  ['/how-it-works', 'How it works'],
  ['/articles', 'Articles'],
  ['/contact', 'Contact'],
  ['/privacy', 'Privacy'],
]
  .map(([href, label]) => `<a href="${href}">${label}</a>`)
  .join(' · ')}</p></nav>`

/** Organization, Person and Service data, from verified facts only. */
function verifiedEntities() {
  const c = clinic.clinician
  const graph = []
  if (isVerified(c.name) && isVerified(c.role)) {
    graph.push({
      '@type': 'Person',
      '@id': `${seo.siteUrl}/about#clinician`,
      name: c.name.value,
      jobTitle: c.role.value,
      url: absolute('/about'),
      worksFor: { '@id': `${seo.siteUrl}/#organization` },
      ...(isVerified(c.registration) ? { sameAs: [c.registration.value.url] } : {}),
    })
  }
  const i = clinic.appointments.initial
  if (isVerified(i.priceGbp) && isVerified(i.durationMinutes)) {
    graph.push({
      '@type': 'Service',
      '@id': `${seo.siteUrl}/menopause-consultation#service`,
      name: 'Private menopause consultation',
      serviceType: 'Menopause consultation',
      provider: { '@id': `${seo.siteUrl}/#organization` },
      url: absolute('/menopause-consultation'),
      offers: { '@type': 'Offer', price: String(i.priceGbp.value), priceCurrency: 'GBP' },
      ...(isVerified(clinic.provider.serviceArea) ? { areaServed: clinic.provider.serviceArea.value } : {}),
    })
  }
  return graph
}

const breadcrumb = (items) => ({
  '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, path], index) => ({
    '@type': 'ListItem',
    position: index + 1,
    name,
    item: absolute(path),
  })),
})

// ---------------------------------------------------------------- build

const articles = await loadArticles()
const sitemap = []

const indexable = siteMode === 'production'

for (const [path, meta] of Object.entries(seo.routes)) {
  let content = `<h1>${escapeHtml(meta.heading)}</h1><p>${escapeHtml(meta.description)}</p>`
  if (path === '/articles' || path === '/') {
    const approved = articles.filter((a) => a.approved)
    if (approved.length)
      content += `<h2>Articles</h2><ul>${approved
        .map((a) => `<li><a href="/articles/${encodeURIComponent(a.slug)}">${escapeHtml(a.title)}</a></li>`)
        .join('')}</ul>`
  }
  content += siteNav
  const entities = path === '/' || path === '/about' || path === '/menopause-consultation' ? verifiedEntities() : []
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebPage', '@id': absolute(path), url: absolute(path), name: meta.title, description: meta.description, inLanguage: 'en-GB', isPartOf: { '@id': `${seo.siteUrl}/#website` } },
      ...(path === '/' ? [] : [breadcrumb([['Home', '/'], [meta.heading, path]])]),
      ...entities,
    ],
  }
  writeRoute(path, renderPage({ path, title: meta.title, description: meta.description, jsonLd, content, noindex: Boolean(meta.noindex) }))
  if (!meta.noindex) sitemap.push({ loc: absolute(path), priority: path === '/' ? '1.0' : ['/menopause-consultation', '/menopause-assessment'].includes(path) ? '0.9' : '0.6' })
}

for (const article of articles) {
  const path = `/articles/${article.slug}`
  if (!article.approved) {
    // Keep the URL alive for inbound links, out of search, without the unreviewed text.
    const content = `<h1>This article is being reviewed</h1><p>It will be back once a clinician has reviewed it.</p>${siteNav}`
    writeRoute(path, renderPage({ path, title: 'Article being reviewed | Clinic Alpha', description: 'This article is being reviewed.', type: 'article', content, noindex: true }))
    continue
  }
  const description = truncate(article.excerpt || article.body)
  const paragraphs = String(article.body ?? '')
    .split(/\n\s*\n/)
    .filter((p) => p.trim())
    .map((p) => `<p>${escapeHtml(p.trim()).replace(/\n/g, '<br />')}</p>`)
    .join('')
  const content = `<article><h1>${escapeHtml(article.title)}</h1>${
    article.excerpt ? `<p><strong>${escapeHtml(article.excerpt)}</strong></p>` : ''
  }${paragraphs}</article>${siteNav}`
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Article',
        headline: article.title,
        description,
        ...(article.image ? { image: absolute(article.image) } : {}),
        ...(article.publishDate ? { datePublished: article.publishDate } : {}),
        ...(article.updated ? { dateModified: article.updated } : {}),
        mainEntityOfPage: absolute(path),
        inLanguage: 'en-GB',
        author: { '@type': 'Person', name: article.author },
        publisher: { '@id': `${seo.siteUrl}/#organization` },
      },
      breadcrumb([['Home', '/'], ['Articles', '/articles'], [article.title, path]]),
    ],
  }
  writeRoute(
    path,
    renderPage({ path, title: `${article.title} | ${seo.siteName}`, description, image: article.image, type: 'article', jsonLd, content })
  )
  sitemap.push({ loc: absolute(path), lastmod: (article.updated || article.publishDate || '').slice(0, 10), priority: '0.5' })
}

writeFileSync(
  resolve(dist, 'robots.txt'),
  indexable
    ? `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /book\nDisallow: /admin\n\nSitemap: ${seo.siteUrl}/sitemap.xml\n`
    : 'User-agent: *\nDisallow: /\n'
)
if (!indexable) sitemap.length = 0

writeFileSync(
  resolve(dist, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemap
    .map(
      (entry) =>
        `  <url><loc>${escapeHtml(entry.loc)}</loc>${entry.lastmod ? `<lastmod>${entry.lastmod}</lastmod>` : ''}<priority>${entry.priority}</priority></url>`
    )
    .join('\n')}\n</urlset>\n`
)

console.log(`[seo] ${siteMode} build: wrote pages, robots.txt and sitemap.xml (${sitemap.length} indexable URLs)`)

if (siteMode === 'production') {
  const { problems } = await runReleaseCheck({ scanDist: true })
  if (problems.length) {
    console.error(`\n[release-check] production build blocked: ${problems.length} item(s)`)
    for (const p of problems) console.error(`  ✗ ${p}`)
    console.error('\nSee docs/launch/OWNER_CHECKLIST.md')
    process.exit(1)
  }
  console.log('[release-check] passed')
}
