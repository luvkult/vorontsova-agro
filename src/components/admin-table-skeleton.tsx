import { Skeleton } from "@/components/ui/skeleton";

export function AdminTableSkeleton({
  rows = 8,
  cols = 5,
}: {
  rows?: number;
  cols?: number;
}) {
  return (
    <div className="space-y-6">
      <Skeleton className="h-10 w-48" />
      <div className="overflow-hidden rounded-3xl border border-border bg-card">
        <div className="flex border-b border-border bg-secondary/30 px-5 py-3">
          {Array.from({ length: cols }).map((_, i) => (
            <Skeleton
              key={i}
              className="mr-4 h-3 w-24 last:mr-0 last:flex-none"
            />
          ))}
        </div>
        {Array.from({ length: rows }).map((_, r) => (
          <div
            key={r}
            className="flex items-center border-b border-border px-5 py-4 last:border-b-0"
          >
            {Array.from({ length: cols }).map((_, c) => (
              <Skeleton
                key={c}
                className="mr-4 h-4 w-32 last:mr-0 last:flex-none"
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
