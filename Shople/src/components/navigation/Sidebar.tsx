'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

interface NavItem {
  href: string
  label: string
  icon: string
  requiredAuth?: boolean
}

interface SidebarProps {
  user?: { name: string; id: string }
  onUpload?: () => void
  onLogout?: () => void
}

export default function Sidebar({ user, onUpload, onLogout }: SidebarProps) {
  const pathname = usePathname()
  const isLoggedIn = !!user

  // Публичные разделы (все видят)
  const publicItems: NavItem[] = [
    { href: '/', label: 'Лента', icon: '🏠' },
    { href: '/trending', label: 'Популярное', icon: '🔥' },
    { href: '/explore', label: 'Поиск', icon: '🔍' },
  ]

  // Разделы для авторизованных
  const authItems: NavItem[] = [
    { href: '/profile', label: 'Мой кабинет', icon: '👤' },
    { href: '/profile/videos', label: 'Мои видео', icon: '🎬' },
    { href: '/profile/saved', label: 'Сохранённые', icon: '🔖' },
    { href: '/profile/settings', label: 'Настройки', icon: '⚙️' },
  ]

  // Ссылки для гостей
  const guestItems: NavItem[] = [
    { href: '/login', label: 'Войти', icon: '🔑' },
    { href: '/register', label: 'Регистрация', icon: '📝' },
  ]

  return (
    <aside className="w-64 bg-[var(--surface-overlay)] backdrop-blur-2xl flex flex-col border-r border-white/5">
      {/* Logo */}
      <div className="p-6">
        <Link href="/" className="flex items-center gap-3">
          <div className="w-10 h-10 bg-[var(--accent)] rounded-xl flex items-center justify-center text-white font-bold">
            S
          </div>
          <span className="font-bold text-xl tracking-wide text-white">
            Shople
          </span>
        </Link>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-4 space-y-1 overflow-y-auto">
        {/* Public */}
        {publicItems.map((item) => {
          const isActive = pathname === item.href
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`
                flex items-center gap-4 px-4 py-3 rounded-2xl transition-all duration-300
                ${isActive
                  ? 'bg-[var(--accent)]/10 text-[var(--accent)]'
                  : 'text-white/60 hover:bg-white/5 hover:text-white'
                }
              `}
            >
              <span className="text-xl">{item.icon}</span>
              <span className="font-medium">{item.label}</span>
              {isActive && (
                <div className="ml-auto w-2 h-2 bg-[var(--accent)] rounded-full" />
              )}
            </Link>
          )
        })}

        {/* Divider */}
        {isLoggedIn && (
          <div className="my-4 border-t border-white/5" />
        )}

        {/* Auth items */}
        {isLoggedIn && authItems.map((item) => {
          const isActive = pathname === item.href
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`
                flex items-center gap-4 px-4 py-3 rounded-2xl transition-all duration-300
                ${isActive
                  ? 'bg-[var(--accent)]/10 text-[var(--accent)]'
                  : 'text-white/60 hover:bg-white/5 hover:text-white'
                }
              `}
            >
              <span className="text-xl">{item.icon}</span>
              <span className="font-medium">{item.label}</span>
              {isActive && (
                <div className="ml-auto w-2 h-2 bg-[var(--accent)] rounded-full" />
              )}
            </Link>
          )
        })}

        {/* Guest items */}
        {!isLoggedIn && guestItems.map((item) => {
          const isActive = pathname === item.href
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`
                flex items-center gap-4 px-4 py-3 rounded-2xl transition-all duration-300
                ${isActive
                  ? 'bg-[var(--accent)]/10 text-[var(--accent)]'
                  : 'text-white/60 hover:bg-white/5 hover:text-white'
                }
              `}
            >
              <span className="text-xl">{item.icon}</span>
              <span className="font-medium">{item.label}</span>
            </Link>
          )
        })}
      </nav>

      {/* Upload button (если авторизован) */}
      {isLoggedIn && onUpload && (
        <div className="px-4 mb-2">
          <button
            onClick={onUpload}
            className="w-full flex items-center gap-4 px-4 py-3 rounded-2xl bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] transition-all duration-300 font-medium"
          >
            <span className="text-xl">📤</span>
            <span>Загрузить видео</span>
          </button>
        </div>
      )}

      {/* Logout / Profile info */}
      {isLoggedIn && onLogout && (
        <div className="p-4 border-t border-white/5">
          <div className="flex items-center gap-3 mb-3 px-2">
            <div className="w-8 h-8 bg-[var(--accent)]/20 rounded-full flex items-center justify-center text-[var(--accent)] text-sm font-bold">
              {user.name?.[0]?.toUpperCase() || 'U'}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm text-white font-medium truncate">{user.name}</div>
            </div>
          </div>
          <button
            onClick={onLogout}
            className="w-full flex items-center gap-4 px-4 py-3 rounded-2xl text-white/40 hover:bg-red-500/10 hover:text-red-400 transition-all duration-300"
          >
            <span className="text-xl">🚪</span>
            <span className="font-medium">Выйти</span>
          </button>
        </div>
      )}
    </aside>
  )
}
