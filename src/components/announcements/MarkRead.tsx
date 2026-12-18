"use client";
// Marks what is on screen as read a moment after it appears, so the unread dots show first.
import { useEffect } from "react";
import { markReadAction } from "@/app/(app)/announcements/actions";

export function MarkRead({ ids }: { ids: string[] }) {
  const key = ids.join(",");
  useEffect(() => {
    if (!key) return;
    const timer = window.setTimeout(() => void markReadAction(key.split(",")), 2500);
    return () => window.clearTimeout(timer);
  }, [key]);
  return null;
}
