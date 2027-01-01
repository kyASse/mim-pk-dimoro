import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PENDAFTAR_IMPORT_ALLOWED_ROLES } from '@/lib/import/adapters/pendaftar-offline';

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

interface MockPendaftarRow {
  id: string;
  nomor_induk: string | null;
  nama_lengkap: string;
  nama_panggilan?: string | null;
  tanggal_lahir: string | null;
  agama?: string | null;
  kewarganegaraan?: string | null;
  jalur_pendaftaran?: string | null;
  status_pendaftaran: string;
  memiliki_kebutuhan_khusus?: boolean | null;
  jenis_kebutuhan_khusus?: string[] | null;
  alamat_lengkap?: string | null;
  nomor_telepon?: string | null;
  [key: string]: unknown;
}

interface RecordedCall {
  table: string;
  op: 'select' | 'insert' | 'update';
  payload?: unknown;
  filters: Array<{ type: string; col?: string; val?: unknown }>;
}

function createMockAdminClient(initialRows: MockPendaftarRow[]) {
  const rows: MockPendaftarRow[] = initialRows.map((r) => ({ ...r }));
  const calls: RecordedCall[] = [];
  let nextId = 1;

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
        data: rows
          .filter((r) => matchesFilters(r as Record<string, unknown>, state.filters))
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
        const raw = payload as Record<string, unknown>;
        const created: MockPendaftarRow = {
          id: `new-${nextId++}`,
          nomor_induk: (raw.nomor_induk ?? null) as string | null,
          nama_lengkap: String(raw.nama_lengkap ?? ''),
          tanggal_lahir: (raw.tanggal_lahir ?? null) as string | null,
          status_pendaftaran: String(raw.status_pendaftaran ?? 'Menunggu Konfirmasi'),
          ...raw,
        };
        rows.push(created);
        return {
          select: () => ({
            single: async () => ({ data: { ...created }, error: null }),
          }),
          single: async () => ({ data: { ...created }, error: null }),
        };
      },
      update: (payload: unknown) => {
        state.op = 'update';
        state.payload = payload;
        return {
          eq: (col: string, val: unknown) => {
            state.filters.push({ type: 'eq', col, val });
            record();
            const idx = rows.findIndex((r) =>
              matchesFilters(r as Record<string, unknown>, state.filters),
            );
            const execUpdate = () => {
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
            };
          },
        };
      },
      then: (resolve: (v: unknown) => void, reject?: (r: unknown) => void) =>
        Promise.resolve(runSelect()).then(resolve, reject),
    };

    return builder;
  }

  return { client: { from }, rows, calls };
}

