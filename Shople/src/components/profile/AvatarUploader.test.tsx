import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import AvatarUploader from './AvatarUploader'

const refresh = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh }),
}))

// Ресайз проверяется отдельно (lib/avatar.test.ts) — здесь важен сценарий отправки
const resizeAvatar = vi.fn()
vi.mock('@/lib/avatar', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/avatar')>()
  return { ...actual, resizeAvatar: (...args: unknown[]) => resizeAvatar(...args) }
})

function jsonResponse(body: unknown, ok = true, status = 200) {
  return { ok, status, json: async () => body } as unknown as Response
}

function pickFile(container: HTMLElement, type = 'image/png') {
  const input = container.querySelector('#avatar-input') as HTMLInputElement
  const file = new File(['raw'], 'photo.png', { type })
  fireEvent.change(input, { target: { files: [file] } })
  return file
}

describe('AvatarUploader', () => {
  let fetchMock: ReturnType<typeof vi.fn>

  beforeEach(() => {
    vi.clearAllMocks()
    resizeAvatar.mockResolvedValue(new Blob(['prepared'], { type: 'image/jpeg' }))
    fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ avatarUrl: 'https://cdn.example.com/a.jpg' })
    )
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('без аватара показывает первую букву имени', () => {
    const { container } = render(
      <AvatarUploader initialAvatarUrl={null} displayName="Аня" />
    )

    expect(screen.getByText('А')).toBeInTheDocument()
    expect(container.querySelector('img')).toBeNull()
  })

  it('показывает текущий аватар', () => {
    render(
      <AvatarUploader initialAvatarUrl="https://cdn.example.com/old.jpg" displayName="Аня" />
    )

    const image = screen.getByAltText('Аватар Аня') as HTMLImageElement
    expect(image.src).toContain('old.jpg')
  })

  it('сжимает файл и отправляет его на сервер', async () => {
    const { container } = render(
      <AvatarUploader initialAvatarUrl={null} displayName="Аня" />
    )

    pickFile(container, 'image/png')

    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    expect(resizeAvatar).toHaveBeenCalledTimes(1)

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('/api/profile/avatar')
    expect(init.method).toBe('POST')
    expect(init.body).toBeInstanceOf(FormData)

    await waitFor(() =>
      expect(screen.getByAltText('Аватар Аня')).toHaveAttribute(
        'src',
        'https://cdn.example.com/a.jpg'
      )
    )
    expect(screen.getByRole('status')).toHaveTextContent('Фото обновлено')
    expect(refresh).toHaveBeenCalled()
  })

  it('не отправляет файл неподдерживаемого типа', async () => {
    const { container } = render(
      <AvatarUploader initialAvatarUrl={null} displayName="Аня" />
    )

    pickFile(container, 'image/gif')

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent('JPEG, PNG или WebP')
    )
    expect(resizeAvatar).not.toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('сообщает, если браузер не смог обработать картинку', async () => {
    resizeAvatar.mockResolvedValue(null)
    const { container } = render(
      <AvatarUploader initialAvatarUrl={null} displayName="Аня" />
    )

    pickFile(container)

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent('Не удалось обработать изображение')
    )
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('показывает ошибку сервера', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ error: 'Файл больше 2 МБ' }, false, 400))
    const { container } = render(
      <AvatarUploader initialAvatarUrl={null} displayName="Аня" />
    )

    pickFile(container)

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Файл больше 2 МБ'))
  })

  it('удаляет аватар через DELETE', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ avatarUrl: null }))
    render(
      <AvatarUploader initialAvatarUrl="https://cdn.example.com/old.jpg" displayName="Аня" />
    )

    fireEvent.click(screen.getByRole('button', { name: 'Удалить' }))

    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('/api/profile/avatar')
    expect(init.method).toBe('DELETE')

    await waitFor(() => expect(screen.getByText('А')).toBeInTheDocument())
    expect(screen.getByRole('status')).toHaveTextContent('Фото удалено')
  })

  it('без аватара не показывает кнопку удаления', () => {
    render(<AvatarUploader initialAvatarUrl={null} displayName="Аня" />)
    expect(screen.queryByRole('button', { name: 'Удалить' })).toBeNull()
  })
})
