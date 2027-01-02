// lib/utils/academic-year.ts

export interface AcademicCalendarEventLike {
  id: number;
  judul: string;
  tanggal: string;
  tanggal_berakhir?: string | null;
  waktu?: string | null;
  deskripsi?: string | null;
  kategori: string;
  warna?: string | null;
}

export interface AcademicYearRange {
  academicYear: string;
  startYear: number;
  endYear: number;
  startDate: string;
  endDate: string;
}

export interface AcademicMonthGroup<T extends AcademicCalendarEventLike = AcademicCalendarEventLike> {
  key: string;
  monthNumber: number;
  year: number;
  label: string;
  events: T[];
}

export interface AcademicSemesterGroup<T extends AcademicCalendarEventLike = AcademicCalendarEventLike> {
  id: 'gasal' | 'genap';
  title: string;
  periodLabel: string;
  months: AcademicMonthGroup<T>[];
  totalEvents: number;
}

const BULAN_SHORT_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
] as const;

const BULAN_FULL_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

interface ParsedIsoDate {
  iso: string;
  year: number;
  month: number; // 1..12
  day: number; // 1..31
}

function parseIsoDate(dateInput?: string | null): ParsedIsoDate | null {
  if (!dateInput) return null;
  const trimmed = dateInput.trim().slice(0, 10);
  const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  return {
    iso: `${match[1]}-${match[2]}-${match[3]}`,
    year,
    month,
    day,
  };
}

function getNormalizedEventBounds(event: AcademicCalendarEventLike): {
  start: ParsedIsoDate | null;
  end: ParsedIsoDate | null;
} {
  const start = parseIsoDate(event.tanggal);
  if (!start) return { start: null, end: null };

  const parsedEnd = parseIsoDate(event.tanggal_berakhir);
  if (!parsedEnd || parsedEnd.iso < start.iso) {
    return { start, end: start };
  }

  return { start, end: parsedEnd };
}

function getAcademicYearStartForDate(parsed: ParsedIsoDate): number {
  return parsed.month >= 7 ? parsed.year : parsed.year - 1;
}

/**
 * Mengembalikan Tahun Ajaran aktif dalam format "YYYY/(YYYY+1)" (Juli - Juni).
 */
export function getCurrentAcademicYear(referenceDate: Date = new Date()): string {
  const year = referenceDate.getFullYear();
  const month = referenceDate.getMonth() + 1;
  const startYear = month >= 7 ? year : year - 1;
  return `${startYear}/${startYear + 1}`;
}

/**
 * Memvalidasi dan menormalisasi parameter query tahun ajaran ("2026-2027" atau "2026/2027")
 * menjadi format standar "2026/2027". Fallback aman ke Tahun Ajaran berjalan bila invalid.
 */
export function parseAcademicYearParam(
  param?: string | null,
  referenceDate: Date = new Date()
): string {
  if (!param) return getCurrentAcademicYear(referenceDate);

  const match = param.trim().match(/^(\d{4})[-/](\d{4})$/);
  if (!match) return getCurrentAcademicYear(referenceDate);

  const startYear = Number(match[1]);
  const endYear = Number(match[2]);

  if (startYear < 2000 || startYear > 2100 || endYear !== startYear + 1) {
    return getCurrentAcademicYear(referenceDate);
  }

  return `${startYear}/${endYear}`;
}

/**
 * Mengonversi "2026/2027" menjadi "2026-2027" untuk query URL & nama file yang aman.
 */
export function toAcademicYearQueryParam(academicYear: string): string {
  return parseAcademicYearParam(academicYear).replace('/', '-');
}

/**
 * Mengembalikan rentang tanggal resmi Tahun Ajaran (1 Juli tahun N s.d. 30 Juni tahun N+1).
 */
export function getAcademicYearRange(academicYear: string): AcademicYearRange {
  const normalized = parseAcademicYearParam(academicYear);
  const [startStr, endStr] = normalized.split('/');
  const startYear = Number(startStr);
  const endYear = Number(endStr);

  return {
    academicYear: normalized,
    startYear,
    endYear,
    startDate: `${startYear}-07-01`,
    endDate: `${endYear}-06-30`,
  };
}

/**
 * Mendeteksi seluruh Tahun Ajaran yang memiliki data event (termasuk event lintas batas)
 * serta selalu menyertakan Tahun Ajaran berjalan, urut menurun (terbaru di atas).
 */
export function getAvailableAcademicYears(
  events: AcademicCalendarEventLike[],
  referenceDate: Date = new Date()
): string[] {
  const startYears = new Set<number>();
  const current = parseAcademicYearParam(null, referenceDate);
  startYears.add(Number(current.split('/')[0]));

  for (const event of events) {
    const { start, end } = getNormalizedEventBounds(event);
    if (!start || !end) continue;

    const firstStartYear = getAcademicYearStartForDate(start);
    const lastStartYear = getAcademicYearStartForDate(end);

    for (let y = firstStartYear; y <= lastStartYear; y += 1) {
      if (y >= 2000 && y <= 2100) {
        startYears.add(y);
      }
    }
  }

  return Array.from(startYears)
    .sort((a, b) => b - a)
    .map((y) => `${y}/${y + 1}`);
}

