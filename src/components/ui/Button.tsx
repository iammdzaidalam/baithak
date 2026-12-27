import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "main" | "quiet";

const VARIANT: Record<Variant, string> = {
  main: "bg-ink text-night hover:bg-accent",
  quiet: "bg-white/8 text-ink hover:bg-white/14",
};
const BASE =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-5 text-[0.9375rem] font-semibold transition-[background-color,transform,opacity] duration-200 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40";

export const LINK =
  "inline-flex min-h-11 items-center font-medium whitespace-nowrap text-ink-soft transition-colors hover:text-ink disabled:opacity-50";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
}

export function Button({ variant = "main", className = "", ...rest }: ButtonProps) {
  return <button type="button" {...rest} className={`${BASE} ${VARIANT[variant]} ${className}`} />;
}

export function ButtonLink({
  href,
  variant = "main",
  className = "",
  children,
}: {
  href: string;
  variant?: Variant;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link href={href} className={`${BASE} ${VARIANT[variant]} ${className}`}>
      {children}
    </Link>
  );
}
