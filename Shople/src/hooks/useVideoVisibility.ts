import { useEffect, useRef, useState } from 'react'

export function useVideoVisibility(onVisible: () => void, onHidden: () => void) {
  const ref = useRef<HTMLDivElement>(null)
  const [isVisible, setIsVisible] = useState(false)

  useEffect(() => {
    const element = ref.current
    if (!element) return

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          if (!isVisible) {
            setIsVisible(true)
            onVisible()
          }
        } else {
          if (isVisible) {
            setIsVisible(false)
            onHidden()
          }
        }
      },
      { threshold: 0.6 }
    )

    observer.observe(element)

    return () => observer.disconnect()
  }, [onHidden, onVisible, isVisible])

  return { ref, isVisible }
}
