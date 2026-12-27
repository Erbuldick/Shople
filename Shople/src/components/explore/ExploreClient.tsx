'use client'

import { useState, useMemo } from 'react'
import Link from 'next/link'
import type { ExploreData, ExploreVideo } from '@/lib/api/explore'
import VideoPreviewModal from '@/components/profile/VideoPreviewModal'
import { buildProductUrl, openProductUrl, isMobileUserAgent } from '@/lib/deeplink'
import VideoThumb from '@/components/profile/VideoThumb'
import MarketplaceCloud from '@/components/product/MarketplaceCloud'
import { groupProductsByMarketplace } from '@/lib/product-groups'

export default function ExploreClient({ data }: { data: ExploreData }) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<string>('all')
  const [preview, setPreview] = useState<ExploreVideo | null>(null)
  const [hoveredId, setHoveredId] = useState<string | null>(null)

  const videos = useMemo(() => {
    const q = query.trim().toLowerCase()
    return data.videos.filter((v) => {
      const matchesQuery =
        !q ||
        v.title.toLowerCase().includes(q) ||
        (v.authorName ?? '').toLowerCase().includes(q)
      const matchesCategory = category === 'all' || v.category === category
      return matchesQuery && matchesCategory
    })
  }, [data.videos, query, category])

  return (
    <div className="min-h-screen bg-[var(--background)] text-[var(--text-primary)]">
      {/* Sticky-шапка */}
      <div className="sticky top-0 z-40 bg-[var(--background)]/95 backdrop-blur-xl border-b border-white/5">
        <div className="max-w-6xl mx-auto px-4 py-4">
          <div className="relative mb-3">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Поиск видео или авторов…"
              className="w-full bg-[var(--surface-overlay)] text-[var(--text-primary)] placeholder-[var(--text-tertiary)] py-3 px-5 rounded-2xl focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              aria-label="Поиск видео или авторов"
            />
          </div>

          {/* Категории — только реально существующие */}
          {data.categories.length > 0 && (
            <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
              <CategoryChip
                active={category === 'all'}
                onClick={() => setCategory('all')}
                label="Все"
              />
              {data.categories.map((c) => (
                <CategoryChip
                  key={c.id}
                  active={category === c.id}
                  onClick={() => setCategory(c.id)}
                  label={c.label}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 py-6">
        {/* Видео */}
        <h2 className="text-lg font-bold mb-4">
          {query ? `Результаты: «${query}»` : 'Все видео'}
          <span className="text-white/30 font-normal text-sm ml-2">{videos.length}</span>
        </h2>

        {data.videos.length === 0 ? (
          <EmptyBlock
            icon="🎬"
            title="Пока нет опубликованных видео"
            text="Как только авторы загрузят видео, они появятся здесь"
          />
        ) : videos.length === 0 ? (
          <EmptyBlock icon="🔍" title="Ничего не найдено" text="Попробуйте изменить запрос или категорию" />
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 mb-12">
            {videos.map((video) => (
              <div key={video.id} className="group text-left">
                <div
                  className="relative rounded-3xl overflow-hidden bg-[var(--surface-card)]"
                  style={{ aspectRatio: '9 / 16' }}
                  onMouseEnter={() => setHoveredId(video.id)}
                  onMouseLeave={() => setHoveredId((current) => (current === video.id ? null : current))}
                >
                  <VideoThumb
                    src={video.hlsUrl}
                    poster={video.thumbnailUrl}
                    title={video.title}
                    playing={hoveredId === video.id}
                  />

                  {/* Верхнее затемнение — для читаемости бейджей */}
                  <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-black/70 to-transparent" />

                  <span className="absolute bottom-2 right-2 text-[11px] text-white/80 bg-black/50 backdrop-blur-sm px-2 py-0.5 rounded-full">
                    {video.viewCount.toLocaleString('ru-RU')} 👁
                  </span>

                  {/* Кнопка-оверлей вместо <button>, внутри которого лежала ссылка:
                      вложенные интерактивные элементы ломают клавиатуру и AT */}
                  <button
                    onClick={() => setPreview(video)}
                    className="absolute inset-0 z-10"
                    aria-label={`Смотреть «${video.title}»`}
                  />
                </div>

                <p className="mt-2 text-sm text-white/85 font-medium line-clamp-2">
                  {video.title}
                </p>
                {video.authorId ? (
                  <Link
                    href={`/profile/${video.authorId}`}
                    className="text-xs text-white/40 hover:text-[var(--accent)]"
                  >
                    {video.authorName ?? 'Автор'}
                  </Link>
                ) : (
                  <span className="text-xs text-white/40">{video.authorName ?? 'Автор'}</span>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Товары — облачка по маркетплейсам */}
        {data.products.length > 0 && (
          <div>
            <h2 className="text-lg font-bold mb-4">
              Товары в видео
              <span className="text-white/30 font-normal text-sm ml-2">{data.products.length}</span>
            </h2>
            <div className="space-y-3">
              {groupProductsByMarketplace(data.products).map((group) => (
                <MarketplaceCloud key={group.marketplace ?? 'unknown'} group={group}>
                  <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4 p-1">
                    {group.items.map((product) => (
                      <div key={product.id} className="bg-[#222] rounded-2xl overflow-hidden">
                  <div className="relative bg-[var(--surface-overlay)]" style={{ aspectRatio: '1 / 1' }}>
                    {product.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={product.imageUrl}
                        alt=""
                        className="absolute inset-0 w-full h-full object-cover"
                      />
                    ) : (
                      <span className="absolute inset-0 flex items-center justify-center text-3xl">
                        🛍️
                      </span>
                    )}
                  </div>
                  <div className="p-3">
                    <p className="text-sm text-white/85 font-medium line-clamp-2 mb-1">
                      {product.title}
                    </p>
                    {product.price && (
                      <p className="text-sm font-bold text-[var(--accent)] mb-2">{product.price}</p>
                    )}
                    {(() => {
                      const url = buildProductUrl({
                        deeplink: product.deeplink,
                        affiliateUrl: product.affiliateUrl,
                        marketplace: product.marketplace as any,
                        productId: product.productId,
                      })
                      const hasLink = url !== '#'

                      return hasLink ? (
                        <a
                          href={url}
                          onClick={(e) => {
                            // На мобильных universal link срабатывает при прямом переходе
                            if (isMobileUserAgent()) {
                              e.preventDefault()
                              openProductUrl(url)
                            }
                          }}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block w-full text-center py-2 bg-[var(--accent)] text-white text-sm font-medium rounded-xl hover:bg-[var(--accent-hover)] transition-colors"
                        >
                          Купить
                        </a>
                      ) : (
                        <span className="block w-full text-center py-2 bg-white/5 text-white/30 text-sm rounded-xl">
                          Ссылка недоступна
                        </span>
                      )
                    })()}
                  </div>
                </div>
              ))}
                  </div>
                </MarketplaceCloud>
              ))}
            </div>
          </div>
        )}
      </div>

      {preview && (
        <VideoPreviewModal
          open
          onClose={() => setPreview(null)}
          title={preview.title}
          hlsUrl={preview.hlsUrl}
          viewCount={preview.viewCount}
        />
      )}
    </div>
  )
}

function CategoryChip({
  active,
  onClick,
  label,
}: {
  active: boolean
  onClick: () => void
  label: string
}) {
  return (
    <button
      onClick={onClick}
      className={`px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap transition-colors ${
        active
          ? 'bg-[var(--accent)] text-white'
          : 'bg-[var(--surface-overlay)] text-[var(--text-secondary)] hover:bg-white/10'
      }`}
    >
      {label}
    </button>
  )
}

function EmptyBlock({ icon, title, text }: { icon: string; title: string; text: string }) {
  return (
    <div className="text-center py-20 text-[var(--text-tertiary)]">
      <div className="text-5xl mb-4">{icon}</div>
      <p className="text-lg mb-1 text-white/60">{title}</p>
      <p className="text-sm">{text}</p>
    </div>
  )
}
