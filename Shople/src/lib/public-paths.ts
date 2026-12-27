/**
 * Какие пути доступны без авторизации.
 *
 * Вынесено из middleware в чистую функцию: список путей — источник реальных
 * багов (`/robots.txt` и `/sitemap.xml` уехали в редирект на `/login`,
 * и робот получал страницу входа вместо карты сайта), а саму функцию
 * проще проверить юнит-тестом, чем middleware.
 */

const PUBLIC_PAGES = new Set([
  '/',
  '/login',
  '/register',
  '/auth/forgot',
  '/auth/reset',
  '/trending',
  '/explore',
])

/**
 * Служебные файлы: сгенерированные Next metadata routes и статика.
 * Их читают роботы и мессенджеры — сессии у них нет.
 */
const PUBLIC_FILES = new Set([
  '/favicon.ico',
  '/icon.svg',
  '/og-default.png',
  '/robots.txt',
  '/sitemap.xml',
  '/manifest.webmanifest',
])

/** `/profile/<uuid>` — публичный профиль автора, но `/profile/videos` — кабинет. */
const PUBLIC_PROFILE = /^\/profile\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i

export function isPublicPath(pathname: string): boolean {
  if (PUBLIC_PAGES.has(pathname)) return true
  if (PUBLIC_FILES.has(pathname)) return true
  if (pathname.startsWith('/_next')) return true
  if (pathname.startsWith('/api')) return true
  // Публичная страница видео доступна всем
  if (pathname === '/video' || pathname.startsWith('/video/')) return true
  if (PUBLIC_PROFILE.test(pathname)) return true

  return false
}

export { PUBLIC_FILES, PUBLIC_PAGES, PUBLIC_PROFILE }
