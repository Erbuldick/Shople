import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isDemoMode } from "@/lib/demo/mode";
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
  // Демо-режим: пользователь фиксированный, сессии нет
  if (isDemoMode()) {
    return <CreatorStudioLayout>{children}</CreatorStudioLayout>;
  }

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
