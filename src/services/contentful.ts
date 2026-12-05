import { createClient } from 'contentful'
import type { ArticleReview } from '../data/articles'

/**
 * Contentful "article" entries. Besides the fields in the README, the site reads optional
 * review fields: author (Short text), reviewStatus ('approved' | 'held'), reviewedBy (Short
 * text), reviewedOn (Date). Entries without reviewStatus 'approved', an author, a reviewer
 * and a review date are treated as held: not listed or indexed in production.
 */
export type CmsArticle = {
  id: string
  title: string
  slug: string
  excerpt?: string
  body?: string
  image?: string
  tags?: string[]
  featured?: boolean
  publishDate?: string
  author?: string
  review: ArticleReview
}

const space = import.meta.env.VITE_CONTENTFUL_SPACE_ID
const environment = import.meta.env.VITE_CONTENTFUL_ENVIRONMENT ?? 'master'
const token = import.meta.env.VITE_CONTENTFUL_DELIVERY_TOKEN
const previewToken = import.meta.env.VITE_CONTENTFUL_PREVIEW_TOKEN

export const hasContentfulConfig = Boolean(space && token)

function getClient(usePreview = false) {
  if (!hasContentfulConfig) throw new Error('Contentful credentials not configured')
  return createClient({
    space,
    environment,
    accessToken: usePreview && previewToken ? previewToken : token,
    host: usePreview && previewToken ? 'preview.contentful.com' : 'cdn.contentful.com',
  })
}

type AssetLike = { fields?: { file?: { url?: string } } }
type EntryLike = { sys?: { id?: string }; fields: Record<string, unknown> }

const str = (value: unknown) => (typeof value === 'string' && value.trim() ? value : undefined)

export function mapArticle(entry: EntryLike): CmsArticle {
  const f = entry.fields
  const asset = (f.coverImage ?? f.heroImage) as AssetLike | undefined
  const url = asset?.fields?.file?.url
  const reviewedBy = str(f.reviewedBy)
  const reviewedOn = str(f.reviewedOn)
  const author = str(f.author)
  const approved = f.reviewStatus === 'approved' && Boolean(reviewedBy && reviewedOn && author)
  return {
    id: entry.sys?.id ?? String(f.slug ?? ''),
    title: String(f.title ?? ''),
    slug: String(f.slug ?? ''),
    excerpt: str(f.excerpt),
    body: str(f.body),
    image: url ? `https:${url}` : undefined,
    tags: Array.isArray(f.tags) ? (f.tags as string[]) : [],
    featured: Boolean(f.featured),
    publishDate: str(f.publishDate),
    author,
    review: approved
      ? { status: 'approved', reviewedBy, reviewedOn }
      : { status: 'held', note: 'Missing approved review fields in Contentful (reviewStatus, author, reviewedBy, reviewedOn).' },
  }
}

export async function fetchArticlesFromContentful(options: { preview?: boolean } = {}) {
  if (!hasContentfulConfig) return []
  const response = await getClient(options.preview).getEntries({
    content_type: 'article',
    order: ['-fields.publishDate', '-sys.createdAt'],
  } as Parameters<ReturnType<typeof getClient>['getEntries']>[0])
  return response.items.map((item) => mapArticle(item as unknown as EntryLike))
}

export async function fetchArticleBySlugFromContentful(slug: string, options: { preview?: boolean } = {}) {
  if (!hasContentfulConfig) return undefined
  const response = await getClient(options.preview).getEntries({
    content_type: 'article',
    limit: 1,
    'fields.slug': slug,
  } as Parameters<ReturnType<typeof getClient>['getEntries']>[0])
  const [entry] = response.items
  return entry ? mapArticle(entry as unknown as EntryLike) : undefined
}
