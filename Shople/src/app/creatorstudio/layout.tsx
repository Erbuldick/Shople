import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import CreatorStudioLayout from "@/components/auth/CreatorStudioLayout";

export const metadata: Metadata = {
  title: "Creator Studio — Shople",
  description: "Управление видео и товарами",
};

export default async function CreatorStudioRootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Demo mode when Supabase is not configured
  const supabase = await createClient()

  if (!supabase) {
    // Show demo content without auth check
    return <CreatorStudioLayout>{children}</CreatorStudioLayout>;
  }

  // Production mode — check auth
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  return <CreatorStudioLayout>{children}</CreatorStudioLayout>;
}
