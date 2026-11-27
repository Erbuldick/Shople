import { vi } from 'vitest'

export interface QueryError {
  message: string
  code?: string
}

export interface QueryResult {
  data?: unknown
  error?: QueryError | null
  count?: number | null
}

const QUERY_METHODS = [
  'select',
  'eq',
  'neq',
  'in',
  'is',
  'order',
  'limit',
  'range',
  'match',
  'filter',
  'insert',
  'update',
  'upsert',
  'delete',
  'maybeSingle',
  'single',
  'or',
  'not',
  'ilike',
  'gt',
  'gte',
  'lt',
  'lte',
] as const

/**
 * Заменяет цепочку PostgREST-билдера.
 *
 * Любой метод возвращает тот же объект, а сам объект «thenable»:
 * `await supabase.from('t').select().eq().limit()` (и любой другой финал)
 * разрешается в заданный `result`. Так один мок покрывает все формы цепочек.
 */
export function createQueryMock(
  result: QueryResult = { data: null, error: null }
): any {
  const builder: any = {}

  for (const method of QUERY_METHODS) {
    builder[method] = vi.fn(() => builder)
  }

  builder.then = (onFulfilled: any, onRejected?: any) =>
    Promise.resolve(result).then(onFulfilled, onRejected)
  builder.catch = (onRejected: any) => Promise.resolve(result).catch(onRejected)
  builder.finally = (onFinally: any) => Promise.resolve(result).finally(onFinally)

  // Удобно проверять в тестах, если нужно
  builder.__result = result

  return builder
}

/** Мок auth.getUser для клиентских и серверных модулей. */
export function createAuthMock(
  user: Record<string, unknown> | null,
  error: QueryError | null = null
) {
  return {
    getUser: vi.fn(async () => ({ data: { user }, error })),
  }
}
