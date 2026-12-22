"use client";
// What shows the instant a menu item is clicked, until the page's data arrives: the page's real title (it is always the
// same, so there is nothing to wait for) and a small Windows-style dots animation. No grey placeholder boxes.
import { usePathname } from "next/navigation";
import { useT } from "@/components/i18n/I18nProvider";
import { navKeyFor } from "@/components/layout/Sidebar";
import { DotsLoader } from "@/components/ui/DotsLoader";

export function RouteLoading({ fullBleed = false }: { fullBleed?: boolean }) {
  const t = useT();
  const key = navKeyFor(usePathname());
  const title = key ? t(`nav.${key}`) : null;
  return (
    <div role="status" aria-busy="true" aria-label={title ? `Loading ${title}` : "Loading"}
      {...(fullBleed ? { "data-fullbleed": "" } : {})}
      className={fullBleed ? "flex h-full min-h-[460px] flex-col overflow-hidden pt-8 md:pt-7" : "flex min-h-[60vh] flex-col"}>
      {title ? (
        <header className={fullBleed ? "border-b border-line px-6 py-4" : "mb-5"}>
          <h1 className="text-[clamp(26px,3vw,34px)] leading-tight text-ink">{title}</h1>
        </header>
      ) : null}
      <div className="grid flex-1 place-items-center py-16"><DotsLoader /></div>
    </div>
  );
}
