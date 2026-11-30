/**
 * Куда безопасно вернуть пользователя после входа.
 *
 * `?redirect=` приходит из URL, то есть от кого угодно. Next-роутер считает
 * `https://evil.com` внешним и делает полноценный переход — форма входа
 * превращалась в открытый редирект. Разрешаем только свои пути.
 */
export function safeRedirectPath(raw: string | null | undefined, fallback = '/'): string {
  if (!raw) return fallback

  const value = raw.trim()
  if (!value) return fallback

  // Только относительный путь от корня: /profile, /video/123?x=1
  if (!value.startsWith('/')) return fallback
  // `//evil.com` и `/\evil.com` браузер трактует как чужой хост
  if (value.startsWith('//') || value.startsWith('/\\')) return fallback
  if (value.includes('\\')) return fallback

  return value
}
