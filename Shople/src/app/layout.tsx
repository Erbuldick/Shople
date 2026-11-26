import type { Metadata } from "next";
import { DM_Sans, Manrope } from "next/font/google";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import NavContainer from "@/components/navigation/NavContainer";
import { createClient } from "@/lib/supabase/server";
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
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL ||
      (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'https://shople.onrender.com')
  ),
  title: "Shople - Video Marketplace",
  description: "Shoppable video marketplace with short vertical videos",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Получаем текущего пользователя для навигации
  let user = null
  try {
    const supabase = await createClient()
    if (supabase) {
      const { data: { user: authUser } } = await supabase.auth.getUser()
      if (authUser) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('display_name, username')
          .eq('id', authUser.id)
          .maybeSingle()

        user = {
          name:
            profile?.display_name ||
            authUser.user_metadata.display_name ||
            authUser.email?.split('@')[0] ||
            'Пользователь',
          id: authUser.id,
          username: profile?.username ?? null,
        }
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
