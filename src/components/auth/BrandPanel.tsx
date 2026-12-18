// The bold colour panel with an organic edge, used on the welcome and sign-in screens
// (design.md 6, "brand panel"). Presentational only. Owner: Person A.
import type { ReactNode } from "react";

function BrandMark({ brand, className = "" }: { brand?: { name: string; logoUrl?: string }; className?: string }) {
  if (!brand) {
    return (
      <div className={`flex items-center gap-3 ${className}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand-mark.png" alt="" className="size-9 object-contain brightness-0 invert" />
        <span className="font-display text-[24px] text-white">Orqestra</span>
      </div>
    );
  }
  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      {brand.logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={brand.logoUrl} alt="" className="size-8 rounded-full object-cover" />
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
}: {
  brand?: { name: string; logoUrl?: string };
  children?: ReactNode;
  side?: "left" | "right" | "bottom";
  className?: string;
}) {
  if (side === "bottom") {
    return (
      <div data-brand-art aria-hidden className={`panel-in-bottom pointer-events-none relative isolate mt-auto h-[132px] w-full overflow-hidden md:h-[176px] ${className}`}>
        {/* The shape: a flat colour horizon rising along the bottom with a soft, hand-drawn wave. */}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 -z-10 h-full w-full">
          <path d="M0 28C22 6 48 34 74 14C87 4 95 12 100 20V100H0Z" fill="var(--color-brand)" />
        </svg>
      </div>
    );
  }

  const right = side === "right";
  return (
    <aside data-brand-art className={`${right ? "panel-in-right" : "panel-in"} relative isolate flex ${children ? "min-h-[200px]" : "min-h-28"} flex-col overflow-hidden text-on-action md:min-h-dvh ${className}`}>
      {/* The shape: a flat colour with a soft, hand-drawn inner edge. */}
      <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className={`absolute inset-0 -z-10 h-full w-full ${right ? "-scale-x-100" : ""}`}>
        <path d="M0 0H84C98 8 91 30 95.5 48C100 68 87 90 73 100H0Z" fill="var(--color-brand)" />
      </svg>

      <div className="flex flex-1 flex-col justify-between p-8 md:p-14 md:pt-16">
        <BrandMark brand={brand} className={right ? (brand ? "md:pl-[18%]" : "md:ml-[18%]") : ""} />
        {children ? <div className={`pb-6 md:pb-24 ${right ? "md:pl-[18%]" : "md:pr-[18%]"}`}>{children}</div> : null}
      </div>
    </aside>
  );
}

/** Size for the big headline so short names are huge and long ones still fit. */
export function headlineSize(text: string): string {
  const n = text.length;
  if (n <= 8) return "text-[88px] leading-[0.95]";
  if (n <= 14) return "text-[68px] leading-[1]";
  if (n <= 22) return "text-[52px] leading-[1.05]";
  return "text-[40px] leading-[1.1]";
}
