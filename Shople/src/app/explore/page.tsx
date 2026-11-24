'use client'

import { useState, useEffect, Suspense } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import type { FeedItemData } from '@/types'

// Мок-данные для MVP (потом заменится на API)
const MOCK_VIDEOS: FeedItemData[] = [
  {
    id: '1',
    hlsUrl: null,
    thumbnailUrl: null,
    title: 'Летняя коллекция 2026 — обзор',
    authorName: 'fashion_anna',
    product: {
      id: 'mock-1',
      title: 'Льняное платье Oversize',
      price: '3 490 ₽',
      imageUrl: '',
      deeplink: 'https://www.wildberries.ru/catalog/0/search.aspx',
    },
  },
  {
    id: '2',
    hlsUrl: null,
    thumbnailUrl: null,
    title: 'Топ-5 гаджетов для кухни',
    authorName: 'tech_msk',
    product: {
      id: 'mock-2',
      title: 'Мини-блендер portable',
      price: '1 890 ₽',
      imageUrl: '',
      deeplink: 'https://www.ozon.ru/category/blenders/',
    },
  },
  {
    id: '3',
    hlsUrl: null,
    thumbnailUrl: null,
    title: 'Собираю образ на каждый день',
    authorName: 'style_by_daria',
    product: {
      id: 'mock-3',
      title: 'Кеды кожаные белые',
      price: '4 290 ₽',
      imageUrl: '',
      deeplink: 'https://www.wildberries.ru/catalog/0/search.aspx',
    },
  },
  {
    id: '4',
    hlsUrl: null,
    thumbnailUrl: null,
    title: 'Рецепт идеального ролла за 5 минут',
    authorName: 'cook_easy',
    product: {
      id: 'mock-4',
      title: 'Набор ножей для суши 5 шт',
      price: '1 290 ₽',
      imageUrl: '',
      deeplink: 'https://www.ozon.ru/category/kitchen/',
    },
  },
  {
    id: '5',
    hlsUrl: null,
    thumbnailUrl: null,
    title: 'Утренняя рутина: уход за кожей',
    authorName: 'beauty_lab',
    product: {
      id: 'mock-5',
      title: 'Сыворотка с гиалуроновой кислотой',
      price: '890 ₽',
      imageUrl: '',
      deeplink: 'https://www.wildberries.ru/catalog/0/search.aspx',
    },
  },
  {
    id: '6',
    hlsUrl: null,
    thumbnailUrl: null,
    title: 'Тренировка дома: ноги и пресс',
    authorName: 'fit_home_pro',
    product: {
      id: 'mock-6',
      title: 'Коврик для йоги TPE 183×61',
      price: '1 590 ₽',
      imageUrl: '',
      deeplink: 'https://www.ozon.ru/category/sport/',
    },
  },
]

const CATEGORIES = ['Все', 'Мода', 'Красота', 'Технологии', 'Спорт', 'Еда', 'Путешествия']

