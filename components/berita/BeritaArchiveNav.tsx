import React from 'react';
import Link from 'next/link';
import { Archive, CalendarDays, Newspaper } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  buildBeritaUrl,
  type ArchiveYearStat,
  type BeritaQueryState,
} from '@/lib/utils/berita-archive';

interface BeritaArchiveNavProps {
  state: BeritaQueryState;
  terbaruCount: number;
  arsipCount: number;
  yearStats: ArchiveYearStat[];
}

export default function BeritaArchiveNav({
  state,
  terbaruCount,
  arsipCount,
  yearStats,
}: BeritaArchiveNavProps) {
  const activeYearStat =
    state.tahun !== undefined
      ? yearStats.find((item) => item.tahun === state.tahun)
      : undefined;

  return (
    <div className="space-y-4 mb-10">
      {/* Row 1: Primary Mode Pill Tabs */}
      <div className="flex justify-center">
        <div className="inline-flex max-w-full items-center gap-1.5 p-1.5 bg-muted/60 dark:bg-muted/30 border border-border/70 rounded-2xl overflow-x-auto scrollbar-none">
          <Link
            href={buildBeritaUrl({ tab: 'terbaru', q: state.q })}
            className={cn(
              'inline-flex items-center gap-2 h-9 rounded-xl text-xs sm:text-sm font-semibold shrink-0 whitespace-nowrap min-w-max px-4 transition-all',
              state.tab === 'terbaru'
                ? 'bg-card text-foreground shadow-xs border border-border/80'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <Newspaper className="w-3.5 h-3.5 text-primary" />
            <span>Berita Terbaru ({terbaruCount})</span>
          </Link>

          <Link
            href={buildBeritaUrl({ tab: 'arsip', q: state.q })}
            className={cn(
              'inline-flex items-center gap-2 h-9 rounded-xl text-xs sm:text-sm font-semibold shrink-0 whitespace-nowrap min-w-max px-4 transition-all',
              state.tab === 'arsip'
                ? 'bg-card text-foreground shadow-xs border border-border/80'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <Archive className="w-3.5 h-3.5 text-primary" />
            <span>Arsip Berita ({arsipCount})</span>
          </Link>
        </div>
      </div>

      {/* Row 2: Yearly Archive Classification */}
      {state.tab === 'arsip' && yearStats.length > 0 && (
        <div className="rounded-2xl border border-border/70 bg-card/70 p-3 sm:p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground shrink-0">
              <CalendarDays className="w-3.5 h-3.5 text-primary" />
              <span>Arsip per Tahun:</span>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-0.5">
              <Link
                href={buildBeritaUrl({ tab: 'arsip', q: state.q })}
                className={cn(
                  'inline-flex items-center h-8 rounded-full text-xs font-medium shrink-0 whitespace-nowrap min-w-max px-4 border transition-colors',
                  state.tahun === undefined
                    ? 'bg-primary text-primary-foreground border-primary shadow-xs'
                    : 'bg-background text-muted-foreground border-border hover:text-foreground hover:border-primary/40'
                )}
              >
                Semua Tahun ({arsipCount})
              </Link>

              {yearStats.map((yearItem) => {
                const isActiveYear = state.tahun === yearItem.tahun;
                return (
                  <Link
                    key={yearItem.tahun}
                    href={buildBeritaUrl({
                      tab: 'arsip',
                      tahun: yearItem.tahun,
                      q: state.q,
                    })}
                    className={cn(
                      'inline-flex items-center h-8 rounded-full text-xs font-medium shrink-0 whitespace-nowrap min-w-max px-4 border transition-colors',
                      isActiveYear
                        ? 'bg-primary text-primary-foreground border-primary shadow-xs'
                        : 'bg-background text-muted-foreground border-border hover:text-foreground hover:border-primary/40'
                    )}
                  >
                    {yearItem.tahun} ({yearItem.count})
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Row 3: Optional Month Sub-Filter when a specific year is selected */}
          {activeYearStat && activeYearStat.months.length > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 pt-2.5 border-t border-border/50">
              <span className="text-xs font-medium text-muted-foreground shrink-0">
                Bulan ({activeYearStat.tahun}):
              </span>

              <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-0.5">
                <Link
                  href={buildBeritaUrl({
                    tab: 'arsip',
                    tahun: activeYearStat.tahun,
                    q: state.q,
                  })}
                  className={cn(
                    'inline-flex items-center h-7 rounded-full text-xs font-medium shrink-0 whitespace-nowrap min-w-max px-4 border transition-colors',
                    state.bulan === undefined
                      ? 'bg-secondary text-secondary-foreground border-border font-semibold'
                      : 'bg-background text-muted-foreground border-border/80 hover:text-foreground'
                  )}
                >
                  Semua Bulan
                </Link>

                {activeYearStat.months.map((monthItem) => {
                  const isActiveMonth = state.bulan === monthItem.bulan;
                  return (
                    <Link
                      key={monthItem.bulan}
                      href={buildBeritaUrl({
                        tab: 'arsip',
                        tahun: activeYearStat.tahun,
                        bulan: monthItem.bulan,
                        q: state.q,
                      })}
                      className={cn(
                        'inline-flex items-center h-7 rounded-full text-xs font-medium shrink-0 whitespace-nowrap min-w-max px-4 border transition-colors',
                        isActiveMonth
                          ? 'bg-secondary text-secondary-foreground border-border font-semibold'
                          : 'bg-background text-muted-foreground border-border/80 hover:text-foreground'
                      )}
                    >
                      {monthItem.label} ({monthItem.count})
                    </Link>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
