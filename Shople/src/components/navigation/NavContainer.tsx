'use client'

import { usePathname } from 'next/navigation'
import AppSidebar from './AppSidebar'
import BottomBar from './BottomBar'
import SkipLink from '@/components/ui/SkipLink'

interface NavContainerProps {
  children: React.ReactNode
  user: { name: string; id: string; username?: string | null; avatarUrl?: string | null } | null
}

// Полноэкранные страницы-ленты: у них своя прокрутка,
// нижний отступ под мобильную навигацию не нужен
const FEED_PATHS = ['/', '/trending', '/following']

export default function NavContainer({ children, user }: NavContainerProps) {
  const pathname = usePathname()
  const isFeed = FEED_PATHS.includes(pathname)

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
      <SkipLink />

      <div className="flex min-h-screen">
        {/* Единственная боковая панель (desktop) */}
        <AppSidebar user={user} onLogout={handleLogout} />

        <main
          id="main-content"
          // Приёмник skip-link: без tabIndex фокус на элемент не переедет
          tabIndex={-1}
          className={`flex-1 min-w-0 lg:pb-0 lg:pl-3 scroll-mt-4 focus:outline-none ${isFeed ? 'pb-0' : 'pb-24'}`}
        >
          {children}
        </main>
      </div>

      {/* Мобильная навигация */}
      <BottomBar user={user ?? undefined} />
    </div>
  )
}
