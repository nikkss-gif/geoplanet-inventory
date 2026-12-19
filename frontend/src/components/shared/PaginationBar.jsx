import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function usePagination(items = [], defaultPageSize = 10) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(defaultPageSize);

  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const paginatedItems = useMemo(() => {
    const start = (page - 1) * pageSize;
    return items.slice(start, start + pageSize);
  }, [items, page, pageSize]);

  const pagination = { page, totalPages, total, limit: pageSize };

  const handlePageSizeChange = (nextSize) => {
    setPageSize(nextSize);
    setPage(1);
  };

  return {
    page,
    setPage,
    pageSize,
    setPageSize: handlePageSizeChange,
    paginatedItems,
    pagination,
  };
}

function getPageNumbers(current, total) {
  if (total <= 5) return Array.from({ length: total }, (_, i) => i + 1);
  const pages = new Set([1, total, current, current - 1, current + 1]);
  const sorted = Array.from(pages).filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i < sorted.length; i++) {
    if (i > 0 && sorted[i] - sorted[i - 1] > 1) out.push('...');
    out.push(sorted[i]);
  }
  return out;
}

const PAGE_SIZES = [10, 25, 50, 100];

function PageSizeMenu({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Rows per page"
        className="flex h-7 items-center gap-1.5 rounded-full border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:border-[#0C7C49]/50 focus:outline-none focus:ring-2 focus:ring-[#0C7C49]/25 cursor-pointer"
      >
        <span className="tabular-nums">{value}</span>
        <ChevronDown className={`h-3.5 w-3.5 text-muted-foreground transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="absolute bottom-full left-0 z-50 mb-1.5 min-w-[72px] rounded-xl border border-border bg-popover p-1 shadow-lg">
          {PAGE_SIZES.map((sz) => {
            const active = Number(value) === sz;
            return (
              <button
                key={sz}
                type="button"
                onClick={() => {
                  onChange(sz);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs tabular-nums transition-colors ${
                  active
                    ? 'bg-[#EBF5F0] font-semibold text-[#0C7C49] dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'text-foreground hover:bg-muted'
                }`}
              >
                <span>{sz}</span>
                {active && <Check className="h-3 w-3" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function PaginationBar({ pagination, onPageChange, pageSize, onPageSizeChange, alwaysShow = false }) {
  if (!pagination || pagination.total === 0) return null;
  const { page, totalPages, total, limit } = pagination;
  if (!alwaysShow && total <= 10 && totalPages <= 1) return null;

  const start = (page - 1) * limit + 1;
  const end = Math.min(page * limit, total);
  const pageNumbers = getPageNumbers(page, totalPages);

  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-border px-4 py-3 text-xs text-muted-foreground">
      <div className="flex flex-wrap items-center gap-4">
        <p className="tabular-nums whitespace-nowrap">
          Showing <span className="font-medium text-foreground">{start}</span>–
          <span className="font-medium text-foreground">{end}</span> of{' '}
          <span className="font-medium text-foreground">{total}</span>
        </p>
        {onPageSizeChange ? (
          <>
            <span className="hidden sm:inline-block h-4 w-px bg-border" aria-hidden="true" />
            <div className="flex items-center gap-2 whitespace-nowrap">
              <span className="text-muted-foreground">Rows per page</span>
              <PageSizeMenu value={pageSize || limit} onChange={onPageSizeChange} />
            </div>
          </>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <Button
          size="icon"
          variant="outline"
          className="h-7 w-7"
          disabled={page <= 1}
          onClick={() => onPageChange(1)}
          aria-label="First page"
        >
          <ChevronsLeft className="h-3.5 w-3.5" />
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-7 px-2 text-xs"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Prev</span>
        </Button>
        {pageNumbers.map((num, idx) =>
          num === '...' ? (
            <span key={`e-${idx}`} className="px-1.5 text-muted-foreground">…</span>
          ) : (
            <Button
              key={num}
              size="sm"
              variant={num === page ? 'default' : 'outline'}
              className={`h-7 min-w-[28px] px-2 text-xs tabular-nums ${num === page ? 'bg-[#0C7C49] text-white hover:bg-[#0A683D]' : ''}`}
              onClick={() => onPageChange(num)}
            >
              {num}
            </Button>
          )
        )}
        <Button
          size="sm"
          variant="outline"
          className="h-7 px-2 text-xs"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          <span className="hidden sm:inline">Next</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </Button>
        <Button
          size="icon"
          variant="outline"
          className="h-7 w-7"
          disabled={page >= totalPages}
          onClick={() => onPageChange(totalPages)}
          aria-label="Last page"
        >
          <ChevronsRight className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}
