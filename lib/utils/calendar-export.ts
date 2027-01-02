// lib/utils/calendar-export.ts

import {
  sanitizeSpreadsheetFormulaForExport,
  writeSpreadsheetFile,
  type SpreadsheetSheetData,
} from '@/lib/import/spreadsheet';
import {
  type AcademicCalendarEventLike,
  filterEventsByAcademicYear,
  formatEventDateRangeId,
  groupEventsBySemesterAndMonth,
  parseAcademicYearParam,
  toAcademicYearQueryParam,
} from './academic-year';

/**
 * Format string tanggal (YYYY-MM-DD atau ISO) ke format tanggal iCalendar (YYYYMMDD)
 */
export function formatToICalDate(dateInput: string | Date): string {
  if (typeof dateInput === 'string') {
    const match = dateInput.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) {
      return `${match[1]}${match[2]}${match[3]}`;
    }
  }
  const d = new Date(dateInput);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}${month}${day}`;
}

/**
 * Mengambil tanggal berikutnya (H+1) dalam format iCalendar (YYYYMMDD)
 * Diperlukan untuk DTEND pada event all-day karena spesifikasi RFC 5545 mensyaratkan DTEND bersifat eksklusif.
 */
export function getNextDayICalDate(dateInput: string | Date): string {
  let d: Date;
  if (typeof dateInput === 'string') {
    const match = dateInput.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) {
      d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    } else {
      d = new Date(dateInput);
    }
  } else {
    d = new Date(dateInput.getTime());
  }
  d.setDate(d.getDate() + 1);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}${month}${day}`;
}

/**
 * Escape karakter khusus sesuai spesifikasi RFC 5545
 */
export function escapeICalText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\n|\r/g, '\\n');
}

/**
 * Membuat blok VEVENT standar iCalendar (RFC 5545) untuk satu event
 */
export function generateICalEvent(event: AcademicCalendarEventLike): string {
  const startDateStr = formatToICalDate(event.tanggal);
  const endDateRaw = event.tanggal_berakhir || event.tanggal;
  const endDateStr = getNextDayICalDate(endDateRaw);

  const uid = `event-${event.id || 'mim'}-${startDateStr}@mimpkdimoro.sch.id`;
  const now = new Date();
  const dtstamp = now.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';

  let description = event.deskripsi || '';
  if (event.waktu) {
    description = description ? `Waktu: ${event.waktu}\n\n${description}` : `Waktu: ${event.waktu}`;
  }

  const lines = [
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${dtstamp}`,
    `DTSTART;VALUE=DATE:${startDateStr}`,
    `DTEND;VALUE=DATE:${endDateStr}`,
    `SUMMARY:${escapeICalText(event.judul)}`,
    description ? `DESCRIPTION:${escapeICalText(description)}` : '',
    event.kategori ? `CATEGORIES:${escapeICalText(event.kategori)}` : '',
    'STATUS:CONFIRMED',
    'END:VEVENT',
  ].filter(Boolean);

  return lines.join('\r\n');
}

/**
 * Membungkus daftar event dalam struktur VCALENDAR lengkap (RFC 5545)
 */
export function generateICalContent(
  events: AcademicCalendarEventLike | AcademicCalendarEventLike[],
  calendarName: string = 'Kalender Akademik MIM PK Dimoro'
): string {
  const eventList = Array.isArray(events) ? events : [events];
  const vevents = eventList.map(generateICalEvent).join('\r\n');

  const header = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//MIM PK Dimoro//Academic Calendar//ID',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${calendarName}`,
  ].join('\r\n');

  const footer = 'END:VCALENDAR';

  return `${header}\r\n${vevents}\r\n${footer}`;
}

/**
 * Men-download file iCalendar (.ics) pada environment browser
 */
export function downloadICalFile(
  events: AcademicCalendarEventLike | AcademicCalendarEventLike[],
  filename: string = 'kalender-akademik.ics',
  calendarName?: string
): void {
  if (typeof window === 'undefined') return;

  const content = generateICalContent(events, calendarName);
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename.endsWith('.ics') ? filename : `${filename}.ics`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Membuat tautan "Add to Google Calendar" untuk suatu event
 */
export function createGoogleCalendarUrl(event: AcademicCalendarEventLike): string {
  const startDateStr = formatToICalDate(event.tanggal);
  const endDateRaw = event.tanggal_berakhir || event.tanggal;
  const endDateStr = getNextDayICalDate(endDateRaw);

  const dates = `${startDateStr}/${endDateStr}`;

  let details = event.deskripsi || '';
  if (event.waktu) {
    details = details ? `Waktu: ${event.waktu}\n\n${details}` : `Waktu: ${event.waktu}`;
  }
  if (event.kategori) {
    details = details ? `${details}\nKategori: ${event.kategori}` : `Kategori: ${event.kategori}`;
  }

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: event.judul,
    dates: dates,
  });

  if (details) {
    params.set('details', details);
  }

  params.set('location', 'MIM PK Dimoro');

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export const ACADEMIC_YEAR_EXCEL_HEADERS = [
  'No',
  'Semester',
  'Bulan',
  'Tanggal Mulai',
  'Tanggal Berakhir',
  'Rentang Tanggal',
  'Nama Kegiatan',
  'Kategori',
  'Waktu',
  'Keterangan',
] as const;

