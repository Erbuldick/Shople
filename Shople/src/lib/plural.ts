/**
 * Русские числительные формы.
 *
 * В интерфейсе было «5 товара», «21 просмотров» и «2 комментариев» —
 * правила склонения повторялись в каждом компоненте по-своему.
 * Здесь одно место, где они описаны верно.
 */

export type PluralForms = readonly [one: string, few: string, many: string]

/**
 * Форма слова для числа.
 *
 *   plural(1, ['просмотр', 'просмотра', 'просмотров']) → 'просмотр'
 *   plural(3, [...]) → 'просмотра'
 *   plural(11, [...]) → 'просмотров'
 */
export function plural(count: number, forms: PluralForms): string {
  const abs = Math.abs(Math.trunc(count))
  // 11–14 всегда «много», даже если последняя цифра 1–4
  const tail2 = abs % 100
  if (tail2 >= 11 && tail2 <= 14) return forms[2]

  const tail = abs % 10
  if (tail === 1) return forms[0]
  if (tail >= 2 && tail <= 4) return forms[1]
  return forms[2]
}

/** «5 товаров», «1 просмотр», «21 комментарий». */
export function pluralize(count: number, forms: PluralForms): string {
  return `${count} ${plural(count, forms)}`
}

export const PLURAL_FORMS = {
  views: ['просмотр', 'просмотра', 'просмотров'],
  products: ['товар', 'товара', 'товаров'],
  comments: ['комментарий', 'комментария', 'комментариев'],
  videos: ['видео', 'видео', 'видео'],
  subscribers: ['подписчик', 'подписчика', 'подписчиков'],
} as const satisfies Record<string, PluralForms>
