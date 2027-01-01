import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { KATEGORI_COLOR_TOKENS, MODUL_TABLE_MAP } from '@/lib/constants/kategori';

const mockRecordAuditLog = vi.fn();
const mockRevalidatePath = vi.fn();

vi.mock('@/lib/auth/guards', () => ({
  recordAuditLog: (...args: unknown[]) => mockRecordAuditLog(...args),
}));

vi.mock('next/cache', () => ({
  revalidatePath: (...args: unknown[]) => mockRevalidatePath(...args),
}));

import { prepareImportCategoriesForModul } from '../server-category-prepare';

interface MockKategoriRow {
  id: string;
  modul: string;
  nama: string;
  slug: string;
  warna: string;
  color_token: string;
  urutan: number;
  is_active: boolean;
}

function createMockAdmin(options?: {
  existingRows?: MockKategoriRow[];
  insertError?: { code?: string; message: string } | null;
  selectError?: { code?: string; message: string } | null;
  reverseInsertReturnOrder?: boolean;
}) {
  const rows: MockKategoriRow[] = [...(options?.existingRows ?? [])];
  const insertCalls: Array<Array<Record<string, unknown>>> = [];
  let seq = 1;

  const insertFn = vi.fn((payload: Record<string, unknown> | Array<Record<string, unknown>>) => {
    const batch = Array.isArray(payload) ? payload : [payload];
    insertCalls.push(batch);
    return {
      select: async () => {
        if (options?.insertError) {
          return { data: null, error: options.insertError };
        }
        const createdBatch: MockKategoriRow[] = batch.map((item) => ({
          id: `created-${seq++}`,
          modul: String(item.modul),
          nama: String(item.nama),
          slug: String(item.slug),
          warna: String(item.warna),
          color_token: String(item.color_token),
          urutan: Number(item.urutan),
          is_active: Boolean(item.is_active),
        }));
        rows.push(...createdBatch);
        const returned = options?.reverseInsertReturnOrder
          ? [...createdBatch].reverse()
          : createdBatch;
        return { data: returned, error: null };
      },
    };
  });

  const admin = {
    from: vi.fn((table: string) => {
      expect(table).toBe('master_kategori');
      return {
        select: () => ({
          eq: (_col: string, modulVal: string) => {
            if (options?.selectError) {
              return Promise.resolve({ data: null, error: options.selectError });
            }
            const filtered = rows.filter((row) => row.modul === modulVal);
            return Promise.resolve({ data: filtered, error: null });
          },
        }),
        insert: insertFn,
      };
    }),
  } as unknown as SupabaseClient;

  return { admin, insertFn, insertCalls, rows };
}

beforeEach(() => {
  vi.clearAllMocks();
  mockRecordAuditLog.mockResolvedValue({ success: true });
});

