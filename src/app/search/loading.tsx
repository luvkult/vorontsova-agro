import { Skeleton } from "@/components/ui/skeleton";
import { ProductGridSkeleton } from "@/components/loading-skeletons";

export default function SearchLoading() {
  return (
    <div className="container-page py-8 md:py-12 lg:py-16">
      <Skeleton className="h-4 w-32" />
      <Skeleton className="mt-4 h-10 w-40" />
      <Skeleton className="mt-6 h-11 w-full max-w-xl rounded-full" />
      <div className="mt-8">
        <Skeleton className="h-4 w-48" />
        <div className="mt-6">
          <ProductGridSkeleton count={8} />
        </div>
      </div>
    </div>
  );
}
