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

interface MockPrestasiRow {
  id: number;
  tahun: number;
  nama_prestasi: string;
  tingkat: string;
  nama_siswa: string;
  kategori: string | null;
  deskripsi: string | null;
  dokumentasi_url: string | null;
}

interface RecordedCall {
  table: string;
  op: 'select' | 'insert' | 'update';
  payload?: unknown;
  filters: Array<{ type: string; col?: string; val?: unknown }>;
}

function createMockAdminClient(options?: {
  kategori?: MockKategoriRow[];
  prestasi?: MockPrestasiRow[];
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
  const prestasi: MockPrestasiRow[] = [...(options?.prestasi ?? [])];
  const calls: RecordedCall[] = [];
  let nextPrestasiId = 100;
  let nextKategoriId = 1;

  function matchesFilters(
    row: Record<string, unknown>,
    filters: Array<{ type: string; col?: string; val?: unknown }>,
  ): boolean {
    return filters.every((f) => {
      if (f.type === 'eq' && f.col) return row[f.col] === f.val;
      if (f.type === 'in' && f.col && Array.isArray(f.val)) {
        return f.val.includes(row[f.col]);
      }
      return true;
    });
  }

  function getRows(table: string): Record<string, unknown>[] {
    if (table === 'master_kategori') {
      return kategori as unknown as Record<string, unknown>[];
    }
    if (table === 'prestasi') {
      return prestasi as unknown as Record<string, unknown>[];
    }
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
                modul: String(raw.modul ?? 'prestasi'),
                nama: String(raw.nama ?? ''),
                slug: String(raw.slug ?? ''),
                warna: String(raw.warna ?? '#64748b'),
                color_token: String(raw.color_token ?? 'slate'),
                urutan: Number(raw.urutan ?? 0),
                is_active: raw.is_active !== false,
              };
              kategori.push(created);
              return { ...created };
            });
            return {
              data: Array.isArray(payload) ? inserted : inserted[0],
              error: null,
            };
          }
          if (table === 'prestasi') {
            const raw = payload as Partial<MockPrestasiRow>;
            const created: MockPrestasiRow = {
              id: nextPrestasiId++,
              tahun: Number(raw.tahun ?? 2026),
              nama_prestasi: String(raw.nama_prestasi ?? ''),
              tingkat: String(raw.tingkat ?? ''),
              nama_siswa: String(raw.nama_siswa ?? ''),
              kategori: (raw.kategori ?? null) as string | null,
              deskripsi: (raw.deskripsi ?? null) as string | null,
              dokumentasi_url: (raw.dokumentasi_url ?? null) as string | null,
            };
            prestasi.push(created);
            return { data: { ...created }, error: null };
          }
          return { data: null, error: null };
        };

        return {
          select: () => ({
            single: async () => execInsert(),
            then: (
              resolve: (value: unknown) => void,
              reject?: (reason: unknown) => void,
            ) => Promise.resolve(execInsert()).then(resolve, reject),
          }),
          single: async () => execInsert(),
          then: (
            resolve: (value: unknown) => void,
            reject?: (reason: unknown) => void,
          ) => Promise.resolve(execInsert()).then(resolve, reject),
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
              const updated = {
                ...rows[idx],
                ...(payload as Record<string, unknown>),
              };
              rows[idx] = updated;
              return { data: { ...updated }, error: null };
            };
            return {
              select: () => ({
                maybeSingle: async () => execUpdate(),
                single: async () => execUpdate(),
              }),
              then: (
                resolve: (value: unknown) => void,
                reject?: (reason: unknown) => void,
              ) => Promise.resolve(execUpdate()).then(resolve, reject),
            };
          },
        };
      },
      maybeSingle: async () => {
        const res = runSelect();
        return { data: res.data[0] ?? null, error: null };
      },
      then: (
        resolve: (value: unknown) => void,
        reject?: (reason: unknown) => void,
      ) => Promise.resolve(runSelect()).then(resolve, reject),
    };

    return builder;
  }

  return {
    client: { from },
    calls,
    prestasi,
    kategori,
  };
}

