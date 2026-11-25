export interface VideoCategory {
  id: string
  label: string
}

/** Допустимые категории видео. Значения хранятся в `videos.category`. */
export const VIDEO_CATEGORIES: VideoCategory[] = [
  { id: 'fashion', label: 'Мода' },
  { id: 'beauty', label: 'Красота' },
  { id: 'tech', label: 'Технологии' },
  { id: 'sport', label: 'Спорт' },
  { id: 'food', label: 'Еда' },
  { id: 'home', label: 'Дом' },
  { id: 'travel', label: 'Путешествия' },
]

const BY_ID = new Map(VIDEO_CATEGORIES.map((c) => [c.id, c]))

export function isKnownCategory(id: string | null | undefined): boolean {
  return !!id && BY_ID.has(id)
}

export function categoryLabel(id: string | null | undefined): string | null {
  if (!id) return null
  return BY_ID.get(id)?.label ?? null
}
