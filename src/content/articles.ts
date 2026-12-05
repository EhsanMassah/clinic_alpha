import { IS_PREVIEW } from '../config/facts'
import type { CmsArticle } from '../services/contentful'

/** Approved articles are public. Held articles are visible only in preview builds, marked. */
export const isApproved = (a: CmsArticle) =>
  a.review.status === 'approved' && Boolean(a.author && a.review.reviewedBy && a.review.reviewedOn)

export const isListable = (a: CmsArticle) => isApproved(a) || IS_PREVIEW
