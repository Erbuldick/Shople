'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

export interface SelectOption {
  value: string
  label: string
}

interface SelectProps {
  value: string
  onChange: (value: string) => void
  options: SelectOption[]
  id?: string
  disabled?: boolean
  ariaLabel?: string
  placeholder?: string
}

/**
 * Тёмный селект в стиле сайта.
 * Нативный <select> не даёт стилизовать список и поворот стрелки,
 * поэтому рисуем свой: кнопка + список, с клавиатурой и закрытием по клику вне.
 */
export default function Select({
  value,
  onChange,
  options,
  id,
  disabled = false,
  ariaLabel,
  placeholder = 'Выберите',
}: SelectProps) {
  const [open, setOpen] = useState(false)
  const [highlighted, setHighlighted] = useState<number>(-1)
  const rootRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLUListElement>(null)

  const selected = options.find((o) => o.value === value)
  const selectedIndex = options.findIndex((o) => o.value === value)

  const close = useCallback(() => {
    setOpen(false)
    setHighlighted(-1)
  }, [])

  // Закрытие по клику вне и по Escape.
  // Escape, нажатый при фокусе на кнопке, перехватывает onKeyDown и гасит
  // всплытие — иначе он же закрывал модалку с несохранёнными правками.
  useEffect(() => {
    if (!open) return

    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        close()
      }
    }

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }

    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('touchstart', onPointerDown)
    document.addEventListener('keydown', onKey)

    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('touchstart', onPointerDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, close])

  // Прокрутка к подсвеченному пункту
  useEffect(() => {
    if (!open || highlighted < 0) return
    const list = listRef.current
    const item = list?.children[highlighted] as HTMLElement | undefined
    item?.scrollIntoView({ block: 'nearest' })
  }, [open, highlighted])

  const openList = () => {
    if (disabled) return
    setOpen(true)
    setHighlighted(selectedIndex >= 0 ? selectedIndex : 0)
  }

  const pick = (index: number) => {
    const option = options[index]
    if (!option) return
    onChange(option.value)
    close()
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return

    if (!open) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        openList()
      }
      return
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setHighlighted((i) => Math.min(i + 1, options.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setHighlighted((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      pick(highlighted)
    } else if (e.key === 'Escape') {
      // stopPropagation: иначе Escape закрыл бы и модалку с несохранёнными правками
      e.preventDefault()
      e.stopPropagation()
      close()
    } else if (e.key === 'Tab') {
      close()
    }
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        id={id}
        onClick={() => (open ? close() : openList())}
        onKeyDown={onKeyDown}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        className="fade-input w-full text-left pr-10 flex items-center justify-between disabled:opacity-50"
      >
        <span className={selected && selected.value ? 'text-white' : 'text-white/40'}>
          {selected ? selected.label : placeholder}
        </span>

        {/* Стрелка с отступом; поворачивается при открытии */}
        <svg
          className={`pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40 transition-transform duration-200 ${
            open ? 'rotate-180' : ''
          }`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {open && (
        <ul
          ref={listRef}
          role="listbox"
          aria-label={ariaLabel}
          className="absolute z-50 mt-2 w-full max-h-60 overflow-y-auto rounded-xl bg-[#222] border border-white/10 shadow-2xl py-1"
        >
          {options.map((option, index) => {
            const isSelected = option.value === value
            const isHighlighted = index === highlighted

            return (
              <li
                key={option.value || 'none'}
                role="option"
                aria-selected={isSelected}
                onMouseEnter={() => setHighlighted(index)}
                onClick={() => pick(index)}
                className={`px-4 py-2.5 text-sm cursor-pointer transition-colors ${
                  isSelected
                    ? 'text-[var(--accent)] font-medium'
                    : isHighlighted
                      ? 'bg-white/10 text-white'
                      : 'text-white/70'
                }`}
              >
                {option.label}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
