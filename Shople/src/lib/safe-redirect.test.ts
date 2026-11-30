import { describe, it, expect } from 'vitest'
import { safeRedirectPath } from './safe-redirect'

describe('safeRedirectPath', () => {
  it('пропускает свои пути', () => {
    expect(safeRedirectPath('/profile')).toBe('/profile')
    expect(safeRedirectPath('/video/1?x=2')).toBe('/video/1?x=2')
    expect(safeRedirectPath('  /following  ')).toBe('/following')
  })

  it('отбрасывает абсолютные ссылки на чужие домены', () => {
    expect(safeRedirectPath('https://evil.com')).toBe('/')
    expect(safeRedirectPath('http://evil.com/login')).toBe('/')
    expect(safeRedirectPath('javascript:alert(1)')).toBe('/')
    expect(safeRedirectPath('data:text/html,1')).toBe('/')
  })

  it('отбрасывает протокол-относительные и backslash-обходы', () => {
    expect(safeRedirectPath('//evil.com')).toBe('/')
    expect(safeRedirectPath('/\\evil.com')).toBe('/')
    expect(safeRedirectPath('/foo\\bar')).toBe('/')
  })

  it('подставляет fallback для пустых значений', () => {
    expect(safeRedirectPath(null)).toBe('/')
    expect(safeRedirectPath(undefined)).toBe('/')
    expect(safeRedirectPath('')).toBe('/')
    expect(safeRedirectPath('   ')).toBe('/')
    expect(safeRedirectPath(null, '/feed')).toBe('/feed')
  })
})
