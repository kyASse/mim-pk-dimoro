import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  getCategoriesByModul,
  getActiveCategoryNamesByModul,
  isValidActiveCategoryForModul,
} from '../kategori';
import {
  DEFAULT_KATEGORI_BY_MODUL,
  KATEGORI_COLOR_TOKENS,
} from '@/lib/constants/kategori';
import { slugifyKategori } from '@/lib/utils/kategori';

const mockFrom = vi.fn();

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn().mockImplementation(async () => ({
    from: mockFrom,
  })),
}));

describe('lib/services/kategori', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFrom.mockReset();
  });

  describe('getCategoriesByModul', () => {
    it('returns active categories sorted by urutan ASC then nama id-ID ASC by default', async () => {
      const dbRows = [
        {
          id: 'k-3',
          modul: 'galeri',
          nama: 'Ibadah',
          slug: 'ibadah',
          warna: '#16a34a',
          color_token: 'emerald',
          urutan: 2,
          is_active: true,
        },
        {
          id: 'k-2',
          modul: 'galeri',
          nama: 'Arsip Lama',
          slug: 'arsip-lama',
          warna: '#64748b',
          color_token: 'slate',
          urutan: 1,
          is_active: false,
        },
        {
          id: 'k-1',
          modul: 'galeri',
          nama: 'Acara Khusus',
          slug: 'acara-khusus',
          warna: '#d97706',
          color_token: 'amber',
          urutan: 2,
          is_active: true,
        },
        {
          id: 'k-0',
          modul: 'galeri',
          nama: 'Kegiatan Belajar',
          slug: 'kegiatan-belajar',
          warna: '#0284c7',
          color_token: 'sky',
          urutan: 1,
          is_active: true,
        },
      ];

      const mockEq = vi.fn().mockResolvedValue({ data: dbRows, error: null });
      const mockSelect = vi.fn().mockReturnValue({ eq: mockEq });
      mockFrom.mockReturnValue({ select: mockSelect });

      const result = await getCategoriesByModul('galeri');

      expect(mockFrom).toHaveBeenCalledWith('master_kategori');
      expect(mockEq).toHaveBeenCalledWith('modul', 'galeri');
      expect(result.map((r) => r.nama)).toEqual([
        'Kegiatan Belajar',
        'Acara Khusus',
        'Ibadah',
      ]);
      expect(result.every((r) => r.usageCount === undefined)).toBe(true);
    });

    it('includes inactive categories when includeInactive is true', async () => {
      const dbRows = [
        {
          id: 'k-1',
          modul: 'berita',
          nama: 'Pengumuman',
          slug: 'pengumuman',
          warna: '#d97706',
          color_token: 'amber',
          urutan: 1,
          is_active: true,
        },
        {
          id: 'k-2',
          modul: 'berita',
          nama: 'Buletin Lawas',
          slug: 'buletin-lawas',
          warna: '#64748b',
          color_token: 'slate',
          urutan: 2,
          is_active: false,
        },
      ];

      const mockEq = vi.fn().mockResolvedValue({ data: dbRows, error: null });
      mockFrom.mockReturnValue({
        select: vi.fn().mockReturnValue({ eq: mockEq }),
      });

      const result = await getCategoriesByModul('berita', { includeInactive: true });

      expect(result).toHaveLength(2);
      expect(result.map((r) => r.nama)).toEqual(['Pengumuman', 'Buletin Lawas']);
      expect(result[1]?.is_active).toBe(false);
    });

    it('computes case-insensitive trimmed usageCount from target module table when withUsageCount is true', async () => {
      const dbRows = [
        {
          id: 'k-1',
          modul: 'ruang_perspektif',
          nama: 'Pola Asuh & Parenting',
          slug: 'pola-asuh-parenting',
          warna: '#2563eb',
          color_token: 'blue',
          urutan: 1,
          is_active: true,
        },
        {
          id: 'k-2',
          modul: 'ruang_perspektif',
          nama: 'Opini Bebas',
          slug: 'opini-bebas',
          warna: '#64748b',
          color_token: 'slate',
          urutan: 2,
          is_active: false,
        },
      ];

      const usageRows = [
        { kategori: '  pola asuh & parenting ' },
        { kategori: 'POLA ASUH & PARENTING' },
        { kategori: null },
        { kategori: '   ' },
        { kategori: 'Kategori Lain' },
      ];

      mockFrom.mockImplementation((table: string) => {
        if (table === 'master_kategori') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockResolvedValue({ data: dbRows, error: null }),
            }),
          };
        }
        if (table === 'opini_perspektif') {
          return {
            select: vi.fn().mockResolvedValue({ data: usageRows, error: null }),
          };
        }
        throw new Error(`Unexpected table ${table}`);
      });

      const result = await getCategoriesByModul('ruang_perspektif', {
        includeInactive: true,
        withUsageCount: true,
      });

      expect(mockFrom).toHaveBeenCalledWith('master_kategori');
      expect(mockFrom).toHaveBeenCalledWith('opini_perspektif');
      expect(mockFrom).toHaveBeenCalledTimes(2);
      expect(result).toHaveLength(2);
      expect(result[0]?.usageCount).toBe(2);
      expect(result[1]?.usageCount).toBe(0);
    });

    it('falls back to DEFAULT_KATEGORI_BY_MODUL[modul] only when master_kategori query returns error', async () => {
      mockFrom.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockResolvedValue({
            data: null,
            error: { message: 'relation "master_kategori" does not exist' },
          }),
        }),
      });

      const result = await getCategoriesByModul('prestasi');

      expect(result).toHaveLength(DEFAULT_KATEGORI_BY_MODUL.prestasi.length);
      expect(result[0]).toMatchObject({
        modul: 'prestasi',
        nama: DEFAULT_KATEGORI_BY_MODUL.prestasi[0]?.nama,
        slug: slugifyKategori(DEFAULT_KATEGORI_BY_MODUL.prestasi[0]?.nama ?? ''),
        color_token: DEFAULT_KATEGORI_BY_MODUL.prestasi[0]?.color_token,
        warna:
          KATEGORI_COLOR_TOKENS[
            DEFAULT_KATEGORI_BY_MODUL.prestasi[0]!.color_token
          ].dotColor,
        is_active: true,
      });
    });

    it('returns empty array (not fallback) when DB succeeds with []', async () => {
      mockFrom.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockResolvedValue({ data: [], error: null }),
        }),
      });

      const result = await getCategoriesByModul('galeri', { withUsageCount: true });

      expect(result).toEqual([]);
      expect(mockFrom).toHaveBeenCalledTimes(1);
    });

    it('normalizes unexpected color_token to slate and derives missing slug/warna', async () => {
      mockFrom.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockResolvedValue({
            data: [
              {
                id: 'k-x',
                modul: 'kalender',
                nama: 'Ujian Akhir',
                slug: '',
                warna: '',
                color_token: 'nonexistent',
                urutan: 1,
                is_active: true,
              },
            ],
            error: null,
          }),
        }),
      });

      const result = await getCategoriesByModul('kalender');
      expect(result).toHaveLength(1);
      expect(result[0]?.color_token).toBe('slate');
      expect(result[0]?.warna).toBe(KATEGORI_COLOR_TOKENS.slate.dotColor);
      expect(result[0]?.slug).toBe('ujian-akhir');
    });
  });

  describe('getActiveCategoryNamesByModul', () => {
    it('returns sorted active category names only', async () => {
      mockFrom.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockResolvedValue({
            data: [
              {
                id: '1',
                modul: 'ruang_perspektif',
                nama: 'Opini Bebas',
                slug: 'opini-bebas',
                warna: '#64748b',
                color_token: 'slate',
                urutan: 2,
                is_active: true,
              },
              {
                id: '2',
                modul: 'ruang_perspektif',
                nama: 'Arsip',
                slug: 'arsip',
                warna: '#64748b',
                color_token: 'slate',
                urutan: 1,
                is_active: false,
              },
              {
                id: '3',
                modul: 'ruang_perspektif',
                nama: 'Edukasi',
                slug: 'edukasi',
                warna: '#2563eb',
                color_token: 'blue',
                urutan: 1,
                is_active: true,
              },
            ],
            error: null,
          }),
        }),
      });

      const names = await getActiveCategoryNamesByModul('ruang_perspektif');
      expect(names).toEqual(['Edukasi', 'Opini Bebas']);
    });
  });

  describe('isValidActiveCategoryForModul', () => {
    it('returns true when normalized name matches an active category in module', async () => {
      const mockEqActive = vi.fn().mockResolvedValue({
        data: [
          { nama: 'Teknologi Pendidikan', is_active: true },
          { nama: 'Pola Asuh & Parenting', is_active: true },
        ],
        error: null,
      });
      const mockEqModul = vi.fn().mockReturnValue({ eq: mockEqActive });
      const mockSelect = vi.fn().mockReturnValue({ eq: mockEqModul });
      mockFrom.mockReturnValue({ select: mockSelect });

      const isValid = await isValidActiveCategoryForModul(
        'ruang_perspektif',
        '  teknologi pendidikan  ',
      );

      expect(isValid).toBe(true);
      expect(mockFrom).toHaveBeenCalledWith('master_kategori');
      expect(mockEqModul).toHaveBeenCalledWith('modul', 'ruang_perspektif');
      expect(mockEqActive).toHaveBeenCalledWith('is_active', true);
    });

    it('returns false for inactive or non-existent category, blank string, or DB error', async () => {
      const mockEqActive = vi.fn().mockResolvedValue({
        data: [
          { nama: 'Pola Asuh & Parenting', is_active: true },
          { nama: 'Arsip', is_active: false },
        ],
        error: null,
      });
      mockFrom.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({ eq: mockEqActive }),
        }),
      });

      expect(await isValidActiveCategoryForModul('ruang_perspektif', 'Arsip')).toBe(false);
      expect(await isValidActiveCategoryForModul('ruang_perspektif', 'Kategori Liar')).toBe(false);

      mockFrom.mockClear();
      expect(await isValidActiveCategoryForModul('ruang_perspektif', '   ')).toBe(false);
      expect(mockFrom).not.toHaveBeenCalled();

      mockEqActive.mockResolvedValueOnce({ data: null, error: new Error('DB error') });
      expect(
        await isValidActiveCategoryForModul('ruang_perspektif', 'Pola Asuh & Parenting'),
      ).toBe(false);
    });
  });
});
