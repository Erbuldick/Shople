import { absoluteUrl, resolveSiteUrl } from './site'
import type { NormalizedProduct } from './video-mapping'

/**
 * Структурированные данные страницы видео (schema.org).
 *
 * Витрина Shople — это видео с товарами, поэтому в разметку уходят оба типа:
 * `VideoObject` (что за ролик) и `Product` (что можно купить). Поисковики
 * показывают такую страницу расширенным сниппетом, а маркетплейсы читают
 * `Product` как обычную товарную карточку.
 */

export interface VideoJsonLdInput {
  id: string
  title: string
  description?: string | null
  hlsUrl?: string | null
  thumbnailUrl?: string | null
  /** ISO-дата публикации */
  createdAt: string
  products?: Array<Pick<NormalizedProduct, 'title' | 'imageUrl' | 'deeplink' | 'priceValue'>>
}

type JsonLdNode = Record<string, unknown>

/** Цена для schema.org — строка с двумя знаками, точка как разделитель. */
function offerPrice(value: number): string {
  return value.toFixed(2)
}

/**
 * Экранирование сериализованного JSON-LD.
 *
 * Название и описание приходят от автора. Без замены последовательность
 * `</script>` внутри строки закрыла бы тег раньше времени и позволила бы
 * внедрить разметку. `\u003c` в JSON — та же строка, но безопасная.
 */
export function escapeJsonLd(json: string): string {
  return json
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
}

function withoutEmpty(node: JsonLdNode): JsonLdNode {
  return Object.fromEntries(Object.entries(node).filter(([, value]) => value !== undefined && value !== null))
}

/** `Product` для одного товара видео. Без цены `offers` не добавляем. */
export function buildProductJsonLd(
  product: Pick<NormalizedProduct, 'title' | 'imageUrl' | 'deeplink' | 'priceValue'>,
  siteUrl: string = resolveSiteUrl()
): JsonLdNode {
  const url = product.deeplink ? absoluteUrl(product.deeplink, siteUrl) : undefined
  const image = product.imageUrl ? absoluteUrl(product.imageUrl, siteUrl) : undefined

  const offers =
    product.priceValue !== null && product.priceValue !== undefined
      ? withoutEmpty({
          '@type': 'Offer',
          price: offerPrice(product.priceValue),
          priceCurrency: 'RUB',
          availability: 'https://schema.org/InStock',
          url,
        })
      : undefined

  return withoutEmpty({
    '@type': 'Product',
    name: product.title,
    image,
    url,
    offers,
  })
}

/** `VideoObject` + товары одним `@graph`. */
export function buildVideoJsonLd(
  video: VideoJsonLdInput,
  siteUrl: string = resolveSiteUrl()
): JsonLdNode {
  const url = absoluteUrl(`/video/${video.id}`, siteUrl)
  const thumbnail = video.thumbnailUrl ? absoluteUrl(video.thumbnailUrl, siteUrl) : undefined
  const content = video.hlsUrl ? absoluteUrl(video.hlsUrl, siteUrl) : undefined

  const videoNode = withoutEmpty({
    '@type': 'VideoObject',
    '@id': `${url}#video`,
    name: video.title,
    description: video.description?.trim() || video.title,
    thumbnailUrl: thumbnail ? [thumbnail] : undefined,
    uploadDate: video.createdAt,
    contentUrl: content,
    url,
    isFamilyFriendly: true,
    publisher: withoutEmpty({
      '@type': 'Organization',
      name: 'Shople',
      url: siteUrl,
    }),
  })

  const products = (video.products ?? []).map((product) => buildProductJsonLd(product, siteUrl))

  return {
    '@context': 'https://schema.org',
    '@graph': products.length > 0 ? [videoNode, ...products] : [videoNode],
  }
}

/** Готовая строка для `<script type="application/ld+json">`. */
export function serializeJsonLd(data: unknown): string {
  return escapeJsonLd(JSON.stringify(data))
}
