import React, { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { routeMeta, usePageMetadata } from '../hooks/usePageMetadata'
import { useContentfulArticles } from '../hooks/useContentfulArticles'
import { isApproved, isListable } from '../content/articles'
import { IS_PREVIEW } from '../config/facts'
import { PageIntro } from '../components/site/Blocks'
import TagFilter from '../components/TagFilter'

export default function Articles() {
  usePageMetadata(routeMeta('/articles'))
  const { articles, loading } = useContentfulArticles()
  const [activeTag, setActiveTag] = useState<string | null>(null)
  const listable = useMemo(() => articles.filter(isListable), [articles])
  const tags = useMemo(() => Array.from(new Set(listable.flatMap((a) => a.tags ?? []))), [listable])
  const shown = activeTag ? listable.filter((a) => a.tags?.includes(activeTag)) : listable

  return (
    <div className="container-site py-10 sm:py-14">
      <PageIntro eyebrow="Articles" title="Menopause articles">
        <p>Plain-language guides, written and clinically reviewed, with sources.</p>
      </PageIntro>
      {IS_PREVIEW && listable.some((a) => !isApproved(a)) && (
        <p className="preview-note">
          <strong>Preview only.</strong> Articles marked “Held” are awaiting clinical review and are hidden in production.
        </p>
      )}
      {loading && <p className="mt-8" role="status">Loading articles…</p>}
      {!loading && !listable.length && (
        <div className="mt-10 glass-card p-6 text-[1.0625rem]">
          <p>New articles are being reviewed and will appear here soon.</p>
          <p className="mt-3">
            In the meantime, the <Link to="/menopause-assessment" className="text-link">free symptom report</Link> can help
            you prepare for a conversation with your GP or with us.
          </p>
        </div>
      )}
      {tags.length > 1 && (
        <div className="mt-8">
          <TagFilter tags={tags} active={activeTag} onSelect={setActiveTag} />
        </div>
      )}
      <ul className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {shown.map((a) => (
          <li key={a.slug} className="flex flex-col glass-card p-6">
            {!isApproved(a) && (
              <span className="mb-3 w-fit rounded-full bg-[#fde8e6] px-3 py-1 text-sm font-semibold text-[#8a1c12]">Held for review</span>
            )}
            <h2 className="font-display text-xl leading-snug text-navy">
              <Link to={`/articles/${a.slug}`} className="hover:underline">{a.title}</Link>
            </h2>
            {a.excerpt && <p className="mt-2 text-base text-ink-muted">{a.excerpt}</p>}
            {isApproved(a) && (
              <p className="mt-auto pt-4 text-sm text-ink-muted">
                {a.author} · Reviewed by {a.review.reviewedBy} on {a.review.reviewedOn}
              </p>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
