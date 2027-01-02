import { Loader2 } from 'lucide-react'

function Bar({ className }: { className: string }) {
  return <div aria-hidden="true" className={`animate-pulse rounded-md bg-muted ${className}`} />
}

export function EntryListSkeleton({ layout, type, label }: { layout: 'card' | 'table'; type: 'journal' | 'conference'; label: string }) {
  const showTable = type === 'conference' || layout === 'table'
  return (
    <div role="status" aria-busy="true">
      <p className="mb-4 flex items-center gap-2 text-xs text-muted-foreground">
        <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" aria-hidden="true" />
        {label}
      </p>
      {showTable ? (
        <div className="overflow-hidden rounded-xl border bg-card">
          <div className="border-b bg-muted/40 px-4 py-3">
            <Bar className="h-4 w-56" />
          </div>
          <div className="divide-y">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="flex items-center gap-4 px-4 py-3.5">
                <Bar className="h-6 w-14 shrink-0" />
                <Bar className="h-4 w-24 shrink-0" />
                <Bar className="h-4 flex-1" />
                <Bar className="hidden h-5 w-20 sm:block" />
                <Bar className="hidden h-5 w-16 md:block" />
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="overflow-hidden rounded-2xl border bg-card">
              <div className="space-y-3 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Bar className="h-5 w-28" />
                  <Bar className="h-5 w-16" />
                  <Bar className="h-5 w-16" />
                  <Bar className="h-5 w-20" />
                </div>
                <Bar className="h-4 w-4/5" />
                <div className="flex items-center gap-2 pt-1">
                  <Bar className="h-6 w-14" />
                  <Bar className="h-4 w-32" />
                </div>
              </div>
              <div className="grid grid-cols-4 gap-px border-y bg-border">
                {Array.from({ length: 4 }).map((__, j) => (
                  <div key={j} className="bg-card/80 px-2 py-2.5 text-center space-y-1.5">
                    <Bar className="mx-auto h-3 w-10" />
                    <Bar className="mx-auto h-4 w-12" />
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-between px-4 py-2.5">
                <Bar className="h-3.5 w-32" />
                <Bar className="h-3.5 w-14" />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export function DetailSkeleton({ label }: { label: string }) {
  return (
    <div className="space-y-4 p-4 sm:p-7" role="status" aria-busy="true">
      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" aria-hidden="true" />
        {label}
      </p>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)]">
        <div className="space-y-3">
          <div className="flex gap-2">
            <Bar className="h-6 w-16" />
            <Bar className="h-6 w-14" />
          </div>
          <Bar className="h-7 w-4/5" />
          <Bar className="h-4 w-1/2" />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="rounded-xl border bg-card p-3 space-y-2">
              <Bar className="h-3 w-12" />
              <Bar className="h-6 w-14" />
            </div>
          ))}
        </div>
      </div>
      <div className="grid gap-3 pt-2 md:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="rounded-xl border bg-card p-3.5 space-y-2.5">
            <Bar className="h-4 w-24" />
            <Bar className="h-4 w-full" />
            <Bar className="h-4 w-3/4" />
          </div>
        ))}
      </div>
    </div>
  )
}

export function CompareSkeleton({ label }: { label: string }) {
  return (
    <div className="space-y-3" role="status" aria-busy="true">
      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" aria-hidden="true" />
        {label}
      </p>
      <div className="overflow-hidden rounded-md border">
        <div className="divide-y">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="grid grid-cols-3 gap-4 p-3">
              <Bar className="h-4 w-20" />
              <Bar className="h-4 w-3/4" />
              <Bar className="h-4 w-3/4" />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
