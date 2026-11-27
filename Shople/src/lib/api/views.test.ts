import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const mocks = vi.hoisted(() => ({ createBrowserClient: vi.fn() }))

vi.mock('@/lib/supabase/client', () => ({
  createBrowserClient: mocks.createBrowserClient,
  createClient: mocks.createBrowserClient,
}))

const STORAGE_KEY = 'shople:viewed_videos'

let registerView: typeof import('./views').registerView = async () => {}

/** Модуль держит кеш просмотров в памяти — перезагружаем его перед каждым тестом. */
beforeEach(async () => {
  vi.resetModules()
  mocks.createBrowserClient.mockReset()
  sessionStorage.clear()
  ;({ registerView } = await import('./views'))
})

function clientWithRpc(error: { message: string } | null = null) {
  const rpc = vi.fn(async () => ({ data: null, error }))
  return { client: { rpc, auth: { getUser: vi.fn() } }, rpc }
}

describe('registerView', () => {
  let consoleWarn: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    consoleWarn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  afterEach(() => {
    consoleWarn.mockRestore()
  })

  it('игнорирует пустой id и не создаёт клиент', async () => {
    await registerView('')

    expect(mocks.createBrowserClient).not.toHaveBeenCalled()
  })

  it('увеличивает счётчик через RPC и запоминает просмотр', async () => {
    const { client, rpc } = clientWithRpc()
    mocks.createBrowserClient.mockReturnValue(client)

    await registerView('v1')

    expect(rpc).toHaveBeenCalledTimes(1)
    expect(rpc).toHaveBeenCalledWith('increment_video_view', { p_video_id: 'v1' })
    expect(JSON.parse(sessionStorage.getItem(STORAGE_KEY) as string)).toEqual(['v1'])
  })

  it('не увеличивает счётчик повторно в той же сессии', async () => {
    const { client, rpc } = clientWithRpc()
    mocks.createBrowserClient.mockReturnValue(client)

    await registerView('v1')
    await registerView('v1')

    expect(rpc).toHaveBeenCalledTimes(1)
  })

  it('учитывает разные видео независимо', async () => {
    const { client, rpc } = clientWithRpc()
    mocks.createBrowserClient.mockReturnValue(client)

    await registerView('v1')
    await registerView('v2')

    expect(rpc).toHaveBeenCalledTimes(2)
    expect(rpc).toHaveBeenNthCalledWith(1, 'increment_video_view', { p_video_id: 'v1' })
    expect(rpc).toHaveBeenNthCalledWith(2, 'increment_video_view', { p_video_id: 'v2' })
  })

  it('не обращается к RPC, если видео уже отмечено в sessionStorage', async () => {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(['v1']))
    const { client, rpc } = clientWithRpc()
    mocks.createBrowserClient.mockReturnValue(client)

    await registerView('v1')

    expect(rpc).not.toHaveBeenCalled()
  })

  it('не падает при ошибке RPC, но пишет предупреждение', async () => {
    const { client } = clientWithRpc({ message: 'function missing' })
    mocks.createBrowserClient.mockReturnValue(client)

    await expect(registerView('v1')).resolves.toBeUndefined()
    expect(consoleWarn).toHaveBeenCalled()
  })

  it('не падает при повреждённых данных в sessionStorage', async () => {
    sessionStorage.setItem(STORAGE_KEY, 'not-json')
    const { client, rpc } = clientWithRpc()
    mocks.createBrowserClient.mockReturnValue(client)

    await registerView('v1')

    expect(rpc).toHaveBeenCalledTimes(1)
  })

  it('тихо выходит без клиента Supabase', async () => {
    mocks.createBrowserClient.mockReturnValue(null)

    await expect(registerView('v1')).resolves.toBeUndefined()
    await expect(registerView('v1')).resolves.toBeUndefined()
    expect(mocks.createBrowserClient).toHaveBeenCalledTimes(2)
  })
})
