import { Skeleton } from "@/components/ui/skeleton";
import { ProductGridSkeleton } from "@/components/loading-skeletons";

export default function WishlistLoading() {
  return (
    <div className="container-page py-8 md:py-12 lg:py-16">
      <Skeleton className="h-10 w-48" />
      <Skeleton className="mt-2 h-4 w-72" />
      <div className="mt-8">
        <ProductGridSkeleton count={8} />
      </div>
    </div>
  );
}
