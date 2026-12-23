"use client";
import { Printer } from "lucide-react";

export function PrintButton() {
  return <button type="button" onClick={() => window.print()} className="inline-flex h-10 items-center gap-2 rounded-control border border-line px-4 text-[15px] text-ink hover:bg-tint print:hidden"><Printer size={16} aria-hidden />Print or save as PDF</button>;
}