describe('prepareImportCategoriesForModul', () => {
  it('returns empty resolvedMap when categoriesToCreate is empty', async () => {
    const { admin, insertFn } = createMockAdmin();
    const res = await prepareImportCategoriesForModul(admin, 'user-1', 'kalender', []);

    expect(res).toEqual({ success: true, resolvedMap: {} });
    expect(insertFn).not.toHaveBeenCalled();
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it('aborts entire batch BEFORE first insert when any item collides with an archived category', async () => {
    const { admin, insertFn } = createMockAdmin({
      existingRows: [
        {
          id: 'cat-archived',
          modul: 'kalender',
          nama: 'Arsip Lama',
          slug: 'arsip-lama',
          warna: '#64748b',
          color_token: 'slate',
          urutan: 5,
          is_active: false,
        },
      ],
    });

    const res = await prepareImportCategoriesForModul(admin, 'user-1', 'kalender', [
      { rawName: 'Workshop', nama: 'Workshop', color_token: 'blue' },
      { rawName: 'Arsip Lama', nama: 'Arsip Lama', color_token: 'slate' },
    ]);

    expect(res.success).toBe(false);
    expect(res.message).toContain('Arsip Lama');
    expect(res.message?.toLowerCase()).toContain('arsip');
    expect(insertFn).not.toHaveBeenCalled();
    expect(mockRecordAuditLog).not.toHaveBeenCalled();
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it('reuses existing active category without inserting a duplicate', async () => {
    const { admin, insertFn } = createMockAdmin({
      existingRows: [
        {
          id: 'cat-active',
          modul: 'kalender',
          nama: 'Kegiatan Sekolah',
          slug: 'kegiatan-sekolah',
          warna: '#16a34a',
          color_token: 'emerald',
          urutan: 4,
          is_active: true,
        },
      ],
    });

    const res = await prepareImportCategoriesForModul(admin, 'user-1', 'kalender', [
      { rawName: '  kegiatan   sekolah ', nama: 'Kegiatan Sekolah', color_token: 'blue' },
    ]);

    expect(res.success).toBe(true);
    expect(insertFn).not.toHaveBeenCalled();
    expect(mockRecordAuditLog).not.toHaveBeenCalled();
    expect(res.resolvedMap?.['  kegiatan   sekolah ']).toEqual({
      nama: 'Kegiatan Sekolah',
      warna: '#16a34a',
    });
    expect(res.resolvedMap?.['kegiatan sekolah']).toEqual({
      nama: 'Kegiatan Sekolah',
      warna: '#16a34a',
    });
  });

  it('deduplicates two rawName items sharing the same slug into a single insert', async () => {
    const { admin, insertFn, insertCalls } = createMockAdmin({
      existingRows: [
        {
          id: 'cat-1',
          modul: 'kalender',
          nama: 'Libur Umum',
          slug: 'libur-umum',
          warna: '#e11d48',
          color_token: 'rose',
          urutan: 10,
          is_active: true,
        },
      ],
    });

    const res = await prepareImportCategoriesForModul(admin, 'user-1', 'kalender', [
      { rawName: 'Ujian Tengah', nama: 'Ujian Tengah', color_token: 'blue' },
      { rawName: 'ujian-tengah', nama: 'ujian-tengah', color_token: 'indigo' },
    ]);

    expect(res.success).toBe(true);
    expect(insertFn).toHaveBeenCalledTimes(1);
    expect(insertCalls[0]).toHaveLength(1);
    expect(insertCalls[0][0]).toMatchObject({
      modul: 'kalender',
      nama: 'Ujian Tengah',
      slug: 'ujian-tengah',
      color_token: 'blue',
      warna: KATEGORI_COLOR_TOKENS.blue.dotColor,
      urutan: 11,
      is_active: true,
    });

    const expectedEntry = {
      nama: 'Ujian Tengah',
      warna: KATEGORI_COLOR_TOKENS.blue.dotColor,
    };
    expect(res.resolvedMap?.['Ujian Tengah']).toEqual(expectedEntry);
    expect(res.resolvedMap?.['ujian tengah']).toEqual(expectedEntry);
    expect(res.resolvedMap?.['ujian-tengah']).toEqual(expectedEntry);

    expect(mockRecordAuditLog).toHaveBeenCalledTimes(1);
    expect(mockRecordAuditLog).toHaveBeenCalledWith(
      admin,
      expect.objectContaining({
        userId: 'user-1',
        tableName: 'master_kategori',
        action: 'INSERT',
        recordId: 'created-1',
        oldData: null,
        newData: expect.objectContaining({
          id: 'created-1',
          nama: 'Ujian Tengah',
        }),
      }),
    );

    for (const path of MODUL_TABLE_MAP.kalender.revalidatePaths) {
      expect(mockRevalidatePath).toHaveBeenCalledWith(path);
    }
  });

  it('inserts multiple new categories in a single atomic batch, continues urutan from max(urutan) + 1, and maps rows regardless of return order', async () => {
    const { admin, insertFn, insertCalls } = createMockAdmin({
      existingRows: [
        {
          id: 'cat-1',
          modul: 'prestasi',
          nama: 'Akademik',
          slug: 'akademik',
          warna: '#2563eb',
          color_token: 'blue',
          urutan: 3,
          is_active: true,
        },
        {
          id: 'cat-2',
          modul: 'prestasi',
          nama: 'Olahraga',
          slug: 'olahraga',
          warna: '#d97706',
          color_token: 'amber',
          urutan: 12,
          is_active: true,
        },
      ],
      reverseInsertReturnOrder: true,
    });

    const res = await prepareImportCategoriesForModul(admin, 'user-2', 'prestasi', [
      { rawName: 'Robotika Raw', nama: 'Robotika' },
      { rawName: 'Literasi Raw', nama: 'Literasi', color_token: 'emerald' },
    ]);

    expect(res.success).toBe(true);
    expect(insertFn).toHaveBeenCalledTimes(1);
    expect(insertCalls[0]).toHaveLength(2);
    expect(insertCalls[0][0]).toMatchObject({
      modul: 'prestasi',
      nama: 'Robotika',
      color_token: 'slate',
      warna: KATEGORI_COLOR_TOKENS.slate.dotColor,
      urutan: 13,
      is_active: true,
    });
    expect(insertCalls[0][1]).toMatchObject({
      modul: 'prestasi',
      nama: 'Literasi',
      color_token: 'emerald',
      warna: KATEGORI_COLOR_TOKENS.emerald.dotColor,
      urutan: 14,
      is_active: true,
    });

    expect(res.resolvedMap?.['Robotika Raw']).toEqual({
      nama: 'Robotika',
      warna: KATEGORI_COLOR_TOKENS.slate.dotColor,
    });
    expect(res.resolvedMap?.['Literasi Raw']).toEqual({
      nama: 'Literasi',
      warna: KATEGORI_COLOR_TOKENS.emerald.dotColor,
    });

    expect(mockRecordAuditLog).toHaveBeenCalledTimes(2);
    expect(mockRevalidatePath).toHaveBeenCalledTimes(
      MODUL_TABLE_MAP.prestasi.revalidatePaths.length,
    );
    for (const path of MODUL_TABLE_MAP.prestasi.revalidatePaths) {
      expect(mockRevalidatePath).toHaveBeenCalledWith(path);
    }
  });

  it('fails validation pass before any insert if any category name is invalid', async () => {
    const { admin, insertFn } = createMockAdmin();
    const res = await prepareImportCategoriesForModul(admin, 'user-1', 'kalender', [
      { rawName: 'Valid', nama: 'Valid', color_token: 'blue' },
      { rawName: 'A', nama: 'A', color_token: 'blue' },
    ]);

    expect(res.success).toBe(false);
    expect(res.message).toBeDefined();
    expect(insertFn).not.toHaveBeenCalled();
  });

  it('returns clear Indonesian duplicate message on DB error 23505', async () => {
    const { admin } = createMockAdmin({
      insertError: { code: '23505', message: 'duplicate key value violates unique constraint' },
    });

    const res = await prepareImportCategoriesForModul(admin, 'user-1', 'kalender', [
      { rawName: 'Workshop Baru', nama: 'Workshop Baru', color_token: 'teal' },
    ]);

    expect(res.success).toBe(false);
    expect(res.message).toContain('Workshop Baru');
    expect(res.message?.toLowerCase()).toContain('sudah ada');
    expect(mockRecordAuditLog).not.toHaveBeenCalled();
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it('fails atomically on multi-row batch insert error with 0 audit logs and 0 revalidations', async () => {
    const { admin, insertFn, rows } = createMockAdmin({
      insertError: { code: '23505', message: 'duplicate key value violates unique constraint' },
    });

    const res = await prepareImportCategoriesForModul(admin, 'user-1', 'kalender', [
      { rawName: 'Workshop A', nama: 'Workshop A', color_token: 'blue' },
      { rawName: 'Workshop B', nama: 'Workshop B', color_token: 'emerald' },
    ]);

    expect(res.success).toBe(false);
    expect(res.message).toContain('Workshop A');
    expect(res.message).toContain('Workshop B');
    expect(res.message?.toLowerCase()).toContain('sudah ada');
    expect(insertFn).toHaveBeenCalledTimes(1);
    expect(rows).toHaveLength(0);
    expect(mockRecordAuditLog).not.toHaveBeenCalled();
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it('handles generic transient DB error on multi-row batch insert with 0 audit logs and 0 revalidations', async () => {
    const { admin, insertFn } = createMockAdmin({
      insertError: { message: 'connection reset by peer' },
    });

    const res = await prepareImportCategoriesForModul(admin, 'user-1', 'kalender', [
      { rawName: 'Workshop A', nama: 'Workshop A', color_token: 'blue' },
      { rawName: 'Workshop B', nama: 'Workshop B', color_token: 'emerald' },
    ]);

    expect(res.success).toBe(false);
    expect(res.message).toBe('connection reset by peer');
    expect(insertFn).toHaveBeenCalledTimes(1);
    expect(mockRecordAuditLog).not.toHaveBeenCalled();
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });
});
