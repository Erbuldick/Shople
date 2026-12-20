import type { Comment, FeedItemData, FeedProduct } from '@/types'
import type { PublicVideo, PublicVideoProduct } from '@/lib/api/video'
import type { ExploreData, ExploreProduct } from '@/lib/api/explore'
import type {
  CreatorStats,
  MyVideo,
  SavedVideo,
} from '@/lib/api/creator'
import type { AuthorStats } from '@/lib/api/follows-server'
import type { CurrentUser } from '@/lib/auth/current-user'
import type { ProductClicksStats } from '@/lib/api/analytics'
import type { AuthEvent } from '@/lib/api/auth-events'

/**
 * Фикстуры демо-режима (см. `mode.ts`).
 *
 * Постеры лежат в `public/demo/` и генерируются
 * `scripts/generate-demo-media.mjs`. Видеофайлов нет намеренно: плеер
 * показывает постер, а трафик и Storage в демо не нужны.
 */

export const DEMO_ANNA_ID = 'demo-author-anna'
export const DEMO_DMITRY_ID = 'demo-author-dmitry'

export const DEMO_USER: CurrentUser = {
  id: DEMO_ANNA_ID,
  email: 'anna@shople.demo',
  name: 'Анна Соколова',
  username: 'anna_sokolova',
  avatarUrl: '/demo/anna.jpg',
}

const ANNA = {
  authorId: DEMO_ANNA_ID,
  authorName: 'Анна Соколова',
  authorUsername: 'anna_sokolova',
  authorAvatar: '/demo/anna.jpg',
}

const DMITRY = {
  authorId: DEMO_DMITRY_ID,
  authorName: 'Дмитрий Орлов',
  authorUsername: 'dmitry_orlov',
  authorAvatar: '/demo/dmitry.jpg',
}

/** Даты «свежие»: лента сортируется по ним. */
const NOW = Date.parse('2026-12-20T12:00:00Z')
function daysAgo(days: number): string {
  return new Date(NOW - days * 86_400_000).toISOString()
}

interface DemoVideoSeed {
  id: string
  title: string
  description: string
  poster: string
  author: typeof ANNA
  views: number
  likes: number
  saves: number
  comments: number
  createdDaysAgo: number
  category: string
  products: FeedProduct[]
}

const MARKETPLACE_DEEPLINK: Record<string, string> = {
  ozon: 'https://www.ozon.ru/product/',
  wb: 'https://www.wildberries.ru/catalog/',
  yandex: 'https://market.yandex.ru/product--',
  kaspi: 'https://kaspi.kz/shop/p/',
}

function product(
  id: string,
  title: string,
  price: string,
  marketplace: FeedProduct['marketplace'],
  imageUrl: string
): FeedProduct {
  return {
    id,
    title,
    price,
    imageUrl,
    deeplink: `${MARKETPLACE_DEEPLINK[marketplace ?? 'ozon']}demo-${id}`,
    marketplace,
    productId: `demo-${id}`,
  }
}

