import { describe, it, expect } from 'vitest';
import {
  type AcademicCalendarEventLike,
  getCurrentAcademicYear,
  parseAcademicYearParam,
  toAcademicYearQueryParam,
  getAcademicYearRange,
  getAvailableAcademicYears,
  filterEventsByAcademicYear,
  groupEventsBySemesterAndMonth,
  formatEventDateRangeId,
} from '../academic-year';

describe('Academic Year Utilities (lib/utils/academic-year.ts)', () => {
  describe('getCurrentAcademicYear', () => {
    it('returns YYYY/(YYYY+1) for July through December', () => {
      expect(getCurrentAcademicYear(new Date(2026, 6, 1))).toBe('2026/2027'); // 1 Jul 2026
      expect(getCurrentAcademicYear(new Date(2026, 11, 3))).toBe('2026/2027'); // 3 Des 2026
    });

    it('returns (YYYY-1)/YYYY for January through June', () => {
      expect(getCurrentAcademicYear(new Date(2027, 0, 15))).toBe('2026/2027'); // 15 Jan 2027
      expect(getCurrentAcademicYear(new Date(2027, 5, 30))).toBe('2026/2027'); // 30 Jun 2027
    });
  });

  describe('parseAcademicYearParam & toAcademicYearQueryParam', () => {
    const refDate = new Date(2026, 11, 3); // 3 Des 2026 -> 2026/2027

    it('parses valid hyphen and slash academic year params', () => {
      expect(parseAcademicYearParam('2026-2027', refDate)).toBe('2026/2027');
      expect(parseAcademicYearParam('2025/2026', refDate)).toBe('2025/2026');
    });

    it('falls back to current academic year on invalid, out-of-range, or non-consecutive params', () => {
      expect(parseAcademicYearParam('abc', refDate)).toBe('2026/2027');
      expect(parseAcademicYearParam('2026-2029', refDate)).toBe('2026/2027');
      expect(parseAcademicYearParam('2027-2026', refDate)).toBe('2026/2027');
      expect(parseAcademicYearParam('1999-2000', refDate)).toBe('2026/2027');
      expect(parseAcademicYearParam('', refDate)).toBe('2026/2027');
      expect(parseAcademicYearParam(null, refDate)).toBe('2026/2027');
      expect(parseAcademicYearParam(undefined, refDate)).toBe('2026/2027');
    });

    it('converts slash format to query param format', () => {
      expect(toAcademicYearQueryParam('2026/2027')).toBe('2026-2027');
    });
  });

  describe('getAcademicYearRange', () => {
    it('computes July 1 to June 30 range for a given academic year', () => {
      expect(getAcademicYearRange('2026/2027')).toEqual({
        academicYear: '2026/2027',
        startYear: 2026,
        endYear: 2027,
        startDate: '2026-07-01',
        endDate: '2027-06-30',
      });
    });
  });

  describe('getAvailableAcademicYears', () => {
    const refDate = new Date(2026, 11, 3); // 2026/2027

    it('always includes current academic year even when events is empty', () => {
      expect(getAvailableAcademicYears([], refDate)).toEqual(['2026/2027']);
    });

    it('detects years from single-day and cross-boundary events sorted descending', () => {
      const events: AcademicCalendarEventLike[] = [
        {
          id: 1,
          judul: 'MPLS 2025',
          tanggal: '2025-07-14',
          kategori: 'Masa Pengenalan Lingkungan Sekolah',
        },
        {
          id: 2,
          judul: 'Libur Kenaikan & Awal Tahun Ajaran',
          tanggal: '2026-06-29',
          tanggal_berakhir: '2026-07-03',
          kategori: 'Libur Semester',
        },
        {
          id: 3,
          judul: 'Rencana Tahun Depan',
          tanggal: '2027-08-17',
          kategori: 'Kegiatan Sekolah',
        },
      ];

      expect(getAvailableAcademicYears(events, refDate)).toEqual([
        '2027/2028',
        '2026/2027',
        '2025/2026',
      ]);
    });
  });

  describe('filterEventsByAcademicYear', () => {
    const sampleEvents: AcademicCalendarEventLike[] = [
      {
        id: 10,
        judul: 'Event Sebelum TA',
        tanggal: '2026-06-20',
        tanggal_berakhir: '2026-06-25',
        kategori: 'Kegiatan Sekolah',
      },
      {
        id: 11,
        judul: 'Lintas Batas Awal TA',
        tanggal: '2026-06-29',
        tanggal_berakhir: '2026-07-03',
        kategori: 'Libur Semester',
      },
      {
        id: 12,
        judul: 'Upacara Kemerdekaan',
        tanggal: '2026-08-17',
        tanggal_berakhir: null,
        kategori: 'Hari Raya Nasional',
      },
      {
        id: 13,
        judul: 'Tanggal Berakhir Korup',
        tanggal: '2026-09-10',
        tanggal_berakhir: '2026-09-05',
        kategori: 'Parenting',
      },
      {
        id: 14,
        judul: 'Libur Akhir Semester Gasal',
        tanggal: '2026-12-22',
        tanggal_berakhir: '2027-01-02',
        kategori: 'Libur Semester',
      },
      {
        id: 15,
        judul: 'Penerimaan LHB Genap',
        tanggal: '2027-06-19',
        tanggal_berakhir: '',
        kategori: 'Penerimaan LHB',
      },
      {
        id: 16,
        judul: 'Event Sesudah TA',
        tanggal: '2027-07-05',
        kategori: 'Kegiatan Sekolah',
      },
    ];

    it('filters overlapping events, normalizes invalid end dates, and sorts chronologically', () => {
      const filtered = filterEventsByAcademicYear(sampleEvents, '2026/2027');
      expect(filtered.map((e) => e.id)).toEqual([11, 12, 13, 14, 15]);
    });

    it('sorts events on the same start date by end date then title', () => {
      const sameDayEvents: AcademicCalendarEventLike[] = [
        { id: 1, judul: 'Zebra Event', tanggal: '2026-08-17', kategori: 'Kegiatan Sekolah' },
        { id: 2, judul: 'Alpha Panjang', tanggal: '2026-08-17', tanggal_berakhir: '2026-08-19', kategori: 'Kegiatan Sekolah' },
        { id: 3, judul: 'Alpha Singkat', tanggal: '2026-08-17', kategori: 'Kegiatan Sekolah' },
      ];

      const sorted = filterEventsByAcademicYear(sameDayEvents, '2026/2027');
      expect(sorted.map((e) => e.id)).toEqual([3, 1, 2]);
    });
  });

  describe('groupEventsBySemesterAndMonth', () => {
    it('groups events into Semester Gasal (Jul-Dec) and Genap (Jan-Jun) without duplicating cross-month events', () => {
      const events: AcademicCalendarEventLike[] = [
        {
          id: 1,
          judul: 'Lintas Tahun Ajaran Masuk Juli',
          tanggal: '2026-06-29',
          tanggal_berakhir: '2026-07-03',
          kategori: 'Libur Semester',
        },
        {
          id: 2,
          judul: 'Libur Nataru Lintas Semester',
          tanggal: '2026-12-22',
          tanggal_berakhir: '2027-01-02',
          kategori: 'Libur Semester',
        },
      ];

      const [gasal, genap] = groupEventsBySemesterAndMonth(events, '2026/2027');

      expect(gasal.id).toBe('gasal');
      expect(gasal.title).toBe('Semester Gasal');
      expect(gasal.totalEvents).toBe(2);
      expect(gasal.months.map((m) => m.label)).toEqual(['Juli 2026', 'Desember 2026']);
      expect(gasal.months[0].events.map((e) => e.id)).toEqual([1]);
      expect(gasal.months[1].events.map((e) => e.id)).toEqual([2]);

      expect(genap.id).toBe('genap');
      expect(genap.title).toBe('Semester Genap');
      expect(genap.totalEvents).toBe(0);
      expect(genap.months).toEqual([]);
    });

    it('handles events in Semester Genap properly', () => {
      const events: AcademicCalendarEventLike[] = [
        {
          id: 10,
          judul: 'Ujian Madrasah',
          tanggal: '2027-05-10',
          tanggal_berakhir: '2027-05-15',
          kategori: 'Kegiatan Sekolah',
        },
      ];

      const [gasal, genap] = groupEventsBySemesterAndMonth(events, '2026/2027');
      expect(gasal.totalEvents).toBe(0);
      expect(genap.totalEvents).toBe(1);
      expect(genap.months[0].label).toBe('Mei 2027');
      expect(genap.months[0].events[0].id).toBe(10);
    });
  });

  describe('formatEventDateRangeId', () => {
    it('formats single-day, same-month range, cross-month range, and corrupt endDate safely', () => {
      expect(formatEventDateRangeId('2026-08-17')).toBe('17 Agu 2026');
      expect(formatEventDateRangeId('2026-09-15', '2026-09-20')).toBe('15 – 20 Sep 2026');
      expect(formatEventDateRangeId('2026-12-22', '2027-01-02')).toBe('22 Des 2026 – 2 Jan 2027');
      expect(formatEventDateRangeId('2026-09-10', '2026-09-05')).toBe('10 Sep 2026');
    });
  });
});
