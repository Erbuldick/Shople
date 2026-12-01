/**
 * История входов: чистые типы и форматтеры.
 *
 * Модуль **не** импортирует серверные зависимости (`next/headers`, Supabase):
 * его можно использовать и в клиентском компоненте истории, и в серверном
 * маршруте. Запрос к БД — в `auth-events-data.ts`.
 */
export interface AuthEvent {
  id: string
  eventType: 'login' | 'register' | 'reset' | 'logout'
  success: boolean
  reason: string | null
  /** Человеческое устройство: «Chrome · Windows». */
  device: string
  ip: string | null
  createdAt: string
}

/** Разбирает User-Agent в короткую подпись — без внешних библиотек. */
export function describeDevice(userAgent: string | null | undefined): string {
  if (!userAgent) return 'Неизвестное устройство'

  const ua = userAgent.toLowerCase()

  const browser = ua.includes('edg/')
    ? 'Edge'
    : ua.includes('opr/') || ua.includes('opera')
      ? 'Opera'
      : ua.includes('firefox')
        ? 'Firefox'
        : ua.includes('chrome') && !ua.includes('chromium')
          ? 'Chrome'
          : ua.includes('safari')
            ? 'Safari'
            : ua.includes('curl')
              ? 'curl'
              : ua.includes('bot')
                ? 'Бот'
                : 'Браузер'

  const os = ua.includes('windows')
    ? 'Windows'
    : ua.includes('android')
      ? 'Android'
      : ua.includes('iphone') || ua.includes('ipad') || ua.includes('ios')
        ? 'iOS'
        : // В UA современных macOS идёт «Macintosh», а не «Mac OS»
          ua.includes('mac os') || ua.includes('macintosh')
          ? 'macOS'
          : ua.includes('linux')
            ? 'Linux'
            : ''

  return os ? `${browser} · ${os}` : browser
}

/** Строка из БД → доменная модель; мусор отбрасывается. */
export function mapAuthEvents(rows: unknown): AuthEvent[] {
  if (!Array.isArray(rows)) return []

  const types = new Set(['login', 'register', 'reset', 'logout'])

  return rows
    .map((row) => {
      if (!row || typeof row !== 'object') return null
      const item = row as Record<string, unknown>

      const id = typeof item.id === 'string' ? item.id : ''
      const eventType = typeof item.event_type === 'string' ? item.event_type : ''
      const createdAt = typeof item.created_at === 'string' ? item.created_at : ''

      if (!id || !types.has(eventType) || !createdAt) return null

      return {
        id,
        eventType: eventType as AuthEvent['eventType'],
        success: item.success === true,
        reason: typeof item.reason === 'string' ? item.reason : null,
        device: describeDevice(typeof item.user_agent === 'string' ? item.user_agent : null),
        ip: typeof item.ip === 'string' ? item.ip : null,
        createdAt,
      }
    })
    .filter((event): event is AuthEvent => event !== null)
}

/** Подпись события для интерфейса. */
export function describeAuthEvent(event: AuthEvent): string {
  if (event.eventType === 'login') {
    if (event.success) return 'Вход выполнен'
    return event.reason === 'rate_limited'
      ? 'Вход заблокирован: слишком много попыток'
      : event.reason === 'captcha_failed'
        ? 'Вход отклонён: не пройдена проверка «я не робот»'
        : 'Неудачная попытка входа'
  }

  if (event.eventType === 'register') {
    return event.success ? 'Аккаунт создан' : 'Неудачная попытка регистрации'
  }

  if (event.eventType === 'reset') {
    return event.success ? 'Запрошен сброс пароля' : 'Неудачный запрос сброса пароля'
  }

  return 'Выход из аккаунта'
}
