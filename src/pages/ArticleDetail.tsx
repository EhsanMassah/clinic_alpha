import React, { useMemo } from 'react'
import { useParams, Link } from 'react-router-dom'
import { absoluteUrl, usePageMetadata } from '../hooks/usePageMetadata'
import { useStructuredData } from '../hooks/useStructuredData'
import seo from '../config/seo.json'
import { useContentfulArticle } from '../hooks/useContentfulArticles'
import { isApproved } from '../content/articles'
import { IS_PREVIEW } from '../config/facts'
import ReportPanel from '../components/site/ReportPanel'

/** Held articles keep their URL (inbound links still work) but show a review notice and are noindexed. */
function HeldNotice() {
  return (
    <div className="container-site py-10 sm:py-14">
      <div className="max-w-2xl">
        <h1 className="font-display text-[2.15rem] leading-tight text-navy sm:text-[2.6rem]">This article is being reviewed</h1>
        <p className="mt-4 text-lg">
          We are checking it against current guidance. It will be back once a clinician has reviewed it.
        </p>
        <ul className="mt-6 space-y-2 text-lg">
          <li><Link to="/articles" className="text-link">Other articles</Link></li>
          <li><Link to="/menopause-assessment" className="text-link">Free menopause symptom report</Link></li>
          <li><Link to="/menopause-consultation" className="text-link">Private consultations and fees</Link></li>
        </ul>
      </div>
    </div>
  )
}

export default function ArticleDetail() {
  const { slug } = useParams()
  const { article, loading } = useContentfulArticle(slug)
  const approved = article ? isApproved(article) : false
  const visible = article && (approved || IS_PREVIEW)
  const paragraphs = (article?.body ?? '').split(/\n\s*\n/).filter((p) => p.trim())

  usePageMetadata({
    title: article && approved ? `${article.title} | Clinic Alpha` : 'Article | Clinic Alpha',
    description: approved ? article?.excerpt : 'This article is being reviewed.',
    path: slug ? `/articles/${slug}` : undefined,
    image: approved ? article?.image : undefined,
    type: 'article',
    noindex: !approved,
  })

  const json = useMemo(() => {
    if (!article || !approved) return null
    const url = absoluteUrl(`/articles/${article.slug}`)
    return JSON.stringify({
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'Article',
          headline: article.title,
          description: article.excerpt,
          ...(article.image ? { image: article.image } : {}),
          ...(article.publishDate ? { datePublished: article.publishDate } : {}),
          dateModified: article.review.reviewedOn,
          mainEntityOfPage: url,
          inLanguage: 'en-GB',
          author: { '@type': 'Person', name: article.author },
          publisher: { '@id': `${seo.siteUrl}/#organization` },
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: absoluteUrl('/') },
            { '@type': 'ListItem', position: 2, name: 'Articles', item: absoluteUrl('/articles') },
            { '@type': 'ListItem', position: 3, name: article.title, item: url },
          ],
        },
      ],
    })
  }, [article, approved])
  useStructuredData(json, 'ld-page')

  if (loading) return <div className="container-site py-14" role="status">Loading article…</div>
  if (!article) {
    return (
      <div className="container-site py-14">
        <h1 className="font-display text-3xl text-navy">Article not found</h1>
        <p className="mt-3 text-lg">Try the <Link to="/articles" className="text-link">articles list</Link>.</p>
      </div>
    )
  }
  if (!visible) return <HeldNotice />

  return (
    <div className="container-site py-10 sm:py-14">
      <article className="mx-auto max-w-[46rem]">
        {IS_PREVIEW && !approved && (
          <p className="preview-note">
            <strong>Preview only: held for clinical review.</strong> {article.review.note} Production shows a “being reviewed” page at this URL.
          </p>
        )}
        <p className="eyebrow"><Link to="/articles" className="hover:underline">Articles</Link></p>
        <h1 className="mt-2 font-display text-[2.15rem] leading-[1.12] text-navy sm:text-[2.6rem]">{article.title}</h1>
        {approved && (
          <p className="mt-4 text-base text-ink-muted">
            By {article.author} · Clinically reviewed by {article.review.reviewedBy} on {article.review.reviewedOn}
          </p>
        )}
        {article.excerpt && <p className="mt-5 text-xl leading-relaxed">{article.excerpt}</p>}
        <div className="prose-site mt-8">
          {paragraphs.map((p, i) => (
            <p key={i} className="whitespace-pre-line">{p.trim()}</p>
          ))}
        </div>
        {approved && article.review.references && article.review.references.length > 0 && (
          <section aria-labelledby="refs" className="mt-10 border-t border-line pt-6">
            <h2 id="refs" className="font-display text-xl text-navy">Sources</h2>
            <ul className="mt-3 list-disc space-y-1 pl-5">
              {article.review.references.map((r) => (
                <li key={r.url}><a className="text-link" href={r.url} rel="noopener noreferrer" target="_blank">{r.title}</a></li>
              ))}
            </ul>
          </section>
        )}
        <p className="mt-10 rounded-xl border border-line bg-white p-5 text-base">
          This article is general information, not personal medical advice.
        </p>
      </article>
      <div className="mt-12">
        <ReportPanel />
      </div>
      <p className="mt-8 text-center text-lg">
        Prefer to talk it through? <Link to="/menopause-consultation" className="text-link">See private consultations and fees</Link>
      </p>
    </div>
  )
}
