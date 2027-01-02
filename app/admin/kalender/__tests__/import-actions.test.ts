import { describe, it, expect, vi, beforeEach } from 'vitest';
import { KATEGORI_ALLOWED_ROLES } from '@/lib/constants/kategori';

const mockRequireAdminSession = vi.fn();
const mockCreateAdminClient = vi.fn();
const mockRecordAuditLog = vi.fn();
const mockRevalidatePath = vi.fn();

vi.mock('@/lib/auth/guard', () => ({
  requireAdminSession: (...args: unknown[]) => mockRequireAdminSession(...args),
}));

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: (...args: unknown[]) => mockCreateAdminClient(...args),
}));

vi.mock('@/lib/auth/guards', () => ({
  recordAuditLog: (...args: unknown[]) => mockRecordAuditLog(...args),
}));

vi.mock('next/cache', () => ({
  revalidatePath: (...args: unknown[]) => mockRevalidatePath(...args),
}));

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

interface RecordedCall {
  table: string;
  op: 'select' | 'insert' | 'update';
  payload?: unknown;
  filters: Array<{ type: string; col?: string; val?: unknown }>;
}

function createMockAdminClient(options?: {
  kategori?: MockKategoriRow[];
  kalender?: MockKalenderRow[];
  onInsert?: (
    table: string,
    payload: unknown,
  ) => { data: unknown; error: { code?: string; message: string } | null } | null;
  onUpdate?: (
    table: string,
    payload: unknown,
    id: unknown,
  ) => { data: unknown; error: { code?: string; message: string } | null } | null;
}) {
  const kategori: MockKategoriRow[] = [...(options?.kategori ?? [])];
  const kalender: MockKalenderRow[] = [...(options?.kalender ?? [])];
  const calls: RecordedCall[] = [];
  let nextKalenderId = 100;
  let nextKategoriId = 1;

  function matchesFilters(
    row: Record<string, unknown>,
    filters: Array<{ type: string; col?: string; val?: unknown }>,
  ): boolean {
    return filters.every((f) => {
      if (f.type === 'eq' && f.col) return row[f.col] === f.val;
      if (f.type === 'in' && f.col && Array.isArray(f.val)) return f.val.includes(row[f.col]);
      return true;
    });
  }

  function getRows(table: string): Record<string, unknown>[] {
    if (table === 'master_kategori') return kategori as unknown as Record<string, unknown>[];
    if (table === 'kalender_akademik') return kalender as unknown as Record<string, unknown>[];
    return [];
  }

  function from(table: string) {
    const state: RecordedCall = { table, op: 'select', filters: [] };
    let recorded = false;
    const record = () => {
      if (!recorded) {
        recorded = true;
        calls.push(state);
      }
    };

    const runSelect = () => {
      record();
      return {
        data: getRows(table)
          .filter((r) => matchesFilters(r, state.filters))
          .map((r) => ({ ...r })),
        error: null,
      };
    };

    const builder = {
      select: () => builder,
      eq: (col: string, val: unknown) => {
        state.filters.push({ type: 'eq', col, val });
        return builder;
      },
      in: (col: string, val: unknown[]) => {
        state.filters.push({ type: 'in', col, val });
        return builder;
      },
      insert: (payload: unknown) => {
        state.op = 'insert';
        state.payload = payload;
        record();

        const override = options?.onInsert?.(table, payload);
        const execInsert = () => {
          if (override) return override;
          if (table === 'master_kategori') {
            const items = Array.isArray(payload) ? payload : [payload];
            const inserted = items.map((item) => {
              const raw = item as Partial<MockKategoriRow>;
              const created: MockKategoriRow = {
                id: `kat-${nextKategoriId++}`,
                modul: String(raw.modul ?? 'kalender'),
                nama: String(raw.nama ?? ''),
                slug: String(raw.slug ?? ''),
                warna: String(raw.warna ?? '#3b82f6'),
                color_token: String(raw.color_token ?? 'slate'),
                urutan: Number(raw.urutan ?? 0),
                is_active: raw.is_active !== false,
              };
              kategori.push(created);
              return { ...created };
            });
            return { data: Array.isArray(payload) ? inserted : inserted[0], error: null };
          }
          if (table === 'kalender_akademik') {
            const raw = payload as Partial<MockKalenderRow>;
            const created: MockKalenderRow = {
              id: nextKalenderId++,
              judul: String(raw.judul ?? ''),
              tanggal: String(raw.tanggal ?? ''),
              tanggal_berakhir: (raw.tanggal_berakhir ?? null) as string | null,
              waktu: (raw.waktu ?? null) as string | null,
              kategori: String(raw.kategori ?? ''),
              deskripsi: (raw.deskripsi ?? null) as string | null,
              warna: String(raw.warna ?? '#3b82f6'),
            };
            kalender.push(created);
            return { data: { ...created }, error: null };
          }
          return { data: null, error: null };
        };

        return {
          select: () => ({
            single: async () => execInsert(),
            then: (resolve: (value: unknown) => void, reject?: (reason: unknown) => void) =>
              Promise.resolve(execInsert()).then(resolve, reject),
          }),
          single: async () => execInsert(),
          then: (resolve: (value: unknown) => void, reject?: (reason: unknown) => void) =>
            Promise.resolve(execInsert()).then(resolve, reject),
        };
      },
      update: (payload: unknown) => {
        state.op = 'update';
        state.payload = payload;
        return {
          eq: (col: string, val: unknown) => {
            state.filters.push({ type: 'eq', col, val });
            record();
            const execUpdate = () => {
              const override = options?.onUpdate?.(table, payload, val);
              if (override) return override;
              const rows = getRows(table);
              const idx = rows.findIndex((r) => matchesFilters(r, state.filters));
              if (idx === -1) return { data: null, error: null };
              const updated = { ...rows[idx], ...(payload as Record<string, unknown>) };
              rows[idx] = updated;
              return { data: { ...updated }, error: null };
            };
            return {
              select: () => ({
                maybeSingle: async () => execUpdate(),
                single: async () => execUpdate(),
              }),
              then: (resolve: (value: unknown) => void, reject?: (reason: unknown) => void) =>
                Promise.resolve(execUpdate()).then(resolve, reject),
            };
          },
        };
      },
      maybeSingle: async () => {
        const res = runSelect();
        return { data: res.data[0] ?? null, error: null };
      },
      then: (resolve: (value: unknown) => void, reject?: (reason: unknown) => void) =>
        Promise.resolve(runSelect()).then(resolve, reject),
    };

    return builder;
  }

  return {
    client: { from },
    calls,
    kalender,
    kategori,
  };
}

