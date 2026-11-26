'use client'

import AppSidebar from './AppSidebar'
import BottomBar from './BottomBar'

interface NavContainerProps {
  children: React.ReactNode
  user: { name: string; id: string } | null
}

export default function NavContainer({ children, user }: NavContainerProps) {
  const handleLogout = () => {
    if (typeof window === 'undefined') return
    const form = document.createElement('form')
    form.method = 'POST'
    form.action = '/api/auth/logout'
    document.body.appendChild(form)
    form.submit()
  }

  return (
    <div className="min-h-screen bg-[var(--background)]">
      <div className="flex min-h-screen">
        {/* Единственная боковая панель (desktop) */}
        <AppSidebar user={user} onLogout={handleLogout} />

        {/* Правая панель — та же плавающая карточка, что и сайдбар */}
        <main className="flex-1 min-w-0 pb-16 lg:pb-0 lg:py-3 lg:pr-3 lg:pl-3">
          <div className="lg:h-[calc(100vh-1.5rem)] lg:overflow-y-auto lg:rounded-3xl lg:bg-white/[0.04] lg:backdrop-blur-xl lg:border lg:border-white/[0.06] lg:shadow-2xl lg:shadow-black/40">
            {children}
          </div>
        </main>
      </div>

      {/* Мобильная навигация */}
      <BottomBar user={user ?? undefined} />
    </div>
  )
}