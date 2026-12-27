import type { ReactNode } from 'react'
import type { MarketplaceGroup } from '@/lib/product-groups'
import { marketplaceGroupLabel } from '@/lib/product-groups'
import { marketplaceTheme } from '@/lib/marketplace-theme'

interface MarketplaceCloudProps {
  group: MarketplaceGroup<unknown>
  children: ReactNode
  className?: string
}

/**
 * «Облачко» маркетплейса: бейдж с точкой, названием и счётчиком, внутри — товары.
 *
 * Цвет — подсказка, но не единственный носитель смысла: название всегда
 * написано текстом (WCAG 1.4.1). Облачко рисуется всегда, даже для одного
 * товара — так требует владелец, чтобы карточка не «терялась» среди чужих.
 */
export default function MarketplaceCloud({ group, children, className = '' }: MarketplaceCloudProps) {
  const theme = marketplaceTheme(group.marketplace)
  const label = marketplaceGroupLabel(group)

  return (
    <section
      role="group"
      aria-label={label}
      data-testid="marketplace-cloud"
      data-marketplace={group.marketplace ?? 'unknown'}
      className={`rounded-3xl border p-2.5 ${className}`}
      style={{ background: theme.background, borderColor: theme.border }}
    >
      <div className="flex items-center gap-1.5 px-1 pb-2">
        <span
          aria-hidden="true"
          className="w-1.5 h-1.5 rounded-full flex-shrink-0"
          style={{ background: theme.accent }}
        />
        <span
          className="text-[11px] font-semibold uppercase tracking-wide truncate"
          style={{ color: theme.text }}
        >
          {theme.label}
        </span>
        <span aria-hidden="true" className="text-[11px]" style={{ color: theme.text, opacity: 0.7 }}>
          · {group.items.length}
        </span>
      </div>

      <div className="space-y-2">{children}</div>
    </section>
  )
}
