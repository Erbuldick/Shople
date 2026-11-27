import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import FollowButton from './FollowButton'

const followAuthor = vi.fn()
const unfollowAuthor = vi.fn()
const isFollowing = vi.fn()
const refresh = vi.fn()

vi.mock('@/lib/api/follows', () => ({
  followAuthor: (...a: unknown[]) => followAuthor(...a),
  unfollowAuthor: (...a: unknown[]) => unfollowAuthor(...a),
  isFollowing: (...a: unknown[]) => isFollowing(...a),
}))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh, push: vi.fn(), replace: vi.fn(), prefetch: vi.fn(), back: vi.fn(), forward: vi.fn() }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
}))

const currentUserId = { value: null as string | null }

vi.mock('@/hooks/useCurrentUserId', () => ({
  useCurrentUserId: () => ({ userId: currentUserId.value, ready: true }),
  resetCurrentUserCache: vi.fn(),
}))

beforeEach(() => {
  followAuthor.mockReset()
  unfollowAuthor.mockReset()
  isFollowing.mockReset()
  refresh.mockClear()
  currentUserId.value = 'me'
  isFollowing.mockResolvedValue(false)
})

describe('FollowButton', () => {
  it('не рендерится для своего профиля', () => {
    const { container } = render(<FollowButton authorId="me" />)
    expect(container.firstChild).toBeNull()
    expect(isFollowing).not.toHaveBeenCalled()
  })

  it('не рендерится, если передан isOwn', () => {
    currentUserId.value = 'other'
    const { container } = render(<FollowButton authorId="author-1" isOwn />)
    expect(container.firstChild).toBeNull()
  })

  it('показывает «Подписаться» и подписывается по клику', async () => {
    currentUserId.value = 'me'
    followAuthor.mockResolvedValue({ following: true, followers: 5 })

    render(<FollowButton authorId="author-1" />)

    const button = screen.getByRole('button', { name: 'Подписаться на автора' })
    fireEvent.click(button)

    await waitFor(() => {
      expect(followAuthor).toHaveBeenCalledWith('author-1')
    })
    await waitFor(() => {
      expect(screen.getByText('Вы подписаны')).toBeTruthy()
    })
    expect(refresh).toHaveBeenCalled()
  })

  it('загружает реальное состояние из БД при монтировании', async () => {
    isFollowing.mockResolvedValue(true)

    render(<FollowButton authorId="author-1" />)

    await waitFor(() => {
      expect(isFollowing).toHaveBeenCalledWith('author-1')
      expect(screen.getByText('Вы подписаны')).toBeTruthy()
    })
  })

  it('отписывается по клику, если уже подписан', async () => {
    isFollowing.mockResolvedValue(true)
    unfollowAuthor.mockResolvedValue({ following: false, followers: 4 })

    render(<FollowButton authorId="author-1" />)

    await waitFor(() => expect(screen.getByText('Вы подписаны')).toBeTruthy())
    fireEvent.click(screen.getByText('Вы подписаны'))

    await waitFor(() => {
      expect(unfollowAuthor).toHaveBeenCalledWith('author-1')
      expect(screen.getByText('Подписаться')).toBeTruthy()
    })
  })

  it('редиректит на логин при ошибке авторизации', async () => {
    followAuthor.mockRejectedValue(new Error('Not authenticated'))

    const originalLocation = window.location
    // jsdom: подменяем href
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...originalLocation, pathname: '/', href: '' },
    })

    render(<FollowButton authorId="author-1" />)
    fireEvent.click(screen.getByRole('button', { name: 'Подписаться на автора' }))

    await waitFor(() => {
      expect(window.location.href).toContain('/login?redirect=')
    })

    Object.defineProperty(window, 'location', { configurable: true, value: originalLocation })
  })

  it('тихо игнорирует Cannot follow yourself', async () => {
    followAuthor.mockRejectedValue(new Error('Cannot follow yourself'))

    render(<FollowButton authorId="author-1" />)
    fireEvent.click(screen.getByRole('button', { name: 'Подписаться на автора' }))

    await waitFor(() => {
      expect(screen.queryByText('Не удалось')).toBeNull()
    })
  })

  it('показывает счётчик подписчиков при showCount', async () => {
    render(<FollowButton authorId="author-1" initialFollowers={42} showCount />)
    expect(screen.getByText('42')).toBeTruthy()
  })
})
