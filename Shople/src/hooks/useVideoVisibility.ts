import { useEffect, useRef, useState } from 'react'

/**
 * Отслеживает, виден ли элемент в кадре (порог 0.6).
 *
 * Колбэки и наблюдатель намеренно не пересоздаются при каждом рендере:
 * иначе IntersectionObserver пересоздавался бы на любое изменение состояния
 * плеера, а onVisible/onHidden могли срабатывать повторно и дёргать видео.
 */
export function useVideoVisibility(onVisible: () => void, onHidden: () => void) {
  const ref = useRef<HTMLDivElement>(null)
  const [isVisible, setIsVisible] = useState(false)

  // Актуальные колбэки без пересоздания наблюдателя
  const onVisibleRef = useRef(onVisible)
  const onHiddenRef = useRef(onHidden)

  useEffect(() => {
    onVisibleRef.current = onVisible
    onHiddenRef.current = onHidden
  })

  useEffect(() => {
    const element = ref.current
    if (!element) return

    let visible = false

    const observer = new IntersectionObserver(
      ([entry]) => {
        const next = entry.isIntersecting
        // Не дублируем события: плееру важен только переход состояния
        if (next === visible) return

        visible = next
        setIsVisible(next)
        if (next) onVisibleRef.current()
        else onHiddenRef.current()
      },
      { threshold: 0.6 }
    )

    observer.observe(element)

    return () => observer.disconnect()
  }, [])

  return { ref, isVisible }
}
