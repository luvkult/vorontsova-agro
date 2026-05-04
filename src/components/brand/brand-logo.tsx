"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

type Props = {
  href?: string | null;
  size?: number;
  showText?: boolean;
  textTone?: "foreground" | "inverted";
  // "default" — colored logo for light surfaces; "light" — white/mono variant for dark surfaces.
  variant?: "default" | "light";
  className?: string;
};

export function BrandLogo({
  href = "/",
  size = 40,
  showText = true,
  textTone = "foreground",
  variant = "default",
  className,
}: Props) {
  const pathname = usePathname();
  const src = variant === "light" ? "/brand/logo-light.png" : "/brand/logo.png";

  const inner = (
    <>
      <Image
        src={src}
        alt="Воронцова Агро"
        width={size}
        height={size}
        priority
        className="select-none"
      />
      {showText && (
        <span className="hidden flex-col leading-none sm:flex">
          <span className="font-heading text-base font-bold tracking-tight">
            Воронцова Агро
          </span>
          <span
            className={cn(
              "text-[11px]",
              textTone === "inverted" ? "opacity-70" : "text-muted-foreground"
            )}
          >
            Сад · Огород · Стройка
          </span>
        </span>
      )}
    </>
  );

  const baseClass = cn(
    // transform-gpu + will-change-[opacity] promote the link to its own
    // composited layer; without it Safari re-paints the <img> inside on every
    // hover frame, causing a perceptible stutter.
    "inline-flex shrink-0 items-center gap-2.5 transform-gpu transition [will-change:opacity] hover:opacity-75",
    className
  );

  if (!href) return <span className={baseClass}>{inner}</span>;

  // When already on the destination page, intercept the click and smooth-scroll
  // to top instead of triggering a redundant navigation.
  function handleClick(e: React.MouseEvent<HTMLAnchorElement>) {
    if (pathname === href) {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  return (
    <Link href={href} onClick={handleClick} className={baseClass}>
      {inner}
    </Link>
  );
}
