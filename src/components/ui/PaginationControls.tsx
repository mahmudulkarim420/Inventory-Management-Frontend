"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import type { PaginationMeta as ApiPaginationMeta } from "@/lib/api";

export interface NormalizedPaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export function resolvePaginatedList<T>(
  items: T[],
  serverMeta: ApiPaginationMeta | undefined,
  page: number,
  limit: number
): { items: T[]; meta: NormalizedPaginationMeta } {
  const safeLimit = Math.max(1, serverMeta?.limit ?? limit);
  if (serverMeta && typeof serverMeta.total === "number") {
    const total = Math.max(0, serverMeta.total);
    const totalPages = Math.max(
      1,
      serverMeta.totalPages ?? Math.ceil(total / safeLimit)
    );
    const safePage = Math.min(Math.max(1, serverMeta.page ?? page), totalPages);
    const sliced =
      items.length > safeLimit
        ? items.slice((safePage - 1) * safeLimit, safePage * safeLimit)
        : items;
    return {
      items: sliced,
      meta: {
        page: safePage,
        limit: safeLimit,
        total,
        totalPages,
      },
    };
  }

  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / safeLimit));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * safeLimit;
  return {
    items: items.slice(start, start + safeLimit),
    meta: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages,
    },
  };
}

function getVisiblePageNumbers(
  currentPage: number,
  totalPages: number
): Array<number | "ellipsis"> {
  if (totalPages <= 5) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages: Array<number | "ellipsis"> = [1];
  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);

  if (start > 2) pages.push("ellipsis");
  for (let p = start; p <= end; p++) {
    pages.push(p);
  }
  if (end < totalPages - 1) pages.push("ellipsis");
  pages.push(totalPages);
  return pages;
}

interface PaginationControlsProps {
  meta: NormalizedPaginationMeta;
  onPageChange: (page: number) => void;
  onLimitChange: (limit: number) => void;
  pageSizeOptions?: number[];
  itemLabel?: string;
}

export function PaginationControls({
  meta,
  onPageChange,
  onLimitChange,
  pageSizeOptions = [10, 20, 50],
  itemLabel = "records",
}: PaginationControlsProps) {
  const { page, limit, total, totalPages } = meta;
  const startRecord = total === 0 ? 0 : (page - 1) * limit + 1;
  const endRecord = total === 0 ? 0 : Math.min(page * limit, total);
  const pageNumbers = getVisiblePageNumbers(page, totalPages);

  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-100 pt-3.5 text-xs text-zinc-500">
      <div className="flex flex-wrap items-center gap-3">
        <span className="tabular-nums">
          Showing{" "}
          {total === 0 ? (
            `0 of 0 ${itemLabel}`
          ) : (
            <>
              <strong className="font-semibold text-zinc-800">
                {startRecord}–{endRecord}
              </strong>{" "}
              of <strong className="font-semibold text-zinc-800">{total}</strong>{" "}
              {itemLabel}
            </>
          )}
        </span>

        <label className="inline-flex items-center gap-1.5 text-zinc-500">
          <span className="hidden sm:inline">Per page</span>
          <select
            aria-label="Records per page"
            value={limit}
            onChange={(e) => {
              onLimitChange(Number(e.target.value));
              onPageChange(1);
            }}
            className="rounded-full border border-zinc-200/80 bg-[#F6F7F9] px-2.5 py-1 text-[11.5px] font-medium text-zinc-700 outline-none focus:border-[#0D7A47] cursor-pointer"
          >
            {pageSizeOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(Math.max(1, page - 1))}
          className="inline-flex items-center gap-1 rounded-full border border-zinc-200/80 bg-white px-2.5 py-1 text-[11.5px] font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Previous</span>
        </button>

        {pageNumbers.map((entry, idx) =>
          entry === "ellipsis" ? (
            <span
              key={`ellipsis-${idx}`}
              className="px-1.5 text-[11.5px] text-zinc-400 select-none"
            >
              …
            </span>
          ) : (
            <button
              key={entry}
              type="button"
              onClick={() => onPageChange(entry)}
              aria-current={entry === page ? "page" : undefined}
              className={`min-w-[28px] h-7 rounded-full px-2 text-[11.5px] font-semibold tabular-nums transition-colors cursor-pointer ${
                entry === page
                  ? "bg-[#0D7A47] text-white shadow-xs"
                  : "border border-zinc-200/70 bg-white text-zinc-700 hover:bg-zinc-50"
              }`}
            >
              {entry}
            </button>
          )
        )}

        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
          className="inline-flex items-center gap-1 rounded-full border border-zinc-200/80 bg-white px-2.5 py-1 text-[11.5px] font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
        >
          <span className="hidden sm:inline">Next</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

