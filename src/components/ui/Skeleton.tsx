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

export function MailSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading mail" className="flex h-[calc(100dvh-9rem)] min-h-[460px] overflow-hidden border border-line bg-surface/60 md:h-[calc(100dvh-7rem)]">
      <div className="hidden w-[208px] shrink-0 space-y-3 border-r border-line p-4 md:block">
        <Bone className="h-11 w-full" />
        {[0, 1, 2, 3].map((i) => <Bone key={i} className="h-9 w-full" />)}
      </div>
      <div className="hidden w-[360px] shrink-0 border-r border-line lg:block">
        <div className="border-b border-line px-4 py-4"><Bone className="h-6 w-28" /></div>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="space-y-2 border-b border-line px-4 py-3"><div className="flex justify-between"><Bone className="h-3.5 w-32" /><Bone className="h-3 w-10" /></div><Bone className="h-3.5 w-3/4" /><Bone className="h-3 w-full" /></div>
        ))}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-4 p-6"><Bone className="h-7 w-2/3" /><Bone className="h-10 w-72" /><Bone className="h-32 w-full" /><Bone className="h-24 w-full" /></div>
    </div>
  );
}

export function FilesSkeleton() {
  return (
    <Frame label="Loading files">
      <div className="space-y-3"><Bone className="h-9 w-48" /><Bone className="h-4 w-80 max-w-full" /></div>
      <div className="grid gap-6 xl:grid-cols-2">
        <div className="space-y-4 border border-line bg-surface/60 p-6"><Bone className="h-6 w-36" /><Bone className="h-36 w-full" /><Bone className="h-9 w-full" /><Bone className="h-9 w-full" /></div>
        <ListBones rows={5} />
      </div>
    </Frame>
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
