import { describe, it, expect } from 'vitest'
import { isPublicPath } from './public-paths'

describe('isPublicPath', () => {
  it('пропускает витрину', () => {
    for (const path of ['/', '/login', '/register', '/trending', '/explore']) {
      expect(isPublicPath(path)).toBe(true)
    }
  })

  it('пропускает страницу видео в любом виде', () => {
    expect(isPublicPath('/video/1ef5c6b7-ce38-485b-8010-5835cc529be5')).toBe(true)
    expect(isPublicPath('/video')).toBe(true)
  })

  it('пропускает служебные файлы для роботов и мессенджеров', () => {
    // Регрессия спеки 0023: эти пути уезжали в редирект на /login
    expect(isPublicPath('/robots.txt')).toBe(true)
    expect(isPublicPath('/sitemap.xml')).toBe(true)
    expect(isPublicPath('/favicon.ico')).toBe(true)
    expect(isPublicPath('/icon.svg')).toBe(true)
    expect(isPublicPath('/og-default.png')).toBe(true)
  })

  it('пропускает публичный профиль по uuid', () => {
    expect(isPublicPath('/profile/07e53af2-b97d-40f2-8d4a-c1f973372273')).toBe(true)
  })

  it('закрывает кабинет, даже если он начинается с /profile', () => {
    expect(isPublicPath('/profile/videos')).toBe(false)
    expect(isPublicPath('/profile/saved')).toBe(false)
    expect(isPublicPath('/profile/settings')).toBe(false)
    expect(isPublicPath('/profile/uploads')).toBe(false)
    expect(isPublicPath('/profile')).toBe(false)
  })

  it('закрывает дашборд, подписки и прочие приватные страницы', () => {
    expect(isPublicPath('/creatorstudio')).toBe(false)
    expect(isPublicPath('/following')).toBe(false)
    expect(isPublicPath('/profile/not-a-uuid')).toBe(false)
  })

  it('не считает prefix-совпадения публичными', () => {
    expect(isPublicPath('/profile-videos')).toBe(false)
    expect(isPublicPath('/explore/../profile')).toBe(false)
  })
})
