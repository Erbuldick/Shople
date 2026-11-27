import '@testing-library/jest-dom/vitest'
import { vi } from 'vitest'

// next/image → обычный <img> (jsdom не умеет оптимизацию Next)
vi.mock('next/image', () => ({
  default: (props: Record<string, unknown>) => {
    const { fill, priority, ...rest } = props as any
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
    return require('react').createElement('img', rest)
  },
}))

// next/navigation — заглушки роутера
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
    refresh: vi.fn(),
  }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
}))

// next/font — заглушка
vi.mock('next/font/google', () => ({
  DM_Sans: () => ({ variable: '--font-dm-sans' }),
  Manrope: () => ({ variable: '--font-manrope' }),
}))

// hls.js — не нужен в jsdom
vi.mock('hls.js', () => ({
  default: class Hls {
    static isSupported() {
      return false
    }
    static Events = { MANIFEST_PARSED: 'hlsManifestParsed', ERROR: 'hlsError' }
    static ErrorTypes = { NETWORK_ERROR: 'networkError', MEDIA_ERROR: 'mediaError' }
    loadSource() {}
    attachMedia() {}
    on() {}
    destroy() {}
    startLoad() {}
    recoverMediaError() {}
  },
}))

// jsdom не реализует scrollIntoView — используется в Select
if (!Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = vi.fn()
}

// jsdom не реализует matchMedia
if (!window.matchMedia) {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })) as unknown as typeof window.matchMedia
}