describe('app/admin/pendaftar/import-actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireAdminSession.mockResolvedValue({
      user: { id: 'admin-1', email: 'admin@mim.test' },
      profile: { id: 'admin-1', role: 'admin', nama_lengkap: 'Admin', created_at: '' },
    });
    mockRecordAuditLog.mockResolvedValue(undefined);
  });

  it('dryRunImportPendaftarAction enforces RBAC before createAdminClient and applies DB-aware Akun Dibuat rules & multi-match detection', async () => {
    const db = createMockAdminClient([
      {
        id: 'p-akun',
        nomor_induk: '3312010101190001',
        nama_lengkap: 'Akun Existing',
        tanggal_lahir: '2019-01-01',
        status_pendaftaran: 'Akun Dibuat',
      },
      {
        id: 'p-akun-downgrade',
        nomor_induk: '3312010101190005',
        nama_lengkap: 'Akun Downgrade',
        tanggal_lahir: '2019-01-05',
        status_pendaftaran: 'Akun Dibuat',
      },
      {
        id: 'p-normal',
        nomor_induk: '3312010101190002',
        nama_lengkap: 'Belum Akun',
        tanggal_lahir: '2019-02-02',
        status_pendaftaran: 'Diterima',
      },
      {
        id: 'p-multi-1',
        nomor_induk: '3312010101190003',
        nama_lengkap: 'Multi Satu',
        tanggal_lahir: '2019-03-03',
        status_pendaftaran: 'Menunggu Konfirmasi',
      },
      {
        id: 'p-multi-2',
        nomor_induk: '3312010101190003',
        nama_lengkap: 'Multi Dua',
        tanggal_lahir: '2019-03-03',
        status_pendaftaran: 'Menunggu Konfirmasi',
      },
    ]);
    mockCreateAdminClient.mockResolvedValue(db.client);

    const { dryRunImportPendaftarAction } = await import(
      '@/app/admin/pendaftar/import-actions'
    );
    const res = await dryRunImportPendaftarAction({
      rows: [
        {
          // Matched DB is Akun Dibuat + file is Akun Dibuat => allowed duplicate (no-op status) with warning
          rowNumber: 2,
          raw: {
            nomor_induk: '3312010101190001',
            nama_lengkap: 'Akun Existing',
            status_pendaftaran: 'Akun Dibuat',
          },
        },
        {
          // Matched DB is Diterima + file is Akun Dibuat => error
          rowNumber: 3,
          raw: {
            nomor_induk: '3312010101190002',
            nama_lengkap: 'Belum Akun',
            status_pendaftaran: 'Akun Dibuat',
          },
        },
        {
          // INSERT new + file is Akun Dibuat => error
          rowNumber: 4,
          raw: {
            nomor_induk: '3312010101190099',
            nama_lengkap: 'Pendaftar Baru',
            status_pendaftaran: 'Akun Dibuat',
          },
        },
        {
          // Multi-match DB => duplicate with existingId undefined + warning
          rowNumber: 5,
          raw: {
            nomor_induk: '3312010101190003',
            nama_lengkap: 'Multi Satu',
          },
        },
        {
          // Matched DB is Akun Dibuat + file tries to downgrade to Ditolak => duplicate with warning preserved
          rowNumber: 6,
          raw: {
            nomor_induk: '3312010101190005',
            nama_lengkap: 'Akun Downgrade',
            status_pendaftaran: 'Ditolak',
          },
        },
        {
          // Fresh insert
          rowNumber: 7,
          raw: {
            nomor_induk: '3312010101190004',
            nama_lengkap: 'Fresh Insert',
          },
        },
      ],
    });

    expect(mockRequireAdminSession).toHaveBeenCalledWith(
      PENDAFTAR_IMPORT_ALLOWED_ROLES,
    );
    expect(mockRequireAdminSession.mock.invocationCallOrder[0]).toBeLessThan(
      mockCreateAdminClient.mock.invocationCallOrder[0],
    );

    expect(res.success).toBe(true);
    expect(res.result?.summary).toEqual({
      total: 6,
      valid: 1,
      duplicate: 3,
      error: 2,
    });

    const rows = res.result?.rows ?? [];
    expect(rows[0].status).toBe('duplicate');
    expect(rows[0].existingId).toBe('p-akun');
    expect(rows[0].warnings).toContain(
      "Status 'Akun Dibuat' dipertahankan; hanya biodata non-kosong yang diperbarui.",
    );
    expect(rows[1].status).toBe('error');
    expect(rows[1].errors).toContain(
      "Status 'Akun Dibuat' tidak dapat dibuat atau diubah melalui import spreadsheet. Gunakan proses pembuatan akun portal resmi.",
    );
    expect(rows[2].status).toBe('error');
    expect(rows[2].errors).toContain(
      "Status 'Akun Dibuat' tidak dapat dibuat atau diubah melalui import spreadsheet. Gunakan proses pembuatan akun portal resmi.",
    );
    expect(rows[3].status).toBe('duplicate');
    expect(rows[3].existingId).toBeUndefined();
    expect(rows[3].warnings.some((w) => w.includes('lebih dari 1 pendaftar'))).toBe(
      true,
    );
    expect(rows[4].status).toBe('duplicate');
    expect(rows[4].existingId).toBe('p-akun-downgrade');
    expect(rows[4].warnings).toContain(
      "Status 'Akun Dibuat' dipertahankan; hanya biodata non-kosong yang diperbarui.",
    );
    expect(rows[5].status).toBe('valid');
  });

  it('dryRunImportPendaftarAction chunks DB lookups at 100 unique NIKs and DOBs', async () => {
    const db = createMockAdminClient([]);
    mockCreateAdminClient.mockResolvedValue(db.client);

    const rows = Array.from({ length: 120 }, (_, i) => {
      const nik = `331201010119${String(i).padStart(4, '0')}`;
      const dob = new Date(Date.UTC(2019, 0, 1 + i)).toISOString().slice(0, 10);
      return {
        rowNumber: i + 2,
        raw: {
          nomor_induk: nik,
          nama_lengkap: `Siswa ${i + 1}`,
          tanggal_lahir: dob,
        },
      };
    });

    const { dryRunImportPendaftarAction } = await import(
      '@/app/admin/pendaftar/import-actions'
    );
    const res = await dryRunImportPendaftarAction({ rows });
    expect(res.success).toBe(true);

    const nikCalls = db.calls.filter(
      (c) =>
        c.table === 'pendaftar' &&
        c.op === 'select' &&
        c.filters.some((f) => f.col === 'nomor_induk'),
    );
    const dobCalls = db.calls.filter(
      (c) =>
        c.table === 'pendaftar' &&
        c.op === 'select' &&
        c.filters.some((f) => f.col === 'tanggal_lahir'),
    );
    expect(nikCalls).toHaveLength(2);
    expect((nikCalls[0].filters[0].val as string[]).length).toBe(100);
    expect((nikCalls[1].filters[0].val as string[]).length).toBe(20);
    expect(dobCalls).toHaveLength(2);
    expect((dobCalls[0].filters[0].val as string[]).length).toBe(100);
    expect((dobCalls[1].filters[0].val as string[]).length).toBe(20);
  });

  it('dryRunImportPendaftarAction matches DB Priority 2 by name+DOB when NIK absent or unmatched', async () => {
    const db = createMockAdminClient([
      {
        id: 'p-dob',
        nomor_induk: null,
        nama_lengkap: 'Siti Aminah',
        tanggal_lahir: '2019-05-12',
        status_pendaftaran: 'Menunggu Konfirmasi',
      },
    ]);
    mockCreateAdminClient.mockResolvedValue(db.client);

    const { dryRunImportPendaftarAction } = await import(
      '@/app/admin/pendaftar/import-actions'
    );
    const res = await dryRunImportPendaftarAction({
      rows: [
        {
          rowNumber: 2,
          raw: {
            nama_lengkap: 'siti aminah',
            tanggal_lahir: '12/05/2019',
          },
        },
        {
          rowNumber: 3,
          raw: {
            nomor_induk: '3312010101198888',
            nama_lengkap: 'SITI AMINAH',
            tanggal_lahir: '2019-05-12',
          },
        },
      ],
    });

    expect(res.success).toBe(true);
    expect(res.result?.rows[0].status).toBe('duplicate');
    expect(res.result?.rows[0].existingId).toBe('p-dob');
    expect(res.result?.rows[1].status).toBe('duplicate');
    expect(res.result?.rows[1].existingId).toBe('p-dob');
  });

  it('commitImportPendaftarBatchAction enforces Akun Dibuat roundtrip protection, prevents downgrade, blocks in-chunk duplicates, and records CUSTOM audit log', async () => {
    const db = createMockAdminClient([
      {
        id: 'p-akun-1',
        nomor_induk: '3312010101190001',
        nama_lengkap: 'Akun Satu',
        nama_panggilan: 'Lama',
        agama: 'Katolik',
        kewarganegaraan: 'WNA',
        jalur_pendaftaran: 'Online',
        tanggal_lahir: '2019-01-01',
        status_pendaftaran: 'Akun Dibuat',
        alamat_lengkap: 'Alamat Lama',
        memiliki_kebutuhan_khusus: true,
        jenis_kebutuhan_khusus: ['ADHD'],
      },
      {
        id: 'p-akun-2',
        nomor_induk: '3312010101190002',
        nama_lengkap: 'Akun Dua',
        tanggal_lahir: '2019-02-02',
        status_pendaftaran: 'Akun Dibuat',
      },
      {
        id: 'p-diterima',
        nomor_induk: '3312010101190003',
        nama_lengkap: 'Belum Akun',
        tanggal_lahir: '2019-03-03',
        status_pendaftaran: 'Diterima',
      },
      {
        id: 'p-multi-1',
        nomor_induk: '3312010101190004',
        nama_lengkap: 'Multi A',
        tanggal_lahir: '2019-04-04',
        status_pendaftaran: 'Menunggu Konfirmasi',
      },
      {
        id: 'p-multi-2',
        nomor_induk: '3312010101190004',
        nama_lengkap: 'Multi B',
        tanggal_lahir: '2019-04-04',
        status_pendaftaran: 'Menunggu Konfirmasi',
      },
    ]);
    mockCreateAdminClient.mockResolvedValue(db.client);

    const { commitImportPendaftarBatchAction } = await import(
      '@/app/admin/pendaftar/import-actions'
    );
    const res = await commitImportPendaftarBatchAction({
      duplicateStrategy: 'update',
      importSessionId: 'sess-ppdb-1',
      chunkIndex: 1,
      totalChunks: 1,
      rows: [
        {
          // Akun Dibuat matched + file Akun Dibuat => updates non-empty biodata, preserves status, agama, kewarganegaraan, jalur, kebutuhan_khusus
          rowNumber: 2,
          raw: {
            nomor_induk: '3312010101190001',
            nama_lengkap: 'Akun Satu',
            nama_panggilan: 'Baru',
            agama: '-',
            kewarganegaraan: '-',
            jalur_pendaftaran: '-',
            kebutuhan_khusus: '-',
            alamat_lengkap: '',
            status_pendaftaran: 'Akun Dibuat',
          },
        },
        {
          // Akun Dibuat matched + file tries downgrade to Ditolak => MUST stay Akun Dibuat!
          rowNumber: 3,
          raw: {
            nomor_induk: '3312010101190002',
            nama_lengkap: 'Akun Dua',
            nama_panggilan: 'Dua Baru',
            status_pendaftaran: 'Ditolak',
          },
        },
        {
          // Non-Akun Dibuat DB + file Akun Dibuat => failedRows
          rowNumber: 4,
          raw: {
            nomor_induk: '3312010101190003',
            nama_lengkap: 'Belum Akun',
            status_pendaftaran: 'Akun Dibuat',
          },
        },
        {
          // INSERT new + file Akun Dibuat => failedRows
          rowNumber: 5,
          raw: {
            nomor_induk: '3312010101190099',
            nama_lengkap: 'Insert Akun',
            status_pendaftaran: 'Akun Dibuat',
          },
        },
        {
          // Multi-match DB => skipped
          rowNumber: 6,
          raw: {
            nomor_induk: '3312010101190004',
            nama_lengkap: 'Multi A',
          },
        },
        {
          // Fresh INSERT with blanks => applies INSERT defaults (Islam, WNI, Offline, Menunggu Konfirmasi)
          rowNumber: 7,
          raw: {
            nomor_induk: '3312010101190055',
            nama_lengkap: 'Pendaftar Fresh',
          },
        },
        {
          // In-chunk duplicate of row 7 => failedRows
          rowNumber: 8,
          raw: {
            nomor_induk: '3312010101190055',
            nama_lengkap: 'Pendaftar Fresh Dup',
          },
        },
      ],
    });

    expect(mockRequireAdminSession).toHaveBeenCalledWith(
      PENDAFTAR_IMPORT_ALLOWED_ROLES,
    );
    expect(mockRequireAdminSession.mock.invocationCallOrder[0]).toBeLessThan(
      mockCreateAdminClient.mock.invocationCallOrder[0],
    );

    expect(res.success).toBe(true);
    expect(res.result?.inserted).toBe(1);
    expect(res.result?.updated).toBe(2);
    expect(res.result?.skipped).toBe(1);
    expect(res.result?.failedRows.map((f) => f.rowNumber)).toEqual([4, 5, 8]);

    const akun1 = db.rows.find((r) => r.id === 'p-akun-1');
    expect(akun1).toEqual(
      expect.objectContaining({
        nama_panggilan: 'Baru',
        status_pendaftaran: 'Akun Dibuat',
        agama: 'Katolik',
        kewarganegaraan: 'WNA',
        jalur_pendaftaran: 'Online',
        alamat_lengkap: 'Alamat Lama',
        memiliki_kebutuhan_khusus: true,
        jenis_kebutuhan_khusus: ['ADHD'],
      }),
    );

    const akun2 = db.rows.find((r) => r.id === 'p-akun-2');
    expect(akun2).toEqual(
      expect.objectContaining({
        nama_panggilan: 'Dua Baru',
        status_pendaftaran: 'Akun Dibuat',
      }),
    );

    const fresh = db.rows.find((r) => r.nomor_induk === '3312010101190055');
    expect(fresh).toEqual(
      expect.objectContaining({
        nama_lengkap: 'Pendaftar Fresh',
        agama: 'Islam',
        kewarganegaraan: 'WNI',
        jalur_pendaftaran: 'Offline',
        status_pendaftaran: 'Menunggu Konfirmasi',
        memiliki_kebutuhan_khusus: false,
        jenis_kebutuhan_khusus: [],
      }),
    );

    expect(mockRecordAuditLog).toHaveBeenCalledWith(db.client, {
      userId: 'admin-1',
      tableName: 'pendaftar',
      action: 'CUSTOM',
      recordId: 'sess-ppdb-1',
      oldData: null,
      newData: {
        event: 'BULK_IMPORT',
        importSessionId: 'sess-ppdb-1',
        chunkIndex: 1,
        totalChunks: 1,
        duplicateStrategy: 'update',
        inserted: 1,
        updated: 2,
        skipped: 1,
        failedCount: 3,
      },
    });

    expect(mockRevalidatePath).toHaveBeenCalledWith('/admin/pendaftar');
  });

  it('commitImportPendaftarBatchAction skips duplicates in skip mode and validates chunk bounds', async () => {
    const db = createMockAdminClient([
      {
        id: 'p-exist',
        nomor_induk: '3312010101190010',
        nama_lengkap: 'Existing',
        tanggal_lahir: '2019-01-10',
        status_pendaftaran: 'Menunggu Konfirmasi',
      },
    ]);
    mockCreateAdminClient.mockResolvedValue(db.client);

    const { commitImportPendaftarBatchAction } = await import(
      '@/app/admin/pendaftar/import-actions'
    );

    const badChunk = await commitImportPendaftarBatchAction({
      duplicateStrategy: 'skip',
      importSessionId: 'sess-bad',
      chunkIndex: 2,
      totalChunks: 1,
      rows: [{ rowNumber: 2, raw: { nama_lengkap: 'X' } }],
    });
    expect(badChunk.success).toBe(false);
    expect(mockCreateAdminClient).not.toHaveBeenCalled();

    const skipRes = await commitImportPendaftarBatchAction({
      duplicateStrategy: 'skip',
      importSessionId: 'sess-skip',
      chunkIndex: 1,
      totalChunks: 1,
      rows: [
        {
          rowNumber: 2,
          raw: {
            nomor_induk: '3312010101190010',
            nama_lengkap: 'Existing Changed',
          },
        },
      ],
    });
    expect(skipRes.success).toBe(true);
    expect(skipRes.result).toEqual({
      inserted: 0,
      updated: 0,
      skipped: 1,
      failedRows: [],
    });
    expect(db.rows[0].nama_lengkap).toBe('Existing');
  });

  it('rejects multi-match DB rows requesting Akun Dibuat identically in dry-run and commit (failedRows, not skipped)', async () => {
    const db = createMockAdminClient([
      {
        id: 'p-mm-1',
        nomor_induk: '3312010101190077',
        nama_lengkap: 'Multi Akun Satu',
        tanggal_lahir: '2019-07-07',
        status_pendaftaran: 'Akun Dibuat',
      },
      {
        id: 'p-mm-2',
        nomor_induk: '3312010101190077',
        nama_lengkap: 'Multi Akun Dua',
        tanggal_lahir: '2019-07-07',
        status_pendaftaran: 'Menunggu Konfirmasi',
      },
    ]);
    mockCreateAdminClient.mockResolvedValue(db.client);

    const {
      dryRunImportPendaftarAction,
      commitImportPendaftarBatchAction,
    } = await import('@/app/admin/pendaftar/import-actions');

    const payloadRows = [
      {
        rowNumber: 2,
        raw: {
          nomor_induk: '3312010101190077',
          nama_lengkap: 'Multi Akun Satu',
          status_pendaftaran: 'Akun Dibuat',
        },
      },
    ];
    const expectedReason =
      "Status 'Akun Dibuat' tidak dapat dibuat atau diubah melalui import spreadsheet. Gunakan proses pembuatan akun portal resmi.";

    const dryRes = await dryRunImportPendaftarAction({ rows: payloadRows });
    expect(dryRes.success).toBe(true);
    expect(dryRes.result?.rows[0].status).toBe('error');
    expect(dryRes.result?.rows[0].existingId).toBeUndefined();
    expect(dryRes.result?.rows[0].errors).toContain(expectedReason);

    for (const duplicateStrategy of ['update', 'skip'] as const) {
      const commitRes = await commitImportPendaftarBatchAction({
        duplicateStrategy,
        importSessionId: `sess-mm-akun-${duplicateStrategy}`,
        chunkIndex: 1,
        totalChunks: 1,
        rows: payloadRows,
      });

      expect(commitRes.success).toBe(true);
      expect(commitRes.result?.inserted).toBe(0);
      expect(commitRes.result?.updated).toBe(0);
      expect(commitRes.result?.skipped).toBe(0);
      expect(commitRes.result?.failedRows).toHaveLength(1);
      expect(commitRes.result?.failedRows[0].rowNumber).toBe(2);
      expect(commitRes.result?.failedRows[0].reason).toBe(expectedReason);
    }
  });
});
