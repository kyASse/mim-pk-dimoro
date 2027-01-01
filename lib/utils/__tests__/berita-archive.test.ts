import { describe, it, expect } from 'vitest';
import {
  BERITA_STATUSES,
  BERITA_PAGE_SIZE,
  MAX_KATEGORI_LENGTH,
  normalizeBeritaStatus,
  getBeritaStatusLabel,
  getIndonesianMonthLabel,
  parseBeritaSearchParams,
  getDateRangeForPeriod,
  buildArchiveYearStats,
  clampPage,
  buildBeritaUrl,
  getVisiblePageNumbers,
  escapeIlikeExact,
} from '../berita-archive';

describe('berita-archive utilities', () => {
  describe('constants & status normalization', () => {
    it('exports expected status tuple and page size', () => {
      expect(BERITA_STATUSES).toEqual(['draft', 'terbit', 'arsip']);
      expect(BERITA_PAGE_SIZE).toBe(9);
      expect(MAX_KATEGORI_LENGTH).toBe(60);
    });

    it('normalizes legacy and canonical statuses safely', () => {
      expect(normalizeBeritaStatus('terbit')).toBe('terbit');
      expect(normalizeBeritaStatus('published')).toBe('terbit');
      expect(normalizeBeritaStatus('arsip')).toBe('arsip');
      expect(normalizeBeritaStatus('archived')).toBe('arsip');
      expect(normalizeBeritaStatus('draft')).toBe('draft');
      expect(normalizeBeritaStatus('unknown')).toBe('draft');
      expect(normalizeBeritaStatus(null)).toBe('draft');
      expect(normalizeBeritaStatus(undefined)).toBe('draft');
    });

    it('returns Indonesian status labels', () => {
      expect(getBeritaStatusLabel('terbit')).toBe('Diterbitkan');
      expect(getBeritaStatusLabel('published')).toBe('Diterbitkan');
      expect(getBeritaStatusLabel('arsip')).toBe('Diarsipkan');
      expect(getBeritaStatusLabel('archived')).toBe('Diarsipkan');
      expect(getBeritaStatusLabel('draft')).toBe('Draft');
      expect(getBeritaStatusLabel(null)).toBe('Draft');
    });

    it('returns Indonesian month label for valid 1..12 month and undefined otherwise', () => {
      expect(getIndonesianMonthLabel(1)).toBe('Januari');
      expect(getIndonesianMonthLabel(2)).toBe('Februari');
      expect(getIndonesianMonthLabel(12)).toBe('Desember');
      expect(getIndonesianMonthLabel(0)).toBeUndefined();
      expect(getIndonesianMonthLabel(13)).toBeUndefined();
    });
  });

  describe('parseBeritaSearchParams', () => {
    it('returns safe defaults when params are empty or invalid', () => {
      expect(parseBeritaSearchParams({})).toEqual({
        tab: 'terbaru',
        tahun: undefined,
        bulan: undefined,
        q: '',
        page: 1,
      });

      expect(
        parseBeritaSearchParams({
          tab: 'invalid',
          tahun: '1800',
          bulan: '15',
          q: '  tahfidz  ',
          page: '-3',
        })
      ).toEqual({
        tab: 'terbaru',
        tahun: undefined,
        bulan: undefined,
        q: 'tahfidz',
        page: 1,
      });

      const hugePageResult = parseBeritaSearchParams({ page: '999999999999999999999' });
      expect(Number.isSafeInteger(hugePageResult.page)).toBe(true);
      expect(hugePageResult.page).toBeLessThanOrEqual(10000);
    });

    it('ignores bulan when tahun is absent or invalid', () => {
      expect(parseBeritaSearchParams({ tab: 'arsip', bulan: '5' })).toEqual({
        tab: 'arsip',
        tahun: undefined,
        bulan: undefined,
        q: '',
        page: 1,
      });

      expect(parseBeritaSearchParams({ tab: 'arsip', tahun: 'abc', bulan: '5' })).toEqual({
        tab: 'arsip',
        tahun: undefined,
        bulan: undefined,
        q: '',
        page: 1,
      });
    });

    it('auto-switches to tab arsip when valid tahun is passed without tab', () => {
      expect(parseBeritaSearchParams({ tahun: '2025', bulan: '11', page: '2' })).toEqual({
        tab: 'arsip',
        tahun: 2025,
        bulan: 11,
        q: '',
        page: 2,
      });
    });

    it('clears tahun and bulan when tab=terbaru is explicitly selected', () => {
      expect(
        parseBeritaSearchParams({ tab: 'terbaru', tahun: '2025', bulan: '3', page: '4' })
      ).toEqual({
        tab: 'terbaru',
        tahun: undefined,
        bulan: undefined,
        q: '',
        page: 4,
      });
    });

    it('extracts first element from array searchParams', () => {
      expect(
        parseBeritaSearchParams({
          tab: ['arsip', 'terbaru'],
          tahun: ['2026', '2025'],
          bulan: ['09'],
          q: ['pramuka'],
          page: ['3'],
        })
      ).toEqual({
        tab: 'arsip',
        tahun: 2026,
        bulan: 9,
        q: 'pramuka',
        page: 3,
      });
    });

    it('parses kategori on both tabs, trims whitespace, handles arrays, and drops empty or >60 char values', () => {
      expect(
        parseBeritaSearchParams({
          kategori: '  Prestasi  ',
        })
      ).toEqual({
        tab: 'terbaru',
        tahun: undefined,
        bulan: undefined,
        kategori: 'Prestasi',
        q: '',
        page: 1,
      });

      expect(
        parseBeritaSearchParams({
          tab: 'arsip',
          tahun: '2025',
          kategori: ['  Pengumuman  ', 'Kegiatan'],
        })
      ).toEqual({
        tab: 'arsip',
        tahun: 2025,
        bulan: undefined,
        kategori: 'Pengumuman',
        q: '',
        page: 1,
      });

      expect(parseBeritaSearchParams({ kategori: '   ' }).kategori).toBeUndefined();
      expect(parseBeritaSearchParams({ kategori: '' }).kategori).toBeUndefined();
      expect(parseBeritaSearchParams({ kategori: 'a'.repeat(60) }).kategori).toBe('a'.repeat(60));
      expect(parseBeritaSearchParams({ kategori: 'a'.repeat(61) }).kategori).toBeUndefined();
    });
  });

  describe('getDateRangeForPeriod', () => {
    it('returns full year range when bulan is omitted', () => {
      expect(getDateRangeForPeriod(2025)).toEqual({
        startDate: '2025-01-01',
        endDate: '2025-12-31',
      });
    });

    it('handles leap year February vs non-leap February accurately', () => {
      expect(getDateRangeForPeriod(2024, 2)).toEqual({
        startDate: '2024-02-01',
        endDate: '2024-02-29',
      });
      expect(getDateRangeForPeriod(2025, 2)).toEqual({
        startDate: '2025-02-01',
        endDate: '2025-02-28',
      });
      expect(getDateRangeForPeriod(2026, 11)).toEqual({
        startDate: '2026-11-01',
        endDate: '2026-11-30',
      });
    });
  });

  describe('buildArchiveYearStats', () => {
    it('groups archived dates by descending year and descending month without timezone shifting', () => {
      const stats = buildArchiveYearStats([
        { tanggal_terbit: '2025-01-01T00:00:00Z' },
        { tanggal_terbit: '2026-11-05' },
        { tanggal_terbit: '2026-11-12T10:00:00+07:00' },
        { tanggal_terbit: '2026-03-01' },
        { tanggal_terbit: null },
        { tanggal_terbit: 'not-a-date' },
      ]);

      expect(stats).toEqual([
        {
          tahun: 2026,
          count: 3,
          months: [
            { bulan: 11, label: 'November', count: 2 },
            { bulan: 3, label: 'Maret', count: 1 },
          ],
        },
        {
          tahun: 2025,
          count: 1,
          months: [{ bulan: 1, label: 'Januari', count: 1 }],
        },
      ]);
    });
  });

  describe('clampPage', () => {
    it('returns safe bounds for empty list and normal pages', () => {
      expect(clampPage(1, 0, 9)).toEqual({
        page: 1,
        totalPages: 1,
        totalItems: 0,
        pageSize: 9,
        from: 0,
        to: 8,
      });

      expect(clampPage(2, 20, 9)).toEqual({
        page: 2,
        totalPages: 3,
        totalItems: 20,
        pageSize: 9,
        from: 9,
        to: 17,
      });
    });

    it('clamps out-of-range high page numbers to last valid page', () => {
      expect(clampPage(99, 20, 9)).toEqual({
        page: 3,
        totalPages: 3,
        totalItems: 20,
        pageSize: 9,
        from: 18,
        to: 26,
      });
    });
  });

  describe('buildBeritaUrl', () => {
    it('omits default values and keeps clean query strings', () => {
      expect(buildBeritaUrl({})).toBe('/berita');
      expect(buildBeritaUrl({ tab: 'terbaru', page: 1, q: '   ' })).toBe('/berita');
      expect(buildBeritaUrl({ tab: 'terbaru', tahun: 2025, bulan: 5, page: 2 })).toBe(
        '/berita?page=2'
      );
      expect(
        buildBeritaUrl({
          tab: 'arsip',
          tahun: 2025,
          bulan: 11,
          q: 'tahfidz',
          page: 2,
        })
      ).toBe('/berita?tab=arsip&tahun=2025&bulan=11&q=tahfidz&page=2');
    });

    it('includes non-empty kategori on both tabs and omits empty or undefined kategori', () => {
      expect(
        buildBeritaUrl({
          tab: 'terbaru',
          kategori: '  Prestasi  ',
          q: 'juara',
          page: 2,
        })
      ).toBe('/berita?kategori=Prestasi&q=juara&page=2');

      expect(
        buildBeritaUrl({
          tab: 'arsip',
          tahun: 2025,
          bulan: 11,
          kategori: 'Pengumuman',
          q: 'ppdb',
          page: 3,
        })
      ).toBe('/berita?tab=arsip&tahun=2025&bulan=11&kategori=Pengumuman&q=ppdb&page=3');

      expect(buildBeritaUrl({ tab: 'terbaru', kategori: '   ' })).toBe('/berita');
      expect(buildBeritaUrl({ tab: 'arsip', kategori: undefined })).toBe('/berita?tab=arsip');
    });
  });

  describe('escapeIlikeExact', () => {
    it('escapes SQL ILIKE wildcard characters (%, _, and backslash)', () => {
      expect(escapeIlikeExact('50%_off\\deal')).toBe('50\\%\\_off\\\\deal');
      expect(escapeIlikeExact('Pengumuman Biasa')).toBe('Pengumuman Biasa');
    });
  });

  describe('getVisiblePageNumbers', () => {
    it('returns full range for 5 or fewer pages and compact ellipsis for many pages', () => {
      expect(getVisiblePageNumbers(1, 1)).toEqual([1]);
      expect(getVisiblePageNumbers(2, 4)).toEqual([1, 2, 3, 4]);
      expect(getVisiblePageNumbers(1, 8)).toEqual([1, 2, 'ellipsis', 8]);
      expect(getVisiblePageNumbers(5, 10)).toEqual([1, 'ellipsis', 4, 5, 6, 'ellipsis', 10]);
      expect(getVisiblePageNumbers(9, 10)).toEqual([1, 'ellipsis', 8, 9, 10]);
    });
  });
});
