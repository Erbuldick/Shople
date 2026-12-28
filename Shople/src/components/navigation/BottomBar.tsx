'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useLayoutEffect, useRef, useState } from 'react'
import { PUBLIC_ITEMS, UPLOAD_ITEM, FOLLOWING_ITEM, getActiveHref, type NavItem } from './nav-items'
import { UserIcon, LoginIcon } from './icons'

interface BottomBarProps {
  user?: { name: string; id: string; username?: string | null; avatarUrl?: string | null }
}

interface TabItem {
  href: string
  label: string
  icon: NavItem['icon']
  avatarUrl?: string | null
  active: boolean
}

export default function BottomBar({ user }: BottomBarProps) {
  const pathname = usePathname()
  const isLoggedIn = !!user

  const profileHref = isLoggedIn && user ? `/profile/${user.id}` : '/login'
  const profileLabel = isLoggedIn ? 'Профиль' : 'Войти'
  const ProfileIcon = isLoggedIn ? UserIcon : LoginIcon

  // Авторизованному: Лента · Подписки · Поиск · Загрузить · Профиль
  // Гостю: Лента · Топ · Поиск · Войти
  const mobileItems: NavItem[] = isLoggedIn
    ? [PUBLIC_ITEMS[0], FOLLOWING_ITEM, PUBLIC_ITEMS[2], UPLOAD_ITEM]
    : PUBLIC_ITEMS

  const activeHref = getActiveHref(pathname, [...mobileItems])
  const profileActive = isLoggedIn ? pathname === profileHref : pathname === '/login'

  const tabs: TabItem[] = [
    ...mobileItems.map((item) => ({
      href: item.href,
      label: item.href === UPLOAD_ITEM.href ? 'Загрузить' : item.label,
      icon: item.icon,
      active: activeHref === item.href,
    })),
    {
      href: profileHref,
      label: profileLabel,
      icon: ProfileIcon,
      avatarUrl: user?.avatarUrl,
      active: profileActive,
    },
  ]

  const islandRef = useRef<HTMLDivElement>(null)
  const tabRefs = useRef<Array<HTMLAnchorElement | null>>([])
  const [pill, setPill] = useState({ left: 0, width: 0, visible: false })
  const activeIndex = tabs.findIndex((tab) => tab.active)

  useLayoutEffect(() => {
    const measure = () => {
      const island = islandRef.current
      const tab = tabRefs.current[activeIndex]
      if (!island || !tab || activeIndex < 0) {
        setPill((current) => ({ ...current, visible: false }))
        return
      }

      setPill({
        left: tab.offsetLeft,
        width: tab.offsetWidth,
        visible: true,
      })
    }

    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [activeIndex, pathname, isLoggedIn])

  return (
    <nav
      className="lg:hidden pointer-events-none fixed inset-x-0 bottom-0 z-50 flex justify-center px-3 pb-[max(0.65rem,env(safe-area-inset-bottom))]"
      aria-label="Мобильная навигация"
    >
      <div
        ref={islandRef}
        className="pointer-events-auto relative flex items-stretch rounded-full border border-white/15 bg-black/45 px-1.5 py-1.5 shadow-[0_10px_40px_rgba(0,0,0,0.45)] backdrop-blur-2xl"
      >
        <span
          aria-hidden
          data-testid="nav-pill"
          className="absolute left-0 top-1.5 bottom-1.5 rounded-full bg-white/16 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.14)] transition-[transform,width,opacity] duration-300 ease-out"
          style={{
            width: pill.width,
            transform: `translateX(${pill.left}px)`,
            opacity: pill.visible ? 1 : 0,
          }}
        />

        {tabs.map((tab, index) => {
          const Icon = tab.icon

          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-label={tab.label}
              aria-current={tab.active ? 'page' : undefined}
              ref={(node) => {
                tabRefs.current[index] = node
              }}
              className="relative z-10 flex min-w-[4.15rem] flex-col items-center justify-center gap-0.5 rounded-full px-2.5 py-1.5"
            >
              <span className={tab.active ? 'text-white' : 'text-white/45'}>
                {tab.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={tab.avatarUrl}
                    alt=""
                    width={20}
                    height={20}
                    className={`h-5 w-5 rounded-full object-cover bg-white/5 ${
                      tab.active ? 'ring-2 ring-white/80' : ''
                    }`}
                  />
                ) : (
                  <Icon width={20} height={20} />
                )}
              </span>
              <span
                className={`text-[10px] font-medium ${tab.active ? 'text-white' : 'text-white/45'}`}
              >
                {tab.label}
              </span>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
