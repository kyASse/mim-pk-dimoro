import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  createKegiatanAction,
  updateKegiatanAction,
  deleteKegiatanAction,
} from '../actions';
import { KATEGORI_ALLOWED_ROLES } from '@/lib/constants/kategori';

vi.mock('@/lib/auth/guard', () => ({
  requireAdminSession: vi.fn(),
}));

vi.mock('@/lib/auth/guards', () => ({
  recordAuditLog: vi.fn(),
}));

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: vi.fn(),
}));

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}));

import { requireAdminSession } from '@/lib/auth/guard';
import { recordAuditLog } from '@/lib/auth/guards';
import { createAdminClient } from '@/lib/supabase/admin';
import { revalidatePath } from 'next/cache';

interface MockKategoriColorRow {
  nama: string;
  warna: string | null;
  is_active?: boolean;
}

interface MockKalenderRow {
  id: number;
  judul: string;
  tanggal: string;
  tanggal_berakhir: string | null;
  waktu: string | null;
  kategori: string;
  deskripsi: string | null;
  warna: string;
}

interface MockDbOptions {
  kategoriRows?: MockKategoriColorRow[];
  kategoriError?: { message: string } | null;
  existingRow?: MockKalenderRow | null;
  existingError?: { message: string } | null;
  insertResult?: { data: MockKalenderRow | null; error: { message: string } | null };
  updateResult?: { data: MockKalenderRow | null; error: { message: string } | null };
  deleteError?: { message: string } | null;
}

function createMockAdminClient(options: MockDbOptions = {}) {
  const masterKategoriEq = vi.fn().mockResolvedValue({
    data: options.kategoriRows ?? [],
    error: options.kategoriError ?? null,
  });
  const masterKategoriSelect = vi.fn().mockReturnValue({
    eq: masterKategoriEq,
  });

  const existingMaybeSingle = vi.fn().mockResolvedValue({
    data: options.existingRow ?? null,
    error: options.existingError ?? null,
  });
  const existingEq = vi.fn().mockReturnValue({
    maybeSingle: existingMaybeSingle,
  });
  const kalenderSelect = vi.fn().mockReturnValue({
    eq: existingEq,
  });

  const insertSingle = vi.fn().mockResolvedValue(
    options.insertResult ?? {
      data: {
        id: 101,
        judul: 'Upacara Bendera',
        tanggal: '2026-08-17',
        tanggal_berakhir: null,
        waktu: null,
        kategori: 'Nasional',
        deskripsi: null,
        warna: '#3b82f6',
      },
      error: null,
    },
  );
  const insertSelect = vi.fn().mockReturnValue({
    single: insertSingle,
  });
  const insert = vi.fn().mockReturnValue({
    select: insertSelect,
  });

  const updateSingle = vi.fn().mockResolvedValue(
    options.updateResult ?? {
      data: null,
      error: null,
    },
  );
  const updateSelect = vi.fn().mockReturnValue({
    single: updateSingle,
  });
  const updateEq = vi.fn().mockReturnValue({
    select: updateSelect,
  });
  const update = vi.fn().mockReturnValue({
    eq: updateEq,
  });

  const deleteEq = vi.fn().mockResolvedValue({
    error: options.deleteError ?? null,
  });
  const del = vi.fn().mockReturnValue({
    eq: deleteEq,
  });

  const from = vi.fn((table: string) => {
    if (table === 'master_kategori') {
      return { select: masterKategoriSelect };
    }
    if (table === 'kalender_akademik') {
      return {
        select: kalenderSelect,
        insert,
        update,
        delete: del,
      };
    }
    throw new Error(`Unexpected table: ${table}`);
  });

  return {
    client: { from },
    spies: {
      from,
      masterKategoriSelect,
      masterKategoriEq,
      kalenderSelect,
      existingEq,
      insert,
      insertSelect,
      insertSingle,
      update,
      updateEq,
      updateSelect,
      updateSingle,
      delete: del,
      deleteEq,
    },
  };
}

