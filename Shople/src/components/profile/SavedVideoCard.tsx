'use client'

import { useState } from 'react'
import Link from 'next/link'
import VideoPreviewModal from './VideoPreviewModal'
import type { SavedVideo } from '@/lib/api/creator'

export default function SavedVideoCard({ video }: { video: SavedVideo }) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <div className="group">
        <button
          onClick={() => setOpen(true)}
          className="relative block w-full rounded-2xl overflow-hidden bg-[var(--surface-card)] hover:scale-[1.02] transition-transform duration-300"
          style={{ aspectRatio: '9 / 16' }}
          aria-label={`Смотреть «${video.title}»`}
        >
          {video.thumbnailUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={video.thumbnailUrl}
              alt=""
              className="absolute inset-0 w-full h-full object-cover"
            />
          ) : (
            <span className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-[var(--accent)]/15 to-purple-500/15">
              <span className="text-4xl font-bold text-white/20">
                {video.title[0]?.toUpperCase() ?? '🎬'}
              </span>
            </span>
          )}

          <span className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity">
            <span className="w-12 h-12 rounded-full bg-white/15 backdrop-blur-sm flex items-center justify-center text-white">
              ▶
            </span>
          </span>

          <span className="absolute bottom-0 left-0 right-0 p-3 bg-gradient-to-t from-black/80 to-transparent text-left">
            <span className="block text-sm text-white font-medium line-clamp-2">
              {video.title}
            </span>
            {video.authorId ? (
              <Link
                href={`/profile/${video.authorId}`}
                onClick={(e) => e.stopPropagation()}
                className="block text-xs text-white/60 mt-1 hover:text-[var(--accent)]"
              >
                {video.authorName ?? 'Автор'}
              </Link>
            ) : (
              <span className="block text-xs text-white/50 mt-1">
                {video.authorName ?? 'Автор'}
              </span>
            )}
          </span>
        </button>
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
