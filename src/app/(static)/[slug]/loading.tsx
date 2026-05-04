import { Skeleton } from "@/components/ui/skeleton";

export default function StaticPageLoading() {
  return (
    <div className="container-page py-8 md:py-12 lg:py-16">
      <Skeleton className="h-4 w-72" />
      <div className="mx-auto mt-6 max-w-3xl space-y-3">
        <Skeleton className="h-12 w-3/4" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
        <Skeleton className="mt-6 h-4 w-full" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-4/5" />
        <Skeleton className="mt-6 h-4 w-full" />
        <Skeleton className="h-4 w-3/4" />
      </div>
    </div>
  );
}