function createValidFormData(overrides: Record<string, string> = {}): FormData {
  const values: Record<string, string> = {
    judul: 'Upacara Bendera',
    tanggal: '2026-08-17',
    kategori: 'Nasional',
    ...overrides,
  };
  const formData = new FormData();
  for (const [key, value] of Object.entries(values)) {
    formData.append(key, value);
  }
  return formData;
}

describe('Kalender Actions', () => {
  const mockCtx = {
    user: { id: 'admin-1', email: 'admin@mim.sch.id' },
    role: 'admin' as const,
    profile: { id: 'admin-1', role: 'admin' as const, nama_lengkap: 'Admin TU' },
  };

  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(requireAdminSession).mockResolvedValue(mockCtx);
    vi.mocked(recordAuditLog).mockResolvedValue({ success: true });
  });

  describe('createKegiatanAction', () => {
    it('should return error when required fields are missing without touching DB', async () => {
      const formData = createValidFormData({
        judul: '',
        tanggal: '2026-08-10',
        kategori: 'Akademik',
      });

      const result = await createKegiatanAction({}, formData);
      expect(result).toEqual({
        success: false,
        message: 'Judul, tanggal, dan kategori wajib diisi.',
      });
      expect(requireAdminSession).toHaveBeenCalledWith(KATEGORI_ALLOWED_ROLES);
      expect(createAdminClient).not.toHaveBeenCalled();
    });

    it('should reject kategori longer than 60 characters without touching DB', async () => {
      const formData = createValidFormData({
        kategori: 'A'.repeat(61),
      });

      const result = await createKegiatanAction({}, formData);
      expect(result).toEqual({
        success: false,
        message: 'Nama kategori maksimal 60 karakter.',
      });
      expect(createAdminClient).not.toHaveBeenCalled();
    });

    it('should reject tanggal_berakhir earlier than tanggal without touching DB', async () => {
      const formData = createValidFormData({
        tanggal: '2026-08-17',
        tanggal_berakhir: '2026-08-16',
      });

      const result = await createKegiatanAction({}, formData);
      expect(result).toEqual({
        success: false,
        message: 'Tanggal berakhir tidak boleh lebih awal dari tanggal mulai.',
      });
      expect(createAdminClient).not.toHaveBeenCalled();
    });

    it('should resolve warna from master_kategori case-insensitively even when inactive, insert via admin client, audit log, and revalidate 3 routes', async () => {
      const expectedRow: MockKalenderRow = {
        id: 42,
        judul: 'Rapat Wali Murid',
        tanggal: '2026-09-01',
        tanggal_berakhir: '2026-09-02',
        waktu: '08:00 WIB',
        kategori: 'parenting lama',
        deskripsi: 'Pertemuan semester ganjil',
        warna: '#0d9488',
      };
      const mockDb = createMockAdminClient({
        kategoriRows: [
          { nama: '  Parenting Lama ', warna: '#0d9488', is_active: false },
        ],
        insertResult: { data: expectedRow, error: null },
      });
      vi.mocked(createAdminClient).mockResolvedValue(
        mockDb.client as unknown as Awaited<ReturnType<typeof createAdminClient>>,
      );

      const formData = createValidFormData({
        judul: 'Rapat Wali Murid',
        tanggal: '2026-09-01',
        tanggal_berakhir: '2026-09-02',
        waktu: '08:00 WIB',
        kategori: '  parenting lama  ',
        deskripsi: 'Pertemuan semester ganjil',
        warna: '#ff0000',
      });

      const result = await createKegiatanAction({}, formData);
      expect(result).toEqual({
        success: true,
        message: 'Kegiatan berhasil ditambahkan.',
      });
      expect(requireAdminSession).toHaveBeenCalledWith(KATEGORI_ALLOWED_ROLES);
      expect(mockDb.spies.from).toHaveBeenCalledWith('master_kategori');
      expect(mockDb.spies.masterKategoriSelect).toHaveBeenCalledWith('nama, warna');
      expect(mockDb.spies.masterKategoriEq).toHaveBeenCalledWith('modul', 'kalender');
      expect(mockDb.spies.masterKategoriEq).toHaveBeenCalledTimes(1);
      expect(mockDb.spies.from).toHaveBeenCalledWith('kalender_akademik');
      expect(mockDb.spies.insert).toHaveBeenCalledWith({
        judul: 'Rapat Wali Murid',
        tanggal: '2026-09-01',
        tanggal_berakhir: '2026-09-02',
        waktu: '08:00 WIB',
        kategori: 'parenting lama',
        deskripsi: 'Pertemuan semester ganjil',
        warna: '#0d9488',
      });
      expect(recordAuditLog).toHaveBeenCalledWith(mockDb.client, {
        userId: 'admin-1',
        tableName: 'kalender_akademik',
        action: 'INSERT',
        recordId: '42',
        oldData: null,
        newData: expectedRow,
      });
      expect(revalidatePath).toHaveBeenCalledWith('/admin/kalender');
      expect(revalidatePath).toHaveBeenCalledWith('/kalender-akademik');
      expect(revalidatePath).toHaveBeenCalledWith('/kalender-akademik/cetak');
    });

    it('should allow legacy unregistered category Nasional and fall back to valid formData hex warna', async () => {
      const insertedRow: MockKalenderRow = {
        id: 12,
        judul: 'Upacara Bendera',
        tanggal: '2026-08-17',
        tanggal_berakhir: null,
        waktu: null,
        kategori: 'Nasional',
        deskripsi: null,
        warna: '#16a34a',
      };
      const mockDb = createMockAdminClient({
        kategoriRows: [{ nama: 'Libur Umum', warna: '#e11d48', is_active: true }],
        insertResult: { data: insertedRow, error: null },
      });
      vi.mocked(createAdminClient).mockResolvedValue(
        mockDb.client as unknown as Awaited<ReturnType<typeof createAdminClient>>,
      );

      const formData = createValidFormData({
        judul: 'Upacara Bendera',
        tanggal: '2026-08-17',
        kategori: 'Nasional',
        warna: '#16a34a',
      });

      const result = await createKegiatanAction({}, formData);
      expect(result).toEqual({
        success: true,
        message: 'Kegiatan berhasil ditambahkan.',
      });
      expect(mockDb.spies.insert).toHaveBeenCalledWith(
        expect.objectContaining({
          kategori: 'Nasional',
          warna: '#16a34a',
        }),
      );
    });

    it('should fall back to #3b82f6 when server color and formData warna are invalid or absent', async () => {
      const insertedRow: MockKalenderRow = {
        id: 13,
        judul: 'Upacara Bendera',
        tanggal: '2026-08-17',
        tanggal_berakhir: null,
        waktu: null,
        kategori: 'Nasional',
        deskripsi: null,
        warna: '#3b82f6',
      };
      const mockDb = createMockAdminClient({
        kategoriRows: [{ nama: 'Nasional', warna: 'not-a-hex' }],
        insertResult: { data: insertedRow, error: null },
      });
      vi.mocked(createAdminClient).mockResolvedValue(
        mockDb.client as unknown as Awaited<ReturnType<typeof createAdminClient>>,
      );

      const formData = createValidFormData({
        warna: 'blue',
      });

      const result = await createKegiatanAction({}, formData);
      expect(result.success).toBe(true);
      expect(mockDb.spies.insert).toHaveBeenCalledWith(
        expect.objectContaining({ warna: '#3b82f6' }),
      );
    });

    it('should return error message when DB insert fails without audit log or revalidation', async () => {
      const mockDb = createMockAdminClient({
        insertResult: { data: null, error: { message: 'DB insert failed' } },
      });
      vi.mocked(createAdminClient).mockResolvedValue(
        mockDb.client as unknown as Awaited<ReturnType<typeof createAdminClient>>,
      );

      const result = await createKegiatanAction({}, createValidFormData());
      expect(result).toEqual({ success: false, message: 'DB insert failed' });
      expect(recordAuditLog).not.toHaveBeenCalled();
      expect(revalidatePath).not.toHaveBeenCalled();
    });
  });

  describe('updateKegiatanAction', () => {
    it.each([0, -5, 1.5, Number.NaN])(
      'should reject invalid kegiatanId (%s) without touching DB',
      async (invalidId) => {
        const result = await updateKegiatanAction(
          invalidId,
          {},
          createValidFormData(),
        );
        expect(result).toEqual({
          success: false,
          message: 'ID kegiatan tidak valid.',
        });
        expect(requireAdminSession).toHaveBeenCalledWith(KATEGORI_ALLOWED_ROLES);
        expect(createAdminClient).not.toHaveBeenCalled();
      },
    );

    it('should return error when required fields are missing', async () => {
      const formData = new FormData();
      formData.append('judul', 'Lomba');

      const result = await updateKegiatanAction(1, {}, formData);
      expect(result).toEqual({
        success: false,
        message: 'Judul, tanggal, dan kategori wajib diisi.',
      });
      expect(createAdminClient).not.toHaveBeenCalled();
    });

    it('should reject kategori longer than 60 characters without touching DB', async () => {
      const formData = createValidFormData({ kategori: 'K'.repeat(61) });

      const result = await updateKegiatanAction(1, {}, formData);
      expect(result).toEqual({
        success: false,
        message: 'Nama kategori maksimal 60 karakter.',
      });
      expect(createAdminClient).not.toHaveBeenCalled();
    });

    it('should reject tanggal_berakhir earlier than tanggal without touching DB', async () => {
      const formData = createValidFormData({
        tanggal: '2026-10-10',
        tanggal_berakhir: '2026-10-09',
      });

      const result = await updateKegiatanAction(1, {}, formData);
      expect(result).toEqual({
        success: false,
        message: 'Tanggal berakhir tidak boleh lebih awal dari tanggal mulai.',
      });
      expect(createAdminClient).not.toHaveBeenCalled();
    });

    it('should update record with inactive category, log oldData/newData audit, and revalidate 3 routes', async () => {
      const existingRow: MockKalenderRow = {
        id: 7,
        judul: 'Kegiatan Lama',
        tanggal: '2026-08-01',
        tanggal_berakhir: null,
        waktu: null,
        kategori: 'Kategori Nonaktif',
        deskripsi: 'Sebelum edit',
        warna: '#64748b',
      };
      const updatedRow: MockKalenderRow = {
        id: 7,
        judul: 'Kegiatan Baru',
        tanggal: '2026-08-01',
        tanggal_berakhir: '2026-08-02',
        waktu: '09:00 WIB',
        kategori: 'Kategori Nonaktif',
        deskripsi: 'Sesudah edit',
        warna: '#9333ea',
      };
      const mockDb = createMockAdminClient({
        existingRow,
        kategoriRows: [
          { nama: 'Kategori Nonaktif', warna: '#9333ea', is_active: false },
        ],
        updateResult: { data: updatedRow, error: null },
      });
      vi.mocked(createAdminClient).mockResolvedValue(
        mockDb.client as unknown as Awaited<ReturnType<typeof createAdminClient>>,
      );

      const formData = createValidFormData({
        judul: 'Kegiatan Baru',
        tanggal: '2026-08-01',
        tanggal_berakhir: '2026-08-02',
        waktu: '09:00 WIB',
        kategori: 'Kategori Nonaktif',
        deskripsi: 'Sesudah edit',
        warna: '#000000',
      });

      const result = await updateKegiatanAction(7, {}, formData);
      expect(result).toEqual({
        success: true,
        message: 'Kegiatan berhasil diperbarui.',
      });
      expect(mockDb.spies.update).toHaveBeenCalledWith({
        judul: 'Kegiatan Baru',
        tanggal: '2026-08-01',
        tanggal_berakhir: '2026-08-02',
        waktu: '09:00 WIB',
        kategori: 'Kategori Nonaktif',
        deskripsi: 'Sesudah edit',
        warna: '#9333ea',
      });
      expect(mockDb.spies.updateEq).toHaveBeenCalledWith('id', 7);
      expect(recordAuditLog).toHaveBeenCalledWith(mockDb.client, {
        userId: 'admin-1',
        tableName: 'kalender_akademik',
        action: 'UPDATE',
        recordId: '7',
        oldData: existingRow,
        newData: updatedRow,
      });
      expect(revalidatePath).toHaveBeenCalledWith('/admin/kalender');
      expect(revalidatePath).toHaveBeenCalledWith('/kalender-akademik');
      expect(revalidatePath).toHaveBeenCalledWith('/kalender-akademik/cetak');
    });

    it('should return not found when updating a nonexistent kegiatan', async () => {
      const mockDb = createMockAdminClient({ existingRow: null });
      vi.mocked(createAdminClient).mockResolvedValue(
        mockDb.client as unknown as Awaited<ReturnType<typeof createAdminClient>>,
      );

      const result = await updateKegiatanAction(99, {}, createValidFormData());
      expect(result).toEqual({
        success: false,
        message: 'Kegiatan tidak ditemukan.',
      });
      expect(mockDb.spies.update).not.toHaveBeenCalled();
      expect(recordAuditLog).not.toHaveBeenCalled();
      expect(revalidatePath).not.toHaveBeenCalled();
    });
  });

  describe('deleteKegiatanAction', () => {
    it.each([0, -1, 2.5, Number.NaN])(
      'should reject invalid kegiatanId (%s) without touching DB',
      async (invalidId) => {
        const result = await deleteKegiatanAction(invalidId);
        expect(result).toEqual({
          success: false,
          message: 'ID kegiatan tidak valid.',
        });
        expect(requireAdminSession).toHaveBeenCalledWith(KATEGORI_ALLOWED_ROLES);
        expect(createAdminClient).not.toHaveBeenCalled();
      },
    );

    it('should fetch existing record, delete via admin client, record DELETE audit log, and revalidate 3 routes', async () => {
      const existingRow: MockKalenderRow = {
        id: 9,
        judul: 'Market Day',
        tanggal: '2026-11-12',
        tanggal_berakhir: null,
        waktu: '07:30 WIB',
        kategori: 'Market Day',
        deskripsi: 'Halaman sekolah',
        warna: '#4f46e5',
      };
      const mockDb = createMockAdminClient({ existingRow });
      vi.mocked(createAdminClient).mockResolvedValue(
        mockDb.client as unknown as Awaited<ReturnType<typeof createAdminClient>>,
      );

      const result = await deleteKegiatanAction(9);
      expect(result).toEqual({
        success: true,
        message: 'Kegiatan berhasil dihapus.',
      });
      expect(requireAdminSession).toHaveBeenCalledWith(KATEGORI_ALLOWED_ROLES);
      expect(mockDb.spies.kalenderSelect).toHaveBeenCalled();
      expect(mockDb.spies.existingEq).toHaveBeenCalledWith('id', 9);
      expect(mockDb.spies.delete).toHaveBeenCalled();
      expect(mockDb.spies.deleteEq).toHaveBeenCalledWith('id', 9);
      expect(recordAuditLog).toHaveBeenCalledWith(mockDb.client, {
        userId: 'admin-1',
        tableName: 'kalender_akademik',
        action: 'DELETE',
        recordId: '9',
        oldData: existingRow,
        newData: null,
      });
      expect(revalidatePath).toHaveBeenCalledWith('/admin/kalender');
      expect(revalidatePath).toHaveBeenCalledWith('/kalender-akademik');
      expect(revalidatePath).toHaveBeenCalledWith('/kalender-akademik/cetak');
    });

    it('should return not found when deleting a nonexistent kegiatan', async () => {
      const mockDb = createMockAdminClient({ existingRow: null });
      vi.mocked(createAdminClient).mockResolvedValue(
        mockDb.client as unknown as Awaited<ReturnType<typeof createAdminClient>>,
      );

      const result = await deleteKegiatanAction(999);
      expect(result).toEqual({
        success: false,
        message: 'Kegiatan tidak ditemukan.',
      });
      expect(mockDb.spies.delete).not.toHaveBeenCalled();
      expect(recordAuditLog).not.toHaveBeenCalled();
      expect(revalidatePath).not.toHaveBeenCalled();
    });
  });
});
