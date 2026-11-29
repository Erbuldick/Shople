'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import {
  PUBLIC_ITEMS,
  ACCOUNT_ITEMS,
  GUEST_ITEMS,
  UPLOAD_ITEM,
  FOLLOWING_ITEM,
  getActiveHref,
  getActiveItemsFor,
} from './nav-items'
import { ChevronLeftIcon, LogoutIcon, UploadIcon } from './icons'

interface AppSidebarProps {
  user?: { name: string; id: string; username?: string | null } | null
  onLogout?: () => void
}

const STORAGE_KEY = 'shople:sidebar:collapsed'

export default function AppSidebar({ user, onLogout }: AppSidebarProps) {
  const pathname = usePathname()
  const isLoggedIn = !!user

  const [collapsed, setCollapsed] = useState(false)
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
    try {
      if (localStorage.getItem(STORAGE_KEY) === '1') setCollapsed(true)
    } catch {
      // localStorage недоступен — остаёмся в развёрнутом виде
    }
  }, [])

  const toggle = () => {
    setCollapsed((prev) => {
      const next = !prev
      try {
        localStorage.setItem(STORAGE_KEY, next ? '1' : '0')
      } catch {
        // игнорируем
      }
      return next
    })
  }

  const isCollapsed = mounted && collapsed

  const allItems = isLoggedIn
    ? [...PUBLIC_ITEMS, FOLLOWING_ITEM, ...ACCOUNT_ITEMS]
    : [...PUBLIC_ITEMS, ...GUEST_ITEMS]
  // На публичном профиле автора (/profile/<uuid>) кабинет не подсвечиваем
  const activeHref = getActiveHref(pathname, getActiveItemsFor(pathname, allItems))

  const displayName = user?.name || 'Гость'
  const handle = user?.username || displayName.toLowerCase().replace(/\s+/g, '_')

  return (
    <aside
      className={`hidden lg:flex flex-col flex-shrink-0 sticky top-3 ml-3 mb-3 h-[calc(100vh-1.5rem)] rounded-3xl overflow-hidden bg-white/[0.04] backdrop-blur-xl border border-white/[0.06] shadow-2xl shadow-black/40 transition-[width] duration-300 ${
        isCollapsed ? 'w-[72px]' : 'w-[248px]'
      }`}
    >
      {/* Логотип — кнопка сворачивания. Не скроллится.
          Высота контейнера фиксирована, чтобы при сворачивании ничего не прыгало. */}
      <div
        className={`flex-shrink-0 h-[68px] flex items-center ${
          isCollapsed ? 'px-2' : 'px-3'
        }`}
      >
        <button
          onClick={toggle}
          className={`w-full flex items-center gap-3 rounded-2xl p-2 transition-colors hover:bg-white/5 ${
            isCollapsed ? 'justify-center' : ''
          }`}
          aria-label={isCollapsed ? 'Развернуть меню' : 'Свернуть меню'}
          title={isCollapsed ? 'Развернуть' : 'Свернуть'}
        >
          <span className="w-9 h-9 flex-shrink-0 rounded-xl bg-[var(--accent)] flex items-center justify-center text-white font-bold">
            S
          </span>
          {!isCollapsed && (
            <>
              <span className="font-bold text-lg tracking-wide text-white">Shople</span>
              <span className="ml-auto text-white/30">
                <ChevronLeftIcon width={16} height={16} />
              </span>
            </>
          )}
        </button>
      </div>

      {/* Всё меню — один скроллируемый поток. Разделение только отступами. */}
      <nav
        className={`flex-1 overflow-y-auto pb-4 ${isCollapsed ? 'px-2' : 'px-3'}`}
        aria-label="Основная навигация"
      >
        <div className="space-y-1">
          {PUBLIC_ITEMS.map((item) => (
            <NavLink
              key={item.href}
              href={item.href}
              label={item.label}
              icon={<item.icon />}
              active={activeHref === item.href}
              collapsed={isCollapsed}
            />
          ))}

          {/* «Подписки» — тот же отступ, что и между остальными пунктами */}
          {isLoggedIn && (
            <NavLink
              href={FOLLOWING_ITEM.href}
              label={FOLLOWING_ITEM.label}
              icon={<FOLLOWING_ITEM.icon />}
              active={activeHref === FOLLOWING_ITEM.href}
              collapsed={isCollapsed}
            />
          )}
        </div>

        {/* Отступ вместо разделительной линии */}
        {isLoggedIn && (
          <div className="mt-4 space-y-1">
            <Link
              href={UPLOAD_ITEM.href}
              className={`flex items-center gap-3 rounded-xl bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] transition-colors font-medium h-11 ${
                isCollapsed ? 'justify-center px-0' : 'px-3'
              }`}
              aria-label={UPLOAD_ITEM.label}
              title={isCollapsed ? UPLOAD_ITEM.label : undefined}
            >
              <UploadIcon />
              {!isCollapsed && <span className="text-sm">Загрузить</span>}
            </Link>
          </div>
        )}

        {isLoggedIn && (
          <div className="mt-4 space-y-1">
            {ACCOUNT_ITEMS.map((item) => (
              <NavLink
                key={item.href}
                href={item.href}
                label={item.label}
                icon={<item.icon />}
                active={activeHref === item.href}
                collapsed={isCollapsed}
              />
            ))}
          </div>
        )}

        {!isLoggedIn && (
          <div className="mt-4 space-y-1">
            {GUEST_ITEMS.map((item) => (
              <NavLink
                key={item.href}
                href={item.href}
                label={item.label}
                icon={<item.icon />}
                active={activeHref === item.href}
                collapsed={isCollapsed}
              />
            ))}
          </div>
        )}

        {/* Карточка пользователя + выход — внизу списка, в потоке */}
        <div className="mt-6">
          {isLoggedIn ? (
            <>
              <div
                className={`flex items-center gap-3 bg-[#222] rounded-2xl h-14 ${
                  isCollapsed ? 'justify-center px-2' : 'px-3'
                }`}
              >
                <span className="w-8 h-8 flex-shrink-0 rounded-full bg-[var(--accent)]/20 flex items-center justify-center text-[var(--accent)] text-sm font-bold">
                  {displayName[0]?.toUpperCase() || 'U'}
                </span>
                {!isCollapsed && (
                  <span className="min-w-0">
                    <span className="block text-sm text-white font-medium truncate">
                      {displayName}
                    </span>
                    <span className="block text-xs text-white/40 truncate">@{handle}</span>
                  </span>
                )}
              </div>

              {onLogout && (
                <button
                  onClick={onLogout}
                  className={`mt-1 w-full flex items-center gap-3 rounded-xl text-white/40 hover:bg-red-500/10 hover:text-red-400 transition-colors h-11 ${
                    isCollapsed ? 'justify-center px-0' : 'px-3'
                  }`}
                  aria-label="Выйти"
                  title={isCollapsed ? 'Выйти' : undefined}
                >
                  <LogoutIcon />
                  {!isCollapsed && <span className="text-sm font-medium">Выйти</span>}
                </button>
              )}
            </>
          ) : (
            <Link
              href="/login"
              className={`flex items-center gap-3 rounded-xl bg-[#222] text-white/70 hover:text-white hover:bg-white/5 transition-colors h-11 ${
                isCollapsed ? 'justify-center px-0' : 'px-3'
              }`}
              aria-label="Войти"
              title={isCollapsed ? 'Войти' : undefined}
            >
              {!isCollapsed && <span className="text-sm font-medium">Войти в аккаунт</span>}
            </Link>
          )}
        </div>
      </nav>
    </aside>
  )
}

function NavLink({
  href,
  label,
  icon,
  active,
  collapsed,
}: {
  href: string
  label: string
  icon: React.ReactNode
  active: boolean
  collapsed: boolean
}) {
  return (
    <Link
      href={href}
      className={`relative flex items-center gap-3 rounded-xl transition-colors h-11 ${
        collapsed ? 'justify-center px-0' : 'px-3'
      } ${active ? 'bg-white/10 text-white' : 'text-white/60 hover:bg-white/5 hover:text-white'}`}
      aria-current={active ? 'page' : undefined}
      aria-label={label}
      title={collapsed ? label : undefined}
    >
      {active && (
        <span className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-5 rounded-r bg-[var(--accent)]" />
      )}
      <span className={active ? 'text-[var(--accent)]' : undefined}>{icon}</span>
      {!collapsed && <span className="text-sm font-medium">{label}</span>}
    </Link>
  )
}
