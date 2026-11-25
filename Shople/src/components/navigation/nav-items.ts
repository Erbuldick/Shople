import type { ComponentType, SVGProps } from 'react'
import {
  HomeIcon,
  FlameIcon,
  SearchIcon,
  UploadIcon,
  DashboardIcon,
  FilmIcon,
  BookmarkIcon,
  SettingsIcon,
  LoginIcon,
  RegisterIcon,
  UsersIcon,
} from '@/components/navigation/icons'

export type NavIcon = ComponentType<SVGProps<SVGSVGElement>>

export interface NavItem {
  href: string
  label: string
  icon: NavIcon
  authOnly?: boolean
}

export interface NavGroup {
  id: string
  items: NavItem[]
}

/** Единый источник пунктов навигации для панели и мобильного бара. */
export const PUBLIC_ITEMS: NavItem[] = [
  { href: '/', label: 'Лента', icon: HomeIcon },
  { href: '/trending', label: 'Топ', icon: FlameIcon },
  { href: '/explore', label: 'Поиск', icon: SearchIcon },
]

export const ACCOUNT_ITEMS: NavItem[] = [
  { href: '/profile', label: 'Кабинет', icon: DashboardIcon, authOnly: true },
  { href: '/profile/videos', label: 'Мои видео', icon: FilmIcon, authOnly: true },
  { href: '/profile/saved', label: 'Сохранённые', icon: BookmarkIcon, authOnly: true },
  { href: '/profile/settings', label: 'Настройки', icon: SettingsIcon, authOnly: true },
]

export const UPLOAD_ITEM: NavItem = {
  href: '/profile/uploads',
  label: 'Загрузить',
  icon: UploadIcon,
  authOnly: true,
}

/** Лента подписок — только для авторизованных */
export const FOLLOWING_ITEM: NavItem = {
  href: '/following',
  label: 'Подписки',
  icon: UsersIcon,
  authOnly: true,
}

export const GUEST_ITEMS: NavItem[] = [
  { href: '/login', label: 'Войти', icon: LoginIcon },
  { href: '/register', label: 'Регистрация', icon: RegisterIcon },
]

/**
 * Активен ли пункт для текущего пути.
 * `/` активен только на корне, остальные — на своём пути и всех вложенных.
 */
export function isActive(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/'
  return pathname === href || pathname.startsWith(href + '/')
}

/**
 * Из совпавших пунктов выбираем самый длинный href,
 * чтобы `/profile/videos` подсвечивал «Мои видео», а не «Кабинет».
 */
export function getActiveHref(pathname: string, items: NavItem[]): string | null {
  const matched = items.filter((item) => isActive(pathname, item.href))
  if (matched.length === 0) return null
  return matched.sort((a, b) => b.href.length - a.href.length)[0].href
}

/**
 * `/profile/<uuid>` — публичная страница автора, а не раздел кабинета.
 * На ней кабинетные пункты не должны подсвечиваться.
 */
export function isPublicProfilePath(pathname: string): boolean {
  return /^\/profile\/[0-9a-fA-F-]{8,}$/.test(pathname)
}

/** Пункты, которые могут быть активны на текущем пути. */
export function getActiveItemsFor(pathname: string, items: NavItem[]): NavItem[] {
  if (isPublicProfilePath(pathname)) {
    return items.filter((item) => !item.authOnly)
  }
  return items
}

/** Пункты, доступные текущему пользователю. */
export function getVisibleItems(isLoggedIn: boolean): NavItem[] {
  if (!isLoggedIn) return [...PUBLIC_ITEMS, ...GUEST_ITEMS]
  return [...PUBLIC_ITEMS, ...ACCOUNT_ITEMS]
}
