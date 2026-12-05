import React from 'react'
import { Link } from 'react-router-dom'
import { useContentfulArticles } from '../../hooks/useContentfulArticles'
import { isApproved, isListable } from '../../content/articles'
import { IS_PREVIEW } from '../../config/facts'
import { SectionHeading } from './Blocks'

/** Two or three reviewed articles. The whole block is omitted when none are approved. */
export default function ReviewedArticles() {
  const { articles } = useContentfulArticles()
  const list = articles.filter(isListable).slice(0, 3)
  if (!list.length) return null
  const anyHeld = list.some((a) => !isApproved(a))
  return (
    <section aria-labelledby="reading-title" className="container-site py-10 lg:py-14">
      <SectionHeading id="reading-title" title="Reading from the clinic" />
      {IS_PREVIEW && anyHeld && (
        <p className="preview-note">
          <strong>Preview only.</strong> These articles are held for clinical review and will not appear in production until approved.
        </p>
      )}
      <ul className="mt-8 grid gap-5 md:grid-cols-3">
        {list.map((a) => (
          <li key={a.slug} className="glass-card p-6">
            <h3 className="font-display text-xl leading-snug text-navy">
              <Link to={`/articles/${a.slug}`} className="hover:underline">
                {a.title}
              </Link>
            </h3>
            {a.excerpt && <p className="mt-2 line-clamp-3 text-base text-ink-muted">{a.excerpt}</p>}
          </li>
        ))}
      </ul>
    </section>
  )
}
