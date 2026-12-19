// The company at the top of a form: its logo, with the name directly underneath.
export function CompanyHeader({ name, hasLogo, className = "" }: { name: string; hasLogo: boolean; className?: string }) {
  return (
    <div className={`flex flex-col items-center gap-2.5 text-center ${className}`}>
      {hasLogo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src="/api/branding/logo" alt="" className="h-14 w-full max-w-40 shrink-0 object-contain" />
      ) : (
        <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-2xl border border-white/20 bg-gradient-to-br from-[#40566c] to-[#293a4d] font-display text-[26px] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.15),0_5px_14px_rgba(26,46,67,0.12)]">{name.charAt(0).toUpperCase()}</span>
      )}
      <span className="max-w-[320px] break-words text-[17px] font-medium leading-snug text-ink">{name}</span>
    </div>
  );
}
