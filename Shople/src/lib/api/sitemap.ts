import { createAnonClient } from '@/lib/supabase/anon'
import { absoluteUrl, resolveSiteUrl } from '@/lib/site'

/**
 * Данные для `sitemap.xml`: статические разделы + опубликованные видео.
 *
 * Ошибка БД не должна ронять карту сайта: базовые разделы отдаём всегда,
 * иначе поисковик за кеширует 500 и потеряет сайт целиком.
 */

export interface SitemapEntry {
  url: string
  lastModified?: Date
  changeFrequency?: 'always' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'never'
  priority?: number
}

/** Меняются при каждой публикации — их индексируют чаще всего. */
const STATIC_PATHS: Array<Pick<SitemapEntry, 'changeFrequency' | 'priority'> & { path: string }> = [
  { path: '/', changeFrequency: 'hourly', priority: 1 },
  { path: '/trending', changeFrequency: 'hourly', priority: 0.8 },
  { path: '/explore', changeFrequency: 'daily', priority: 0.6 },
]

export interface PublishedVideoIndexRow {
  id: string
  updated_at?: string | null
  created_at?: string | null
}

/** Чистый билдер: без сети и БД, поэтому проверяется юнит-тестом. */
export function buildSitemap(
  videos: PublishedVideoIndexRow[],
  siteUrl: string = resolveSiteUrl()
): SitemapEntry[] {
  const staticEntries: SitemapEntry[] = STATIC_PATHS.map((item) => ({
    url: absoluteUrl(item.path, siteUrl),
    changeFrequency: item.changeFrequency,
    priority: item.priority,
  }))

  const seen = new Set<string>()
  const videoEntries: SitemapEntry[] = []

  for (const video of videos) {
    if (!video?.id || seen.has(video.id)) continue
    seen.add(video.id)

    const stamp = video.updated_at || video.created_at
    const lastModified = stamp ? new Date(stamp) : undefined

    videoEntries.push({
      url: absoluteUrl(`/video/${video.id}`, siteUrl),
      lastModified: lastModified && !Number.isNaN(lastModified.getTime()) ? lastModified : undefined,
      changeFrequency: 'weekly',
      priority: 0.7,
    })
  }

  return [...staticEntries, ...videoEntries]
}

/** Опубликованные видео. При сбое — только статические разделы. */
export async function fetchSitemapVideos(): Promise<PublishedVideoIndexRow[]> {
  const supabase = createAnonClient()
  if (!supabase) return []

  const { data, error } = await supabase
    .from('videos')
    .select('id, updated_at, created_at')
    .eq('status', 'published')
    .order('created_at', { ascending: false })
    .limit(5000)

  if (error) {
    console.error('[sitemap] videos query error:', error.message)
    return []
  }

  return (data as PublishedVideoIndexRow[]) ?? []
}