const SEED: DemoVideoSeed[] = [
  {
    id: 'demo-video-lamp',
    title: 'Лампа для рассады, которая реально работает',
    description:
      'Три недели под этой лампой — и перцы взошли дружно. Показываю спектр, таймер и как закрепить на подоконнике.',
    poster: '/demo/lamp.jpg',
    author: ANNA,
    views: 12_480,
    likes: 842,
    saves: 315,
    comments: 27,
    createdDaysAgo: 1,
    category: 'home',
    products: [
      product('lamp-ozon', 'Лампа для рассады', '2 490 ₽', 'ozon', '/demo/lamp.jpg'),
      product('phytolamp-wb', 'Фитолампа на прищепке', '1 990 ₽', 'wb', '/demo/lamp.jpg'),
    ],
  },
  {
    id: 'demo-video-headphones',
    title: 'Наушники, в которых слышно библиотеку',
    description:
      'Сравнил с двумя моделями за вдвое дороже. Шумоподавление, микрофон на созвонах и время работы.',
    poster: '/demo/headphones.jpg',
    author: DMITRY,
    views: 8_310,
    likes: 573,
    saves: 401,
    comments: 18,
    createdDaysAgo: 2,
    category: 'tech',
    products: [
      product('headphones-wb', 'Наушники с шумоподавлением', '7 990 ₽', 'wb', '/demo/headphones.jpg'),
      product('case-ozon', 'Жёсткий чехол для наушников', '990 ₽', 'ozon', '/demo/headphones.jpg'),
    ],
  },
  {
    id: 'demo-video-humidifier',
    title: 'Увлажнитель для спальни: 40% без сухого воздуха',
    description:
      'Что важно: объём бака, ночной режим и уровень шума. Замерял телефоном — цифры на экране.',
    poster: '/demo/humidifier.jpg',
    author: ANNA,
    views: 5_120,
    likes: 364,
    saves: 188,
    comments: 12,
    createdDaysAgo: 4,
    category: 'home',
    products: [
      product('humidifier-yandex', 'Увлажнитель воздуха', '3 190 ₽', 'yandex', '/demo/humidifier.jpg'),
      product('filter-ozon', 'Сменный фильтр', '590 ₽', 'ozon', '/demo/humidifier.jpg'),
    ],
  },
  {
    id: 'demo-video-backpack',
    title: 'Городской рюкзак: ноутбук, зонт, бутылка',
    description:
      'Влезает 16-дюймовый ноутбук и бутылка 1 л. Проверяю молнии, спинку и как он ведёт себя в дождь.',
    poster: '/demo/backpack.jpg',
    author: DMITRY,
    views: 2_940,
    likes: 221,
    saves: 143,
    comments: 9,
    createdDaysAgo: 6,
    category: 'fashion',
    products: [
      product('backpack-ozon', 'Городской рюкзак', '4 590 ₽', 'ozon', '/demo/backpack.jpg'),
      product('backpack-kaspi', 'Рюкзак 20 л', '4 290 ₽', 'kaspi', '/demo/backpack.jpg'),
    ],
  },
  {
    id: 'demo-video-cream',
    title: 'Крем с SPF на каждый день',
    description:
      'Без липкости и белого налёта. Показываю текстуру и как он ведёт себя под макияжем.',
    poster: '/demo/cream.jpg',
    author: ANNA,
    views: 1_730,
    likes: 198,
    saves: 267,
    comments: 6,
    createdDaysAgo: 9,
    category: 'beauty',
    products: [product('cream-wb', 'Крем для рук с SPF', '890 ₽', 'wb', '/demo/cream.jpg')],
  },
  {
    id: 'demo-video-yoga',
    title: 'Коврик для йоги, который не скользит',
    description:
      'Тест на скольжение мокрыми руками, толщина и вес. Помещается в рюкзак? Показываю.',
    poster: '/demo/yoga.jpg',
    author: ANNA,
    views: 980,
    likes: 87,
    saves: 64,
    comments: 3,
    createdDaysAgo: 13,
    category: 'sport',
    products: [
      product('yoga-kaspi', 'Коврик для йоги', '2 190 ₽', 'kaspi', '/demo/yoga.jpg'),
      product('yoga-wb', 'Коврик 6 мм', '1 990 ₽', 'wb', '/demo/yoga.jpg'),
    ],
  },
]

/** Лента: все видео, от свежих к старым. */
export const DEMO_FEED: FeedItemData[] = SEED.map((video, index) => ({
  id: video.id,
  // Видеофайла нет: плеер показывает постер, Storage и трафик не нужны
  hlsUrl: null,
  thumbnailUrl: video.poster,
  title: video.title,
  description: video.description,
  eridToken: null,
  ...video.author,
  viewCount: video.views,
  likeCount: video.likes,
  saveCount: video.saves,
  commentCount: video.comments,
  isLiked: index === 0,
  isSaved: index === 2,
  products: video.products,
}))

function toPublicProduct(item: FeedProduct): PublicVideoProduct {
  const numeric = Number(item.price.replace(/[^\d]/g, ''))
  return {
    id: item.id,
    title: item.title,
    price: item.price,
    priceValue: Number.isFinite(numeric) && numeric > 0 ? numeric : null,
    imageUrl: item.imageUrl,
    deeplink: item.deeplink,
    affiliateUrl: null,
    marketplace: item.marketplace ?? null,
    productId: item.productId ?? null,
  }
}

/** Публичная страница видео. */
export const DEMO_PUBLIC_VIDEOS: PublicVideo[] = SEED.map((video, index) => ({
  id: video.id,
  title: video.title,
  description: video.description,
  hlsUrl: null,
  thumbnailUrl: video.poster,
  eridToken: null,
  status: 'published',
  viewCount: video.views,
  createdAt: daysAgo(video.createdDaysAgo),
  ...video.author,
  likeCount: video.likes,
  saveCount: video.saves,
  commentCount: video.comments,
  isLiked: index === 0,
  isSaved: index === 2,
  isOwn: video.author.authorId === DEMO_USER.id,
  products: video.products.map(toPublicProduct),
}))

/* --- Кабинет --- */

export const DEMO_CREATOR_STATS: CreatorStats = {
  totalViews: 20_310,
  totalClicks: 1_748,
  videoCount: 5,
  conversion: 8.6,
}

