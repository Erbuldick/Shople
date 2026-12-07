import { describe, it, expect } from 'vitest'

/**
 * Ленты обязаны рендериться на запрос, а не на сборке.
 *
 * В `next build` эти страницы читают ленту из Supabase. Когда база ответила
 * `402` (проект заблокирован по квоте), сборка упала целиком:
 * «Error occurred prerendering page "/trending"» — задеплоить приложение было
 * нельзя, хотя ни строчки кода не менялось. Тест сторожит, чтобы
 * `force-dynamic` не потерялся при рефакторинге.
 */
describe('страницы лент рендерятся динамически', () => {
  it('/trending объявляет force-dynamic', async () => {
    const pageModule = await import('@/app/trending/page')

    expect(pageModule.dynamic).toBe('force-dynamic')
  })

  it('главная объявляет force-dynamic', async () => {
    const pageModule = await import('@/app/(feed)/page')

    expect(pageModule.dynamic).toBe('force-dynamic')
  })
})
