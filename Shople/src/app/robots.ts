import type { MetadataRoute } from 'next'
import { absoluteUrl } from '@/lib/site'

/**
 * robots.txt.
 *
 * Витрину индексируем, служебные разделы закрываем. Это просьба для робота,
 * а не граница безопасности: `/profile` и `/api` и так защищены auth и RLS.
 * Отдельные боты не перечисляем — мультиязычности и региональных версий нет.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/api/', '/creatorstudio/', '/profile/', '/_next/'],
      },
    ],
    sitemap: absoluteUrl('/sitemap.xml'),
    host: absoluteUrl('/'),
  }
}