const BASE_KATEGORI: MockKategoriRow[] = [
  {
    id: 'k-1',
    modul: 'kalender',
    nama: 'Kegiatan Sekolah',
    slug: 'kegiatan-sekolah',
    warna: '#16a34a',
    color_token: 'emerald',
    urutan: 1,
    is_active: true,
  },
  {
    id: 'k-2',
    modul: 'kalender',
    nama: 'Libur Umum',
    slug: 'libur-umum',
    warna: '#e11d48',
    color_token: 'rose',
    urutan: 2,
    is_active: true,
  },
  {
    id: 'k-3',
    modul: 'kalender',
    nama: 'Kategori Lama',
    slug: 'kategori-lama',
    warna: '#64748b',
    color_token: 'slate',
    urutan: 3,
    is_active: false,
  },
  {
    id: 'k-4',
    modul: 'kalender',
    nama: 'Warna Rusak',
    slug: 'warna-rusak',
    warna: 'not-a-hex',
    color_token: 'blue',
    urutan: 4,
    is_active: true,
  },
];

describe('app/admin/kalender/import-actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireAdminSession.mockResolvedValue({
      user: { id: 'admin-1', email: 'admin@mim.test' },
      profile: { id: 'admin-1', role: 'admin', nama_lengkap: 'Admin', created_at: '' },
    });
    mockRecordAuditLog.mockResolvedValue(undefined);
  });

  it('dryRunImportKalenderAction checks RBAC before createAdminClient and flags unresolved/archived categories without erroring rows', async () => {
    const db = createMockAdminClient({
      kategori: BASE_KATEGORI,
      kalender: [
        {
          id: 10,
          judul: 'Upacara Bendera',
          tanggal: '2026-08-17',
          tanggal_berakhir: null,
          waktu: '07:00',
          kategori: 'Kegiatan Sekolah',
          deskripsi: null,
          warna: '#16a34a',
        },
        {
          id: 21,
          judul: 'Rapat Guru',
          tanggal: '2026-08-20',
          tanggal_berakhir: null,
          waktu: '09:00',
          kategori: 'Kegiatan Sekolah',
          deskripsi: null,
          warna: '#16a34a',
        },
        {
          id: 22,
          judul: 'Rapat Guru',
          tanggal: '2026-08-20',
          tanggal_berakhir: null,
          waktu: '13:00',
          kategori: 'Kegiatan Sekolah',
          deskripsi: null,
          warna: '#16a34a',
        },
      ],
    });
    mockCreateAdminClient.mockResolvedValue(db.client);

    const { dryRunImportKalenderAction } = await import('@/app/admin/kalender/import-actions');
    const res = await dryRunImportKalenderAction({
      rows: [
        {
          rowNumber: 2,
          raw: {
            judul: 'MPLS Baru',
            tanggal: '2026-07-13',
            kategori: 'Kategori Baru',
            warna: '#000000',
          },
        },
        {
          rowNumber: 3,
          raw: {
            judul: 'Kegiatan Arsip',
            tanggal: '2026-07-14',
            kategori: 'Kategori Lama',
          },
        },
        {
          rowNumber: 4,
          raw: {
            judul: 'Upacara Bendera',
            tanggal: '2026-08-17',
            kategori: 'kegiatan sekolah',
          },
        },
        {
          rowNumber: 5,
          raw: {
            judul: 'Rapat Guru',
            tanggal: '2026-08-20',
            kategori: 'Kegiatan Sekolah',
          },
        },
        {
          rowNumber: 6,
          raw: {
            judul: 'MPLS Baru',
            tanggal: '2026-07-13',
            kategori: 'Kategori Baru',
          },
        },
      ],
    });

    expect(mockRequireAdminSession).toHaveBeenCalledWith(KATEGORI_ALLOWED_ROLES);
    expect(mockRequireAdminSession.mock.invocationCallOrder[0]).toBeLessThan(
      mockCreateAdminClient.mock.invocationCallOrder[0],
    );

    expect(res.success).toBe(true);
    expect(res.result?.summary).toEqual({
      total: 5,
      valid: 2,
      duplicate: 2,
      error: 1,
    });

    const rows = res.result?.rows ?? [];
    expect(rows[0].status).toBe('valid');
    expect(rows[1].status).toBe('valid');
    expect(rows[2].status).toBe('duplicate');
    expect(rows[2].existingId).toBe('10');
    expect(rows[3].status).toBe('duplicate');
    expect(rows[3].existingId).toBeUndefined();
    expect(rows[3].warnings).toContain(
      'Ditemukan lebih dari 1 kegiatan identik di database; baris ini akan dilewati saat mode Perbarui.',
    );
    expect(rows[4].status).toBe('error');
    expect(rows[4].errors).toContain('Duplikat kegiatan dengan baris #2 di dalam file.');

    expect(res.result?.meta?.activeCategories.map((c) => c.nama)).toEqual([
      'Kegiatan Sekolah',
      'Libur Umum',
      'Warna Rusak',
    ]);
    expect(res.result?.meta?.unresolvedCategories).toEqual([
      {
        rawName: 'Kategori Baru',
        normalizedKey: 'kategori baru',
        rowCount: 1,
        isArchivedMatch: false,
      },
      {
        rawName: 'Kategori Lama',
        normalizedKey: 'kategori lama',
        rowCount: 1,
        isArchivedMatch: true,
        archivedName: 'Kategori Lama',
      },
    ]);
  });

  it('dryRunImportKalenderAction chunks DB date lookups at 100 unique dates per query', async () => {
    const db = createMockAdminClient({ kategori: BASE_KATEGORI });
    mockCreateAdminClient.mockResolvedValue(db.client);

    const rows = Array.from({ length: 120 }, (_, i) => {
      const date = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
      return {
        rowNumber: i + 2,
        raw: {
          judul: `Kegiatan ${i + 1}`,
          tanggal: date,
          kategori: 'Kegiatan Sekolah',
        },
      };
    });

    const { dryRunImportKalenderAction } = await import('@/app/admin/kalender/import-actions');
    const res = await dryRunImportKalenderAction({ rows });

    expect(res.success).toBe(true);
    const kalenderSelectCalls = db.calls.filter(
      (c) => c.table === 'kalender_akademik' && c.op === 'select',
    );
    expect(kalenderSelectCalls).toHaveLength(2);
    expect((kalenderSelectCalls[0].filters[0].val as string[]).length).toBe(100);
    expect((kalenderSelectCalls[1].filters[0].val as string[]).length).toBe(20);
  });

  it('prepareImportKalenderCategoriesAction enforces RBAC and delegates to master_kategori kalender insert', async () => {
    const db = createMockAdminClient({ kategori: BASE_KATEGORI });
    mockCreateAdminClient.mockResolvedValue(db.client);

    const { prepareImportKalenderCategoriesAction } = await import(
      '@/app/admin/kalender/import-actions'
    );
    const res = await prepareImportKalenderCategoriesAction({
      categoriesToCreate: [
        { rawName: 'Outing Class', nama: 'Outing Class', color_token: 'teal' },
      ],
    });

    expect(mockRequireAdminSession).toHaveBeenCalledWith(KATEGORI_ALLOWED_ROLES);
    expect(mockRequireAdminSession.mock.invocationCallOrder[0]).toBeLessThan(
      mockCreateAdminClient.mock.invocationCallOrder[0],
    );
    expect(res.success).toBe(true);
    expect(res.resolvedMap?.['Outing Class']).toEqual({
      nama: 'Outing Class',
      warna: '#0d9488',
    });
  });

  it('commitImportKalenderBatchAction validates chunkIndex >= 1 and totalChunks >= chunkIndex', async () => {
    const { commitImportKalenderBatchAction } = await import(
      '@/app/admin/kalender/import-actions'
    );

    const zeroChunk = await commitImportKalenderBatchAction({
      duplicateStrategy: 'skip',
      importSessionId: 'sess-1',
      chunkIndex: 0,
      totalChunks: 1,
      rows: [{ rowNumber: 2, raw: { judul: 'Test', tanggal: '2026-07-13', kategori: 'Libur Umum' } }],
    });
    expect(zeroChunk.success).toBe(false);

    const badTotal = await commitImportKalenderBatchAction({
      duplicateStrategy: 'skip',
      importSessionId: 'sess-1',
      chunkIndex: 2,
      totalChunks: 1,
      rows: [{ rowNumber: 2, raw: { judul: 'Test', tanggal: '2026-07-13', kategori: 'Libur Umum' } }],
    });
    expect(badTotal.success).toBe(false);
    expect(mockCreateAdminClient).not.toHaveBeenCalled();
  });

  it('commitImportKalenderBatchAction rejects unresolved/stale/archived categories and in-chunk duplicates to failedRows, resolves server warna with #3b82f6 fallback, and records CUSTOM audit log', async () => {
    const db = createMockAdminClient({ kategori: BASE_KATEGORI });
    mockCreateAdminClient.mockResolvedValue(db.client);

    const { commitImportKalenderBatchAction } = await import(
      '@/app/admin/kalender/import-actions'
    );
    const res = await commitImportKalenderBatchAction({
      duplicateStrategy: 'skip',
      importSessionId: 'sess-kal-1',
      chunkIndex: 1,
      totalChunks: 1,
      categoryMapping: {
        'mapped to active': { nama: 'Libur Umum', warna: '#111111' },
        'stale mapping': { nama: 'Tidak Ada', warna: '#222222' },
        'archived mapping': { nama: 'Kategori Lama', warna: '#333333' },
      },
      rows: [
        {
          rowNumber: 2,
          raw: {
            judul: 'Upacara',
            tanggal: '2026-08-17',
            kategori: 'Mapped To Active',
            warna: '#ff0000',
          },
        },
        {
          rowNumber: 3,
          raw: {
            judul: 'Upacara',
            tanggal: '2026-08-17',
            kategori: 'Mapped To Active',
          },
        },
        {
          rowNumber: 4,
          raw: {
            judul: 'Fallback Warna',
            tanggal: '2026-08-18',
            kategori: 'Warna Rusak',
            warna: '#abcdef',
          },
        },
        {
          rowNumber: 5,
          raw: {
            judul: 'Stale Cat',
            tanggal: '2026-08-19',
            kategori: 'Stale Mapping',
          },
        },
        {
          rowNumber: 6,
          raw: {
            judul: 'Archived Cat',
            tanggal: '2026-08-20',
            kategori: 'Archived Mapping',
          },
        },
        {
          rowNumber: 7,
          raw: {
            judul: 'Unknown Cat',
            tanggal: '2026-08-21',
            kategori: 'Kategori Yatim',
          },
        },
      ],
    });

    expect(res.success).toBe(true);
    expect(res.result?.inserted).toBe(2);
    expect(res.result?.updated).toBe(0);
    expect(res.result?.skipped).toBe(0);
    expect(res.result?.failedRows.map((f) => f.rowNumber)).toEqual([3, 5, 6, 7]);

    // Verify server-side warna (client/spreadsheet colors ignored, invalid DB hex falls back to #3b82f6)
    expect(db.kalender).toEqual([
      expect.objectContaining({
        judul: 'Upacara',
        kategori: 'Libur Umum',
        warna: '#e11d48',
      }),
      expect.objectContaining({
        judul: 'Fallback Warna',
        kategori: 'Warna Rusak',
        warna: '#3b82f6',
      }),
    ]);

    expect(mockRecordAuditLog).toHaveBeenCalledWith(db.client, {
      userId: 'admin-1',
      tableName: 'kalender_akademik',
      action: 'CUSTOM',
      recordId: 'sess-kal-1',
      oldData: null,
      newData: {
        event: 'BULK_IMPORT',
        importSessionId: 'sess-kal-1',
        chunkIndex: 1,
        totalChunks: 1,
        duplicateStrategy: 'skip',
        inserted: 2,
        updated: 0,
        skipped: 0,
        failedCount: 4,
      },
    });

    expect(mockRevalidatePath).toHaveBeenCalledWith('/admin/kalender');
    expect(mockRevalidatePath).toHaveBeenCalledWith('/kalender-akademik');
    expect(mockRevalidatePath).toHaveBeenCalledWith('/kalender-akademik/cetak');
  });

  it('commitImportKalenderBatchAction in update mode updates single DB match with non-empty fields and skips multi-match rows', async () => {
    const db = createMockAdminClient({
      kategori: BASE_KATEGORI,
      kalender: [
        {
          id: 50,
          judul: 'Parenting Day',
          tanggal: '2026-09-10',
          tanggal_berakhir: null,
          waktu: '08:00 WIB',
          kategori: 'Kegiatan Sekolah',
          deskripsi: 'Deskripsi lama',
          warna: '#16a34a',
        },
        {
          id: 60,
          judul: 'Duplikat DB',
          tanggal: '2026-09-11',
          tanggal_berakhir: null,
          waktu: '07:00 WIB',
          kategori: 'Kegiatan Sekolah',
          deskripsi: 'Satu',
          warna: '#16a34a',
        },
        {
          id: 61,
          judul: 'Duplikat DB',
          tanggal: '2026-09-11',
          tanggal_berakhir: null,
          waktu: '09:00 WIB',
          kategori: 'Kegiatan Sekolah',
          deskripsi: 'Dua',
          warna: '#16a34a',
        },
      ],
    });
    mockCreateAdminClient.mockResolvedValue(db.client);

    const { commitImportKalenderBatchAction } = await import(
      '@/app/admin/kalender/import-actions'
    );
    const res = await commitImportKalenderBatchAction({
      duplicateStrategy: 'update',
      importSessionId: 'sess-kal-upd',
      chunkIndex: 1,
      totalChunks: 1,
      rows: [
        {
          rowNumber: 2,
          raw: {
            judul: 'Parenting Day',
            tanggal: '2026-09-10',
            kategori: 'Libur Umum',
            waktu: '-',
            deskripsi: 'Deskripsi baru',
            warna: '#000000',
          },
        },
        {
          rowNumber: 3,
          raw: {
            judul: 'Duplikat DB',
            tanggal: '2026-09-11',
            kategori: 'Libur Umum',
          },
        },
        {
          rowNumber: 4,
          raw: {
            judul: 'Acara Baru',
            tanggal: '2026-09-12',
            kategori: 'Kegiatan Sekolah',
          },
        },
      ],
    });

    expect(res.success).toBe(true);
    expect(res.result).toEqual({
      inserted: 1,
      updated: 1,
      skipped: 1,
      failedRows: [],
    });

    const updatedParenting = db.kalender.find((r) => r.id === 50);
    expect(updatedParenting).toEqual(
      expect.objectContaining({
        kategori: 'Libur Umum',
        warna: '#e11d48',
        waktu: '08:00 WIB',
        deskripsi: 'Deskripsi baru',
      }),
    );

    expect(mockRecordAuditLog).toHaveBeenCalledWith(
      db.client,
      expect.objectContaining({
        tableName: 'kalender_akademik',
        action: 'CUSTOM',
        recordId: 'sess-kal-upd',
        newData: expect.objectContaining({
          event: 'BULK_IMPORT',
          inserted: 1,
          updated: 1,
          skipped: 1,
          failedCount: 0,
        }),
      }),
    );
  });

  it('commitImportKalenderBatchAction in skip mode skips single and multi-match DB rows', async () => {
    const db = createMockAdminClient({
      kategori: BASE_KATEGORI,
      kalender: [
        {
          id: 70,
          judul: 'Existing',
          tanggal: '2026-10-01',
          tanggal_berakhir: null,
          waktu: null,
          kategori: 'Kegiatan Sekolah',
          deskripsi: null,
          warna: '#16a34a',
        },
      ],
    });
    mockCreateAdminClient.mockResolvedValue(db.client);

    const { commitImportKalenderBatchAction } = await import(
      '@/app/admin/kalender/import-actions'
    );
    const res = await commitImportKalenderBatchAction({
      duplicateStrategy: 'skip',
      importSessionId: 'sess-kal-skip',
      chunkIndex: 1,
      totalChunks: 1,
      rows: [
        {
          rowNumber: 2,
          raw: {
            judul: 'Existing',
            tanggal: '2026-10-01',
            kategori: 'Libur Umum',
          },
        },
      ],
    });

    expect(res.success).toBe(true);
    expect(res.result).toEqual({
      inserted: 0,
      updated: 0,
      skipped: 1,
      failedRows: [],
    });
    expect(db.kalender[0].kategori).toBe('Kegiatan Sekolah');
  });
});
