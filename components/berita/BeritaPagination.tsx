import React from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  buildBeritaUrl,
  getVisiblePageNumbers,
  type BeritaQueryState,
  type PaginationMeta,
} from '@/lib/utils/berita-archive';

interface BeritaPaginationProps {
  pagination: PaginationMeta;
  state: BeritaQueryState;
}

export default function BeritaPagination({
  pagination,
  state,
}: BeritaPaginationProps) {
  if (pagination.totalPages <= 1) {
    return null;
  }

  const rangeStart = pagination.from + 1;
  const rangeEnd = Math.min(pagination.totalItems, pagination.to + 1);
  const pageNumbers = getVisiblePageNumbers(pagination.page, pagination.totalPages);

  return (
    <div className="mt-12 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-border/60 pt-6">
      <p className="text-xs sm:text-sm text-muted-foreground">
        Menampilkan {rangeStart}–{rangeEnd} dari {pagination.totalItems} berita
      </p>

      <nav
        aria-label="Navigasi halaman berita"
        className="flex flex-wrap items-center justify-center gap-1.5"
      >
        {pagination.page > 1 ? (
          <Link
            href={buildBeritaUrl({ ...state, page: pagination.page - 1 })}
            className="inline-flex items-center gap-1 h-9 px-3 rounded-xl border border-border bg-card text-xs font-medium text-foreground hover:bg-muted transition-colors"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Sebelumnya</span>
          </Link>
        ) : (
          <span
            aria-disabled="true"
            className="inline-flex items-center gap-1 h-9 px-3 rounded-xl border border-border/60 bg-muted/40 text-xs font-medium text-muted-foreground/60 cursor-not-allowed"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Sebelumnya</span>
          </span>
        )}

        {pageNumbers.map((entry, idx) => {
          if (entry === 'ellipsis') {
            return (
              <span
                key={`ellipsis-${idx}`}
                className="inline-flex items-center justify-center h-9 px-2 text-xs text-muted-foreground"
              >
                …
              </span>
            );
          }

          const isCurrent = entry === pagination.page;
          return (
            <Link
              key={entry}
              href={buildBeritaUrl({ ...state, page: entry })}
              aria-current={isCurrent ? 'page' : undefined}
              className={cn(
                'inline-flex items-center justify-center h-9 min-w-9 px-3 rounded-xl border text-xs font-semibold transition-colors',
                isCurrent
                  ? 'bg-primary text-primary-foreground border-primary shadow-xs'
                  : 'bg-card text-foreground border-border hover:bg-muted'
              )}
            >
              {entry}
            </Link>
          );
        })}

        {pagination.page < pagination.totalPages ? (
          <Link
            href={buildBeritaUrl({ ...state, page: pagination.page + 1 })}
            className="inline-flex items-center gap-1 h-9 px-3 rounded-xl border border-border bg-card text-xs font-medium text-foreground hover:bg-muted transition-colors"
          >
            <span>Berikutnya</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        ) : (
          <span
            aria-disabled="true"
            className="inline-flex items-center gap-1 h-9 px-3 rounded-xl border border-border/60 bg-muted/40 text-xs font-medium text-muted-foreground/60 cursor-not-allowed"
          >
            <span>Berikutnya</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </span>
        )}
      </nav>
    </div>
  );
}
