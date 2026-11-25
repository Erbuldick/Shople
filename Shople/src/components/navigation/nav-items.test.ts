import { describe, it, expect } from 'vitest'
import {
  isActive,
  getActiveHref,
  getActiveItemsFor,
  isPublicProfilePath,
  PUBLIC_ITEMS,
  ACCOUNT_ITEMS,
  GUEST_ITEMS,
  UPLOAD_ITEM,
  FOLLOWING_ITEM,
  getVisibleItems,
  type NavItem,
} from './nav-items'

const ALL: NavItem[] = [...PUBLIC_ITEMS, UPLOAD_ITEM, ...ACCOUNT_ITEMS]

describe('isActive', () => {
  it('корень активен только на /', () => {
    expect(isActive('/', '/')).toBe(true)
    expect(isActive('/trending', '/')).toBe(false)
    expect(isActive('/profile', '/')).toBe(false)
  })

  it('точное совпадение активно', () => {
    expect(isActive('/trending', '/trending')).toBe(true)
  })

  it('вложенный путь активирует родителя', () => {
    expect(isActive('/profile/videos', '/profile')).toBe(true)
    expect(isActive('/profile/settings/security', '/profile/settings')).toBe(true)
  })

  it('не активирует по частичному совпадению слова', () => {
    // /profilex не должен активировать /profile
    expect(isActive('/profilex', '/profile')).toBe(false)
  })
})

describe('getActiveHref', () => {
  it('для /profile/videos выбирает самый длинный совпавший пункт', () => {
    expect(getActiveHref('/profile/videos', ALL)).toBe('/profile/videos')
  })

  it('для /profile выбирает «Кабинет», а не «Мои видео»', () => {
    expect(getActiveHref('/profile', ALL)).toBe('/profile')
  })

  it('для /profile/uploads выбирает «Загрузить»', () => {
    expect(getActiveHref('/profile/uploads', ALL)).toBe('/profile/uploads')
  })

  it('для главной выбирает «Лента»', () => {
    expect(getActiveHref('/', ALL)).toBe('/')
  })

  it('возвращает null, если ничего не совпало', () => {
    expect(getActiveHref('/unknown-page', ALL)).toBeNull()
  })

  it('публичный профиль автора не активирует кабинет', () => {
    // /profile/<uuid> — публичная страница, кабинетные пункты не подсвечиваются
    const publicProfile = '/profile/123e4567-e89b-12d3-a456-426614174000'
    const activeItems = getActiveItemsFor(publicProfile, ALL)
    expect(getActiveHref(publicProfile, activeItems)).toBeNull()
  })

  it('обычные страницы кабинета по-прежнему активны', () => {
    const activeItems = getActiveItemsFor('/profile/videos', ALL)
    expect(getActiveHref('/profile/videos', activeItems)).toBe('/profile/videos')
  })
})

describe('getVisibleItems', () => {
  it('гостю показывает публичные пункты и вход/регистрацию', () => {
    const items = getVisibleItems(false)
    const hrefs = items.map((i) => i.href)
    expect(hrefs).toContain('/')
    expect(hrefs).toContain('/login')
    expect(hrefs).toContain('/register')
    expect(hrefs).not.toContain('/profile')
  })

  it('авторизованному показывает публичные и кабинет', () => {
    const items = getVisibleItems(true)
    const hrefs = items.map((i) => i.href)
    expect(hrefs).toContain('/')
    expect(hrefs).toContain('/profile')
    expect(hrefs).toContain('/profile/settings')
    expect(hrefs).not.toContain('/login')
  })
})

describe('наборы пунктов', () => {
  it('нет дублирующихся href между публичными и кабинетными', () => {
    const hrefs = [...PUBLIC_ITEMS, ...ACCOUNT_ITEMS, UPLOAD_ITEM].map((i) => i.href)
    expect(new Set(hrefs).size).toBe(hrefs.length)
  })

  it('в гостевых пунктах нет кабинетных разделов', () => {
    const hrefs = GUEST_ITEMS.map((i) => i.href)
    expect(hrefs).toEqual(['/login', '/register'])
  })

  it('«Подписки» доступны только авторизованным', () => {
    expect(FOLLOWING_ITEM.authOnly).toBe(true)
    expect(FOLLOWING_ITEM.href).toBe('/following')

    const guestHrefs = getVisibleItems(false).map((i) => i.href)
    expect(guestHrefs).not.toContain('/following')

    const authHrefs = getVisibleItems(true).map((i) => i.href)
    expect(authHrefs).not.toContain('/following') // добавляется отдельным блоком в сайдбаре
  })

  it('isActive подсвечивает /following', () => {
    expect(isActive('/following', '/following')).toBe(true)
  })
})
