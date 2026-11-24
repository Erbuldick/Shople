import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import ProfileSidebar from "@/components/auth/ProfileSidebar";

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

  if (!supabase) {
    // Демо режим без auth
    return <ProfileSidebar>{children}</ProfileSidebar>;
  }

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  return <ProfileSidebar>{children}</ProfileSidebar>;
}