/**
 * Mencegah Spreadsheet Formula Injection pada sel teks bebas sebelum ekspor ke Excel/CSV.
 */
export function sanitizeExcelCell(value: string | null | undefined): string {
  if (value === null || value === undefined) return '-';
  if (value === '') return '-';

  const trimmedLeft = value.replace(/^ +/, '');
  if (!trimmedLeft) return '-';

  return sanitizeSpreadsheetFormulaForExport(value);
}

/**
 * Menyiapkan baris terstruktur untuk rekap agenda 1 Tahun Ajaran di Excel (.xlsx).
 */
export function prepareAcademicYearExcelRows(
  events: AcademicCalendarEventLike[],
  academicYear: string
): Array<Array<string | number>> {
  const semesters = groupEventsBySemesterAndMonth(events, academicYear);
  const rows: Array<Array<string | number>> = [];
  let rowIndex = 1;

  for (const semester of semesters) {
    for (const month of semester.months) {
      for (const event of month.events) {
        const startIso = event.tanggal.slice(0, 10);
        const rawEnd = event.tanggal_berakhir ? event.tanggal_berakhir.slice(0, 10) : '';
        const endIso = rawEnd && rawEnd >= startIso ? rawEnd : startIso;

        rows.push([
          rowIndex,
          semester.title,
          month.label,
          startIso,
          endIso,
          formatEventDateRangeId(startIso, endIso),
          sanitizeExcelCell(event.judul),
          sanitizeExcelCell(event.kategori),
          sanitizeExcelCell(event.waktu),
          sanitizeExcelCell(event.deskripsi),
        ]);
        rowIndex += 1;
      }
    }
  }

  return rows;
}

/**
 * Mengekspor agenda 1 Tahun Ajaran penuh ke file Excel (.xlsx).
 * Mengembalikan false jika tidak ada agenda pada Tahun Ajaran tersebut.
 */
export async function exportAcademicYearToExcel(
  events: AcademicCalendarEventLike[],
  academicYear: string
): Promise<boolean> {
  const rows = prepareAcademicYearExcelRows(events, academicYear);
  if (rows.length === 0) return false;

  const yearSlug = toAcademicYearQueryParam(academicYear);
  const sheetName = `Kalender ${yearSlug}`.replace(/\//g, '-').slice(0, 31);

  const sheet: SpreadsheetSheetData = {
    name: sheetName,
    columns: [5, 16, 16, 14, 16, 24, 36, 26, 18, 42].map((width) => ({
      width,
    })),
    rows: [
      ACADEMIC_YEAR_EXCEL_HEADERS.map((header) => ({
        value: header,
        fontWeight: 'bold',
        type: String,
      })),
      ...rows.map((row) =>
        row.map((cell) =>
          typeof cell === 'number'
            ? { value: cell, type: Number }
            : { value: cell, type: String }
        )
      ),
    ],
  };

  await writeSpreadsheetFile(
    [sheet],
    `kalender-akademik-mim-dimoro-TA-${yearSlug}.xlsx`
  );
  return true;
}

/**
 * Mengunduh file iCalendar (.ics) yang telah difilter khusus untuk 1 Tahun Ajaran terpilih.
 * Mengembalikan false jika tidak ada agenda pada Tahun Ajaran tersebut.
 */
export function downloadAcademicYearICal(
  events: AcademicCalendarEventLike[],
  academicYear: string
): boolean {
  const normalizedYear = parseAcademicYearParam(academicYear);
  const filtered = filterEventsByAcademicYear(events, normalizedYear);
  if (filtered.length === 0) return false;

  const yearSlug = toAcademicYearQueryParam(normalizedYear);
  downloadICalFile(
    filtered,
    `kalender-akademik-mim-dimoro-TA-${yearSlug}.ics`,
    `Kalender Akademik MIM Dimoro TA ${normalizedYear}`
  );
  return true;
}
