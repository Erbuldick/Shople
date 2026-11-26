import { describe, it, expect, beforeEach } from 'vitest'
import { rateLimit, resetRateLimits } from './rate-limit'

describe('rateLimit', () => {
  beforeEach(() => {
    resetRateLimits()
  })

  it('пропускает запросы в пределах лимита', () => {
    for (let i = 0; i < 3; i++) {
      expect(rateLimit('user-1', 3, 60_000).allowed).toBe(true)
    }
  })

  it('блокирует после исчерпания лимита', () => {
    for (let i = 0; i < 3; i++) rateLimit('user-1', 3, 60_000)

    const result = rateLimit('user-1', 3, 60_000)
    expect(result.allowed).toBe(false)
    expect(result.remaining).toBe(0)
    expect(result.retryAfterSec).toBeGreaterThan(0)
  })

  it('считает лимиты независимо по ключам', () => {
    for (let i = 0; i < 3; i++) rateLimit('user-1', 3, 60_000)

    expect(rateLimit('user-1', 3, 60_000).allowed).toBe(false)
    expect(rateLimit('user-2', 3, 60_000).allowed).toBe(true)
  })

  it('возвращает remaining', () => {
    const first = rateLimit('k', 5, 60_000)
    expect(first.remaining).toBe(4)
  })
})
