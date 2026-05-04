import { Skeleton } from "@/components/ui/skeleton";

export default function CatalogIndexLoading() {
  return (
    <div className="container-page py-8 md:py-12 lg:py-16">
      <Skeleton className="h-4 w-48" />
      <Skeleton className="mt-4 h-12 w-80" />
      <Skeleton className="mt-2 h-4 w-96" />
      <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 9 }).map((_, i) => (
          <Skeleton key={i} className="h-56 rounded-3xl" />
        ))}
      </div>
    </div>
  );
}
