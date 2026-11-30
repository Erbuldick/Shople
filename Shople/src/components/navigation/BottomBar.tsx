'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { PUBLIC_ITEMS, UPLOAD_ITEM, FOLLOWING_ITEM, getActiveHref, type NavItem } from './nav-items'
import { UserIcon, LoginIcon } from './icons'

interface BottomBarProps {
  user?: { name: string; id: string; username?: string | null; avatarUrl?: string | null }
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

  // Профиль активен только на публичной странице автора
  const profileActive = isLoggedIn && pathname === profileHref

  return (
    <nav
      className="lg:hidden fixed bottom-0 left-0 right-0 z-50 bg-[var(--background)]/95 backdrop-blur-xl border-t border-white/5"
      aria-label="Мобильная навигация"
    >
      <div className="flex items-center justify-around px-2 py-2">
        {mobileItems.map((item) => {
          const active = activeHref === item.href
          const isUpload = item.href === UPLOAD_ITEM.href
          const Icon = item.icon

          return (
            <Link
              key={item.href}
              href={item.href}
              aria-label={item.label}
              className={`flex flex-col items-center gap-1 px-3 py-1.5 rounded-xl transition-colors ${
                isUpload ? 'bg-[var(--accent)]/10' : ''
              }`}
            >
              <span
                className={
                  isUpload
                    ? 'text-[var(--accent)]'
                    : active
                      ? 'text-[var(--accent)]'
                      : 'text-white/40'
                }
              >
                <Icon width={20} height={20} />
              </span>
              <span
                className={`text-[10px] font-medium ${
                  active || isUpload ? 'text-[var(--accent)]' : 'text-white/40'
                }`}
              >
                {isUpload ? 'Загрузить' : item.label}
              </span>
            </Link>
          )
        })}

        <Link
          href={profileHref}
          aria-label={profileLabel}
          className="flex flex-col items-center gap-1 px-3 py-1.5 rounded-xl"
        >
          <span className={profileActive ? 'text-[var(--accent)]' : 'text-white/40'}>
            {user?.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={user.avatarUrl}
                alt=""
                width={22}
                height={22}
                className={`w-[22px] h-[22px] rounded-full object-cover bg-white/5 ${
                  profileActive ? 'ring-2 ring-[var(--accent)]' : ''
                }`}
              />
            ) : (
              <ProfileIcon width={20} height={20} />
            )}
          </span>
          <span
            className={`text-[10px] font-medium ${
              profileActive ? 'text-[var(--accent)]' : 'text-white/40'
            }`}
          >
            {profileLabel}
          </span>
        </Link>
      </div>
    </nav>
  )
}