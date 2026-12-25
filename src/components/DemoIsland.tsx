"use client";
// The demo notice: a small floating "Demo" pill at the top of the screen that opens, like a phone's dynamic island,
// into the details and the role switcher. It floats over the page, so it takes no space and nothing jumps.
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";

const OFFICE = [["SUPER_ADMIN", "Super Admin"], ["ADMIN", "HR Admin"], ["EMPLOYEE", "Employee"]] as const;
const roleLink = "inline-flex min-h-10 items-center justify-center rounded-full bg-[#08677a] px-2 font-medium text-white transition-colors duration-150 hover:bg-[#104257]";

export function DemoIsland() {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [open]);

  // Hovering opens it on a computer; leaving closes it after a short moment. Touch uses the tap.
  const hover = (on: boolean, e: React.PointerEvent) => {
    if (e.pointerType === "touch") return;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setOpen(on), on ? 60 : 350);
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-[60] flex justify-center px-3 [container-type:inline-size]" data-no-swap>
      {/* Keep the radius finite and the copy at its final width throughout the reveal. */}
      <div ref={box} role="note" onPointerEnter={(e) => hover(true, e)} onPointerLeave={(e) => hover(false, e)}
        className={`pointer-events-auto overflow-hidden rounded-[18px] bg-[#e7f7fb]/85 text-[#10384a] backdrop-blur-xl backdrop-saturate-150 shadow-[inset_0_0_0_1px_rgb(10_127_152/0.24),0_8px_26px_rgb(10_68_92/0.16)] transition-[width] duration-[320ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${open ? "w-[min(100%,440px)]" : "w-[118px]"}`}>
        <button type="button" onClick={() => { window.clearTimeout(timer.current); setOpen(v => !v); }} aria-expanded={open} aria-label="Demo information and user switcher"
          className="flex h-9 w-full items-center justify-center gap-2 px-4 text-[13px] font-semibold tracking-wide">
          <span aria-hidden className="size-2 rounded-full bg-[#087e91] ring-4 ring-[#19b5d1]/15" />
          Demo
          <ChevronDown size={14} aria-hidden className={`transition-transform duration-300 ${open ? "rotate-180" : ""}`} />
        </button>
        <div className={`grid transition-[grid-template-rows,opacity] duration-[320ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
          <div className="min-h-0 overflow-hidden flex justify-center" aria-hidden={!open} inert={!open}>
            <div className="w-[min(100cqw,440px)] shrink-0 space-y-3 px-5 pb-4 pt-1 text-[13px]">
              <p className="text-center font-medium leading-5 text-[#174258]">Sign in as –</p>
              <div role="group" aria-label="Office">
                <p className="mb-2 font-semibold">Office</p>
                <div className="grid grid-cols-3 gap-1.5 text-center">
                  {OFFICE.map(([key, label]) => (
                    <a key={key} href={`/api/demo/enter?as=${key}`} className={roleLink}>{label}</a>
                  ))}
                </div>
              </div>
              <div role="group" aria-label="Want to get hired?" className="flex items-center justify-between gap-2 border-t border-[#0a7f98]/25 pt-3">
                <p className="font-semibold">Want to get hired?</p>
                <a href="/api/demo/enter?as=CANDIDATE" className={`${roleLink} w-[calc((100%-0.75rem)/3)]`}>Candidate</a>
              </div>
              <Link href="/jobs" onClick={() => setOpen(false)} className="flex min-h-10 items-center justify-center rounded-full border border-[#08677a]/40 bg-white/50 font-semibold text-[#075b70] transition-colors hover:bg-[#08677a] hover:text-white">Jobs portal</Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
