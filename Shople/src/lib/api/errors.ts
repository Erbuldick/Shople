/**
 * Ошибка загрузки данных с сервера.
 *
 * Раньше сбой базы выглядел как пустой список: `catch → return []`. Пользователь
 * видел «Пока здесь нет видео» вместо «не удалось загрузить». Теперь источник
 * данных бросает `DataLoadError`, ближайший `error.tsx` показывает состояние
 * ошибки с кнопкой «Повторить», а «пусто» означает именно пусто.
 */
export class DataLoadError extends Error {
  /** Источник данных — попадает в лог, помогает найти упавший запрос. */
  readonly source: string

  constructor(source: string, cause?: unknown) {
    super(`Не удалось загрузить данные: ${source}`, { cause })
    this.name = 'DataLoadError'
    this.source = source
  }
}

export function isDataLoadError(error: unknown): error is DataLoadError {
  return error instanceof DataLoadError
}

/**
 * Логирует причину и бросает `DataLoadError`.
 * `detail` — текст ошибки PostgREST или исключение; клиенту он не уходит.
 */
export function failLoading(source: string, detail: unknown): never {
  const message =
    detail instanceof Error
      ? detail.message
      : typeof detail === 'string'
        ? detail
        : JSON.stringify(detail)

  console.error(`[data:${source}]`, message)
  throw new DataLoadError(source, detail)
}
