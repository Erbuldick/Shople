import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Личный кабинет — Shople",
  description: "Управление видео и товарами",
};

export default async function ProfileLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();

  // Демо-режим без Supabase: пускаем без проверки
  if (!supabase) {
    return <>{children}</>;
  }

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // Навигация живёт в NavContainer — здесь только контент
  return <>{children}</>;
}
