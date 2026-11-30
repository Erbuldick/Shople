import { serializeJsonLd } from '@/lib/structured-data'

/**
 * JSON-LD на странице.
 *
 * `dangerouslySetInnerHTML` здесь обязателен (React не умеет рендерить
 * `<script>`-содержимое иначе), поэтому данные проходят через
 * `serializeJsonLd`: `<`, `>`, `&` заменяются на `\uXXXX`, и UGC-название
 * не может закрыть тег.
 */
export default function JsonLd({ data }: { data: unknown }) {
  return (
    <script
      type="application/ld+json"
      // eslint-disable-next-line react/no-danger
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
    />
  )
}
