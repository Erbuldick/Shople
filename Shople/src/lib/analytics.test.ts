import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createQueryMock } from '@/test/query-mock'

const mocks = vi.hoisted(() => ({ createClient: vi.fn() }))

vi.mock('@/lib/supabase/client', () => ({
  createClient: mocks.createClient,
  createBrowserClient: mocks.createClient,
}))

import { trackEvent } from './analytics'

describe('trackEvent', () => {
  let consoleWarn: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    mocks.createClient.mockReset()
    consoleWarn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  afterEach(() => {
    consoleWarn.mockRestore()
  })

  it('пропускает событие без клиента Supabase', async () => {
    mocks.createClient.mockReturnValue(null)

    await trackEvent('v1', 'video_started')

    expect(consoleWarn).toHaveBeenCalledWith(
      'Supabase not configured — analytics skipped'
    )
  })

  it('пишет video_id и event_type', async () => {
    const builder = createQueryMock({ data: null, error: null })
    const from = vi.fn(() => builder)
    mocks.createClient.mockReturnValue({ from })

    await trackEvent('v1', 'video_started')

    expect(from).toHaveBeenCalledWith('video_events')
    expect(builder.insert).toHaveBeenCalledWith({
      video_id: 'v1',
      event_type: 'video_started',
    })
    expect(consoleWarn).not.toHaveBeenCalled()
  })

  it('добавляет product_id, если он передан', async () => {
    const builder = createQueryMock({ data: null, error: null })
    mocks.createClient.mockReturnValue({ from: vi.fn(() => builder) })

    await trackEvent('v1', 'product_clicked', 'p1')

    expect(builder.insert).toHaveBeenCalledWith({
      video_id: 'v1',
      event_type: 'product_clicked',
      product_id: 'p1',
    })
  })

  it('повторяет вставку без product_id, если первая не удалась', async () => {
    const failed = createQueryMock({ data: null, error: { message: 'column missing' } })
    const retry = createQueryMock({ data: null, error: null })
    const from = vi.fn().mockReturnValueOnce(failed).mockReturnValueOnce(retry)
    mocks.createClient.mockReturnValue({ from })

    await trackEvent('v1', 'product_clicked', 'p1')

    expect(failed.insert).toHaveBeenCalledWith({
      video_id: 'v1',
      event_type: 'product_clicked',
      product_id: 'p1',
    })
    expect(retry.insert).toHaveBeenCalledWith({
      video_id: 'v1',
      event_type: 'product_clicked',
    })
    expect(consoleWarn).not.toHaveBeenCalled()
  })

  it('предупреждает, если не удалась и повторная вставка', async () => {
    const failed = createQueryMock({ data: null, error: { message: 'rls' } })
    const retry = createQueryMock({ data: null, error: { message: 'rls again' } })
    const from = vi.fn().mockReturnValueOnce(failed).mockReturnValueOnce(retry)
    mocks.createClient.mockReturnValue({ from })

    await trackEvent('v1', 'product_clicked', 'p1')

    expect(consoleWarn).toHaveBeenCalledWith(
      'Analytics track skipped:',
      'rls again'
    )
  })

  it('не повторяет вставку без product_id и пишет предупреждение', async () => {
    const builder = createQueryMock({ data: null, error: { message: 'denied' } })
    const from = vi.fn(() => builder)
    mocks.createClient.mockReturnValue({ from })

    await trackEvent('v1', 'video_liked')

    expect(from).toHaveBeenCalledTimes(1)
    expect(consoleWarn).toHaveBeenCalledWith('Analytics track skipped:', 'denied')
  })
})
