import { describe, it, expect, vi, beforeEach } from 'vitest';
import { revalidatePath } from 'next/cache';
import { requireAdminSession } from '@/lib/auth/guard';
import { recordAuditLog } from '@/lib/auth/guards';
import {
  KATEGORI_ALLOWED_ROLES,
  KATEGORI_COLOR_TOKENS,
  MODUL_TABLE_MAP,
} from '@/lib/constants/kategori';
import {
  listCategoriesAction,
  createCategoryAction,
  updateCategoryAction,
  toggleCategoryActiveAction,
  deleteCategoryAction,
} from '../kategori';

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}));

vi.mock('@/lib/auth/guard', () => ({
  requireAdminSession: vi.fn(),
}));

vi.mock('@/lib/auth/guards', () => ({
  recordAuditLog: vi.fn().mockResolvedValue({ success: true }),
}));

const mockServerFrom = vi.fn();
const mockAdminFrom = vi.fn();

const mockAdminClient = {
  from: mockAdminFrom,
};

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn().mockImplementation(async () => ({
    from: mockServerFrom,
  })),
}));

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: vi.fn().mockImplementation(async () => mockAdminClient),
}));

const ADMIN_SESSION = {
  user: { id: 'admin-1', email: 'admin@mim.sch.id' },
  role: 'admin_tu' as const,
  profile: { id: 'admin-1', role: 'admin_tu' as const, nama_lengkap: 'Admin TU' },
};

