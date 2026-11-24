'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

interface BottomNavItem {
  href: string
  label: string
  icon: string
}

interface BottomBarProps {
  user?: { name: string; id: string }
  onUpload?: () => void
}

export default function BottomBar({ user, onUpload }: BottomBarProps) {
  const pathname = usePathname()
  const isLoggedIn = !!user

  const tabs: BottomNavItem[] = [
    { href: '/', label: 'Лента', icon: '🏠' },
    { href: '/trending', label: 'Топ', icon: '🔥' },
    { href: '/explore', label: 'Поиск', icon: '🔍' },
  ]

  // Профиль автора (публичный)
  let profileTab: BottomNavItem | null = null
  if (isLoggedIn && user) {
    profileTab = {
      href: `/profile/${user.id}`,
      label: 'Профиль',
      icon: '👤',
    }
  }

  // Если не авторизован — показываем "Войти"
  if (!isLoggedIn) {
    tabs.push({ href: '/login', label: 'Войти', icon: '🔑' })
  }

  return (
    <div className="lg:hidden fixed bottom-0 left-0 right-0 z-50 bg-[var(--background)]/95 backdrop-blur-xl border-t border-white/5">
      <div className="flex items-center justify-around py-2 px-4">
        {/* Public tabs */}
        {tabs.map((tab) => {
          const isActive = pathname === tab.href
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className="flex flex-col items-center gap-1 px-3 py-1.5 rounded-xl transition-all duration-200"
            >
              <span className={`text-xl transition-colors duration-200 ${
                isActive ? 'text-[var(--accent)]' : 'text-white/40'
              }`}>
                {tab.icon}
              </span>
              <span className={`text-[10px] font-medium transition-colors duration-200 ${
                isActive ? 'text-[var(--accent)]' : 'text-white/40'
              }`}>
                {tab.label}
              </span>
            </Link>
          )
        })}

        {/* Upload button (если авторизован) */}
        {isLoggedIn && onUpload && (
          <button
            onClick={onUpload}
            className="flex flex-col items-center gap-1 px-3 py-1.5 rounded-xl bg-[var(--accent)]/10 transition-all duration-200"
          >
            <span className="text-xl text-[var(--accent)]">📤</span>
            <span className="text-[10px] font-medium text-[var(--accent)]">Загрузить</span>
          </button>
        )}

        {/* Profile tab */}
        {profileTab && (
          <Link
            href={profileTab.href}
            className="flex flex-col items-center gap-1 px-3 py-1.5 rounded-xl transition-all duration-200"
          >
            <span className="text-xl text-white/40">
              {profileTab.icon}
            </span>
            <span className="text-[10px] font-medium text-white/40">
              Профиль
            </span>
          </Link>
        )}
      </div>
    </div>
  )
}
