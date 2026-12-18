// The company at the top of a form: its logo, with the name directly underneath.
export function CompanyHeader({ name, hasLogo, className = "" }: { name: string; hasLogo: boolean; className?: string }) {
  return (
    <div className={`flex flex-col items-center gap-2.5 text-center ${className}`}>
      {hasLogo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src="/api/branding/logo" alt="" className="size-14 shrink-0 border border-line bg-white object-contain p-1.5" />
      ) : (
        <span aria-hidden className="grid size-14 shrink-0 place-items-center bg-brand-strong font-display text-[26px] text-white">{name.charAt(0).toUpperCase()}</span>
      )}
      <span className="max-w-[320px] break-words text-[17px] font-medium leading-snug text-ink">{name}</span>
    </div>
  );
}