export const DEMO_MY_VIDEOS: MyVideo[] = [
  {
    id: 'demo-video-lamp',
    title: 'Лампа для рассады, которая реально работает',
    description: 'Три недели под этой лампой — и перцы взошли дружно.',
    status: 'published',
    rejection_reason: null,
    category: 'home',
    hls_url: null,
    thumbnail_url: '/demo/lamp.jpg',
    view_count: 12_480,
    created_at: daysAgo(1),
    updated_at: daysAgo(1),
  },
  {
    id: 'demo-video-humidifier',
    title: 'Увлажнитель для спальни: 40% без сухого воздуха',
    description: 'Что важно: объём бака, ночной режим и уровень шума.',
    status: 'published',
    rejection_reason: null,
    category: 'home',
    hls_url: null,
    thumbnail_url: '/demo/humidifier.jpg',
    view_count: 5_120,
    created_at: daysAgo(4),
    updated_at: daysAgo(4),
  },
  {
    id: 'demo-video-cream',
    title: 'Крем с SPF на каждый день',
    description: 'Без липкости и белого налёта.',
    status: 'published',
    rejection_reason: null,
    category: 'beauty',
    hls_url: null,
    thumbnail_url: '/demo/cream.jpg',
    view_count: 1_730,
    created_at: daysAgo(9),
    updated_at: daysAgo(9),
  },
  {
    id: 'demo-video-yoga',
    title: 'Коврик для йоги, который не скользит',
    description: 'Тест на скольжение мокрыми руками, толщина и вес.',
    status: 'published',
    rejection_reason: null,
    category: 'sport',
    hls_url: null,
    thumbnail_url: '/demo/yoga.jpg',
    view_count: 980,
    created_at: daysAgo(13),
    updated_at: daysAgo(13),
  },
  {
    id: 'demo-video-draft',
    title: 'Подборка для кухни (черновик)',
    description: 'Черновик: ещё не опубликовано.',
    status: 'draft',
    rejection_reason: null,
    category: 'home',
    hls_url: null,
    thumbnail_url: null,
    view_count: 0,
    created_at: daysAgo(0),
    updated_at: daysAgo(0),
  },
]

export const DEMO_SAVED_VIDEOS: SavedVideo[] = [
  {
    videoId: 'demo-video-headphones',
    title: 'Наушники, в которых слышно библиотеку',
    authorName: DMITRY.authorName,
    authorId: DEMO_DMITRY_ID,
    thumbnailUrl: '/demo/headphones.jpg',
    hlsUrl: null,
    savedAt: daysAgo(1),
  },
  {
    videoId: 'demo-video-backpack',
    title: 'Городской рюкзак: ноутбук, зонт, бутылка',
    authorName: DMITRY.authorName,
    authorId: DEMO_DMITRY_ID,
    thumbnailUrl: '/demo/backpack.jpg',
    hlsUrl: null,
    savedAt: daysAgo(3),
  },
]

/** Профиль в том виде, в каком его ждут компоненты комментариев. */
function demoProfile(input: {
  id: string
  display_name: string
  username: string
  avatar_url: string | null
}): NonNullable<Comment['profiles']> {
  return { ...input, bio: null, created_at: daysAgo(30), updated_at: daysAgo(1) }
}
/* --- Комментарии --- */

export const DEMO_COMMENTS: Comment[] = [
  {
    id: 'demo-comment-1',
    video_id: 'demo-video-lamp',
    user_id: DEMO_DMITRY_ID,
    text: 'Взял такую же — рассада реально тянется к ней, а не к окну.',
    created_at: daysAgo(1),
    profiles: demoProfile({
      id: DEMO_DMITRY_ID,
      display_name: 'Дмитрий Орлов',
      username: 'dmitry_orlov',
      avatar_url: '/demo/dmitry.jpg',
    }),
  },
  {
    id: 'demo-comment-2',
    video_id: 'demo-video-lamp',
    user_id: 'demo-viewer-1',
    text: 'А таймер в комплекте? Не нашла в описании.',
    created_at: daysAgo(1),
    profiles: demoProfile({
      id: 'demo-viewer-1',
      display_name: 'Марина',
      username: 'marina_k',
      avatar_url: null,
    }),
  },
  {
    id: 'demo-comment-3',
    video_id: 'demo-video-lamp',
    user_id: DEMO_ANNA_ID,
    text: 'Да, таймер есть — 3/9/12 часов, показываю на 0:24.',
    created_at: daysAgo(1),
    profiles: demoProfile({
      id: DEMO_ANNA_ID,
      display_name: 'Анна Соколова',
      username: 'anna_sokolova',
      avatar_url: '/demo/anna.jpg',
    }),
  },
]

/* --- Поиск --- */

