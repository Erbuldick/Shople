import type { Metadata } from "next";
import { DM_Sans, Manrope } from "next/font/google";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import NavContainer from "@/components/navigation/NavContainer";
import { getCurrentUser } from "@/lib/auth/current-user";
import { SITE_URL } from "@/lib/site";
import "@/styles/globals.css";

const dmSans = DM_Sans({
  subsets: ["latin-ext"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-dm-sans",
  display: "swap",
});

const manrope = Manrope({
  subsets: ["cyrillic", "latin"],
  weight: ["200", "300", "400", "500", "600", "700", "800"],
  variable: "--font-manrope",
  display: "swap",
});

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
      }
    }
  } catch (error) {
    console.warn('Failed to get user:', error)
  }

  return (
    <html lang="ru" className="dark" data-scroll-behavior="smooth" suppressHydrationWarning>
      <body
        className={`${dmSans.variable} ${manrope.variable} antialiased`}
        suppressHydrationWarning
      >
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
