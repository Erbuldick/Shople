'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'

interface CreatorStudioLayoutProps {
  children: React.ReactNode
}

export default function CreatorStudioLayout({ children }: CreatorStudioLayoutProps) {
  const pathname = usePathname()
  const [sidebarOpen, setSidebarOpen] = useState(true)

  const navItems = [
    { href: '/creatorstudio', label: 'Дашборд', icon: '📊' },
    { href: '/creatorstudio/library', label: 'Библиотека', icon: '🎬' },
    { href: '/creatorstudio/upload', label: 'Загрузить', icon: '📤' },
  ]

  return (
    <div className="flex h-screen bg-[var(--background)] text-white">
      {/* Sidebar */}
      <aside
        className={`${
          sidebarOpen ? 'w-72' : 'w-20'
        } bg-[var(--surface-overlay)] backdrop-blur-2xl flex flex-col transition-all duration-500 relative z-50`}
      >
        {/* Logo */}
        <div className="p-6">
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            aria-label={sidebarOpen ? 'Свернуть меню' : 'Развернуть меню'}
            aria-expanded={sidebarOpen}
            className="w-full flex items-center gap-3 hover:bg-white/5 rounded-2xl p-2 transition-all duration-300"
          >
            <div className="w-10 h-10 bg-[var(--accent)] rounded-xl flex items-center justify-center text-white font-bold">
              S
            </div>
            {sidebarOpen ? (
              <span className="font-bold text-xl tracking-wide">Shople</span>
            ) : (
              <span className="sr-only">Меню свернуто</span>
            )}
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 p-4 space-y-2">
          {navItems.map((item) => {
            const isActive = pathname === item.href
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-label={item.label}
                title={sidebarOpen ? undefined : item.label}
                className={`
                  flex items-center gap-4 px-4 py-3 rounded-2xl transition-all duration-300
                  ${isActive
                    ? 'bg-[var(--accent)]/10 text-[var(--accent)]'
                    : 'text-white/60 hover:bg-white/5 hover:text-white'
                  }
                `}
              >
                <span className="text-xl">{item.icon}</span>
                {/* Подпись остаётся доступной для скринридера и в свёрнутом виде */}
                <span className={sidebarOpen ? 'font-medium' : 'sr-only'}>{item.label}</span>
                {isActive && (
                  <div className="ml-auto w-2 h-2 bg-[var(--accent)] rounded-full" />
                )}
              </Link>
            )
          })}
        </nav>

        {/* Logout */}
        <div className="p-4">
          <form action="/api/auth/logout" method="POST">
            <button
              type="submit"
              aria-label="Выйти"
              className="w-full flex items-center gap-4 px-4 py-3 rounded-2xl text-white/40 hover:bg-red-500/10 hover:text-red-400 transition-all duration-300"
            >
              <span className="text-xl" aria-hidden>🚪</span>
              <span className={sidebarOpen ? 'font-medium' : 'sr-only'}>Выйти</span>
            </button>
          </form>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-auto relative">
        {children}
      </main>
    </div>
  )
}