export const DEMO_EXPLORE: ExploreData = {
  videos: SEED.map((video) => ({
    id: video.id,
    title: video.title,
    authorId: video.author.authorId,
    authorName: video.author.authorName,
    authorUsername: video.author.authorUsername,
    category: video.category,
    thumbnailUrl: video.poster,
    hlsUrl: null,
    viewCount: video.views,
  })),
  products: SEED.flatMap((video) =>
    video.products.map<ExploreProduct>((item) => ({
      id: item.id,
      title: item.title,
      price: item.price,
      imageUrl: item.imageUrl,
      deeplink: item.deeplink,
      affiliateUrl: null,
      marketplace: item.marketplace ?? null,
      productId: item.productId ?? null,
    }))
  ),
  categories: [
    { id: 'home', label: 'Дом' },
    { id: 'tech', label: 'Технологии' },
    { id: 'fashion', label: 'Мода' },
    { id: 'beauty', label: 'Красота' },
    { id: 'sport', label: 'Спорт' },
  ],
}

/* --- Профили и подписки --- */

export const DEMO_AUTHOR_STATS: Record<string, AuthorStats> = {
  [DEMO_ANNA_ID]: { followers: 1_284, following: 42, videos: 4 },
  [DEMO_DMITRY_ID]: { followers: 863, following: 15, videos: 2 },
}

/** Публичные профили авторов для страницы `/profile/[id]`. */
export interface DemoAuthor {
  id: string
  displayName: string
  username: string
  avatarUrl: string | null
  bio: string | null
}

export const DEMO_AUTHORS: Record<string, DemoAuthor> = {
  [DEMO_ANNA_ID]: {
    id: DEMO_ANNA_ID,
    displayName: 'Анна Соколова',
    username: 'anna_sokolova',
    avatarUrl: '/demo/anna.jpg',
    bio: 'Дом, растения и техника для быта. Проверяю всё на себе и показываю, что реально работает.',
  },
  [DEMO_DMITRY_ID]: {
    id: DEMO_DMITRY_ID,
    displayName: 'Дмитрий Орлов',
    username: 'dmitry_orlov',
    avatarUrl: '/demo/dmitry.jpg',
    bio: 'Гаджеты, звук и рюкзаки. Сравниваю с тем, что дороже, и не советую лишнего.',
  },
}

/** Видео автора в виде, который ждёт страница профиля. */
export function demoAuthorVideos(
  authorId: string
): Array<{ id: string; title: string; thumbnail_url: string | null; status: string }> {
  return DEMO_FEED.filter((video) => video.authorId === authorId).map((video) => ({
    id: video.id,
    title: video.title,
    thumbnail_url: video.thumbnailUrl ?? null,
    status: 'published',
  }))
}

export const DEMO_FOLLOWING_FEED: FeedItemData[] = DEMO_FEED.filter(
  (video) => video.authorId === DEMO_DMITRY_ID
)

/* --- Аналитика и безопасность --- */

export const DEMO_PRODUCT_CLICKS: ProductClicksStats = {
  days: 30,
  total: 1_748,
  items: [
    {
      productId: 'lamp-ozon',
      title: 'Лампа для рассады',
      marketplace: 'ozon',
      clicks: 812,
      lastClickedAt: daysAgo(0),
    },
    {
      productId: 'phytolamp-wb',
      title: 'Фитолампа на прищепке',
      marketplace: 'wb',
      clicks: 476,
      lastClickedAt: daysAgo(1),
    },
    {
      productId: 'humidifier-yandex',
      title: 'Увлажнитель воздуха',
      marketplace: 'yandex',
      clicks: 298,
      lastClickedAt: daysAgo(2),
    },
    {
      productId: 'cream-wb',
      title: 'Крем для рук с SPF',
      marketplace: 'wb',
      clicks: 162,
      lastClickedAt: daysAgo(5),
    },
  ],
}

export const DEMO_AUTH_EVENTS: AuthEvent[] = [
  {
    id: 'demo-auth-1',
    eventType: 'login',
    success: true,
    reason: null,
    device: 'Chrome · Windows',
    ip: '203.0.113.5',
    createdAt: daysAgo(0),
  },
  {
    id: 'demo-auth-2',
    eventType: 'login',
    success: true,
    reason: null,
    device: 'Safari · iOS',
    ip: '198.51.100.24',
    createdAt: daysAgo(2),
  },
  {
    id: 'demo-auth-3',
    eventType: 'login',
    success: false,
    reason: 'bad_credentials',
    device: 'Firefox · Linux',
    ip: '192.0.2.77',
    createdAt: daysAgo(3),
  },
  {
    id: 'demo-auth-4',
    eventType: 'reset',
    success: true,
    reason: null,
    device: 'Chrome · macOS',
    ip: '203.0.113.5',
    createdAt: daysAgo(6),
  },
]
