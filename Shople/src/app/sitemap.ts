import type { MetadataRoute } from 'next'
import { buildSitemap, fetchSitemapVideos } from '@/lib/api/sitemap'

/**
 * sitemap.xml: статические разделы + опубликованные видео.
 *
 * Кеш на час: новое видео появляется в карте в пределах часа, зато робот
 * не дергает базу на каждый заход. Отдельный sitemap-индекс не нужен —
 * опубликованных видео меньше лимита в 50 000 записей.
 */
export const revalidate = 3600

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const videos = await fetchSitemapVideos()
  return buildSitemap(videos)
}
