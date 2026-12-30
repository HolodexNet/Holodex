import { Skeleton } from "@/components/ui/skeleton"

export function InfoSkeleton() {
  return (
    <div className="flex flex-col gap-5 pt-1" aria-hidden="true">
      <div className="space-y-3">
        <Skeleton className="h-7 w-4/5" />
        <Skeleton className="h-4 w-2/5" />
      </div>
      <div className="flex items-center gap-3">
        <Skeleton className="size-12 rounded-full" />
        <div className="space-y-2">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-3 w-24" />
        </div>
      </div>
      <Skeleton className="h-28 rounded-2xl" />
    </div>
  )
}

export function RelatedSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-hidden="true">
      <Skeleton className="mb-1 h-4 w-24" />
      {Array.from({ length: 5 }, (_, index) => (
        <div key={index} className="flex gap-3">
          <Skeleton className="aspect-video w-36 shrink-0 rounded-xl" />
          <div className="flex-1 space-y-2 pt-0.5">
            <Skeleton className="h-3.5 w-full" />
            <Skeleton className="h-3.5 w-3/5" />
            <Skeleton className="h-3 w-2/5" />
          </div>
        </div>
      ))}
    </div>
  )
}
