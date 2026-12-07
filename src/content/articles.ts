import type { CmsArticle } from '../services/contentful'

/**
 * Only clinically approved articles are shown, in every build. Held articles contain unreviewed
 * clinical claims and the live site currently runs as a preview build, so they stay hidden there too.
 */
export const isApproved = (a: CmsArticle) =>
  a.review.status === 'approved' && Boolean(a.author && a.review.reviewedBy && a.review.reviewedOn)

export const isListable = (a: CmsArticle) => isApproved(a)