describe('app/admin/actions/kategori', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockServerFrom.mockReset();
    mockAdminFrom.mockReset();
    (requireAdminSession as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(
      ADMIN_SESSION,
    );
    (recordAuditLog as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      success: true,
    });
  });

  describe('KATEGORI_ALLOWED_ROLES contract', () => {
    it('restricts write roles to super_admin, admin, and admin_tu', () => {
      expect(KATEGORI_ALLOWED_ROLES).toEqual(['super_admin', 'admin', 'admin_tu']);
      expect(KATEGORI_ALLOWED_ROLES).not.toContain('guru_mapel');
      expect(KATEGORI_ALLOWED_ROLES).not.toContain('wali_kelas');
      expect(KATEGORI_ALLOWED_ROLES).not.toContain('bendahara');
      expect(KATEGORI_ALLOWED_ROLES).not.toContain('kepala_madrasah');
      expect(KATEGORI_ALLOWED_ROLES).not.toContain('orang_tua');
    });
  });

  describe('listCategoriesAction', () => {
    it('calls requireAdminSession() without role restriction and returns categories', async () => {
      const dbRows = [
        {
          id: 'k-1',
          modul: 'galeri',
          nama: 'Ibadah',
          slug: 'ibadah',
          warna: '#16a34a',
          color_token: 'emerald',
          urutan: 1,
          is_active: true,
        },
      ];

      mockServerFrom.mockImplementation((table: string) => {
        if (table === 'master_kategori') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockResolvedValue({ data: dbRows, error: null }),
            }),
          };
        }
        if (table === 'galeri') {
          return {
            select: vi.fn().mockResolvedValue({
              data: [{ kategori: 'ibadah' }, { kategori: 'Ibadah ' }],
              error: null,
            }),
          };
        }
        throw new Error(`Unexpected table ${table}`);
      });

      const res = await listCategoriesAction('galeri', {
        includeInactive: true,
        withUsageCount: true,
      });

      expect(requireAdminSession).toHaveBeenCalledWith();
      expect(res.success).toBe(true);
      expect(res.data).toHaveLength(1);
      expect(res.data?.[0]?.usageCount).toBe(2);
    });

    it('returns { success: false, message } when requireAdminSession rejects', async () => {
      (requireAdminSession as unknown as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
        new Error('UNAUTHORIZED: Session invalid or expired'),
      );

      const res = await listCategoriesAction('galeri');

      expect(res.success).toBe(false);
      expect(res.message).toContain('UNAUTHORIZED');
      expect(mockServerFrom).not.toHaveBeenCalled();
    });

    it('rejects invalid modul via Zod schema', async () => {
      const res = await listCategoriesAction('ppdb' as unknown as 'galeri');
      expect(res.success).toBe(false);
      expect(res.message).toContain('tidak valid');
      expect(mockServerFrom).not.toHaveBeenCalled();
    });
  });

  describe('createCategoryAction', () => {
    it('validates input, derives slug and token dotColor, inserts via admin client, records audit log, and revalidates all modul paths', async () => {
      const createdRow = {
        id: 'kat-new',
        modul: 'galeri',
        nama: 'Ekstrakurikuler Pramuka',
        slug: 'ekstrakurikuler-pramuka',
        warna: KATEGORI_COLOR_TOKENS.emerald.dotColor,
        color_token: 'emerald',
        urutan: 4,
        is_active: true,
      };

      const mockSingle = vi.fn().mockResolvedValue({ data: createdRow, error: null });
      const mockSelect = vi.fn().mockReturnValue({ single: mockSingle });
      const mockInsert = vi.fn().mockReturnValue({ select: mockSelect });
      mockAdminFrom.mockReturnValue({ insert: mockInsert });

      const res = await createCategoryAction({
        modul: 'galeri',
        nama: '  Ekstrakurikuler Pramuka  ',
        color_token: 'emerald',
        warna: null as unknown as string,
        urutan: 4,
      });

      expect(requireAdminSession).toHaveBeenCalledWith(KATEGORI_ALLOWED_ROLES);
      expect(res.success).toBe(true);
      expect(res.data).toEqual(createdRow);
      expect(mockAdminFrom).toHaveBeenCalledWith('master_kategori');
      expect(mockInsert).toHaveBeenCalledWith({
        modul: 'galeri',
        nama: 'Ekstrakurikuler Pramuka',
        slug: 'ekstrakurikuler-pramuka',
        color_token: 'emerald',
        warna: KATEGORI_COLOR_TOKENS.emerald.dotColor,
        urutan: 4,
        is_active: true,
      });
      expect(recordAuditLog).toHaveBeenCalledWith(mockAdminClient, {
        userId: 'admin-1',
        tableName: 'master_kategori',
        action: 'INSERT',
        recordId: 'kat-new',
        oldData: null,
        newData: createdRow,
      });

      for (const path of MODUL_TABLE_MAP.galeri.revalidatePaths) {
        expect(revalidatePath).toHaveBeenCalledWith(path);
      }
    });

    it('preserves valid custom hex warna when provided', async () => {
      const createdRow = {
        id: 'kat-kal',
        modul: 'kalender',
        nama: 'Tahfidz Camp',
        slug: 'tahfidz-camp',
        warna: '#123abc',
        color_token: 'indigo',
        urutan: 14,
        is_active: true,
      };

      const mockSingle = vi.fn().mockResolvedValue({ data: createdRow, error: null });
      const mockSelect = vi.fn().mockReturnValue({ single: mockSingle });
      const mockInsert = vi.fn().mockReturnValue({ select: mockSelect });
      mockAdminFrom.mockReturnValue({ insert: mockInsert });

      const res = await createCategoryAction({
        modul: 'kalender',
        nama: 'Tahfidz Camp',
        color_token: 'indigo',
        warna: '#123abc',
        urutan: 14,
      });

      expect(res.success).toBe(true);
      expect(mockInsert).toHaveBeenCalledWith(
        expect.objectContaining({
          warna: '#123abc',
          color_token: 'indigo',
        }),
      );
    });

    it('returns Zod validation error and skips DB when input is invalid', async () => {
      const res = await createCategoryAction({
        modul: 'berita',
        nama: 'A',
        color_token: 'amber',
      });

      expect(res.success).toBe(false);
      expect(res.message).toContain('minimal 2 karakter');
      expect(mockAdminFrom).not.toHaveBeenCalled();
      expect(revalidatePath).not.toHaveBeenCalled();
    });

    it('maps Postgres 23505 (duplicate nama or slug) to friendly message', async () => {
      const mockSingle = vi.fn().mockResolvedValue({
        data: null,
        error: {
          code: '23505',
          message: 'duplicate key value violates unique constraint "idx_master_kategori_modul_slug_unique"',
        },
      });
      mockAdminFrom.mockReturnValue({
        insert: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({ single: mockSingle }),
        }),
      });

      const res = await createCategoryAction({
        modul: 'galeri',
        nama: 'Seni & Kreativitas',
        color_token: 'purple',
      });

      expect(res.success).toBe(false);
      expect(res.message).toBe('Kategori dengan nama tersebut sudah ada pada modul ini.');
      expect(recordAuditLog).not.toHaveBeenCalled();
      expect(revalidatePath).not.toHaveBeenCalled();
    });

    it('returns { success: false, message } when requireAdminSession throws FORBIDDEN', async () => {
      (requireAdminSession as unknown as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
        new Error("FORBIDDEN: Role 'guru_mapel' does not possess required administrative privileges"),
      );

      const res = await createCategoryAction({
        modul: 'galeri',
        nama: 'Baru',
      });

      expect(res.success).toBe(false);
      expect(res.message).toContain('FORBIDDEN');
      expect(mockAdminFrom).not.toHaveBeenCalled();
    });
  });

  describe('updateCategoryAction', () => {
    it('updates category, records UPDATE audit log with oldData and newData, and revalidates all modul paths', async () => {
      const existingRow = {
        id: 'kat-1',
        modul: 'prestasi',
        nama: 'Olahraga',
        slug: 'olahraga',
        warna: '#d97706',
        color_token: 'amber',
        urutan: 3,
        is_active: true,
      };
      const updatedRow = {
        ...existingRow,
        nama: 'Olahraga & Atletik',
        slug: 'olahraga-atletik',
        color_token: 'rose',
        warna: KATEGORI_COLOR_TOKENS.rose.dotColor,
        urutan: 2,
      };

      const mockMaybeSingle = vi.fn().mockResolvedValue({ data: existingRow, error: null });
      const mockUpdateSingle = vi.fn().mockResolvedValue({ data: updatedRow, error: null });

      mockAdminFrom.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({ maybeSingle: mockMaybeSingle }),
          }),
        }),
        update: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              select: vi.fn().mockReturnValue({ single: mockUpdateSingle }),
            }),
          }),
        }),
      });

      const res = await updateCategoryAction({
        id: 'kat-1',
        modul: 'prestasi',
        nama: '  Olahraga & Atletik ',
        color_token: 'rose',
        urutan: 2,
      });

      expect(requireAdminSession).toHaveBeenCalledWith(KATEGORI_ALLOWED_ROLES);
      expect(res.success).toBe(true);
      expect(res.data).toEqual(updatedRow);
      expect(recordAuditLog).toHaveBeenCalledWith(mockAdminClient, {
        userId: 'admin-1',
        tableName: 'master_kategori',
        action: 'UPDATE',
        recordId: 'kat-1',
        oldData: existingRow,
        newData: updatedRow,
      });

      for (const path of MODUL_TABLE_MAP.prestasi.revalidatePaths) {
        expect(revalidatePath).toHaveBeenCalledWith(path);
      }
    });

    it('maps Postgres 23505 on update to friendly duplicate message', async () => {
      const existingRow = {
        id: 'kat-1',
        modul: 'berita',
        nama: 'Pengumuman',
        slug: 'pengumuman',
        warna: '#d97706',
        color_token: 'amber',
        urutan: 1,
        is_active: true,
      };

      const mockMaybeSingle = vi.fn().mockResolvedValue({ data: existingRow, error: null });
      const mockUpdateSingle = vi.fn().mockResolvedValue({
        data: null,
        error: { code: '23505', message: 'duplicate key value' },
      });

      mockAdminFrom.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({ maybeSingle: mockMaybeSingle }),
          }),
        }),
        update: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              select: vi.fn().mockReturnValue({ single: mockUpdateSingle }),
            }),
          }),
        }),
      });

      const res = await updateCategoryAction({
        id: 'kat-1',
        modul: 'berita',
        nama: 'PPDB',
        color_token: 'blue',
      });

      expect(res.success).toBe(false);
      expect(res.message).toBe('Kategori dengan nama tersebut sudah ada pada modul ini.');
      expect(recordAuditLog).not.toHaveBeenCalled();
      expect(revalidatePath).not.toHaveBeenCalled();
    });

    it('returns not found when category id does not match modul', async () => {
      mockAdminFrom.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
            }),
          }),
        }),
      });

      const res = await updateCategoryAction({
        id: 'missing-id',
        modul: 'berita',
        nama: 'Pengumuman Baru',
      });

      expect(res.success).toBe(false);
      expect(res.message).toBe('Kategori tidak ditemukan.');
    });
  });

  describe('toggleCategoryActiveAction', () => {
    it('toggles is_active, records audit log, and revalidates modul paths', async () => {
      const existingRow = {
        id: 'kat-2',
        modul: 'ruang_perspektif',
        nama: 'Opini Bebas',
        slug: 'opini-bebas',
        warna: '#64748b',
        color_token: 'slate',
        urutan: 5,
        is_active: true,
      };
      const updatedRow = { ...existingRow, is_active: false };

      mockAdminFrom.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({ data: existingRow, error: null }),
            }),
          }),
        }),
        update: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              select: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({ data: updatedRow, error: null }),
              }),
            }),
          }),
        }),
      });

      const res = await toggleCategoryActiveAction({
        id: 'kat-2',
        modul: 'ruang_perspektif',
        is_active: false,
      });

      expect(requireAdminSession).toHaveBeenCalledWith(KATEGORI_ALLOWED_ROLES);
      expect(res.success).toBe(true);
      expect(res.data?.is_active).toBe(false);
      expect(recordAuditLog).toHaveBeenCalledWith(mockAdminClient, {
        userId: 'admin-1',
        tableName: 'master_kategori',
        action: 'UPDATE',
        recordId: 'kat-2',
        oldData: existingRow,
        newData: updatedRow,
      });
      for (const path of MODUL_TABLE_MAP.ruang_perspektif.revalidatePaths) {
        expect(revalidatePath).toHaveBeenCalledWith(path);
      }
    });
  });

  describe('deleteCategoryAction', () => {
    it('rejects delete with friendly message when usageCount > 0 (case-insensitive trimmed)', async () => {
      const existingRow = {
        id: 'kat-gal-2',
        modul: 'galeri',
        nama: 'Seni & Kreativitas',
        slug: 'seni-kreativitas',
        warna: '#9333ea',
        color_token: 'purple',
        urutan: 2,
        is_active: true,
      };

      const mockDelete = vi.fn();

      mockAdminFrom.mockImplementation((table: string) => {
        if (table === 'master_kategori') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  maybeSingle: vi.fn().mockResolvedValue({ data: existingRow, error: null }),
                }),
              }),
            }),
            delete: mockDelete,
          };
        }
        if (table === 'galeri') {
          return {
            select: vi.fn().mockResolvedValue({
              data: [
                { kategori: '  seni & kreativitas ' },
                { kategori: 'SENI & KREATIVITAS' },
                { kategori: 'Ibadah' },
              ],
              error: null,
            }),
          };
        }
        throw new Error(`Unexpected table ${table}`);
      });

      const res = await deleteCategoryAction({ id: 'kat-gal-2', modul: 'galeri' });

      expect(requireAdminSession).toHaveBeenCalledWith(KATEGORI_ALLOWED_ROLES);
      expect(res.success).toBe(false);
      expect(res.message).toBe(
        'Kategori "Seni & Kreativitas" masih dipakai oleh 2 data. Nonaktifkan saja agar data lama tetap aman.',
      );
      expect(mockDelete).not.toHaveBeenCalled();
      expect(recordAuditLog).not.toHaveBeenCalled();
      expect(revalidatePath).not.toHaveBeenCalled();
    });

    it('catches Postgres 23503 trigger error on race condition with friendly message', async () => {
      const existingRow = {
        id: 'kat-gal-3',
        modul: 'galeri',
        nama: 'Ibadah',
        slug: 'ibadah',
        warna: '#16a34a',
        color_token: 'emerald',
        urutan: 3,
        is_active: true,
      };

      mockAdminFrom.mockImplementation((table: string) => {
        if (table === 'master_kategori') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  maybeSingle: vi.fn().mockResolvedValue({ data: existingRow, error: null }),
                }),
              }),
            }),
            delete: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockResolvedValue({
                  error: {
                    code: '23503',
                    message:
                      'Kategori "Ibadah" masih digunakan oleh 3 data dan tidak dapat dihapus permanen.',
                  },
                }),
              }),
            }),
          };
        }
        if (table === 'galeri') {
          return {
            select: vi.fn().mockResolvedValue({ data: [], error: null }),
          };
        }
        throw new Error(`Unexpected table ${table}`);
      });

      const res = await deleteCategoryAction({ id: 'kat-gal-3', modul: 'galeri' });

      expect(res.success).toBe(false);
      expect(res.message).toBe(
        'Kategori "Ibadah" masih dipakai oleh 3 data. Nonaktifkan saja agar data lama tetap aman.',
      );
      expect(recordAuditLog).not.toHaveBeenCalled();
      expect(revalidatePath).not.toHaveBeenCalled();
    });

    it('catches generic Postgres 23503 error without numeric count cleanly', async () => {
      const existingRow = {
        id: 'kat-gal-4',
        modul: 'galeri',
        nama: 'Acara Khusus',
        slug: 'acara-khusus',
        warna: '#d97706',
        color_token: 'amber',
        urutan: 4,
        is_active: true,
      };

      mockAdminFrom.mockImplementation((table: string) => {
        if (table === 'master_kategori') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  maybeSingle: vi.fn().mockResolvedValue({ data: existingRow, error: null }),
                }),
              }),
            }),
            delete: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockResolvedValue({
                  error: {
                    code: '23503',
                    message: 'foreign key constraint violation',
                  },
                }),
              }),
            }),
          };
        }
        if (table === 'galeri') {
          return {
            select: vi.fn().mockResolvedValue({ data: [], error: null }),
          };
        }
        throw new Error(`Unexpected table ${table}`);
      });

      const res = await deleteCategoryAction({ id: 'kat-gal-4', modul: 'galeri' });

      expect(res.success).toBe(false);
      expect(res.message).toBe(
        'Kategori "Acara Khusus" masih dipakai oleh data lain. Nonaktifkan saja agar data lama tetap aman.',
      );
      expect(recordAuditLog).not.toHaveBeenCalled();
      expect(revalidatePath).not.toHaveBeenCalled();
    });

    it('deletes category when usageCount === 0, logs DELETE audit entry, and revalidates all modul paths', async () => {
      const existingRow = {
        id: 'kat-kal-9',
        modul: 'kalender',
        nama: 'Kegiatan Khusus',
        slug: 'kegiatan-khusus',
        warna: '#64748b',
        color_token: 'slate',
        urutan: 9,
        is_active: false,
      };

      const mockDeleteEqModul = vi.fn().mockResolvedValue({ error: null });
      const mockDeleteEqId = vi.fn().mockReturnValue({ eq: mockDeleteEqModul });
      const mockDelete = vi.fn().mockReturnValue({ eq: mockDeleteEqId });

      mockAdminFrom.mockImplementation((table: string) => {
        if (table === 'master_kategori') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  maybeSingle: vi.fn().mockResolvedValue({ data: existingRow, error: null }),
                }),
              }),
            }),
            delete: mockDelete,
          };
        }
        if (table === 'kalender_akademik') {
          return {
            select: vi.fn().mockResolvedValue({
              data: [{ kategori: 'Libur Umum' }],
              error: null,
            }),
          };
        }
        throw new Error(`Unexpected table ${table}`);
      });

      const res = await deleteCategoryAction({ id: 'kat-kal-9', modul: 'kalender' });

      expect(res.success).toBe(true);
      expect(mockDelete).toHaveBeenCalled();
      expect(mockDeleteEqId).toHaveBeenCalledWith('id', 'kat-kal-9');
      expect(mockDeleteEqModul).toHaveBeenCalledWith('modul', 'kalender');
      expect(recordAuditLog).toHaveBeenCalledWith(mockAdminClient, {
        userId: 'admin-1',
        tableName: 'master_kategori',
        action: 'DELETE',
        recordId: 'kat-kal-9',
        oldData: existingRow,
        newData: null,
      });
      for (const path of MODUL_TABLE_MAP.kalender.revalidatePaths) {
        expect(revalidatePath).toHaveBeenCalledWith(path);
      }
    });
  });
});
