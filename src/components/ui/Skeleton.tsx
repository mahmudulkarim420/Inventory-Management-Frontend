import type { CSSProperties, ReactNode } from "react";

export function Skeleton({
  className = "",
  style,
}: {
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-xl bg-zinc-200/75 ${className}`}
      style={style}
    />
  );
}

export function CardGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="bento-card p-5 flex flex-col justify-between gap-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 flex-1 min-w-0">
              <Skeleton className="h-10 w-10 shrink-0 rounded-xl" />
              <div className="flex-1 space-y-2 pt-0.5">
                <Skeleton className="h-4 w-3/5" />
                <Skeleton className="h-3 w-2/5" />
                <Skeleton className="h-3 w-4/5" />
              </div>
            </div>
            <div className="flex gap-1.5 shrink-0">
              <Skeleton className="h-7 w-7 rounded-full" />
              <Skeleton className="h-7 w-7 rounded-full" />
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-zinc-100 pt-3">
            <div className="flex items-center gap-1.5">
              <Skeleton className="h-5 w-16 rounded-full" />
              <Skeleton className="h-5 w-12 rounded-full" />
            </div>
            <Skeleton className="h-5 w-14 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function MobileRowsSkeleton({ count = 5 }: { count?: number }) {
  return (
    <div className="space-y-2.5">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="rounded-2xl bg-[#F8F9FA] p-3.5 border border-zinc-200/50 space-y-2.5"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-3 w-3/4" />
            </div>
            <div className="space-y-1.5 flex flex-col items-end">
              <Skeleton className="h-4 w-16" />
              <Skeleton className="h-3 w-12" />
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <Skeleton className="h-5 w-20 rounded-full" />
            <Skeleton className="h-6 w-16 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function TableRowsSkeleton({
  rows = 6,
  cols = 6,
}: {
  rows?: number;
  cols?: number;
}) {
  return (
    <>
      {Array.from({ length: rows }).map((_, rIdx) => (
        <tr key={rIdx}>
          {Array.from({ length: cols }).map((__, cIdx) => {
            const isLast = cIdx === cols - 1;
            return (
              <td
                key={cIdx}
                className={`py-3.5 ${isLast ? "text-right" : "pr-4"}`}
              >
                <Skeleton
                  className={`h-3.5 ${
                    isLast
                      ? "ml-auto w-16 rounded-full"
                      : cIdx === 0
                        ? "w-32"
                        : cIdx === 1
                          ? "w-28"
                          : "w-20"
                  }`}
                />
              </td>
            );
          })}
        </tr>
      ))}
    </>
  );
}

export function ListRowsSkeleton({ count = 5 }: { count?: number }) {
  return (
    <div className="space-y-2.5">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="flex items-center justify-between gap-3 rounded-2xl bg-[#F8F9FA] px-4 py-3.5 border border-zinc-200/40"
        >
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <Skeleton className="h-8 w-8 shrink-0 rounded-xl" />
            <div className="flex-1 space-y-1.5">
              <Skeleton className="h-3.5 w-2/5" />
              <Skeleton className="h-3 w-3/5" />
            </div>
          </div>
          <Skeleton className="h-4 w-20 shrink-0" />
        </div>
      ))}
    </div>
  );
}

export function FormCardSkeleton({
  header,
}: {
  header?: ReactNode;
}) {
  return (
    <div className="space-y-4 py-2">
      {header}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <Skeleton className="h-10 w-full rounded-xl" />
        <Skeleton className="h-10 w-full rounded-xl" />
        <Skeleton className="h-10 w-full rounded-xl" />
      </div>
      <div className="space-y-2.5">
        <Skeleton className="h-20 w-full rounded-2xl" />
        <Skeleton className="h-20 w-full rounded-2xl" />
      </div>
    </div>
  );
}

function WorkspaceSideRailSkeleton() {
  return (
    <aside className="hidden lg:flex flex-col items-center justify-between w-[52px] shrink-0 py-1">
      <div className="pill-dock flex flex-col items-center gap-2.5 p-1.5">
        <Skeleton className="h-9 w-9 rounded-full" />
        <Skeleton className="h-9 w-9 rounded-full" />
        <Skeleton className="h-9 w-9 rounded-full" />
        <Skeleton className="h-9 w-9 rounded-full" />
      </div>
      <div className="pill-dock flex flex-col items-center gap-2.5 p-1.5">
        <Skeleton className="h-9 w-9 rounded-full" />
        <Skeleton className="h-9 w-9 rounded-full" />
        <Skeleton className="h-9 w-9 rounded-full" />
        <Skeleton className="h-9 w-9 rounded-full" />
      </div>
      <div className="pill-dock flex flex-col items-center gap-2.5 p-1.5">
        <Skeleton className="h-9 w-9 rounded-full" />
        <Skeleton className="h-9 w-9 rounded-full" />
      </div>
    </aside>
  );
}

export function DashboardRouteSkeleton() {
  return (
    <div className="flex-1 w-full flex flex-col px-3 pb-24 sm:px-6 sm:pb-5 lg:px-8 lg:pb-6">
      <div className="mt-5 flex items-center gap-5">
        <div className="hidden lg:block w-[52px] shrink-0" aria-hidden="true" />
        <div className="flex-1 flex items-center justify-between gap-3">
          <div className="space-y-2 flex-1 max-w-sm">
            <Skeleton className="h-7 sm:h-8 w-56" />
            <Skeleton className="h-3.5 w-72 max-w-full" />
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Skeleton className="h-8 w-20 sm:h-9 sm:w-28 rounded-full" />
            <Skeleton className="h-8 w-8 sm:h-9 sm:w-9 rounded-full" />
          </div>
        </div>
      </div>

      <div className="mt-5 flex-1 flex items-stretch gap-5">
        <WorkspaceSideRailSkeleton />

        <main className="flex-1 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-[minmax(280px,1fr)_minmax(0,1.65fr)_minmax(290px,1fr)] gap-5">
          <div className="flex flex-col gap-5">
            <div className="bento-card p-5 sm:p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-2">
                  <Skeleton className="h-3.5 w-28" />
                  <Skeleton className="h-8 w-40" />
                </div>
                <Skeleton className="h-9 w-9 rounded-full" />
              </div>
              <div className="grid grid-cols-3 gap-3 pt-1">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="space-y-1.5">
                    <Skeleton className="h-3 w-14" />
                    <Skeleton className="h-5 w-12" />
                  </div>
                ))}
              </div>
              <Skeleton className="h-24 w-full rounded-2xl" />
            </div>
            <div className="bento-card p-5 sm:p-6 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <Skeleton className="h-3.5 w-28" />
                <Skeleton className="h-6 w-20 rounded-full" />
              </div>
              <Skeleton className="h-8 w-36" />
              <Skeleton className="h-3 w-44" />
            </div>
          </div>

          <div className="md:col-span-1 xl:col-span-1">
            <div className="bento-card p-5 sm:p-6 h-full min-h-[320px] flex flex-col gap-4">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-2">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-3 w-44" />
                </div>
                <Skeleton className="h-8 w-8 rounded-full" />
              </div>
              <div className="flex-1 flex items-end gap-2 sm:gap-3 pt-4">
                {["40%", "65%", "48%", "80%", "58%", "72%", "52%"].map((h, i) => (
                  <div key={i} className="flex-1 flex flex-col items-center gap-2">
                    <Skeleton className="w-full rounded-t-lg rounded-b-sm" style={{ height: h }} />
                    <Skeleton className="h-2.5 w-6" />
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="md:col-span-2 xl:col-span-1 xl:row-span-2 flex flex-col gap-5">
            <div className="bento-card p-5 sm:p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-2">
                  <Skeleton className="h-4 w-36" />
                  <Skeleton className="h-3 w-48" />
                </div>
                <Skeleton className="h-8 w-8 rounded-full" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Skeleton className="h-3 w-20" />
                  <Skeleton className="h-6 w-28" />
                </div>
                <div className="space-y-1.5">
                  <Skeleton className="h-3 w-20" />
                  <Skeleton className="h-6 w-28" />
                </div>
              </div>
              <Skeleton className="h-28 w-full rounded-2xl" />
            </div>
            <div className="bento-card p-5 sm:p-6 space-y-4 flex-1">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-2">
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="h-3 w-32" />
                </div>
                <Skeleton className="h-8 w-8 rounded-full" />
              </div>
              <Skeleton className="h-10 w-32" />
              <div className="space-y-3 pt-1">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="flex items-center gap-3">
                    <Skeleton className="h-9 w-9 rounded-full shrink-0" />
                    <div className="flex-1 space-y-1.5">
                      <Skeleton className="h-3.5 w-28" />
                      <Skeleton className="h-3 w-20" />
                    </div>
                    <Skeleton className="h-4 w-14" />
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="md:col-span-2 xl:col-span-2">
            <div className="bento-card p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="space-y-2">
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="h-3 w-52" />
                </div>
                <Skeleton className="h-8 w-24 rounded-full" />
              </div>
              <div className="space-y-3">
                {[0, 1, 2, 3, 4].map((i) => (
                  <div key={i} className="flex items-center gap-3 rounded-2xl bg-[#F8F9FA] px-4 py-3.5 border border-zinc-200/40">
                    <Skeleton className="h-8 w-8 rounded-xl shrink-0" />
                    <div className="flex-1 space-y-1.5 min-w-0">
                      <Skeleton className="h-3.5 w-2/5" />
                      <Skeleton className="h-3 w-1/3" />
                    </div>
                    <Skeleton className="h-4 w-16 shrink-0" />
                    <Skeleton className="h-6 w-16 rounded-full shrink-0" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

export function WorkspaceRouteSkeleton() {
  return (
    <div className="flex-1 w-full flex flex-col px-3 pb-24 sm:px-6 sm:pb-5 lg:px-8 lg:pb-6">
      <div className="mt-5 flex items-center gap-5">
        <div className="hidden lg:block w-[52px] shrink-0" aria-hidden="true" />
        <div className="flex-1 flex items-center justify-between gap-3">
          <div className="space-y-2 flex-1 max-w-sm">
            <Skeleton className="h-7 sm:h-8 w-48" />
            <Skeleton className="h-3.5 w-64 max-w-full" />
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Skeleton className="h-8 w-8 sm:h-9 sm:w-9 rounded-full" />
            <Skeleton className="h-8 w-24 sm:h-9 sm:w-32 rounded-full bg-[#0D7A47]/20" />
          </div>
        </div>
      </div>

      <div className="mt-5 flex-1 flex items-stretch gap-5">
        <WorkspaceSideRailSkeleton />

        <main className="flex-1 min-w-0 flex flex-col gap-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="rounded-[20px] sm:rounded-[22px] bg-[#0D7A47]/15 p-4 sm:p-5 space-y-2.5">
              <Skeleton className="h-3 w-24 bg-[#0D7A47]/20" />
              <Skeleton className="h-7 w-28 bg-[#0D7A47]/25" />
            </div>
            {[0, 1, 2].map((i) => (
              <div key={i} className="bento-card p-4 sm:p-5 space-y-2.5">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-7 w-20" />
              </div>
            ))}
          </div>

          <div className="bento-card p-4 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-zinc-100">
              <Skeleton className="h-9 flex-1 max-w-xs rounded-full" />
              <div className="flex items-center gap-2">
                <Skeleton className="h-8 w-8 sm:w-28 rounded-full" />
                <Skeleton className="h-8 w-8 sm:w-28 rounded-full" />
              </div>
            </div>
            <ListRowsSkeleton count={5} />
          </div>
        </main>
      </div>
    </div>
  );
}
