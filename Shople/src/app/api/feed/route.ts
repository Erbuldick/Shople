import { NextRequest, NextResponse } from 'next/server'
import { fetchFeedPage, FEED_PAGE_SIZE } from '@/lib/api/videos'
import { publicError } from '@/lib/sanitize-error'

export const dynamic = 'force-dynamic'

/**
 * GET /api/feed?sort=recent&offset=20&limit=20
 * Подгрузка следующей страницы ленты.
 */
export async function GET(req: NextRequest) {
  const searchParams = req.nextUrl.searchParams

  const sortParam = searchParams.get('sort')
  const sort = sortParam === 'trending' ? 'trending' : 'recent'

  const rawOffset = Number(searchParams.get('offset') ?? '0')
  const rawLimit = Number(searchParams.get('limit') ?? String(FEED_PAGE_SIZE))

  if (!Number.isFinite(rawOffset) || rawOffset < 0) {
    return NextResponse.json({ error: publicError('bad_request') }, { status: 400 })
  }
  if (!Number.isFinite(rawLimit) || rawLimit < 1) {
    return NextResponse.json({ error: publicError('bad_request') }, { status: 400 })
  }

  try {
    const page = await fetchFeedPage({
      sort,
      offset: Math.floor(rawOffset),
      limit: Math.floor(rawLimit),
    })
    return NextResponse.json(page)
  } catch {
    return NextResponse.json({ error: publicError('internal') }, { status: 500 })
  }
}