// Внутренний компонент для useSearchParams (в Suspense)
function SearchContent() {
  const searchParams = useSearchParams()
  const router = useRouter()

  const urlQuery = searchParams.get('q') || ''
  const [searchQuery, setSearchQuery] = useState(urlQuery)
  const [selectedCategory, setSelectedCategory] = useState('Все')
  const [filteredVideos, setFilteredVideos] = useState<FeedItemData[]>(MOCK_VIDEOS)

  // Синхронизация searchQuery с URL при загрузке
  useEffect(() => {
    setSearchQuery(urlQuery)
  }, [urlQuery])

  // Поиск при изменении query
  useEffect(() => {
    if (!searchQuery.trim()) {
      setFilteredVideos(MOCK_VIDEOS)
      return
    }

    const query = searchQuery.toLowerCase()
    const filtered = MOCK_VIDEOS.filter(
      (video) =>
        video.title.toLowerCase().includes(query) ||
        video.authorName?.toLowerCase().includes(query)
    )
    setFilteredVideos(filtered)
  }, [searchQuery])

  // Синхронизация URL при изменении поиска
  const handleSearchChange = (value: string) => {
    setSearchQuery(value)
    const params = new URLSearchParams(searchParams)
    if (value.trim()) {
      params.set('q', value)
    } else {
      params.delete('q')
    }
    router.replace(`/explore?${params.toString()}`)
  }

  // Фильтрация по категории (для MVP — заглушка)
  const handleCategoryChange = (category: string) => {
    setSelectedCategory(category)
    if (category === 'Все') {
      setFilteredVideos(MOCK_VIDEOS)
      return
    }

    // Заглушка — пока не подключён бэкенд
    setFilteredVideos(MOCK_VIDEOS.slice(0, 2))
  }

  // Товары из видео
  const productsWithVideos = MOCK_VIDEOS.filter((v) => v.product).slice(0, 5)

  return (
    <div className="min-h-screen bg-[var(--background)] text-[var(--text-primary)]">
      {/* Sticky Header */}
      <div className="sticky top-0 z-40 bg-[var(--background)]/95 backdrop-blur-xl border-b border-white/5">
        <div className="max-w-6xl mx-auto px-4 py-4">
          {/* Поиск */}
          <div className="relative mb-4">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Поиск видео или авторов..."
              className="w-full bg-[var(--surface-overlay)] text-[var(--text-primary)] placeholder-[var(--text-tertiary)] py-3 px-5 pr-12 rounded-2xl transition-all duration-300 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            />
            <svg
              className="absolute right-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[var(--text-tertiary)]"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
          </div>

          {/* Категории */}
          <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
            {CATEGORIES.map((category) => (
              <button
                key={category}
                onClick={() => handleCategoryChange(category)}
                className={`px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap transition-all duration-300 ${
                  selectedCategory === category
                    ? 'bg-[var(--accent)] text-white'
                    : 'bg-[var(--surface-overlay)] text-[var(--text-secondary)] hover:bg-white/10'
                }`}
              >
                {category}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 py-6">
        {/* Сетка видео */}
        <div className="mb-10">
          <h2 className="text-xl font-bold text-[var(--text-primary)] mb-4">
            {searchQuery ? `Результаты: "${searchQuery}"` : 'Все видео'}
          </h2>

          {filteredVideos.length === 0 ? (
            <div className="text-center py-20 text-[var(--text-tertiary)]">
              <div className="text-5xl mb-4">🔍</div>
              <p className="text-lg mb-2">Ничего не найдено</p>
              <p className="text-sm">Попробуйте изменить запрос</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {filteredVideos.map((video) => (
                <a
                  key={video.id}
                  href={`/profile/${video.id}`}
                  className="aspect-[9/16] bg-[var(--surface-card)] rounded-2xl overflow-hidden relative group cursor-pointer hover:scale-[1.02] transition-all duration-300"
                >
                  <div className="w-full h-full bg-gradient-to-br from-[var(--accent)]/20 to-purple-500/20 flex items-center justify-center">
                    <span className="text-3xl">🎬</span>
                  </div>

                  {/* Overlay с информацией */}
                  <div className="absolute bottom-0 left-0 right-0 p-3 bg-gradient-to-t from-black/80 to-transparent">
                    <p className="text-sm text-white font-medium line-clamp-2 mb-1">
                      {video.title}
                    </p>
                    {video.authorName && (
                      <p className="text-xs text-white/60">{video.authorName}</p>
                    )}
                  </div>

                  {/* Hover эффект */}
                  <div className="absolute inset-0 bg-[var(--accent)]/10 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                </a>
              ))}
            </div>
          )}
        </div>

        {/* Популярные товары */}
        <div>
          <h2 className="text-xl font-bold text-[var(--text-primary)] mb-4">
            Популярные товары
          </h2>
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {productsWithVideos.map((video) => (
              <a
                key={video.id}
                href={video.product?.deeplink || '#'}
                target="_blank"
                rel="noopener noreferrer"
                className="bg-[var(--surface-overlay)] rounded-2xl overflow-hidden group hover:scale-[1.02] transition-all duration-300"
              >
                <div className="aspect-square bg-gradient-to-br from-[var(--accent)]/20 to-purple-500/20 flex items-center justify-center">
                  <span className="text-3xl">🛍️</span>
                </div>
                <div className="p-3">
                  <p className="text-sm text-[var(--text-primary)] font-medium line-clamp-2 mb-2">
                    {video.product?.title}
                  </p>
                  {video.product?.price && (
                    <p className="text-sm font-bold text-[var(--accent)] mb-2">
                      {video.product.price}
                    </p>
                  )}
                  <button className="w-full py-2 px-3 bg-[var(--accent)] text-white text-sm font-medium rounded-xl hover:bg-[var(--accent-hover)] transition-colors">
                    Купить
                  </button>
                </div>
              </a>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

export default function ExplorePage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-[var(--background)] text-white flex items-center justify-center">
        <div className="text-white/40 text-lg">Загрузка...</div>
      </div>
    }>
      <SearchContent />
    </Suspense>
  )
}
