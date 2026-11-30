import type { Metadata } from "next";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import NavContainer from "@/components/navigation/NavContainer";
import { getCurrentUser } from "@/lib/auth/current-user";
import { SITE_URL } from "@/lib/site";
// Шрифты лежат в npm-пакете и собираются вместе с приложением: next/font/google
// качал их с fonts.gstatic.com при каждой холодной сборке, а в сети без доступа
// к этому домену каждая компиляция ждала таймауты и подставляла фолбэки.
import "@fontsource-variable/manrope";
import "@fontsource-variable/dm-sans";
import "@/styles/globals.css";

export const metadata: Metadata = {
  // Один источник адреса: метаданные, sitemap и JSON-LD не расходятся
  metadataBase: new URL(SITE_URL),
  title: "Shople - Video Marketplace",
  description: "Shoppable video marketplace with short vertical videos",
  applicationName: "Shople",
  openGraph: {
    type: "website",
    siteName: "Shople",
    locale: "ru_RU",
    title: "Shople - Video Marketplace",
    description: "Короткие видео с товарами маркетплейсов: смотришь — покупаешь",
  },
  robots: { index: true, follow: true },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Получаем текущего пользователя для навигации (React-cache: один вызов на запрос)
  let user = null
  try {
    const currentUser = await getCurrentUser()
    if (currentUser) {
      user = {
        name: currentUser.name,
        id: currentUser.id,
        username: currentUser.username,
        avatarUrl: currentUser.avatarUrl,
      }
    }
  } catch (error) {
    console.warn('Failed to get user:', error)
  }

  return (
    <html lang="ru" className="dark" data-scroll-behavior="smooth" suppressHydrationWarning>
      <body className="antialiased" suppressHydrationWarning>
        <ErrorBoundary>
          <NavContainer
            user={user}
          >
            {children}
          </NavContainer>
        </ErrorBoundary>
      </body>
    </html>
  );
}
