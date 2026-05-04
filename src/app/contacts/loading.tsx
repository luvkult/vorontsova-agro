import { Skeleton } from "@/components/ui/skeleton";

export default function ContactsLoading() {
  return (
    <div className="container-page py-8 md:py-12 lg:py-16">
      <Skeleton className="h-4 w-48" />
      <Skeleton className="mt-4 h-10 w-40" />
      <Skeleton className="mt-6 h-[480px] rounded-3xl" />
      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_360px]">
        <div className="grid gap-3 md:grid-cols-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-32 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-72 rounded-3xl" />
      </div>
    </div>
  );
}
