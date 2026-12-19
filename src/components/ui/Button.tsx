// Shared UI primitives (design.md section 8). Owner: Person A.
// B and C build from these; they add no colours, sizes or shadows.
import type { ButtonHTMLAttributes, ReactNode } from "react";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "destructive";
  leading?: ReactNode;
};

const base =
  "inline-flex h-10 items-center justify-center gap-2 rounded-control px-4 text-[15px] font-medium transition-colors duration-fast ease-standard disabled:cursor-not-allowed disabled:bg-chip disabled:text-muted";

const variants = {
  primary: "bg-action text-on-action hover:bg-action-hover",
  secondary: "border border-line bg-surface text-ink hover:bg-tint",
  destructive: "bg-danger text-white hover:bg-[#98201f]",
} as const;

export function Button({ variant = "primary", leading, className = "", children, ...rest }: ButtonProps) {
  return (
    <button type="button" className={`${base} ${variants[variant]} ${className}`} {...rest}>
      {leading}
      {children}
    </button>
  );
}
