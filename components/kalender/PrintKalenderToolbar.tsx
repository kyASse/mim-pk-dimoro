'use client';

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, FileSpreadsheet, Printer } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  type AcademicCalendarEventLike,
  filterEventsByAcademicYear,
  toAcademicYearQueryParam,
} from '@/lib/utils/academic-year';
import { exportAcademicYearToExcel } from '@/lib/utils/calendar-export';

export function resolveBackHref(from?: string | null): string {
  return from === 'admin' ? '/admin/kalender' : '/kalender-akademik';
}

export interface PrintKalenderToolbarProps {
  academicYear: string;
  availableAcademicYears: string[];
  events: AcademicCalendarEventLike[];
  from?: string | null;
  autoPrint?: boolean;
}

export default function PrintKalenderToolbar({
  academicYear,
  availableAcademicYears,
  events,
  from,
  autoPrint = false,
}: PrintKalenderToolbarProps) {
  const router = useRouter();
  const selectId = useId();
  const hasTriggeredAutoPrint = useRef(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);

  const yearEvents = useMemo(
    () => filterEventsByAcademicYear(events, academicYear),
    [events, academicYear]
  );

  useEffect(() => {
    if (autoPrint && !hasTriggeredAutoPrint.current) {
      hasTriggeredAutoPrint.current = true;
      window.print();
    }
  }, [autoPrint]);

  const backHref = resolveBackHref(from);

  const handleYearChange = (nextYear: string) => {
    const param = toAcademicYearQueryParam(nextYear);
    const suffix = from === 'admin' ? '&from=admin' : '';
    router.push(`/kalender-akademik/cetak?tahun=${param}${suffix}`);
  };

  const handleDownloadExcel = async () => {
    if (isExportingExcel) return;
    setIsExportingExcel(true);
    try {
      const ok = await exportAcademicYearToExcel(events, academicYear);
      if (ok) {
        toast.success(`Agenda TA ${academicYear} berhasil diunduh (.xlsx)`);
      } else {
        toast.info(`Belum ada agenda untuk Tahun Ajaran ${academicYear}`);
      }
    } catch (error) {
      console.error('Gagal mengekspor Excel kalender:', error);
      toast.error('Gagal mengekspor file Excel. Silakan coba lagi.');
    } finally {
      setIsExportingExcel(false);
    }
  };

  return (
    <div className="print:hidden sticky top-0 z-20 mb-4 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-border bg-card px-3.5 py-2.5 sm:px-4 sm:py-3 shadow-xs max-w-[210mm] mx-auto">
      <div className="flex flex-wrap items-center gap-2.5 min-w-0">
        <Link
          href={backHref}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 h-10 sm:h-9 text-xs font-semibold text-foreground hover:bg-muted transition-colors shrink-0"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Kembali</span>
        </Link>

        <div className="flex items-center gap-2">
          <label htmlFor={selectId} className="sr-only">
            Tahun Ajaran
          </label>
          <select
            id={selectId}
            aria-label="Tahun Ajaran"
            value={academicYear}
            onChange={(e) => handleYearChange(e.target.value)}
            className="h-10 text-sm sm:h-9 sm:text-xs rounded-lg border border-input bg-background px-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
          >
            {availableAcademicYears.map((year) => (
              <option key={year} value={year}>
                TA {year}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <Button
          type="button"
          variant="outline"
          disabled={yearEvents.length === 0 || isExportingExcel}
          onClick={handleDownloadExcel}
          className="gap-1.5 h-10 sm:h-9 text-xs font-semibold"
        >
          <FileSpreadsheet className="h-4 w-4" />
          <span>Unduh Excel</span>
        </Button>

        <Button
          type="button"
          onClick={() => window.print()}
          className="gap-1.5 h-10 sm:h-9 text-xs font-semibold"
        >
          <Printer className="h-4 w-4" />
          <span>Cetak / Simpan PDF</span>
        </Button>
      </div>
    </div>
  );
}
