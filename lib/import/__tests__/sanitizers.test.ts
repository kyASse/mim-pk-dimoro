import { describe, it, expect } from 'vitest';
import {
  normalizeDateToIso,
  normalizeGender,
  normalizeNumericId,
  normalizePhoneNumber,
  normalizeStatusSiswa,
  sanitizeImportText,
} from '../sanitizers';

describe('lib/import/sanitizers', () => {
  describe('sanitizeImportText', () => {
    it('trims, collapses spaces, and strips ASCII control characters without prepending quotes', () => {
      expect(sanitizeImportText('  Ahmad   Faiz  ')).toBe('Ahmad Faiz');
      expect(sanitizeImportText('Jl.\tMawar\nRT\r01\x00\x1F\x7F')).toBe('Jl. Mawar RT 01');
      expect(sanitizeImportText(12345)).toBe('12345');
      expect(sanitizeImportText(null)).toBe('');
      expect(sanitizeImportText(undefined)).toBe('');
    });

    it('normalizes Indonesian Excel empty placeholders to empty string by default', () => {
      expect(sanitizeImportText('-')).toBe('');
      expect(sanitizeImportText(' -- ')).toBe('');
      expect(sanitizeImportText('---')).toBe('');
      expect(sanitizeImportText('-', { emptyPlaceholders: false, allowLeadingPlusMinus: true })).toBe('-');
    });

    it('strips leading formula trigger characters without ever prepending single quote', () => {
      expect(sanitizeImportText('=SUM(A1:A2)')).toBe('SUM(A1:A2)');
      expect(sanitizeImportText('@cmd')).toBe('cmd');
      expect(sanitizeImportText('+62812345')).toBe('62812345');
      expect(sanitizeImportText('-1+1')).toBe('1+1');
      expect(sanitizeImportText('=+@Ahmad')).toBe('Ahmad');
      expect(sanitizeImportText('=SUM(A1)').startsWith("'")).toBe(false);
    });

    it('preserves leading + or - when allowLeadingPlusMinus is true while still stripping = and @', () => {
      expect(sanitizeImportText('+62812345678', { allowLeadingPlusMinus: true })).toBe('+62812345678');
      expect(sanitizeImportText('-5', { allowLeadingPlusMinus: true })).toBe('-5');
      expect(sanitizeImportText('=Ahmad', { allowLeadingPlusMinus: true })).toBe('Ahmad');
    });
  });

  describe('normalizeNumericId', () => {
    it('normalizes empty values and Indonesian placeholders to null', () => {
      expect(normalizeNumericId(null)).toEqual({ ok: true, value: null });
      expect(normalizeNumericId(undefined)).toEqual({ ok: true, value: null });
      expect(normalizeNumericId('')).toEqual({ ok: true, value: null });
      expect(normalizeNumericId('-')).toEqual({ ok: true, value: null });
      expect(normalizeNumericId('--')).toEqual({ ok: true, value: null });
      expect(normalizeNumericId('---')).toEqual({ ok: true, value: null });
    });

    it('strips leading single quote, spaces, dots, and dashes and validates exact length for NISN/NIK', () => {
      expect(
        normalizeNumericId("'0012.3456-78", { expectedLength: 10, label: 'NISN' })
      ).toEqual({ ok: true, value: '0012345678' });

      expect(
        normalizeNumericId('3312 3456 7890 1234', { expectedLength: 16, label: 'NIK' })
      ).toEqual({ ok: true, value: '3312345678901234' });
    });

    it('rejects wrong length without blind zero-padding', () => {
      const resNisn = normalizeNumericId(123456789, { expectedLength: 10, label: 'NISN' });
      expect(resNisn.ok).toBe(false);

      const resNik = normalizeNumericId('331234567890123', { expectedLength: 16, label: 'NIK' });
      expect(resNik.ok).toBe(false);
    });

    it('rejects scientific notation strings, non-integer floats, and unsafe large numbers', () => {
      const sciStr = normalizeNumericId('3.31234E+15', { expectedLength: 16, label: 'NIK' });
      expect(sciStr.ok).toBe(false);
      if (!sciStr.ok) {
        expect(sciStr.error).toContain('notasi ilmiah');
        expect(sciStr.error).toContain('Text');
      }

      const sciLower = normalizeNumericId('1.23e+9', { expectedLength: 10, label: 'NISN' });
      expect(sciLower.ok).toBe(false);

      const unsafeNum = normalizeNumericId(9999999999999999, { expectedLength: 16, label: 'NIK' });
      expect(unsafeNum.ok).toBe(false);

      const floatNum = normalizeNumericId(123456.78, { expectedLength: 10, label: 'NISN' });
      expect(floatNum.ok).toBe(false);
    });

    it('supports alphanumeric NIS Lokal with dots, slashes, and dashes up to maxLength 40', () => {
      expect(
        normalizeNumericId("'MI-2024/01.005", {
          allowAlphanumeric: true,
          maxLength: 40,
          label: 'NIS Lokal',
        })
      ).toEqual({ ok: true, value: 'MI-2024/01.005' });

      const tooLong = normalizeNumericId('A'.repeat(41), {
        allowAlphanumeric: true,
        maxLength: 40,
        label: 'NIS Lokal',
      });
      expect(tooLong.ok).toBe(false);

      const badChars = normalizeNumericId('NIS@2024!', {
        allowAlphanumeric: true,
        maxLength: 40,
        label: 'NIS Lokal',
      });
      expect(badChars.ok).toBe(false);
    });
  });

  describe('normalizePhoneNumber', () => {
    it('normalizes placeholders to null and cleans formatting characters', () => {
      expect(normalizePhoneNumber('-')).toEqual({ ok: true, value: null });
      expect(normalizePhoneNumber('---')).toEqual({ ok: true, value: null });
      expect(normalizePhoneNumber("'0812-3456.7890")).toEqual({
        ok: true,
        value: '081234567890',
      });
      expect(normalizePhoneNumber('+62 (812) 3456-7890')).toEqual({
        ok: true,
        value: '+6281234567890',
      });
      expect(normalizePhoneNumber('628123456789')).toEqual({
        ok: true,
        value: '628123456789',
      });
      expect(normalizePhoneNumber('(021) 555-1234')).toEqual({
        ok: true,
        value: '0215551234',
      });
    });

    it('rejects scientific notation, invalid prefixes, and out-of-range digit lengths', () => {
      expect(normalizePhoneNumber('8.12345E+10').ok).toBe(false);
      expect(normalizePhoneNumber('123456789').ok).toBe(false);
      expect(normalizePhoneNumber('08123').ok).toBe(false);
      expect(normalizePhoneNumber('08' + '1'.repeat(16)).ok).toBe(false);
    });
  });

  describe('normalizeDateToIso', () => {
    it('normalizes empty values and placeholders to null', () => {
      expect(normalizeDateToIso(null)).toEqual({ ok: true, value: null });
      expect(normalizeDateToIso('')).toEqual({ ok: true, value: null });
      expect(normalizeDateToIso('--')).toEqual({ ok: true, value: null });
    });

    it('formats UTC Date instances without local timezone day-shift', () => {
      const utcMidnight = new Date(Date.UTC(2018, 0, 15, 0, 0, 0));
      expect(normalizeDateToIso(utcMidnight)).toEqual({ ok: true, value: '2018-01-15' });
    });

    it('converts Excel serial numbers using epoch 1899-12-30', () => {
      expect(normalizeDateToIso(43115)).toEqual({ ok: true, value: '2018-01-15' });
      expect(normalizeDateToIso(43831)).toEqual({ ok: true, value: '2020-01-01' });
      expect(normalizeDateToIso(123)).toEqual({
        ok: false,
        error: expect.any(String),
      });
    });

    it('parses ISO, slash, dash, dot, and Indonesian month formats', () => {
      expect(normalizeDateToIso('2018-01-15')).toEqual({ ok: true, value: '2018-01-15' });
      expect(normalizeDateToIso('15/01/2018')).toEqual({ ok: true, value: '2018-01-15' });
      expect(normalizeDateToIso('5-2-2018')).toEqual({ ok: true, value: '2018-02-05' });
      expect(normalizeDateToIso('15.01.2018')).toEqual({ ok: true, value: '2018-01-15' });
      expect(normalizeDateToIso('15 Januari 2018')).toEqual({ ok: true, value: '2018-01-15' });
      expect(normalizeDateToIso('5 Agst 2018')).toEqual({ ok: true, value: '2018-08-05' });
      expect(normalizeDateToIso('9 Agu 2019')).toEqual({ ok: true, value: '2019-08-09' });
      expect(normalizeDateToIso('12 Okt 2020')).toEqual({ ok: true, value: '2020-10-12' });
      expect(normalizeDateToIso('1 Nop 2017')).toEqual({ ok: true, value: '2017-11-01' });
      expect(normalizeDateToIso('25 Des 2016')).toEqual({ ok: true, value: '2016-12-25' });
    });

    it('rejects impossible calendar dates', () => {
      expect(normalizeDateToIso('31/02/2018').ok).toBe(false);
      expect(normalizeDateToIso('2018-13-01').ok).toBe(false);
      expect(normalizeDateToIso('bukan tanggal').ok).toBe(false);
    });
  });

  describe('normalizeGender', () => {
    it('normalizes male, female, and empty/placeholder variants', () => {
      expect(normalizeGender(null)).toEqual({ ok: true, value: null });
      expect(normalizeGender('---')).toEqual({ ok: true, value: null });

      for (const male of ['L', 'Laki-laki', 'Laki', 'Lk', 'Pria', 'Male', 'm']) {
        expect(normalizeGender(male)).toEqual({ ok: true, value: 'L' });
      }
      for (const female of ['P', 'Perempuan', 'Pr', 'Wanita', 'Female', 'f']) {
        expect(normalizeGender(female)).toEqual({ ok: true, value: 'P' });
      }
    });

    it('rejects unknown gender tokens', () => {
      expect(normalizeGender('X').ok).toBe(false);
    });
  });

  describe('normalizeStatusSiswa', () => {
    it('defaults empty and placeholder values to aktif', () => {
      expect(normalizeStatusSiswa(null)).toEqual({ ok: true, value: 'aktif' });
      expect(normalizeStatusSiswa('')).toEqual({ ok: true, value: 'aktif' });
      expect(normalizeStatusSiswa('-')).toEqual({ ok: true, value: 'aktif' });
      expect(normalizeStatusSiswa('--')).toEqual({ ok: true, value: 'aktif' });
      expect(normalizeStatusSiswa('---')).toEqual({ ok: true, value: 'aktif' });
    });

    it('maps all Indonesian and EMIS status synonyms accurately', () => {
      for (const val of ['aktif', 'Active', 'Siswa Aktif', 'Masih Aktif', 'Terdaftar', 'Belajar']) {
        expect(normalizeStatusSiswa(val)).toEqual({ ok: true, value: 'aktif' });
      }
      for (const val of ['lulus', 'Alumni', 'Tamat', 'Graduated']) {
        expect(normalizeStatusSiswa(val)).toEqual({ ok: true, value: 'lulus' });
      }
      for (const val of ['mutasi', 'Pindah', 'Mutasi Keluar', 'Pindah Keluar', 'Pindah Sekolah']) {
        expect(normalizeStatusSiswa(val)).toEqual({ ok: true, value: 'mutasi' });
      }
      for (const val of [
        'nonaktif',
        'Non Aktif',
        'non-aktif',
        'Tidak Aktif',
        'Keluar',
        'Drop Out',
        'DO',
        'Mengundurkan Diri',
        'Meninggal',
        'Wafat',
        'Dikeluarkan',
      ]) {
        expect(normalizeStatusSiswa(val)).toEqual({ ok: true, value: 'nonaktif' });
      }
    });

    it('rejects unknown status values with descriptive Indonesian error', () => {
      const res = normalizeStatusSiswa('cuti');
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.error).toContain('Status siswa tidak dikenali');
      }
    });
  });
});
