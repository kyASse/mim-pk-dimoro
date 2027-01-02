import { describe, it, expect } from 'vitest';
import {
  KATEGORI_ALLOWED_ROLES,
  KATEGORI_COLOR_TOKEN_KEYS,
  KATEGORI_COLOR_TOKENS,
  KATEGORI_MODUL_LIST,
  MODUL_TABLE_MAP,
  DEFAULT_KATEGORI_BY_MODUL,
} from '@/lib/constants/kategori';
import {
  type MasterKategoriRecord,
  slugifyKategori,
  isKategoriActive,
  sortKategoriItems,
  getKategoriColorStyle,
  getKategoriBadgeClasses,
  mergeKategoriTabs,
} from '../kategori';

function makeRecord(overrides: Partial<MasterKategoriRecord> = {}): MasterKategoriRecord {
  return {
    id: 'kat-1',
    modul: 'galeri',
    nama: 'Kegiatan Belajar',
    slug: 'kegiatan-belajar',
    warna: '#0284c7',
    color_token: 'sky',
    urutan: 1,
    is_active: true,
    ...overrides,
  };
}

describe('lib/constants/kategori & lib/utils/kategori', () => {
  describe('constants contract', () => {
    it('defines KATEGORI_ALLOWED_ROLES matching RLS is_admin roles', () => {
      expect(KATEGORI_ALLOWED_ROLES).toEqual(['super_admin', 'admin', 'admin_tu']);
    });

    it('defines all 5 modules in KATEGORI_MODUL_LIST and MODUL_TABLE_MAP', () => {
      expect(KATEGORI_MODUL_LIST).toEqual([
        'kalender',
        'galeri',
        'berita',
        'prestasi',
        'ruang_perspektif',
      ]);
      expect(MODUL_TABLE_MAP.kalender.table).toBe('kalender_akademik');
      expect(MODUL_TABLE_MAP.galeri.table).toBe('galeri');
      expect(MODUL_TABLE_MAP.berita.table).toBe('berita');
      expect(MODUL_TABLE_MAP.prestasi.table).toBe('prestasi');
      expect(MODUL_TABLE_MAP.ruang_perspektif.table).toBe('opini_perspektif');
    });

    it('defines literal Tailwind dark-aware badgeClass for every color token', () => {
      expect(KATEGORI_COLOR_TOKEN_KEYS).toHaveLength(13);
      for (const key of KATEGORI_COLOR_TOKEN_KEYS) {
        const cfg = KATEGORI_COLOR_TOKENS[key];
        expect(cfg.token).toBe(key);
        expect(cfg.dotColor).toMatch(/^#[0-9a-fA-F]{6}$/);
        expect(cfg.badgeClass).toContain('bg-');
        expect(cfg.badgeClass).toContain('border-');
        expect(cfg.badgeClass).toContain('text-');
        expect(cfg.badgeClass).toContain('dark:');
      }
    });

    it('defines default seeded categories for all 5 modules without legacy Bermain in galeri', () => {
      expect(DEFAULT_KATEGORI_BY_MODUL.kalender).toHaveLength(13);
      expect(DEFAULT_KATEGORI_BY_MODUL.galeri.map((k) => k.nama)).toEqual([
        'Kegiatan Belajar',
        'Seni & Kreativitas',
        'Ibadah',
        'Acara Khusus',
        'Berita',
      ]);
      expect(DEFAULT_KATEGORI_BY_MODUL.ruang_perspektif).toHaveLength(5);
      expect(DEFAULT_KATEGORI_BY_MODUL.berita).toHaveLength(5);
      expect(DEFAULT_KATEGORI_BY_MODUL.prestasi).toHaveLength(5);
    });
  });

  describe('slugifyKategori', () => {
    it('normalizes mixed case, spaces, and punctuation deterministically', () => {
      expect(slugifyKategori('Seni & Kreativitas')).toBe('seni-kreativitas');
      expect(slugifyKategori('  Keagamaan & Tahfidz ')).toBe('keagamaan-tahfidz');
      expect(slugifyKategori('Lomba HUT RI Ke-79!')).toBe('lomba-hut-ri-ke-79');
    });

    it('falls back to "kategori" when input is empty or only non-alphanumeric characters', () => {
      expect(slugifyKategori('')).toBe('kategori');
      expect(slugifyKategori('   ')).toBe('kategori');
      expect(slugifyKategori('--- & @@@ ---')).toBe('kategori');
    });
  });

  describe('isKategoriActive', () => {
    it('returns false only when is_active is explicitly false', () => {
      expect(isKategoriActive({ is_active: true })).toBe(true);
      expect(isKategoriActive({ is_active: false })).toBe(false);
      expect(isKategoriActive({ is_active: null })).toBe(true);
      expect(isKategoriActive({})).toBe(true);
    });
  });

  describe('sortKategoriItems', () => {
    it('sorts by urutan ASC then nama ASC using id-ID locale without mutating input', () => {
      const input = [
        { urutan: 2, nama: 'Zakat' },
        { urutan: 1, nama: 'Berita' },
        { urutan: 1, nama: 'Acara Khusus' },
        { urutan: 0, nama: 'Pengumuman' },
      ];
      const snapshot = [...input];

      const sorted = sortKategoriItems(input);

      expect(sorted.map((item) => item.nama)).toEqual([
        'Pengumuman',
        'Acara Khusus',
        'Berita',
        'Zakat',
      ]);
      expect(input).toEqual(snapshot);
    });
  });

  describe('getKategoriColorStyle & getKategoriBadgeClasses', () => {
    it('resolves valid color tokens and optional custom hex dotColor', () => {
      const rose = getKategoriColorStyle('rose');
      expect(rose.dotColor).toBe(KATEGORI_COLOR_TOKENS.rose.dotColor);
      expect(rose.badgeClass).toBe(KATEGORI_COLOR_TOKENS.rose.badgeClass);

      const custom = getKategoriColorStyle('emerald', '#123456');
      expect(custom.dotColor).toBe('#123456');
      expect(custom.badgeClass).toBe(KATEGORI_COLOR_TOKENS.emerald.badgeClass);
    });

    it('falls back to slate when color token is unknown or null', () => {
      expect(getKategoriColorStyle(null)).toEqual({
        dotColor: KATEGORI_COLOR_TOKENS.slate.dotColor,
        badgeClass: KATEGORI_COLOR_TOKENS.slate.badgeClass,
        label: KATEGORI_COLOR_TOKENS.slate.label,
      });
      expect(getKategoriColorStyle('unknown-token')).toEqual({
        dotColor: KATEGORI_COLOR_TOKENS.slate.dotColor,
        badgeClass: KATEGORI_COLOR_TOKENS.slate.badgeClass,
        label: KATEGORI_COLOR_TOKENS.slate.label,
      });
    });

    it('matches category by trimmed case-insensitive name and includes legacy Bermain fallback', () => {
      const categories: MasterKategoriRecord[] = [
        makeRecord({ nama: 'Seni & Kreativitas', color_token: 'purple', warna: '#9333ea' }),
      ];

      expect(getKategoriBadgeClasses('  seni & kreativitas ', categories)).toBe(
        KATEGORI_COLOR_TOKENS.purple.badgeClass,
      );

      const bermainClasses = getKategoriBadgeClasses('Bermain', categories);
      expect(bermainClasses).toContain('orange');
      expect(bermainClasses).toContain('dark:');

      expect(getKategoriBadgeClasses('Tidak Ada', categories)).toBe(
        KATEGORI_COLOR_TOKENS.slate.badgeClass,
      );
      expect(getKategoriBadgeClasses(null, categories)).toBe(
        KATEGORI_COLOR_TOKENS.slate.badgeClass,
      );
    });
  });

  describe('mergeKategoriTabs', () => {
    it('combines active sorted categories with historical usedNames, deduped case-insensitively', () => {
      const categories: MasterKategoriRecord[] = [
        makeRecord({ id: '1', nama: 'Ibadah', urutan: 2, is_active: true }),
        makeRecord({ id: '2', nama: 'Kegiatan Belajar', urutan: 1, is_active: true }),
        makeRecord({ id: '3', nama: 'Arsip Lama', urutan: 3, is_active: false }),
      ];

      const tabs = mergeKategoriTabs(categories, [
        '  ibadah ',
        'Bermain',
        null,
        undefined,
        '   ',
        'bermain',
        'Acara Khusus',
      ]);

      expect(tabs).toEqual(['Kegiatan Belajar', 'Ibadah', 'Bermain', 'Acara Khusus']);
    });
  });
});
