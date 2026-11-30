import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import VideoEditModal from './VideoEditModal'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('VideoEditModal', () => {
  it('категория выбирается через стилизованный Select, а не нативный <select>', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const onClose = vi.fn()
    const onSaved = vi.fn()

    const { container } = render(
      <VideoEditModal
        open
        onClose={onClose}
        videoId="video-1"
        initialTitle="Видео"
        initialDescription={null}
        initialCategory={null}
        onSaved={onSaved}
      />
    )

    // Нативный select давал нестилизованный список и стрелку у края
    expect(container.querySelector('select')).toBeNull()

    fireEvent.click(screen.getByLabelText('Категория видео'))
    expect(screen.getByRole('listbox')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('option', { name: 'Мода' }))
    expect(screen.queryByRole('listbox')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))

    // Модалка сначала загружает товары видео (GET), потом сохраняет видео (PATCH)
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    const patchCall = fetchMock.mock.calls.find(
      ([, init]) => (init as RequestInit | undefined)?.method === 'PATCH'
    )
    expect(patchCall).toBeDefined()
    const [, init] = patchCall as [string, RequestInit]
    expect(JSON.parse(String(init.body)).category).toBe('fashion')

    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(onClose).toHaveBeenCalled()
  })
})
