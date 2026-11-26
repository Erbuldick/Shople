'use client'

import { useState } from 'react'
import Link from 'next/link'
import VideoPreviewModal from './VideoPreviewModal'
import VideoThumb from './VideoThumb'
import type { SavedVideo } from '@/lib/api/creator'

export default function SavedVideoCard({ video }: { video: SavedVideo }) {
  const [open, setOpen] = useState(false)
  const [hovered, setHovered] = useState(false)

  return (
    <>
      <div
        className="relative rounded-3xl overflow-hidden group"
        style={{ aspectRatio: '9 / 16' }}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        {/* Превью — играет при наведении */}
        <VideoThumb
          src={video.hlsUrl}
          poster={video.thumbnailUrl}
          title={video.title}
          playing={hovered}
        />

        {/* Клик по кадру открывает превью (ссылка автора перехватывает свой клик) */}
        <button
          onClick={() => setOpen(true)}
          className="absolute inset-0 z-0"
          aria-label={`Смотреть «${video.title}»`}
        />

        {/* Нижнее затемнение под текст */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-black/95 via-black/60 to-transparent z-10" />

        <div className="absolute inset-x-0 bottom-0 z-20 p-2.5">
          <p className="text-white text-sm font-medium line-clamp-2 leading-snug">
            {video.title}
          </p>

          {video.authorId ? (
            <Link
              href={`/profile/${video.authorId}`}
              className="relative z-20 inline-block text-xs text-white/60 mt-0.5 hover:text-[var(--accent)] transition-colors"
            >
              {video.authorName ?? 'Автор'}
            </Link>
          ) : (
            <span className="block text-xs text-white/50 mt-0.5">
              {video.authorName ?? 'Автор'}
            </span>
          )}
        </div>
      </div>

      <VideoPreviewModal
        open={open}
        onClose={() => setOpen(false)}
        title={video.title}
        hlsUrl={video.hlsUrl}
      />
    </>
  )
}
