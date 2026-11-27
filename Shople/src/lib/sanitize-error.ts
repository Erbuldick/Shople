/**
 * Безопасные сообщения об ошибках для клиента.
 * Внутренние тексты PostgREST/Storage остаются только в серверном логе.
 */

export type ErrorKind = 'bad_request' | 'unauthorized' | 'forbidden' | 'not_found' | 'conflict' | 'internal'

const PUBLIC_MESSAGES: Record<ErrorKind, string> = {
  bad_request: 'Некорректный запрос',
  unauthorized: 'Требуется авторизация',
  forbidden: 'Недостаточно прав',
  not_found: 'Не найдено',
  conflict: 'Конфликт данных',
  internal: 'Внутренняя ошибка. Попробуйте позже',
}

/** Публичное сообщение по типу ошибки (без деталей БД). */
export function publicError(kind: ErrorKind): string {
  return PUBLIC_MESSAGES[kind]
}

/**
 * Логирует детали на сервере и возвращает безопасный текст.
 * Использование: `const message = logAndSanitize(error, 'internal')`
 */
export function logAndSanitize(error: unknown, kind: ErrorKind = 'internal', context?: string): string {
  const detail =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : JSON.stringify(error)

  console.error(`[api${context ? `:${context}` : ''}]`, detail)
  return publicError(kind)
}
