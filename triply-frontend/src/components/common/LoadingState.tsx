import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** Grid of card-shaped skeletons shown while lists load. */
export const CardGridSkeleton = ({ count = 6, className }: { count?: number; className?: string }) => (
  <div className={cn("grid gap-4 sm:grid-cols-2 xl:grid-cols-3", className)}>
    {Array.from({ length: count }).map((_, i) => (
      <div key={i} className="surface space-y-4 p-5">
        <div className="flex items-center gap-3">
          <Skeleton className="h-10 w-10 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-3 w-1/3" />
          </div>
        </div>
        <Skeleton className="h-16 w-full" />
        <div className="flex justify-between">
          <Skeleton className="h-8 w-20" />
          <Skeleton className="h-8 w-24" />
        </div>
      </div>
    ))}
  </div>
);

/** Stacked row skeletons for tables and lists. */
export const ListSkeleton = ({ rows = 5, className }: { rows?: number; className?: string }) => (
  <div className={cn("space-y-3", className)}>
    {Array.from({ length: rows }).map((_, i) => (
      <Skeleton key={i} className="h-16 w-full rounded-xl" />
    ))}
  </div>
);
