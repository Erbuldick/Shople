import { describe, it, expect } from 'vitest'
import { absoluteUrl, resolveSiteUrl } from './site'

describe('resolveSiteUrl', () => {
  it('явный адрес важнее всего и без слэша на конце', () => {
    expect(
      resolveSiteUrl({
        NEXT_PUBLIC_SITE_URL: 'https://shople.ru/',
        VERCEL_URL: 'shople-abc.vercel.app',
        NODE_ENV: 'production',
      })
    ).toBe('https://shople.ru')
  })

  it('домен деплоя на Vercel', () => {
    expect(resolveSiteUrl({ VERCEL_URL: 'shople-abc.vercel.app', NODE_ENV: 'production' })).toBe(
      'https://shople-abc.vercel.app'
    )
  })

  it('Vercel-домен со схемой не удваивает протокол', () => {
    expect(resolveSiteUrl({ VERCEL_URL: 'https://shople-abc.vercel.app' })).toBe(
      'https://shople-abc.vercel.app'
    )
  })

  it('прод без env — прод-фолбэк', () => {
    expect(resolveSiteUrl({ NODE_ENV: 'production' })).toBe('https://shople.onrender.com')
  })

  it('локальная разработка — localhost', () => {
    expect(resolveSiteUrl({ NODE_ENV: 'development' })).toBe('http://localhost:3000')
  })

  it('пустая строка в env не считается адресом', () => {
    expect(resolveSiteUrl({ NEXT_PUBLIC_SITE_URL: '   ', NODE_ENV: 'development' })).toBe(
      'http://localhost:3000'
    )
  })
})

describe('absoluteUrl', () => {
  it('добавляет базовый адрес к пути', () => {
    expect(absoluteUrl('/video/1', 'https://shople.ru')).toBe('https://shople.ru/video/1')
    expect(absoluteUrl('video/1', 'https://shople.ru')).toBe('https://shople.ru/video/1')
  })

  it('внешние ссылки не переписывает', () => {
    expect(absoluteUrl('https://www.ozon.ru/product/1/', 'https://shople.ru')).toBe(
      'https://www.ozon.ru/product/1/'
    )
  })

  it('базовый адрес со слэшем не даёт двойного слэша', () => {
    expect(absoluteUrl('/trending', 'https://shople.ru/')).toBe('https://shople.ru/trending')
  })
})
