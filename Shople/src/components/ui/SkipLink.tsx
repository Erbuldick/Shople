/**
 * Ссылка «К основному содержимому».
 *
 * Нужна клавиатуре: без неё каждый переход начинается с обхода сайдбара
 * (навигация, вход, список разделов). Видна только при фокусе — иначе это
 * лишняя строка на экране.
 */
export default function SkipLink({ href = '#main-content' }: { href?: string }) {
  return (
    <a
      href={href}
      data-testid="skip-link"
      className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-xl focus:bg-[var(--accent)] focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white focus:outline-none focus:ring-2 focus:ring-white/60"
    >
      К основному содержимому
    </a>
  )
}
