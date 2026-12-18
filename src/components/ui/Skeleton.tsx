// Modern loading placeholders: soft blocks with a slow light sweep, no spinners.
// Reduced-motion users get static blocks (see .skeleton in globals.css).
import type { CSSProperties } from "react";

export function Bone({ className = "", style }: { className?: string; style?: CSSProperties }) {
  return <span aria-hidden className={`skeleton block ${className}`} style={style} />;
}

function Frame({ label, children }: { label: string; children: React.ReactNode }) {
  return <div role="status" aria-busy="true" aria-label={label} className="flex flex-col gap-6">{children}<span className="sr-only">{label}</span></div>;
}

export function PageSkeleton() {
  return (
    <Frame label="Loading">
      <div className="space-y-3"><Bone className="h-9 w-64" /><Bone className="h-4 w-96 max-w-full" /></div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-3">
        {[0, 1, 2, 3].map((i) => <div key={i} className="space-y-3 border border-line bg-surface/60 p-4"><Bone className="h-3 w-24" /><Bone className="h-8 w-16" /></div>)}
      </div>
      <ListBones rows={6} />
    </Frame>
  );
}

export function ListBones({ rows = 6 }: { rows?: number }) {
  return (
    <div className="border border-line bg-surface/60">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-4 border-b border-line px-4 py-3.5 last:border-b-0">
          <Bone className="size-9 shrink-0" />
          <div className="flex-1 space-y-2"><Bone className="h-3.5" style={{ width: `${48 + ((i * 17) % 36)}%` }} /><Bone className="h-3 w-1/3" /></div>
          <Bone className="hidden h-6 w-20 sm:block" />
        </div>
      ))}
    </div>
  );
}

export function ChatSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading messages" className="flex h-[calc(100dvh-9rem)] min-h-[420px] overflow-hidden border border-line bg-surface/60 md:h-[calc(100dvh-7rem)]">
      <div className="hidden w-[320px] shrink-0 border-r border-line md:block">
        <div className="border-b border-line px-4 py-4"><Bone className="h-6 w-32" /></div>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="flex items-center gap-3 border-b border-line px-4 py-3"><Bone className="size-10 shrink-0" /><div className="flex-1 space-y-2"><Bone className="h-3.5 w-2/3" /><Bone className="h-3 w-full" /></div></div>
        ))}
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-3 border-b border-line px-5 py-3"><Bone className="size-9" /><Bone className="h-4 w-40" /></div>
        <div className="flex flex-1 flex-col gap-4 px-5 py-5">
          <Bone className="h-12 w-[55%] self-start" /><Bone className="h-10 w-[40%] self-end" /><Bone className="h-16 w-[62%] self-start" /><Bone className="h-10 w-[30%] self-end" />
        </div>
        <div className="px-4 pb-4"><Bone className="h-11 w-full" /></div>
      </div>
    </div>
  );
}

export function CardsSkeleton() {
  return (
    <Frame label="Loading">
      <div className="space-y-3"><Bone className="h-9 w-56" /><Bone className="h-4 w-80 max-w-full" /></div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="space-y-4 border border-line bg-surface/60 p-5"><div className="flex justify-between"><Bone className="h-5 w-32" /><Bone className="h-5 w-16" /></div><Bone className="h-3.5 w-1/2" /><div className="flex gap-6"><Bone className="h-8 w-12" /><Bone className="h-8 w-12" /></div></div>)}
      </div>
    </Frame>
  );
}
