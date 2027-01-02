import React from 'react';
import {
  type AcademicCalendarEventLike,
  filterEventsByAcademicYear,
  formatEventDateRangeId,
  groupEventsBySemesterAndMonth,
} from '@/lib/utils/academic-year';
import { getCategoryConfig } from '@/lib/constants/calendar';
import { sortKategoriItems, type MasterKategoriRecord } from '@/lib/utils/kategori';
import { SCHOOL_DOMAIN, SCHOOL_FULL_NAME } from '@/lib/school-config';

export interface KalenderPrintViewProps {
  academicYear: string;
  events: AcademicCalendarEventLike[];
  referenceDate?: Date;
  categories?: MasterKategoriRecord[];
}

function formatPrintTimestamp(date: Date): string {
  return date.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export default function KalenderPrintView({
  academicYear,
  events,
  referenceDate,
  categories,
}: KalenderPrintViewProps) {
  const yearEvents = filterEventsByAcademicYear(events, academicYear);
  const semesters = groupEventsBySemesterAndMonth(yearEvents, academicYear);

  const orderMap = new Map<string, number>();
  if (categories && categories.length > 0) {
    categories.forEach((item) => {
      orderMap.set(item.nama.trim().toLowerCase(), item.urutan);
    });
  }
  const uniqueCategories = Array.from(
    new Set(yearEvents.map((e) => e.kategori).filter(Boolean))
  );
  const legendCategories = sortKategoriItems(
    uniqueCategories.map((nama) => ({
      nama,
      urutan: orderMap.get(nama.trim().toLowerCase()) ?? Number.MAX_SAFE_INTEGER,
    }))
  ).map((item) => item.nama);

  const printDateLabel = formatPrintTimestamp(referenceDate ?? new Date());
  const cleanDomain = SCHOOL_DOMAIN.replace(/^https?:\/\//, '');

  return (
    <article
      id="print-kalender-mim"
      className="mx-auto w-full max-w-[210mm] bg-white text-black p-6 sm:p-10 shadow-sm border border-gray-200 print:max-w-none print:p-0 print:m-0 print:shadow-none print:border-0 text-[10pt] leading-[1.4]"
    >
      {/* KOP SURAT RESMI */}
      <header className="text-center pb-2.5 mb-4 border-b-4 border-double border-black break-inside-avoid">
        <p className="text-[11.5pt] font-bold uppercase tracking-wide leading-tight">
          MAJELIS PENDIDIKAN DASAR DAN MENENGAH
        </p>
        <p className="text-[11.5pt] font-bold uppercase tracking-wide leading-tight">
          PIMPINAN DAERAH MUHAMMADIYAH SUKOHARJO
        </p>
        <h2 className="text-[13.5pt] font-extrabold uppercase tracking-wider leading-snug my-0.5">
          MADRASAH IBTIDAIYAH MUHAMMADIYAH ( MIM ) DIMORO
        </h2>
        <p className="text-[9.5pt] font-semibold tracking-wider uppercase">
          STATUS TERAKREDITASI A
        </p>
        <p className="text-[9pt] italic text-gray-800 leading-tight mt-0.5">
          Alamat : Dimoro Rt. 03 / Rw. X Parangjoro, Grogol Sukoharjo Kode Pos 57552
        </p>
      </header>

      {/* JUDUL DOKUMEN */}
      <div className="text-center mb-4 break-inside-avoid">
        <h1 className="text-[13pt] font-bold uppercase underline tracking-wider">
          KALENDER AKADEMIK
        </h1>
        <p className="text-[10.5pt] font-semibold mt-0.5">
          Tahun Pelajaran {academicYear} (Juli – Juni)
        </p>
      </div>

      {/* LEGENDA KATEGORI */}
      {legendCategories.length > 0 && (
        <section
          aria-label="Legenda Kategori"
          className="mb-4 rounded border border-gray-300 bg-gray-50/70 px-3 py-2 break-inside-avoid"
        >
          <p className="text-[8.5pt] font-bold uppercase tracking-wider text-gray-700 mb-1.5">
            Keterangan Kategori Kegiatan
          </p>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {legendCategories.map((cat) => {
              const config = getCategoryConfig(cat, categories);
              return (
                <span
                  key={cat}
                  className="inline-flex items-center gap-1.5 text-[8.5pt] text-gray-900"
                >
                  <span
                    className="inline-block w-2.5 h-2.5 rounded-full shrink-0 border border-black/15"
                    style={{ backgroundColor: config.dotColor }}
                  />
                  <span>{cat}</span>
                </span>
              );
            })}
          </div>
        </section>
      )}

      {/* TABEL AGENDA PER SEMESTER & BULAN */}
      <div className="space-y-5">
        {semesters.map((semester) => (
          <section key={semester.id} className="space-y-3">
            <div className="flex items-baseline justify-between border-b-2 border-black pb-1 break-inside-avoid break-after-avoid">
              <h2 className="text-[11pt] font-bold uppercase tracking-wide">
                {semester.title} ({semester.periodLabel})
              </h2>
              <span className="text-[8.5pt] font-medium text-gray-700">
                {semester.totalEvents} agenda
              </span>
            </div>

            {semester.months.length === 0 ? (
              <p className="text-[9.5pt] italic text-gray-600 py-2 px-3 border border-dashed border-gray-300 rounded">
                Belum ada agenda terjadwal pada {semester.title}.
              </p>
            ) : (
              <div className="space-y-3.5">
                {semester.months.map((month) => (
                  <div key={month.key} className="space-y-1">
                    <h3 className="text-[10pt] font-bold text-gray-900 bg-gray-100 px-2.5 py-1 border border-gray-300 border-b-0 break-inside-avoid break-after-avoid">
                      {month.label}
                    </h3>
                    <table className="w-full border-collapse border border-gray-300 text-[9.5pt]">
                      <thead>
                        <tr className="bg-gray-50 text-left break-inside-avoid">
                          <th className="border border-gray-300 px-2.5 py-1.5 font-semibold w-[26%]">
                            Tanggal
                          </th>
                          <th className="border border-gray-300 px-2.5 py-1.5 font-semibold w-[49%]">
                            Kegiatan &amp; Keterangan
                          </th>
                          <th className="border border-gray-300 px-2.5 py-1.5 font-semibold w-[25%]">
                            Kategori
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {month.events.map((event) => {
                          const config = getCategoryConfig(event.kategori, categories);
                          const dateLabel = formatEventDateRangeId(
                            event.tanggal,
                            event.tanggal_berakhir
                          );
                          return (
                            <tr key={event.id} className="align-top break-inside-avoid">
                              <td className="border border-gray-300 px-2.5 py-1.5 font-medium whitespace-nowrap">
                                <div>{dateLabel}</div>
                                {event.waktu && (
                                  <div className="text-[8.5pt] text-gray-600 font-normal mt-0.5">
                                    {event.waktu}
                                  </div>
                                )}
                              </td>
                              <td className="border border-gray-300 px-2.5 py-1.5">
                                <div className="font-semibold text-gray-900">
                                  {event.judul}
                                </div>
                                {event.deskripsi && (
                                  <p className="text-[8.5pt] text-gray-700 mt-0.5 leading-snug">
                                    {event.deskripsi}
                                  </p>
                                )}
                              </td>
                              <td className="border border-gray-300 px-2.5 py-1.5">
                                <span className="inline-flex items-center gap-1.5 text-[8.5pt] font-medium">
                                  <span
                                    className="inline-block w-2 h-2 rounded-full shrink-0"
                                    style={{ backgroundColor: config.dotColor }}
                                  />
                                  <span>{event.kategori}</span>
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ))}
              </div>
            )}
          </section>
        ))}
      </div>

      {/* FOOTER RESMI MADRASAH */}
      <footer className="mt-6 pt-2.5 border-t border-gray-300 flex flex-wrap items-center justify-between gap-2 text-[8.5pt] text-gray-600 break-inside-avoid">
        <span>
          {SCHOOL_FULL_NAME} · {cleanDomain}
        </span>
        <span>Dicetak pada {printDateLabel}</span>
      </footer>
    </article>
  );
}
