'use client';

import React, { useMemo, useState, useId } from 'react';
import Link from 'next/link';
import {
  CalendarCheck2,
  Download,
  FileSpreadsheet,
  Printer,
  Smartphone,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  type AcademicCalendarEventLike,
  filterEventsByAcademicYear,
  getAvailableAcademicYears,
  getCurrentAcademicYear,
  toAcademicYearQueryParam,
} from '@/lib/utils/academic-year';
import {
  downloadAcademicYearICal,
  exportAcademicYearToExcel,
} from '@/lib/utils/calendar-export';
import { cn } from '@/lib/utils';

export interface AcademicYearDownloadDialogProps {
  events: AcademicCalendarEventLike[];
  source?: 'public' | 'admin';
  triggerClassName?: string;
  triggerLabel?: string;
}

export default function AcademicYearDownloadDialog({
  events,
  source = 'public',
  triggerClassName,
  triggerLabel = 'Unduh 1 Tahun',
}: AcademicYearDownloadDialogProps) {
  const selectId = useId();
  const [open, setOpen] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);

  const availableYears = useMemo(
    () => getAvailableAcademicYears(events),
    [events]
  );

  const defaultYear = useMemo(() => {
    const current = getCurrentAcademicYear();
    return availableYears.includes(current) ? current : availableYears[0];
  }, [availableYears]);

  const [selectedYear, setSelectedYear] = useState<string>(defaultYear);

  const activeYear = availableYears.includes(selectedYear)
    ? selectedYear
    : defaultYear;

  const yearEvents = useMemo(
    () => filterEventsByAcademicYear(events, activeYear),
    [events, activeYear]
  );

  const yearParam = toAcademicYearQueryParam(activeYear);
  const printHref =
    source === 'admin'
      ? `/kalender-akademik/cetak?tahun=${yearParam}&from=admin`
      : `/kalender-akademik/cetak?tahun=${yearParam}`;

  const hasEvents = yearEvents.length > 0;

  const handleDownloadExcel = async () => {
    if (isExportingExcel) return;
    setIsExportingExcel(true);
    try {
      const ok = await exportAcademicYearToExcel(events, activeYear);
      if (ok) {
        toast.success(`Agenda TA ${activeYear} berhasil diunduh (.xlsx)`);
      } else {
        toast.info(`Belum ada agenda untuk Tahun Ajaran ${activeYear}`);
      }
    } catch (error) {
      console.error('Gagal mengekspor Excel kalender:', error);
      toast.error('Gagal mengekspor file Excel. Silakan coba lagi.');
    } finally {
      setIsExportingExcel(false);
    }
  };

  const handleDownloadICal = () => {
    const ok = downloadAcademicYearICal(events, activeYear);
    if (ok) {
      toast.success(`Kalender TA ${activeYear} berhasil diekspor (.ics)`);
    } else {
      toast.info(`Belum ada agenda untuk Tahun Ajaran ${activeYear}`);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          className={cn(
            'h-10 sm:h-9 px-3.5 rounded-xl border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/90 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 active:scale-[0.98] transition-all text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap',
            triggerClassName
          )}
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>{triggerLabel}</span>
        </button>
      </DialogTrigger>

      <DialogContent className="sm:max-w-md rounded-2xl border border-emerald-950/10 dark:border-white/10">
        <DialogHeader className="space-y-1.5 text-left">
          <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
            <CalendarCheck2 className="w-4 h-4" />
            <span className="text-xs font-bold uppercase tracking-wider">
              Ekspor Kalender Akademik
            </span>
          </div>
          <DialogTitle className="text-lg font-bold">
            Unduh Agenda 1 Tahun Ajaran
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Tentukan periode Juli – Juni, lalu unduh atau cetak rekap jadwal resmi madrasah.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-1">
          {/* Pemilih Tahun Ajaran */}
          <div className="space-y-1.5">
            <label
              htmlFor={selectId}
              className="block text-xs font-semibold text-foreground"
            >
              Tahun Ajaran
            </label>
            <select
              id={selectId}
              value={activeYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="w-full h-10 text-sm sm:h-9 sm:text-xs rounded-xl border border-input bg-background px-3 text-foreground focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
            >
              {availableYears.map((year) => (
                <option key={year} value={year}>
                  Tahun Pelajaran {year} (Juli – Juni)
                </option>
              ))}
            </select>

            <p className="text-xs text-muted-foreground">
              {hasEvents ? (
                <>
                  Tersedia{' '}
                  <span className="font-semibold text-foreground">
                    {yearEvents.length} agenda terdaftar
                  </span>{' '}
                  pada Tahun Pelajaran {activeYear}.
                </>
              ) : (
                <span className="text-amber-700 dark:text-amber-400 font-medium">
                  Belum ada agenda terjadwal untuk Tahun Pelajaran {activeYear}.
                </span>
              )}
            </p>
          </div>

          {/* Pilihan Format Unduhan */}
          <div className="space-y-2.5">
            <Link
              href={printHref}
              onClick={() => setOpen(false)}
              className="w-full flex items-center gap-3 p-3 rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/40 hover:bg-emerald-100/80 dark:hover:bg-emerald-900/50 transition-colors text-left"
            >
              <div className="w-9 h-9 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
                <Printer className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-emerald-950 dark:text-emerald-100">
                  Cetak / Simpan PDF
                </div>
                <div className="text-[11px] text-emerald-800/80 dark:text-emerald-300/80">
                  Dokumen resmi A4 dengan kop surat madrasah
                </div>
              </div>
            </Link>

            <button
              type="button"
              disabled={!hasEvents || isExportingExcel}
              onClick={handleDownloadExcel}
              className="w-full flex items-center gap-3 p-3 rounded-xl border border-border bg-card hover:bg-muted/60 disabled:opacity-50 disabled:cursor-not-allowed transition-colors text-left"
            >
              <div className="w-9 h-9 rounded-lg bg-green-600/10 text-green-700 dark:text-green-400 flex items-center justify-center shrink-0">
                <FileSpreadsheet className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-foreground">
                  Unduh Excel (.xlsx)
                </div>
                <div className="text-[11px] text-muted-foreground">
                  Tabel rekap 1 tahun ajaran siap olah di spreadsheet
                </div>
              </div>
            </button>

            <button
              type="button"
              disabled={!hasEvents}
              onClick={handleDownloadICal}
              className="w-full flex items-center gap-3 p-3 rounded-xl border border-border bg-card hover:bg-muted/60 disabled:opacity-50 disabled:cursor-not-allowed transition-colors text-left"
            >
              <div className="w-9 h-9 rounded-lg bg-blue-600/10 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
                <Smartphone className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-foreground">
                  Sinkron Kalender HP (.ics)
                </div>
                <div className="text-[11px] text-muted-foreground">
                  Impor agenda TA {activeYear} ke Google / Apple Calendar
                </div>
              </div>
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
