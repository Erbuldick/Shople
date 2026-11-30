import Link from 'next/link'
import type { ProductClicks, ProductClicksStats } from '@/lib/api/analytics'
import { marketplaceTheme } from '@/lib/marketplace-theme'

interface ProductClicksCardProps {
  /** `null` — данные не загрузились, показываем мягкую ошибку. */
  stats: ProductClicksStats | null
  /** Сколько строк показывать; остальное — за ссылкой на все видео. */
  limit?: number
}

function formatNumber(value: number): string {
  return value.toLocaleString('ru-RU')
}

function formatDate(value: string | null): string {
  if (!value) return ''

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''

  return date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })
}

/**
 * Переходы в магазины по товарам — то, ради чего автор вообще выкладывает
 * ролики. Раньше на дашборде была только общая цифра кликов, по которой нельзя
 * понять, какой товар работает.
 *
 * Строка = товар: брендовый цвет маркетплейса, название, число переходов,
 * доля от всех и дата последнего перехода. Полоска доли — подсказка, но не
 * единственный носитель смысла: число всегда написано.
 */
export default function ProductClicksCard({ stats, limit = 5 }: ProductClicksCardProps) {
  if (!stats) {
    return (
      <div className="fade-card p-5" data-testid="product-clicks">
        <h2 className="text-lg text-white/90 mb-1">Переходы в магазины</h2>
        <p className="text-sm text-white/40">
          Не удалось загрузить статистику. Обновите страницу позже.
        </p>
      </div>
    )
  }

  const items: ProductClicks[] = stats.items.slice(0, limit)
  const max = items.reduce((acc, item) => Math.max(acc, item.clicks), 0)

  return (
    <section className="fade-card p-5" data-testid="product-clicks" aria-labelledby="product-clicks-title">
      <div className="flex items-baseline justify-between gap-2 mb-1">
        <h2 id="product-clicks-title" className="text-lg text-white/90">
          Переходы в магазины
        </h2>
        <span className="text-xs text-white/35">за {stats.days} дней</span>
      </div>

      {stats.total === 0 ? (
        <p className="text-sm text-white/40">
          Пока ни одного перехода. Они появятся, когда зрители нажмут «Купить»
          в ваших видео.
        </p>
      ) : (
        <>
          <p className="text-sm text-white/45 mb-4">
            {formatNumber(stats.total)} {stats.total === 1 ? 'переход' : 'переходов'} по товарам
          </p>

          <ul className="space-y-3">
            {items.map((item) => {
              const theme = marketplaceTheme(item.marketplace)
              const share = max > 0 ? Math.round((item.clicks / max) * 100) : 0
              const clickedAt = formatDate(item.lastClickedAt)

              return (
                <li key={item.productId} data-testid="product-clicks-row" className="space-y-1.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      aria-hidden="true"
                      className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                      style={{ background: theme.accent }}
                    />
                    <span className="text-xs flex-shrink-0" style={{ color: theme.text }}>
                      {theme.label}
                    </span>
                    <span className="text-sm text-white/85 truncate min-w-0 flex-1">
                      {item.title}
                    </span>
                    <span className="text-sm font-medium text-white tabular-nums flex-shrink-0">
                      {formatNumber(item.clicks)}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 pl-3.5">
                    <div className="h-1 flex-1 rounded-full bg-white/[0.06] overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${share}%`, background: theme.accent }}
                      />
                    </div>
                    {clickedAt && (
                      <span className="text-[11px] text-white/30 flex-shrink-0">
                        последний {clickedAt}
                      </span>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>

          {stats.items.length > limit && (
            <Link
              href="/profile/videos"
              className="inline-block mt-4 text-xs text-[var(--accent)] hover:underline"
            >
              Ещё {stats.items.length - limit} товар(ов) — смотреть в видео
            </Link>
          )}
        </>
      )}
    </section>
  )
}
