import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { getCategoriesByModul } from '@/lib/services/kategori';
import { SCHOOL_NAME } from '@/lib/school-config';
import {
  type AcademicCalendarEventLike,
  filterEventsByAcademicYear,
  getAvailableAcademicYears,
  parseAcademicYearParam,
} from '@/lib/utils/academic-year';
import KalenderPrintView from '@/components/kalender/KalenderPrintView';
import PrintKalenderToolbar from '@/components/kalender/PrintKalenderToolbar';

export const dynamic = 'force-dynamic';

type CetakKalenderPageProps = {
  searchParams?: Promise<{
    tahun?: string;
    from?: string;
    autoprint?: string;
  }>;
};

export async function generateMetadata({
  searchParams,
}: CetakKalenderPageProps): Promise<Metadata> {
  const resolved = searchParams ? await searchParams : undefined;
  const academicYear = parseAcademicYearParam(resolved?.tahun);
  return {
    title: `Cetak Kalender Akademik TA ${academicYear} - ${SCHOOL_NAME}`,
    description: `Rekap agenda Kalender Akademik Tahun Pelajaran ${academicYear} ${SCHOOL_NAME}.`,
  };
}

export default async function CetakKalenderPage({
  searchParams,
}: CetakKalenderPageProps) {
  const resolvedSearchParams = searchParams ? await searchParams : undefined;
  const academicYear = parseAcademicYearParam(resolvedSearchParams?.tahun);
  const autoPrint = resolvedSearchParams?.autoprint === '1';

  const supabase = await createClient();
  const [{ data, error }, masterCategories] = await Promise.all([
    supabase
      .from('kalender_akademik')
      .select('*')
      .order('tanggal', { ascending: true }),
    getCategoriesByModul('kalender', { includeInactive: true }),
  ]);

  if (error) {
    console.error('Error fetching kalender akademik for print:', error);
  }

  const allEvents: AcademicCalendarEventLike[] = (data || []) as AcademicCalendarEventLike[];
  const availableAcademicYears = Array.from(
    new Set([academicYear, ...getAvailableAcademicYears(allEvents)])
  ).sort((a, b) => b.localeCompare(a));

  const yearEvents = filterEventsByAcademicYear(allEvents, academicYear);

  return (
    <div className="min-h-screen bg-muted/30 py-4 px-3 sm:px-6 print:min-h-0 print:bg-white print:p-0">
      <PrintKalenderToolbar
        academicYear={academicYear}
        availableAcademicYears={availableAcademicYears}
        events={yearEvents}
        from={resolvedSearchParams?.from}
        autoPrint={autoPrint}
      />
      <KalenderPrintView
        academicYear={academicYear}
        events={yearEvents}
        categories={masterCategories}
      />
    </div>
  );
}
