"use client";
// The page title, taken from the menu item for this address. It is always the same, so a page can show it at once
// (before any data is read) and only the content below waits.
import { usePathname } from "next/navigation";
import { useT } from "@/components/i18n/I18nProvider";
import { navKeyFor } from "@/components/layout/Sidebar";
import { PageHeader } from "@/components/ui/PageHeader";

export function NavTitle({ fallback, action }: { fallback: string; action?: React.ReactNode }) {
  const t = useT();
  const key = navKeyFor(usePathname());
  return <PageHeader title={key ? t(`nav.${key}`) : fallback} action={action} />;
}
