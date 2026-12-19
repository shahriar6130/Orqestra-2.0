import type { ReactNode } from "react";

function BrandMark({ brand, className = "" }: { brand?: { name: string; logoUrl?: string }; className?: string }) {
  if (!brand) {
    return (
      <div className={`flex items-center gap-3 ${className}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand-mark.png" alt="" className="size-12 object-contain" />
        <span className="font-display text-[27px] font-semibold tracking-[-0.045em]">Orqestra</span>
      </div>
    );
  }
  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      {brand.logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={brand.logoUrl} alt="" className="h-10 max-w-28 object-contain" />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src="/brand-mark.png" alt="" className="size-8 object-contain" />
      )}
      <span className="text-[15px] font-semibold">{brand.name}</span>
    </div>
  );
}

export function BrandPanel({
  brand,
  children,
  side = "left",
  className = "",
  compact = false,
}: {
  brand?: { name: string; logoUrl?: string };
  children?: ReactNode;
  compact?: boolean;
  side?: "left" | "right" | "bottom";
  className?: string;
}) {
  if (side === "bottom") {
    return (
      <div data-brand-art aria-hidden className={`panel-in-bottom pointer-events-none relative isolate mt-auto h-[132px] w-full overflow-hidden md:h-[176px] ${className}`}>
        <div className="office-brand-backdrop absolute inset-0" />
      </div>
    );
  }

  const right = side === "right";
  return (
    <aside data-brand-art className={`${right ? "panel-in-right" : "panel-in"} relative isolate flex ${compact ? "min-h-24" : children ? "min-h-[200px]" : "min-h-28"} flex-col overflow-hidden text-white md:min-h-dvh ${className}`}>
      <div aria-hidden className="office-brand-backdrop absolute inset-0 -z-10" />
      <div className="flex flex-1 flex-col justify-between gap-5 p-8 md:p-12 md:pt-16">
        <BrandMark brand={brand} className={right ? (brand ? "md:pl-[18%]" : "md:ml-[18%]") : ""} />
        {children ? <div className={`${compact ? "max-md:hidden" : ""} pb-6 md:pb-[14vh] ${right ? "md:pl-[18%]" : "md:pr-[18%]"}`}>{children}</div> : null}
      </div>
    </aside>
  );
}

/** Size for the big headline so short names are huge and long ones still fit. */
export function headlineSize(text: string): string {
  const n = text.length;
  if (n <= 8) return "text-[clamp(34px,4vw,56px)] leading-tight";
  if (n <= 14) return "text-[clamp(32px,4vw,50px)] leading-tight";
  if (n <= 22) return "text-[clamp(30px,3vw,42px)] leading-tight";
  return "text-[32px] leading-tight";
}