/**
 * Menyaring event yang overlap dengan rentang Tahun Ajaran terpilih (Juli - Juni)
 * dan mengurutkannya secara kronologis.
 */
export function filterEventsByAcademicYear<T extends AcademicCalendarEventLike>(
  events: T[],
  academicYear: string
): T[] {
  const { startDate, endDate } = getAcademicYearRange(academicYear);

  return events
    .filter((event) => {
      const { start, end } = getNormalizedEventBounds(event);
      if (!start || !end) return false;
      return start.iso <= endDate && end.iso >= startDate;
    })
    .sort((a, b) => {
      const boundsA = getNormalizedEventBounds(a);
      const boundsB = getNormalizedEventBounds(b);
      const startA = boundsA.start?.iso || '';
      const startB = boundsB.start?.iso || '';
      if (startA !== startB) return startA.localeCompare(startB);

      const endA = boundsA.end?.iso || startA;
      const endB = boundsB.end?.iso || startB;
      if (endA !== endB) return endA.localeCompare(endB);

      return a.judul.localeCompare(b.judul, 'id');
    });
}

/**
 * Mengelompokkan agenda Tahun Ajaran menjadi Semester Gasal (Juli-Desember)
 * dan Semester Genap (Januari-Juni), terurut per bulan.
 * Event lintas batas bulan hanya ditempatkan sekali pada bulan mulainya;
 * event yang mulai sebelum 1 Juli dan berakhir >= 1 Juli ditempatkan di Juli awal TA.
 */
export function groupEventsBySemesterAndMonth<T extends AcademicCalendarEventLike>(
  events: T[],
  academicYear: string
): [AcademicSemesterGroup<T>, AcademicSemesterGroup<T>] {
  const { startYear, endYear, startDate } = getAcademicYearRange(academicYear);
  const yearEvents = filterEventsByAcademicYear(events, academicYear);

  const monthBuckets = new Map<string, T[]>();

  for (const event of yearEvents) {
    const { start } = getNormalizedEventBounds(event);
    if (!start) continue;

    // Jika event dimulai sebelum awal tahun ajaran (mis. akhir Juni yg merentang ke Juli),
    // tempatkan di Juli awal tahun ajaran terpilih.
    const anchorYear = start.iso < startDate ? startYear : start.year;
    const anchorMonth = start.iso < startDate ? 7 : start.month;
    const key = `${anchorYear}-${String(anchorMonth).padStart(2, '0')}`;

    const list = monthBuckets.get(key) || [];
    list.push(event);
    monthBuckets.set(key, list);
  }

  const gasalMonths: AcademicMonthGroup<T>[] = [];
  for (let month = 7; month <= 12; month += 1) {
    const key = `${startYear}-${String(month).padStart(2, '0')}`;
    const bucket = monthBuckets.get(key);
    if (bucket && bucket.length > 0) {
      gasalMonths.push({
        key,
        monthNumber: month,
        year: startYear,
        label: `${BULAN_FULL_ID[month - 1]} ${startYear}`,
        events: bucket,
      });
    }
  }

  const genapMonths: AcademicMonthGroup<T>[] = [];
  for (let month = 1; month <= 6; month += 1) {
    const key = `${endYear}-${String(month).padStart(2, '0')}`;
    const bucket = monthBuckets.get(key);
    if (bucket && bucket.length > 0) {
      genapMonths.push({
        key,
        monthNumber: month,
        year: endYear,
        label: `${BULAN_FULL_ID[month - 1]} ${endYear}`,
        events: bucket,
      });
    }
  }

  const gasalTotal = gasalMonths.reduce((sum, m) => sum + m.events.length, 0);
  const genapTotal = genapMonths.reduce((sum, m) => sum + m.events.length, 0);

  return [
    {
      id: 'gasal',
      title: 'Semester Gasal',
      periodLabel: `Juli – Desember ${startYear}`,
      months: gasalMonths,
      totalEvents: gasalTotal,
    },
    {
      id: 'genap',
      title: 'Semester Genap',
      periodLabel: `Januari – Juni ${endYear}`,
      months: genapMonths,
      totalEvents: genapTotal,
    },
  ];
}

/**
 * Memformat tanggal atau rentang tanggal dalam bahasa Indonesia yang ringkas dan bebas timezone shift.
 */
export function formatEventDateRangeId(
  startDate: string,
  endDate?: string | null
): string {
  const start = parseIsoDate(startDate);
  if (!start) return startDate;

  const end = parseIsoDate(endDate);
  if (!end || end.iso <= start.iso) {
    return `${start.day} ${BULAN_SHORT_ID[start.month - 1]} ${start.year}`;
  }

  if (start.year === end.year && start.month === end.month) {
    return `${start.day} – ${end.day} ${BULAN_SHORT_ID[start.month - 1]} ${start.year}`;
  }

  return `${start.day} ${BULAN_SHORT_ID[start.month - 1]} ${start.year} – ${end.day} ${BULAN_SHORT_ID[end.month - 1]} ${end.year}`;
}
