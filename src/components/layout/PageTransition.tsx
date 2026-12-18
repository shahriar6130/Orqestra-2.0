"use client";
// Animates the content area on every route change (React View Transitions). The key makes the
// old page exit and the new one enter; the sidebar sits outside and never moves.
import { usePathname } from "next/navigation";
import { ViewTransition, type ReactNode } from "react";

export function PageTransition({ children }: { children: ReactNode }) {
  const path = usePathname();
  return <ViewTransition key={path} enter="page-in" exit="page-out" default="none">{children}</ViewTransition>;
}