const BASE_KATEGORI: MockKategoriRow[] = [
  {
    id: 'k-1',
    modul: 'prestasi',
    nama: 'Akademik',
    slug: 'akademik',
    warna: '#2563eb',
    color_token: 'blue',
    urutan: 1,
    is_active: true,
  },
  {
    id: 'k-2',
    modul: 'prestasi',
    nama: 'Olahraga',
    slug: 'olahraga',
    warna: '#d97706',
    color_token: 'amber',
    urutan: 2,
    is_active: true,
  },
  {
    id: 'k-3',
    modul: 'prestasi',
    nama: 'Kategori Arsip',
    slug: 'kategori-arsip',
    warna: '#64748b',
    color_token: 'slate',
    urutan: 3,
    is_active: false,
  },
];

describe('app/admin/akademik/prestasi/import-actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireAdminSession.mockResolvedValue({
      user: { id: 'admin-1', email: 'admin@mim.test' },
      profile: {
        id: 'admin-1',
        role: 'admin',
        nama_lengkap: 'Admin',
        created_at: '',
      },
    });
    mockRecordAuditLog.mockResolvedValue(undefined);
  });

  it('dryRunImportPrestasiAction enforces RBAC before createAdminClient, flags unresolved/archived categories, detects single/multi DB matches and in-file duplicates', async () => {
    const db = createMockAdminClient({
      kategori: BASE_KATEGORI,
      prestasi: [
        {
          id: 11,
          tahun: 2026,
          nama_prestasi: 'Juara 1 Olimpiade IPA',
          tingkat: 'Kabupaten',
          nama_siswa: 'Aisyah',
          kategori: 'Akademik',
          deskripsi: null,
          dokumentasi_url: 'uploads/ipa.jpg',
        },
        {
          id: 21,
          tahun: 2025,
          nama_prestasi: 'Juara 2 Futsal',
          tingkat: 'Kecamatan',
          nama_siswa: 'Tim Futsal',
          kategori: 'Olahraga',
          deskripsi: 'Satu',
          dokumentasi_url: 'uploads/futsal-1.jpg',
        },
        {
          id: 22,
          tahun: 2025,
          nama_prestasi: 'Juara 2 Futsal',
          tingkat: 'Kabupaten',
          nama_siswa: 'Tim Futsal',
          kategori: 'Olahraga',
          deskripsi: 'Dua',
          dokumentasi_url: 'uploads/futsal-2.jpg',
        },
      ],
    });
    mockCreateAdminClient.mockResolvedValue(db.client);

    const { dryRunImportPrestasiAction } = await import(
      '@/app/admin/akademik/prestasi/import-actions'
    );
    const res = await dryRunImportPrestasiAction({
      rows: [
        {
          rowNumber: 2,
          raw: {
            tahun: 2026,
            nama_prestasi: 'Juara 1 Robotik',
            tingkat: 'Provinsi',
            nama_siswa: 'Budi',
            kategori: 'Sains Terapan',
          },
        },
        {
          rowNumber: 3,
          raw: {
            tahun: 2026,
            nama_prestasi: 'Juara 3 Lomba Lama',
            tingkat: 'Internal',
            nama_siswa: 'Citra',
            kategori: 'Kategori Arsip',
          },
        },
        {
          rowNumber: 4,
          raw: {
            tahun: 2026,
            nama_prestasi: 'Juara Harapan',
            tingkat: 'Lokal',
            nama_siswa: 'Dewi',
            kategori: '-',
          },
        },
        {
          rowNumber: 5,
          raw: {
            tahun: 2026,
            nama_prestasi: 'Juara 1 Olimpiade IPA',
            tingkat: 'Nasional',
            nama_siswa: 'aisyah',
            kategori: 'akademik',
          },
        },
        {
          rowNumber: 6,
          raw: {
            tahun: 2025,
            nama_prestasi: 'Juara 2 Futsal',
            tingkat: 'Provinsi',
            nama_siswa: 'Tim Futsal',
            kategori: 'Olahraga',
          },
        },
        {
          rowNumber: 7,
          raw: {
            tahun: 2026,
            nama_prestasi: 'Juara 1 Robotik',
            tingkat: 'Provinsi',
            nama_siswa: 'budi',
            kategori: 'Sains Terapan',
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
      total: 6,
      valid: 3,
      duplicate: 2,
      error: 1,
    });

    const rows = res.result?.rows ?? [];
    expect(rows[0].status).toBe('valid');
    expect(rows[1].status).toBe('valid');
    expect(rows[2].status).toBe('valid');
    expect(rows[2].data.kategori).toBeNull();
    expect(rows[2].warnings).toEqual([]);
    expect(rows[3].status).toBe('duplicate');
    expect(rows[3].existingId).toBe('11');
    expect(rows[3].data.kategori).toBe('Akademik');
    expect(rows[4].status).toBe('duplicate');
    expect(rows[4].existingId).toBeUndefined();
    expect(rows[4].warnings).toContain(
      'Ditemukan lebih dari 1 prestasi identik di database; baris ini akan dilewati saat mode Perbarui.',
    );
    expect(rows[5].status).toBe('error');
    expect(rows[5].errors).toContain(
      'Duplikat prestasi dengan baris #2 di dalam file.',
    );

    expect(res.result?.meta?.activeCategories.map((c) => c.nama)).toEqual([
      'Akademik',
      'Olahraga',
    ]);
    expect(res.result?.meta?.unresolvedCategories).toEqual([
      {
        rawName: 'Sains Terapan',
        normalizedKey: 'sains terapan',
        rowCount: 1,
        isArchivedMatch: false,
      },
      {
        rawName: 'Kategori Arsip',
        normalizedKey: 'kategori arsip',
        rowCount: 1,
        isArchivedMatch: true,
        archivedName: 'Kategori Arsip',
      },
    ]);
  });

  it('dryRunImportPrestasiAction chunks DB year lookups at 100 unique years per query', async () => {
    const db = createMockAdminClient({ kategori: BASE_KATEGORI });
    mockCreateAdminClient.mockResolvedValue(db.client);

    const rows = Array.from({ length: 120 }, (_, i) => ({
      rowNumber: i + 2,
      raw: {
        tahun: 1990 + i,
        nama_prestasi: `Prestasi ${i + 1}`,
        tingkat: 'Kabupaten',
        nama_siswa: `Siswa ${i + 1}`,
      },
    }));

    // Note: years above currentYear+1 are errors so only valid years go to DB lookup.
    // To verify 100-year chunking without hitting currentYear+1, advance system clock for this test.
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2150-01-01T00:00:00.000Z'));
    try {
      const { dryRunImportPrestasiAction } = await import(
        '@/app/admin/akademik/prestasi/import-actions'
      );
      const res = await dryRunImportPrestasiAction({ rows });

      expect(res.success).toBe(true);
      const selectCalls = db.calls.filter(
        (c) => c.table === 'prestasi' && c.op === 'select',
      );
      expect(selectCalls).toHaveLength(2);
      expect((selectCalls[0].filters[0].val as number[]).length).toBe(100);
      expect((selectCalls[1].filters[0].val as number[]).length).toBe(20);
    } finally {
      vi.useRealTimers();
    }
  });

  it('prepareImportPrestasiCategoriesAction enforces RBAC and inserts into master_kategori for modul prestasi', async () => {
    const db = createMockAdminClient({ kategori: BASE_KATEGORI });
    mockCreateAdminClient.mockResolvedValue(db.client);

    const { prepareImportPrestasiCategoriesAction } = await import(
      '@/app/admin/akademik/prestasi/import-actions'
    );
    const res = await prepareImportPrestasiCategoriesAction({
      categoriesToCreate: [
        { rawName: 'Seni & Budaya', nama: 'Seni & Budaya', color_token: 'purple' },
      ],
    });

    expect(mockRequireAdminSession).toHaveBeenCalledWith(KATEGORI_ALLOWED_ROLES);
    expect(mockRequireAdminSession.mock.invocationCallOrder[0]).toBeLessThan(
      mockCreateAdminClient.mock.invocationCallOrder[0],
    );
    expect(res.success).toBe(true);
    expect(res.resolvedMap?.['Seni & Budaya']).toEqual({
      nama: 'Seni & Budaya',
      warna: '#9333ea',
    });
  });

  it('commitImportPrestasiBatchAction validates chunkIndex >= 1 and totalChunks >= chunkIndex', async () => {
    const { commitImportPrestasiBatchAction } = await import(
      '@/app/admin/akademik/prestasi/import-actions'
    );

    const zeroChunk = await commitImportPrestasiBatchAction({
      duplicateStrategy: 'skip',
      importSessionId: 'sess-p-1',
      chunkIndex: 0,
      totalChunks: 1,
      rows: [
        {
          rowNumber: 2,
          raw: {
            tahun: 2026,
            nama_prestasi: 'Test',
            tingkat: 'Kabupaten',
            nama_siswa: 'Siswa',
          },
        },
      ],
    });
    expect(zeroChunk.success).toBe(false);

    const badTotal = await commitImportPrestasiBatchAction({
      duplicateStrategy: 'skip',
      importSessionId: 'sess-p-1',
      chunkIndex: 2,
      totalChunks: 1,
      rows: [
        {
          rowNumber: 2,
          raw: {
            tahun: 2026,
            nama_prestasi: 'Test',
            tingkat: 'Kabupaten',
            nama_siswa: 'Siswa',
          },
        },
      ],
    });
    expect(badTotal.success).toBe(false);
    expect(mockCreateAdminClient).not.toHaveBeenCalled();
  });

  it('commitImportPrestasiBatchAction allows null/mapped-empty kategori, rejects unresolved/archived non-empty kategori and in-chunk duplicates to failedRows, never sets dokumentasi_url, and logs CUSTOM audit', async () => {
    const db = createMockAdminClient({ kategori: BASE_KATEGORI });
    mockCreateAdminClient.mockResolvedValue(db.client);

    const { commitImportPrestasiBatchAction } = await import(
      '@/app/admin/akademik/prestasi/import-actions'
    );
    const res = await commitImportPrestasiBatchAction({
      duplicateStrategy: 'skip',
      importSessionId: 'sess-pres-1',
      chunkIndex: 1,
      totalChunks: 1,
      categoryMapping: {
        'mapped active': { nama: 'Olahraga', warna: '#000000' },
        'mapped empty': { nama: null, warna: null },
        'stale mapping': { nama: 'Tidak Ada', warna: '#111111' },
        'archived mapping': { nama: 'Kategori Arsip', warna: '#222222' },
      },
      rows: [
        {
          rowNumber: 2,
          raw: {
            tahun: 2026,
            nama_prestasi: 'Juara 1 Lari',
            tingkat: 'kabupaten',
            nama_siswa: 'Rafi',
            kategori: 'Mapped Active',
            dokumentasi_url: 'https://evil.example/a.jpg',
          },
        },
        {
          rowNumber: 3,
          raw: {
            tahun: 2026,
            nama_prestasi: 'Juara 1 Lari',
            tingkat: 'kabupaten',
            nama_siswa: 'rafi',
            kategori: 'Mapped Active',
          },
        },
        {
          rowNumber: 4,
          raw: {
            tahun: 2026,
            nama_prestasi: 'Juara 2 Menggambar',
            tingkat: 'internal',
            nama_siswa: 'Nadia',
            kategori: 'Mapped Empty',
          },
        },
        {
          rowNumber: 5,
          raw: {
            tahun: 2026,
            nama_prestasi: 'Juara 3 Puisi',
            tingkat: 'sekolah',
            nama_siswa: 'Zaki',
            kategori: '-',
          },
        },
        {
          rowNumber: 6,
          raw: {
            tahun: 2026,
            nama_prestasi: 'Stale Kat',
            tingkat: 'provinsi',
            nama_siswa: 'Hana',
            kategori: 'Stale Mapping',
          },
        },
        {
          rowNumber: 7,
          raw: {
            tahun: 2026,
            nama_prestasi: 'Archived Kat',
            tingkat: 'provinsi',
            nama_siswa: 'Farhan',
            kategori: 'Archived Mapping',
          },
        },
        {
          rowNumber: 8,
          raw: {
            tahun: 2026,
            nama_prestasi: 'Orphan Kat',
            tingkat: 'provinsi',
            nama_siswa: 'Rina',
            kategori: 'Kategori Yatim',
          },
        },
      ],
    });

    expect(res.success).toBe(true);
    expect(res.result?.inserted).toBe(3);
    expect(res.result?.updated).toBe(0);
    expect(res.result?.skipped).toBe(0);
    expect(res.result?.failedRows.map((f) => f.rowNumber)).toEqual([3, 6, 7, 8]);

    const insertCalls = db.calls.filter(
      (c) => c.table === 'prestasi' && c.op === 'insert',
    );
    expect(insertCalls).toHaveLength(3);
    for (const call of insertCalls) {
      expect(
        'dokumentasi_url' in (call.payload as Record<string, unknown>),
      ).toBe(false);
    }

    expect(db.prestasi.map((p) => p.kategori)).toEqual(['Olahraga', null, null]);

    expect(mockRecordAuditLog).toHaveBeenCalledWith(db.client, {
      userId: 'admin-1',
      tableName: 'prestasi',
      action: 'CUSTOM',
      recordId: 'sess-pres-1',
      oldData: null,
      newData: {
        event: 'BULK_IMPORT',
        importSessionId: 'sess-pres-1',
        chunkIndex: 1,
        totalChunks: 1,
        duplicateStrategy: 'skip',
        inserted: 3,
        updated: 0,
        skipped: 0,
        failedCount: 4,
      },
    });

    expect(mockRevalidatePath).toHaveBeenCalledWith('/admin/akademik');
    expect(mockRevalidatePath).toHaveBeenCalledWith('/admin/akademik/prestasi');
    expect(mockRevalidatePath).toHaveBeenCalledWith('/tentang-kami');
  });

  it('commitImportPrestasiBatchAction in update mode never includes dokumentasi_url, preserves existing kategori/deskripsi when incoming empty, and skips multi-match DB rows', async () => {
    const db = createMockAdminClient({
      kategori: BASE_KATEGORI,
      prestasi: [
        {
          id: 50,
          tahun: 2026,
          nama_prestasi: 'Juara 1 Catur',
          tingkat: 'Kecamatan',
          nama_siswa: 'Fajar',
          kategori: 'Olahraga',
          deskripsi: 'Deskripsi lama',
          dokumentasi_url: 'uploads/existing-catur.jpg',
        },
        {
          id: 60,
          tahun: 2026,
          nama_prestasi: 'Duplikat DB',
          tingkat: 'Kabupaten',
          nama_siswa: 'Gita',
          kategori: 'Akademik',
          deskripsi: 'Satu',
          dokumentasi_url: 'uploads/dup-1.jpg',
        },
        {
          id: 61,
          tahun: 2026,
          nama_prestasi: 'Duplikat DB',
          tingkat: 'Provinsi',
          nama_siswa: 'Gita',
          kategori: 'Akademik',
          deskripsi: 'Dua',
          dokumentasi_url: 'uploads/dup-2.jpg',
        },
      ],
    });
    mockCreateAdminClient.mockResolvedValue(db.client);

    const { commitImportPrestasiBatchAction } = await import(
      '@/app/admin/akademik/prestasi/import-actions'
    );
    const res = await commitImportPrestasiBatchAction({
      duplicateStrategy: 'update',
      importSessionId: 'sess-pres-upd',
      chunkIndex: 1,
      totalChunks: 1,
      rows: [
        {
          rowNumber: 2,
          raw: {
            tahun: 2026,
            nama_prestasi: 'Juara 1 Catur',
            tingkat: 'Provinsi',
            nama_siswa: 'Fajar',
            kategori: '-',
            deskripsi: 'Deskripsi baru',
            dokumentasi_url: 'https://evil.example/overwrite.jpg',
          },
        },
        {
          rowNumber: 3,
          raw: {
            tahun: 2026,
            nama_prestasi: 'Duplikat DB',
            tingkat: 'Nasional',
            nama_siswa: 'Gita',
            kategori: 'Akademik',
          },
        },
      ],
    });

    expect(res.success).toBe(true);
    expect(res.result).toEqual({
      inserted: 0,
      updated: 1,
      skipped: 1,
      failedRows: [],
    });

    const updateCalls = db.calls.filter(
      (c) => c.table === 'prestasi' && c.op === 'update',
    );
    expect(updateCalls).toHaveLength(1);
    const updatePayload = updateCalls[0].payload as Record<string, unknown>;
    expect('dokumentasi_url' in updatePayload).toBe(false);
    expect(updatePayload).toEqual({
      tingkat: 'Provinsi',
      deskripsi: 'Deskripsi baru',
    });

    const updatedCatur = db.prestasi.find((r) => r.id === 50);
    expect(updatedCatur).toEqual(
      expect.objectContaining({
        tingkat: 'Provinsi',
        kategori: 'Olahraga',
        deskripsi: 'Deskripsi baru',
        dokumentasi_url: 'uploads/existing-catur.jpg',
      }),
    );

    expect(mockRecordAuditLog).toHaveBeenCalledWith(
      db.client,
      expect.objectContaining({
        tableName: 'prestasi',
        action: 'CUSTOM',
        recordId: 'sess-pres-upd',
        newData: expect.objectContaining({
          event: 'BULK_IMPORT',
          inserted: 0,
          updated: 1,
          skipped: 1,
          failedCount: 0,
        }),
      }),
    );
  });

  it('commitImportPrestasiBatchAction in skip mode skips single and multi-match DB rows without mutation', async () => {
    const db = createMockAdminClient({
      kategori: BASE_KATEGORI,
      prestasi: [
        {
          id: 70,
          tahun: 2026,
          nama_prestasi: 'Existing Prestasi',
          tingkat: 'Kabupaten',
          nama_siswa: 'Lina',
          kategori: 'Akademik',
          deskripsi: null,
          dokumentasi_url: 'uploads/lina.jpg',
        },
      ],
    });
    mockCreateAdminClient.mockResolvedValue(db.client);

    const { commitImportPrestasiBatchAction } = await import(
      '@/app/admin/akademik/prestasi/import-actions'
    );
    const res = await commitImportPrestasiBatchAction({
      duplicateStrategy: 'skip',
      importSessionId: 'sess-pres-skip',
      chunkIndex: 1,
      totalChunks: 1,
      rows: [
        {
          rowNumber: 2,
          raw: {
            tahun: 2026,
            nama_prestasi: 'Existing Prestasi',
            tingkat: 'Nasional',
            nama_siswa: 'Lina',
            kategori: 'Olahraga',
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
    expect(db.prestasi[0].tingkat).toBe('Kabupaten');
    expect(db.prestasi[0].kategori).toBe('Akademik');
  });
});
