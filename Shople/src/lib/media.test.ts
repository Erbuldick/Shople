import { describe, it, expect } from 'vitest'
import { isHlsUrl } from './media'

describe('isHlsUrl', () => {
  it('распознаёт m3u8', () => {
    expect(isHlsUrl('https://cdn.example.com/video/index.m3u8')).toBe(true)
    expect(isHlsUrl('https://cdn.example.com/video/INDEX.M3U8')).toBe(true)
  })

  it('распознаёт m3u8 с query-строкой и хешем', () => {
    // Регрессия: `endsWith('.m3u8')` возвращал false, и HLS уходил в <video src>
    expect(isHlsUrl('https://cdn.example.com/video.m3u8?token=abc&exp=1')).toBe(true)
    expect(isHlsUrl('https://cdn.example.com/video.m3u8#t=10')).toBe(true)
  })

  it('не считает HLS обычные файлы', () => {
    expect(isHlsUrl('https://cdn.example.com/video.mp4')).toBe(false)
    expect(isHlsUrl('https://cdn.example.com/video.mp4?x=.m3u8')).toBe(false)
    expect(isHlsUrl('https://cdn.example.com/playlist.json')).toBe(false)
  })

  it('устойчиво к пустым значениям', () => {
    expect(isHlsUrl(null)).toBe(false)
    expect(isHlsUrl(undefined)).toBe(false)
    expect(isHlsUrl('')).toBe(false)
  })
})
