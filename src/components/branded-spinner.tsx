import { cn } from "@/lib/utils";

export function BrandedSpinner({
  size = "md",
  className,
}: {
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const sizes = {
    sm: "size-5 border-2",
    md: "size-8 border-2",
    lg: "size-12 border-[3px]",
  };
  return (
    <span
      role="status"
      aria-label="Загрузка"
      className={cn(
        "inline-block animate-spin rounded-full border-secondary border-t-brand border-r-ochre",
        sizes[size],
        className
      )}
    />
  );
}

export function FullPageLoader({ label = "Загрузка…" }: { label?: string }) {
  return (
    <div className="grid min-h-[40vh] place-items-center">
      <div className="flex flex-col items-center gap-3 text-sm text-muted-foreground">
        <BrandedSpinner size="lg" />
        <span>{label}</span>
      </div>
    </div>
  );
}
