import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { fetchPublicVideo } from '@/lib/api/video'
import { buildVideoJsonLd } from '@/lib/structured-data'
import JsonLd from '@/components/seo/JsonLd'
import PublicVideoPage from '@/components/video/PublicVideoPage'

interface PageProps {
  params: Promise<{ id: string }>
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params
  const video = await fetchPublicVideo(id)

  if (!video) {
    return {
      title: 'Видео не найдено — Shople',
      description: 'Это видео недоступно или было удалено',
    }
  }

  const title = `«${video.title}» — Shople`
  const description =
    video.description?.slice(0, 160) ||
    `Смотрите видео от ${video.authorName ?? 'автора'} на Shople`

  // OG-картинку отдаём через собственный роут: абсолютный URL нужен мессенджерам
  const ogImage = video.thumbnailUrl
    ? video.thumbnailUrl
    : '/og-default.png'

  return {
    title,
    description,
    alternates: { canonical: `/video/${video.id}` },
    openGraph: {
      title,
      description,
      type: 'video.other',
      url: `/video/${video.id}`,
      images: [{ url: ogImage, width: 1200, height: 630, alt: video.title }],
      ...(video.hlsUrl ? { videos: [{ url: video.hlsUrl }] } : {}),
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [ogImage],
    },
  }
}

export default async function VideoPage({ params }: PageProps) {
  const { id } = await params
  const video = await fetchPublicVideo(id)

  if (!video) {
    notFound()
  }

  // Разметка для поиска и маркетплейсов: видео + товары одним @graph
  const jsonLd = buildVideoJsonLd({
    id: video.id,
    title: video.title,
    description: video.description,
    hlsUrl: video.hlsUrl,
    thumbnailUrl: video.thumbnailUrl,
    createdAt: video.createdAt,
    products: video.products.map((product) => ({
      title: product.title,
      imageUrl: product.imageUrl,
      deeplink: product.deeplink,
      priceValue: product.priceValue,
    })),
  })

  return (
    <>
      <JsonLd data={jsonLd} />
      <PublicVideoPage video={video} />
    </>
  )
}
