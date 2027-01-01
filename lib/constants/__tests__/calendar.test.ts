import { describe, it, expect } from 'vitest';
import { KATEGORI_COLOR_TOKEN_KEYS } from '@/lib/constants/kategori';
import type { MasterKategoriRecord } from '@/lib/utils/kategori';
import {
  COLOR_TOKEN_TO_STYLE,
  calendarCategoryConfigs,
  defaultCategoryConfig,
  categoryColors,
  availableCategories,
  getCategoryConfig,
  getCategoryBadgeClasses,
  resolveCalendarCategoryColorHex,
} from '../calendar';

function makeKategori(overrides: Partial<MasterKategoriRecord> = {}): MasterKategoriRecord {
  return {
    id: 'kat-kal-1',
    modul: 'kalender',
    nama: 'Ujian Madrasah',
    slug: 'ujian-madrasah',
    warna: '#4338ca',
    color_token: 'indigo',
    urutan: 1,
    is_active: true,
    ...overrides,
  };
}

describe('lib/constants/calendar', () => {
  describe('COLOR_TOKEN_TO_STYLE', () => {
    it('defines literal light/dark WCAG AA classes and hex dotColor for all 13 token keys', () => {
      expect(Object.keys(COLOR_TOKEN_TO_STYLE).sort()).toEqual([...KATEGORI_COLOR_TOKEN_KEYS].sort());

      for (const token of KATEGORI_COLOR_TOKEN_KEYS) {
        const style = COLOR_TOKEN_TO_STYLE[token];
        expect(style.bgClass).toMatch(/^bg-/);
        expect(style.borderClass).toMatch(/^border-/);
        expect(style.textClass).toMatch(/^text-/);
        expect(style.darkBgClass).toMatch(/^dark:bg-/);
        expect(style.darkBorderClass).toMatch(/^dark:border-/);
        expect(style.darkTextClass).toMatch(/^dark:text-/);
        expect(style.dotColor).toMatch(/^#[0-9a-fA-F]{6}$/);
      }
    });
  });

  describe('legacy exports', () => {
    it('preserves calendarCategoryConfigs, defaultCategoryConfig, categoryColors, and availableCategories', () => {
      expect(Object.keys(calendarCategoryConfigs)).toHaveLength(13);
      expect(defaultCategoryConfig.label).toBe('Lainnya');
      expect(defaultCategoryConfig.dotColor).toBe('#64748b');
      expect(Object.keys(categoryColors)).toHaveLength(13);
      expect(availableCategories).toHaveLength(13);
    });
  });

  describe('getCategoryConfig', () => {
    const customCategories: MasterKategoriRecord[] = [
      makeKategori({
        id: 'kat-1',
        nama: 'Ujian Madrasah',
        color_token: 'indigo',
        warna: '#4338ca',
      }),
      makeKategori({
        id: 'kat-2',
        nama: 'Ujian Invalid Hex',
        color_token: 'emerald',
        warna: 'not-a-hex',
      }),
      makeKategori({
        id: 'kat-3',
        nama: 'Kegiatan Nonaktif',
        color_token: 'purple',
        warna: '#7e22ce',
        is_active: false,
      }),
    ];

    it('matches custom categories case-insensitively and trimmed with custom hex override', () => {
      const config = getCategoryConfig('  ujian madrasah ', customCategories);

      expect(config.label).toBe('Ujian Madrasah');
      expect(config.bgClass).toBe('bg-indigo-50');
      expect(config.borderClass).toBe('border-indigo-200');
      expect(config.textClass).toBe('text-indigo-900');
      expect(config.darkBgClass).toBe('dark:bg-indigo-950/40');
      expect(config.darkBorderClass).toBe('dark:border-indigo-900/60');
      expect(config.darkTextClass).toBe('dark:text-indigo-200');
      expect(config.dotColor).toBe('#4338ca');
    });

    it('still resolves inactive master_kategori records for historical events', () => {
      const config = getCategoryConfig('kegiatan nonaktif', customCategories);

      expect(config.label).toBe('Kegiatan Nonaktif');
      expect(config.bgClass).toBe('bg-purple-50');
      expect(config.dotColor).toBe('#7e22ce');
    });

    it('falls back to token dotColor when custom warna is invalid hex while preserving token classes', () => {
      const config = getCategoryConfig('Ujian Invalid Hex', customCategories);

      expect(config.label).toBe('Ujian Invalid Hex');
      expect(config.bgClass).toBe('bg-emerald-50');
      expect(config.borderClass).toBe('border-emerald-200');
      expect(config.textClass).toBe('text-emerald-900');
      expect(config.dotColor).toBe(COLOR_TOKEN_TO_STYLE.emerald.dotColor);
      expect(config.dotColor).toBe('#16a34a');
    });

    it('falls back to slate token style if runtime color_token is unrecognized', () => {
      const badTokenCategories: MasterKategoriRecord[] = [
        makeKategori({
          nama: 'Token Aneh',
          color_token: 'neon' as MasterKategoriRecord['color_token'],
          warna: 'invalid',
        }),
      ];

      const config = getCategoryConfig('Token Aneh', badTokenCategories);
      expect(config.label).toBe('Token Aneh');
      expect(config.bgClass).toBe('bg-slate-50');
      expect(config.dotColor).toBe('#64748b');
    });

    it('falls back to legacy 13 presets (exact and case-insensitive) when categories is omitted or unmatched', () => {
      expect(getCategoryConfig('Kegiatan Sekolah')).toEqual(
        calendarCategoryConfigs['Kegiatan Sekolah'],
      );
      expect(getCategoryConfig('  kegiatan sekolah  ')).toEqual(
        calendarCategoryConfigs['Kegiatan Sekolah'],
      );
      expect(getCategoryConfig('libur umum', customCategories)).toEqual(
        calendarCategoryConfigs['Libur Umum'],
      );
    });

    it('returns defaultCategoryConfig with trimmed label for unknown names and defaultCategoryConfig for empty inputs', () => {
      expect(getCategoryConfig('  Kategori Tidak Dikenal  ')).toEqual({
        ...defaultCategoryConfig,
        label: 'Kategori Tidak Dikenal',
      });
      expect(getCategoryConfig(null)).toEqual(defaultCategoryConfig);
      expect(getCategoryConfig(undefined)).toEqual(defaultCategoryConfig);
      expect(getCategoryConfig('   ')).toEqual(defaultCategoryConfig);
    });
  });

  describe('getCategoryBadgeClasses', () => {
    it('includes all 6 literal light and dark Tailwind classes from matched custom category', () => {
      const customCategories = [
        makeKategori({
          nama: 'Ujian Madrasah',
          color_token: 'indigo',
          warna: '#4338ca',
        }),
      ];

      const classes = getCategoryBadgeClasses('Ujian Madrasah', customCategories);
      expect(classes).toContain('bg-indigo-50');
      expect(classes).toContain('border-indigo-200');
      expect(classes).toContain('text-indigo-900');
      expect(classes).toContain('dark:bg-indigo-950/40');
      expect(classes).toContain('dark:border-indigo-900/60');
      expect(classes).toContain('dark:text-indigo-200');
    });

    it('supports legacy call signature without categories argument', () => {
      const classes = getCategoryBadgeClasses('Libur Umum');
      expect(classes).toContain('bg-rose-50');
      expect(classes).toContain('dark:text-rose-200');
    });
  });

  describe('resolveCalendarCategoryColorHex', () => {
    const customCategories = [
      makeKategori({
        nama: 'Ujian Madrasah',
        color_token: 'indigo',
        warna: '#4338ca',
      }),
      makeKategori({
        nama: 'Hex Rusak',
        color_token: 'teal',
        warna: 'abc',
      }),
    ];

    it('returns custom hex override when matched in categories with valid hex', () => {
      expect(resolveCalendarCategoryColorHex('Ujian Madrasah', customCategories)).toBe('#4338ca');
      expect(resolveCalendarCategoryColorHex('  ujian madrasah ', customCategories)).toBe('#4338ca');
    });

    it('falls back to token dotColor when custom hex is invalid', () => {
      expect(resolveCalendarCategoryColorHex('Hex Rusak', customCategories)).toBe('#0d9488');
    });

    it('falls back to legacy preset dotColor when unmatched in categories', () => {
      expect(resolveCalendarCategoryColorHex('Kegiatan Sekolah', customCategories)).toBe('#16a34a');
      expect(resolveCalendarCategoryColorHex('Libur Umum')).toBe('#e11d48');
    });

    it('returns defaultCategoryConfig.dotColor for unknown category names', () => {
      expect(resolveCalendarCategoryColorHex('Kategori Baru Tidak Dikenal', customCategories)).toBe(
        defaultCategoryConfig.dotColor,
      );
    });
  });
});
