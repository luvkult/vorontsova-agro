import { Skeleton } from "@/components/ui/skeleton";
import { ProductGridSkeleton } from "@/components/loading-skeletons";

export default function CatalogLoading() {
  return (
    <div className="container-page py-8 md:py-12 lg:py-16">
      <Skeleton className="h-4 w-72" />
      <Skeleton className="mt-4 h-12 w-80" />
      <Skeleton className="mt-2 h-4 w-40" />
      <div className="mt-8 grid gap-8 lg:grid-cols-[260px_1fr]">
        <div className="space-y-4">
          <Skeleton className="h-6 w-32" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
        <ProductGridSkeleton count={12} />
      </div>
    </div>
  );
}
