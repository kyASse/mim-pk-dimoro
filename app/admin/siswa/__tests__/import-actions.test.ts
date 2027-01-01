import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SISWA_IMPORT_ALLOWED_ROLES } from '@/lib/validations/siswa';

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

interface MockRombelRow {
  id: string;
  nama: string;
  tingkat: number;
  tahun_ajaran: string;
  is_active: boolean;
}

interface MockSiswaRow {
  id: string;
  nama_lengkap: string;
  tanggal_lahir: string | null;
  nisn: string | null;
  nik: string | null;
  profile_orang_tua_id?: string | null;
  pendaftar_asli_id?: string | null;
  status_siswa?: string;
  [key: string]: unknown;
}

interface RecordedCall {
  table: string;
  op: 'select' | 'insert' | 'update' | 'upsert';
  payload?: unknown;
  filters: Array<{ type: string; col?: string; val?: unknown }>;
  onConflict?: unknown;
}

function createMockAdminClient(options?: {
  rombels?: MockRombelRow[];
  siswa?: MockSiswaRow[];
  onInsert?: (
    table: string,
    payload: Record<string, unknown>,
  ) => { data: unknown; error: { code?: string; message: string } | null } | null;
  onUpdate?: (
    table: string,
    payload: Record<string, unknown>,
    id: unknown,
  ) => { data: unknown; error: { code?: string; message: string } | null } | null;
}) {
  const rombels: MockRombelRow[] = [...(options?.rombels ?? [])];
  const siswa: MockSiswaRow[] = [...(options?.siswa ?? [])];
  const calls: RecordedCall[] = [];
  let idCounter = 1;

  function matchesFilters(
    row: Record<string, unknown>,
    filters: Array<{ type: string; col?: string; val?: unknown }>,
  ): boolean {
    return filters.every((f) => {
      if (f.type === 'eq' && f.col) {
        return row[f.col] === f.val;
      }
      if (f.type === 'in' && f.col && Array.isArray(f.val)) {
        return f.val.includes(row[f.col]);
      }
      if (f.type === 'or' && typeof f.val === 'string') {
        const clauses = f.val.match(/nama_lengkap\.ilike\."((?:\\.|[^"\\])*)"/g) ?? [];
        if (clauses.length === 0) return true;
        const rowName = String(row.nama_lengkap ?? '').trim().toLowerCase();
        return clauses.some((clause) => {
          const match = clause.match(/nama_lengkap\.ilike\."((?:\\.|[^"\\])*)"/);
          if (!match) return false;
          const unescaped = match[1]
            .replace(/\\"/g, '"')
            .replace(/\\%/g, '%')
            .replace(/\\_/g, '_')
            .replace(/\\\*/g, '*')
            .replace(/\\\\/g, '\\');
          return rowName === unescaped.trim().toLowerCase();
        });
      }
      return true;
    });
  }

  function getRows(table: string): Record<string, unknown>[] {
    if (table === 'rombel') return rombels as unknown as Record<string, unknown>[];
    if (table === 'siswa') return siswa as unknown as Record<string, unknown>[];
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

    const executeSelect = () => {
      record();
      const matched = getRows(table).filter((r) => matchesFilters(r, state.filters));
      return { data: matched, error: null };
    };

    const executeMutation = () => {
      record();
      if (state.op === 'insert') {
        const payload = state.payload as Record<string, unknown>;
        const custom = options?.onInsert?.(table, payload);
        if (custom) return custom;
        const newId = `${table}-new-${idCounter++}`;
        const created = { id: newId, ...payload };
        if (table === 'rombel') {
          rombels.push(created as unknown as MockRombelRow);
        } else if (table === 'siswa') {
          siswa.push(created as unknown as MockSiswaRow);
        }
        return { data: created, error: null };
      }

      if (state.op === 'update') {
        const payload = state.payload as Record<string, unknown>;
        const eqId = state.filters.find((f) => f.type === 'eq' && f.col === 'id')?.val;
        const custom = options?.onUpdate?.(table, payload, eqId);
        if (custom) return custom;
        const rows = getRows(table);
        const idx = rows.findIndex((r) => r.id === eqId);
        if (idx >= 0) {
          rows[idx] = { ...rows[idx], ...payload };
          return { data: rows[idx], error: null };
        }
        return { data: null, error: null };
      }

      return { data: null, error: null };
    };

    const builder = {
      select(_cols?: string) {
        return builder;
      },
      eq(col: string, val: unknown) {
        state.filters.push({ type: 'eq', col, val });
        return builder;
      },
      in(col: string, val: unknown[]) {
        state.filters.push({ type: 'in', col, val });
        return builder;
      },
      or(expr: string) {
        state.filters.push({ type: 'or', val: expr });
        return builder;
      },
      insert(payload: unknown) {
        state.op = 'insert';
        state.payload = payload;
        return builder;
      },
      update(payload: unknown) {
        state.op = 'update';
        state.payload = payload;
        return builder;
      },
      upsert(payload: unknown, opts?: { onConflict?: unknown }) {
        state.op = 'upsert';
        state.payload = payload;
        state.onConflict = opts?.onConflict;
        return builder;
      },
      single() {
        const res = state.op === 'select' ? executeSelect() : executeMutation();
        if (state.op === 'select') {
          const arr = Array.isArray(res.data) ? res.data : [];
          return Promise.resolve({
            data: arr[0] ?? null,
            error: arr[0] ? null : { message: 'Not found' },
          });
        }
        return Promise.resolve(res);
      },
      maybeSingle() {
        const res = state.op === 'select' ? executeSelect() : executeMutation();
        if (state.op === 'select') {
          const arr = Array.isArray(res.data) ? res.data : [];
          return Promise.resolve({ data: arr[0] ?? null, error: null });
        }
        return Promise.resolve(res);
      },
      then<TResult1 = unknown, TResult2 = never>(
        onfulfilled?: ((value: { data: unknown; error: { code?: string; message: string } | null }) => TResult1 | PromiseLike<TResult1>) | null,
        onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
      ) {
        const res = state.op === 'select' ? executeSelect() : executeMutation();
        return Promise.resolve(res).then(onfulfilled, onrejected);
      },
    };

    return builder;
  }

  return {
    client: { from },
    calls,
    rombels,
    siswa,
  };
}

const DEFAULT_AUTH_CTX = {
  user: { id: 'admin-user-1', email: 'admin@mimpk.sch.id' },
  role: 'admin_tu' as const,
  profile: { id: 'admin-user-1', role: 'admin_tu' as const, nama_lengkap: 'Admin TU' },
};

describe('app/admin/siswa/import-actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireAdminSession.mockResolvedValue(DEFAULT_AUTH_CTX);
    mockRecordAuditLog.mockResolvedValue({ success: true });
  });

  describe('RBAC & validation guards', () => {
    it('rejects disallowed roles before calling createAdminClient across all 3 actions', async () => {
      mockRequireAdminSession.mockRejectedValue(
        new Error("FORBIDDEN: Role 'guru_mapel' does not possess required administrative privileges"),
      );

      const {
        dryRunImportSiswaAction,
        prepareImportRombelsAction,
        commitImportSiswaBatchAction,
      } = await import('../import-actions');

      const dryRes = await dryRunImportSiswaAction({
        tahunAjaran: '2026/2027',
        rows: [{ rowNumber: 2, raw: { nama_lengkap: 'Budi' } }],
      });
      expect(dryRes.success).toBe(false);
      expect(dryRes.message).toContain('FORBIDDEN');
      expect(mockRequireAdminSession).toHaveBeenLastCalledWith(SISWA_IMPORT_ALLOWED_ROLES);

      const prepRes = await prepareImportRombelsAction({
        tahunAjaran: '2026/2027',
        rombelsToCreate: [{ rawName: 'Kelas 1C', nama: 'Kelas 1C', tingkat: 1 }],
      });
      expect(prepRes.success).toBe(false);
      expect(prepRes.message).toContain('FORBIDDEN');
      expect(mockRequireAdminSession).toHaveBeenLastCalledWith(SISWA_IMPORT_ALLOWED_ROLES);

      const commitRes = await commitImportSiswaBatchAction({
        tahunAjaran: '2026/2027',
        duplicateStrategy: 'skip',
        importSessionId: 'sess-1',
        chunkIndex: 1,
        totalChunks: 1,
        rows: [{ rowNumber: 2, raw: { nama_lengkap: 'Budi' } }],
      });
      expect(commitRes.success).toBe(false);
      expect(commitRes.message).toContain('FORBIDDEN');
      expect(mockRequireAdminSession).toHaveBeenLastCalledWith(SISWA_IMPORT_ALLOWED_ROLES);

      expect(mockCreateAdminClient).not.toHaveBeenCalled();
    });

    it('rejects invalid tahunAjaran format or non-sequential years', async () => {
      const { dryRunImportSiswaAction } = await import('../import-actions');

      const res = await dryRunImportSiswaAction({
        tahunAjaran: '2026/2028',
        rows: [{ rowNumber: 2, raw: { nama_lengkap: 'Budi' } }],
      });

      expect(res.success).toBe(false);
      expect(res.message).toMatch(/tahun ajaran/i);
      expect(mockCreateAdminClient).not.toHaveBeenCalled();
    });

    it('rejects dry-run exceeding 2000 rows', async () => {
      const { dryRunImportSiswaAction } = await import('../import-actions');
      const rows = Array.from({ length: 2001 }, (_, idx) => ({
        rowNumber: idx + 2,
        raw: { nama_lengkap: `Siswa ${idx + 1}` },
      }));

      const res = await dryRunImportSiswaAction({
        tahunAjaran: '2026/2027',
        rows,
      });

      expect(res.success).toBe(false);
      expect(res.message).toMatch(/2000/);
      expect(mockCreateAdminClient).not.toHaveBeenCalled();
    });

    it('rejects commit batch exceeding 100 rows', async () => {
      const { commitImportSiswaBatchAction } = await import('../import-actions');
      const rows = Array.from({ length: 101 }, (_, idx) => ({
        rowNumber: idx + 2,
        raw: { nama_lengkap: `Siswa ${idx + 1}` },
      }));

      const res = await commitImportSiswaBatchAction({
        tahunAjaran: '2026/2027',
        duplicateStrategy: 'skip',
        importSessionId: 'sess-big',
        chunkIndex: 1,
        totalChunks: 1,
        rows,
      });

      expect(res.success).toBe(false);
      expect(res.message).toMatch(/100/);
      expect(mockCreateAdminClient).not.toHaveBeenCalled();
    });
  });

  describe('dryRunImportSiswaAction', () => {
    it('matches active rombels, collects unresolved rombels, and applies safe DB deduplication', async () => {
      const mockDb = createMockAdminClient({
        rombels: [
          {
            id: 'r-1a',
            nama: 'Kelas 1A',
            tingkat: 1,
            tahun_ajaran: '2026/2027',
            is_active: true,
          },
          {
            id: 'r-old',
            nama: 'Kelas 9Z',
            tingkat: 6,
            tahun_ajaran: '2026/2027',
            is_active: false,
          },
        ],
        siswa: [
          {
            id: 's-nisn',
            nama_lengkap: 'Ahmad NISN',
            tanggal_lahir: '2018-01-10',
            nisn: '0123456789',
            nik: '3309010101180001',
          },
          {
            id: 's-nik-single',
            nama_lengkap: 'Dewi Tunggal',
            tanggal_lahir: '2018-02-02',
            nisn: null,
            nik: '3309010202180002',
          },
          // Siblings sharing NIK
          {
            id: 's-sib-1',
            nama_lengkap: 'Hasan Sibling',
            tanggal_lahir: '2017-05-05',
            nisn: null,
            nik: '3309010505179999',
          },
          {
            id: 's-sib-2',
            nama_lengkap: 'Husein Sibling',
            tanggal_lahir: '2017-05-05',
            nisn: null,
            nik: '3309010505179999',
          },
          // Same name & DOB fallback
          {
            id: 's-fallback',
            nama_lengkap: 'Siti Aminah',
            tanggal_lahir: '2018-08-17',
            nisn: null,
            nik: null,
          },
          // Same name without DOB
          {
            id: 's-nodob',
            nama_lengkap: 'Budi Santoso',
            tanggal_lahir: '2018-03-01',
            nisn: null,
            nik: null,
          },
        ],
      });
      mockCreateAdminClient.mockResolvedValue(mockDb.client);

      const { dryRunImportSiswaAction } = await import('../import-actions');

      const res = await dryRunImportSiswaAction({
        tahunAjaran: '2026/2027',
        rows: [
          // 1. Priority 1: NISN match -> duplicate, rombel matched flexibly ("1-A")
          {
            rowNumber: 2,
            raw: {
              nama_lengkap: 'Ahmad NISN Beda',
              nisn: '0123456789',
              rombel: '1-A',
            },
          },
          // 2. Priority 2: single NIK match -> duplicate, unresolved rombel ("Kelas 2C")
          {
            rowNumber: 3,
            raw: {
              nama_lengkap: 'Dewi Tunggal',
              nik: '3309010202180002',
              rombel: 'Kelas 2C',
            },
          },
          // 3. Priority 2: >1 NIK match narrowed by name -> duplicate (s-sib-1)
          {
            rowNumber: 4,
            raw: {
              nama_lengkap: 'hasan sibling',
              nik: '3309010505179999',
              tanggal_lahir: '2017-05-05',
              rombel: '2c',
            },
          },
          // 4. Priority 2: >1 NIK match NOT narrowed (new sibling name) -> valid + warning
          {
            rowNumber: 5,
            raw: {
              nama_lengkap: 'Fatimah Sibling Baru',
              nik: '3309010505179999',
            },
          },
          // 5. Priority 3: name + DOB match -> duplicate
          {
            rowNumber: 6,
            raw: {
              nama_lengkap: 'siti aminah',
              tanggal_lahir: '17/08/2018',
            },
          },
          // 6. Priority 3: same name WITHOUT DOB -> valid + warning (never auto-duplicate)
          {
            rowNumber: 7,
            raw: {
              nama_lengkap: 'BUDI SANTOSO',
            },
          },
          // 7. Brand new student
          {
            rowNumber: 8,
            raw: {
              nama_lengkap: 'Zaidan Baru',
              nisn: '0987654321',
              rombel: 'Kelas 1A',
            },
          },
          // 8. Validation error row (with unresolved rombel that must not pollute unresolvedRombels)
          {
            rowNumber: 9,
            raw: {
              nama_lengkap: '',
              nisn: '123',
              rombel: 'Kelas Error 9X',
            },
          },
        ],
      });

      expect(res.success).toBe(true);
      expect(res.result).toBeDefined();
      const result = res.result!;

      expect(result.summary).toEqual({
        total: 8,
        valid: 3,
        duplicate: 4,
        error: 1,
      });

      const byRow = new Map(result.rows.map((r) => [r.rowNumber, r]));

      expect(byRow.get(2)?.status).toBe('duplicate');
      expect(byRow.get(2)?.existingId).toBe('s-nisn');
      expect(byRow.get(2)?.data.rombel_id).toBe('r-1a');
      expect(byRow.get(2)?.data.rombel_nama).toBe('Kelas 1A');

      expect(byRow.get(3)?.status).toBe('duplicate');
      expect(byRow.get(3)?.existingId).toBe('s-nik-single');
      expect(byRow.get(3)?.data.rombel_id).toBeNull();

      expect(byRow.get(4)?.status).toBe('duplicate');
      expect(byRow.get(4)?.existingId).toBe('s-sib-1');

      expect(byRow.get(5)?.status).toBe('valid');
      expect(byRow.get(5)?.existingId).toBeUndefined();
      expect(byRow.get(5)?.warnings.length).toBeGreaterThan(0);

      expect(byRow.get(6)?.status).toBe('duplicate');
      expect(byRow.get(6)?.existingId).toBe('s-fallback');

      expect(byRow.get(7)?.status).toBe('valid');
      expect(byRow.get(7)?.existingId).toBeUndefined();
      expect(byRow.get(7)?.warnings.some((w) => /tanggal lahir/i.test(w))).toBe(true);

      expect(byRow.get(8)?.status).toBe('valid');
      expect(byRow.get(8)?.data.rombel_id).toBe('r-1a');

      expect(byRow.get(9)?.status).toBe('error');

      expect(result.meta?.tahunAjaran).toBe('2026/2027');
      expect(result.meta?.activeRombels).toHaveLength(1);
      expect(result.meta?.unresolvedRombels).toEqual([
        {
          rawName: 'Kelas 2C',
          normalizedKey: '2c',
          rowCount: 2,
          inferredTingkat: 2,
        },
      ]);
    });

    it('keeps row valid with warning when ambiguous NIK + same name still matches >1 DB rows without DOB', async () => {
      const mockDb = createMockAdminClient({
        siswa: [
          {
            id: 's-twin-1',
            nama_lengkap: 'Ahmad Kembar',
            tanggal_lahir: '2018-01-01',
            nisn: null,
            nik: '3309010101188888',
          },
          {
            id: 's-twin-2',
            nama_lengkap: 'Ahmad Kembar',
            tanggal_lahir: '2018-01-02',
            nisn: null,
            nik: '3309010101188888',
          },
        ],
      });
      mockCreateAdminClient.mockResolvedValue(mockDb.client);

      const { dryRunImportSiswaAction } = await import('../import-actions');

      const res = await dryRunImportSiswaAction({
        tahunAjaran: '2026/2027',
        rows: [
          {
            rowNumber: 2,
            raw: {
              nama_lengkap: 'Ahmad Kembar',
              nik: '3309010101188888',
            },
          },
        ],
      });

      expect(res.success).toBe(true);
      expect(res.result?.rows[0].status).toBe('valid');
      expect(res.result?.rows[0].existingId).toBeUndefined();
      expect(res.result?.rows[0].warnings.some((w) => /ambigu/i.test(w))).toBe(true);
    });
  });

  describe('prepareImportRombelsAction', () => {
    it('returns existing active rombel idempotently and creates new rombel with audit log', async () => {
      const mockDb = createMockAdminClient({
        rombels: [
          {
            id: 'r-existing-1a',
            nama: 'Kelas 1A',
            tingkat: 1,
            tahun_ajaran: '2026/2027',
            is_active: true,
          },
        ],
      });
      mockCreateAdminClient.mockResolvedValue(mockDb.client);

      const { prepareImportRombelsAction } = await import('../import-actions');

      const res = await prepareImportRombelsAction({
        tahunAjaran: '2026/2027',
        rombelsToCreate: [
          { rawName: 'kelas 1a', nama: 'kelas 1a', tingkat: 1 },
          { rawName: '2-B', nama: 'Kelas 2B', tingkat: 2 },
        ],
      });

      expect(res.success).toBe(true);
      expect(res.resolvedMap).toEqual({
        'kelas 1a': { id: 'r-existing-1a', nama: 'Kelas 1A' },
        '2-B': { id: 'rombel-new-1', nama: 'Kelas 2B' },
      });

      const insertCalls = mockDb.calls.filter((c) => c.table === 'rombel' && c.op === 'insert');
      expect(insertCalls).toHaveLength(1);
      expect(insertCalls[0].payload).toEqual({
        nama: 'Kelas 2B',
        tingkat: 2,
        tahun_ajaran: '2026/2027',
        kapasitas: 28,
        urutan: 0,
        wali_kelas_nama: null,
        is_active: true,
      });

      expect(mockRecordAuditLog).toHaveBeenCalledTimes(1);
      expect(mockRecordAuditLog).toHaveBeenCalledWith(
        mockDb.client,
        expect.objectContaining({
          userId: 'admin-user-1',
          tableName: 'rombel',
          action: 'INSERT',
          recordId: 'rombel-new-1',
        }),
      );
      expect(mockRevalidatePath).toHaveBeenCalledWith('/admin/siswa');
    });

    it('rejects when target rombel already exists as archived (is_active = false)', async () => {
      const mockDb = createMockAdminClient({
        rombels: [
          {
            id: 'r-arch',
            nama: 'Kelas 3A',
            tingkat: 3,
            tahun_ajaran: '2026/2027',
            is_active: false,
          },
        ],
      });
      mockCreateAdminClient.mockResolvedValue(mockDb.client);

      const { prepareImportRombelsAction } = await import('../import-actions');

      const res = await prepareImportRombelsAction({
        tahunAjaran: '2026/2027',
        rombelsToCreate: [{ rawName: 'Kelas 3A', nama: 'kelas 3a', tingkat: 3 }],
      });

      expect(res.success).toBe(false);
      expect(res.message).toMatch(/arsip/i);
      expect(res.message).toContain('Kelas 3A');
    });

    it('performs zero inserts when batch contains [newRombel, archivedRombel]', async () => {
      const mockDb = createMockAdminClient({
        rombels: [
          {
            id: 'r-arch-4a',
            nama: 'Kelas 4A',
            tingkat: 4,
            tahun_ajaran: '2026/2027',
            is_active: false,
          },
        ],
      });
      mockCreateAdminClient.mockResolvedValue(mockDb.client);

      const { prepareImportRombelsAction } = await import('../import-actions');

      const res = await prepareImportRombelsAction({
        tahunAjaran: '2026/2027',
        rombelsToCreate: [
          { rawName: 'Kelas 4B', nama: 'Kelas 4B', tingkat: 4 },
          { rawName: 'Kelas 4A', nama: 'kelas 4a', tingkat: 4 },
        ],
      });

      expect(res.success).toBe(false);
      expect(res.message).toMatch(/arsip/i);
      expect(res.message).toContain('Kelas 4A');
      const insertCalls = mockDb.calls.filter((c) => c.table === 'rombel' && c.op === 'insert');
      expect(insertCalls).toHaveLength(0);
      expect(mockRecordAuditLog).not.toHaveBeenCalled();
      expect(mockRevalidatePath).not.toHaveBeenCalled();
    });
  });

  describe('commitImportSiswaBatchAction', () => {
    it('inserts new rows without upsert/onConflict and skips duplicates on strategy "skip"', async () => {
      const mockDb = createMockAdminClient({
        rombels: [
          {
            id: 'r-1a',
            nama: 'Kelas 1A',
            tingkat: 1,
            tahun_ajaran: '2026/2027',
            is_active: true,
          },
        ],
        siswa: [
          {
            id: 's-dup',
            nama_lengkap: 'Siswa Eksisting',
            tanggal_lahir: '2018-04-04',
            nisn: '0111111111',
            nik: null,
          },
        ],
      });
      mockCreateAdminClient.mockResolvedValue(mockDb.client);

      const { commitImportSiswaBatchAction } = await import('../import-actions');

      const res = await commitImportSiswaBatchAction({
        tahunAjaran: '2026/2027',
        duplicateStrategy: 'skip',
        importSessionId: 'sess-skip-1',
        chunkIndex: 1,
        totalChunks: 1,
        rows: [
          {
            rowNumber: 2,
            raw: {
              nama_lengkap: 'Siswa Eksisting',
              nisn: '0111111111',
              alamat: 'Alamat Baru',
            },
          },
          {
            rowNumber: 3,
            raw: {
              nama_lengkap: 'Siswa Baru',
              nisn: '0222222222',
              rombel: 'Rombel Mentah',
            },
          },
        ],
        rombelMapping: {
          'Rombel Mentah': { rombelId: 'r-1a', rombelNama: 'Kelas 1A' },
        },
      });

      expect(res.success).toBe(true);
      expect(res.result).toEqual({
        inserted: 1,
        updated: 0,
        skipped: 1,
        failedRows: [],
      });

      expect(mockDb.calls.some((c) => c.op === 'upsert')).toBe(false);
      const insertCalls = mockDb.calls.filter((c) => c.table === 'siswa' && c.op === 'insert');
      expect(insertCalls).toHaveLength(1);
      const insertedPayload = insertCalls[0].payload as Record<string, unknown>;
      expect(insertedPayload.rombel_id).toBe('r-1a');
      expect(insertedPayload.kelompok).toBe('Kelas 1A');
      expect(insertedPayload).not.toHaveProperty('profile_orang_tua_id');
      expect(insertedPayload).not.toHaveProperty('pendaftar_asli_id');

      expect(mockRecordAuditLog).toHaveBeenCalledWith(
        mockDb.client,
        expect.objectContaining({
          userId: 'admin-user-1',
          tableName: 'siswa',
          action: 'CUSTOM',
          newData: expect.objectContaining({
            importSessionId: 'sess-skip-1',
            chunkIndex: 1,
            totalChunks: 1,
            tahunAjaran: '2026/2027',
            duplicateStrategy: 'skip',
            inserted: 1,
            updated: 0,
            skipped: 1,
            failedCount: 0,
          }),
        }),
      );
      expect(mockRevalidatePath).toHaveBeenCalledWith('/admin/siswa');
      expect(mockRevalidatePath).toHaveBeenCalledWith('/admin');
    });

    it('updates only non-empty fields on strategy "update" and protects status_siswa, profile_orang_tua_id, and pendaftar_asli_id', async () => {
      const mockDb = createMockAdminClient({
        rombels: [
          {
            id: 'r-6a',
            nama: 'Kelas 6A',
            tingkat: 6,
            tahun_ajaran: '2026/2027',
            is_active: true,
          },
        ],
        siswa: [
          {
            id: 's-lulus',
            nama_lengkap: 'Alumni Ahmad',
            tanggal_lahir: '2014-01-01',
            nisn: '0333333333',
            nik: '3309010101140003',
            alamat: 'Alamat Lama',
            nama_ayah: 'Ayah Lama',
            status_siswa: 'lulus',
            profile_orang_tua_id: 'parent-123',
            pendaftar_asli_id: 'pendaftar-456',
          },
        ],
      });
      mockCreateAdminClient.mockResolvedValue(mockDb.client);

      const { commitImportSiswaBatchAction } = await import('../import-actions');

      const res = await commitImportSiswaBatchAction({
        tahunAjaran: '2026/2027',
        duplicateStrategy: 'update',
        importSessionId: 'sess-upd-1',
        chunkIndex: 1,
        totalChunks: 2,
        rows: [
          {
            rowNumber: 2,
            raw: {
              nama_lengkap: 'Alumni Ahmad',
              nisn: '0333333333',
              alamat: '', // empty -> must NOT overwrite
              nama_ayah: '-', // placeholder -> must NOT overwrite
              nama_ibu: 'Ibu Baru',
              status_siswa: '   ', // blank -> must NOT overwrite 'lulus' with 'aktif'
              rombel: 'Kelas 6A',
              profile_orang_tua_id: 'hack-parent',
              pendaftar_asli_id: 'hack-pendaftar',
            },
          },
        ],
      });

      expect(res.success).toBe(true);
      expect(res.result).toEqual({
        inserted: 0,
        updated: 1,
        skipped: 0,
        failedRows: [],
      });

      const updateCalls = mockDb.calls.filter((c) => c.table === 'siswa' && c.op === 'update');
      expect(updateCalls).toHaveLength(1);
      const payload = updateCalls[0].payload as Record<string, unknown>;

      expect(payload).toEqual({
        nama_lengkap: 'Alumni Ahmad',
        nisn: '0333333333',
        nama_ibu: 'Ibu Baru',
        rombel_id: 'r-6a',
        kelompok: 'Kelas 6A',
      });
      expect(payload).not.toHaveProperty('alamat');
      expect(payload).not.toHaveProperty('nama_ayah');
      expect(payload).not.toHaveProperty('status_siswa');
      expect(payload).not.toHaveProperty('profile_orang_tua_id');
      expect(payload).not.toHaveProperty('pendaftar_asli_id');
    });

    it('includes status_siswa on update when raw.status_siswa is explicitly non-empty', async () => {
      const mockDb = createMockAdminClient({
        siswa: [
          {
            id: 's-mutasi',
            nama_lengkap: 'Siswa Pindah',
            tanggal_lahir: '2017-03-03',
            nisn: '0444444444',
            nik: null,
            status_siswa: 'aktif',
          },
        ],
      });
      mockCreateAdminClient.mockResolvedValue(mockDb.client);

      const { commitImportSiswaBatchAction } = await import('../import-actions');

      const res = await commitImportSiswaBatchAction({
        tahunAjaran: '2026/2027',
        duplicateStrategy: 'update',
        importSessionId: 'sess-upd-2',
        chunkIndex: 1,
        totalChunks: 1,
        rows: [
          {
            rowNumber: 2,
            raw: {
              nama_lengkap: 'Siswa Pindah',
              nisn: '0444444444',
              status_siswa: 'Mutasi Keluar',
            },
          },
        ],
      });

      expect(res.success).toBe(true);
      const updateCalls = mockDb.calls.filter((c) => c.table === 'siswa' && c.op === 'update');
      const payload = updateCalls[0].payload as Record<string, unknown>;
      expect(payload.status_siswa).toBe('mutasi');
    });

    it('does not include status_siswa on update when raw.status_siswa is apostrophe-prefixed placeholder or whitespace', async () => {
      const mockDb = createMockAdminClient({
        siswa: [
          {
            id: 's-keep-1',
            nama_lengkap: 'Siswa Lulus Satu',
            tanggal_lahir: '2014-01-01',
            nisn: '0444444441',
            nik: null,
            status_siswa: 'lulus',
          },
          {
            id: 's-keep-2',
            nama_lengkap: 'Siswa Nonaktif Dua',
            tanggal_lahir: '2014-01-02',
            nisn: '0444444442',
            nik: null,
            status_siswa: 'nonaktif',
          },
        ],
      });
      mockCreateAdminClient.mockResolvedValue(mockDb.client);

      const { commitImportSiswaBatchAction } = await import('../import-actions');

      const res = await commitImportSiswaBatchAction({
        tahunAjaran: '2026/2027',
        duplicateStrategy: 'update',
        importSessionId: 'sess-upd-apostrophe',
        chunkIndex: 1,
        totalChunks: 1,
        rows: [
          {
            rowNumber: 2,
            raw: {
              nama_lengkap: 'Siswa Lulus Satu',
              nisn: '0444444441',
              status_siswa: "'-",
            },
          },
          {
            rowNumber: 3,
            raw: {
              nama_lengkap: 'Siswa Nonaktif Dua',
              nisn: '0444444442',
              status_siswa: "'   ",
            },
          },
        ],
      });

      expect(res.success).toBe(true);
      expect(res.result?.updated).toBe(2);
      const updateCalls = mockDb.calls.filter((c) => c.table === 'siswa' && c.op === 'update');
      expect(updateCalls).toHaveLength(2);
      expect(updateCalls[0].payload as Record<string, unknown>).not.toHaveProperty('status_siswa');
      expect(updateCalls[1].payload as Record<string, unknown>).not.toHaveProperty('status_siswa');
    });

    it('isolates per-row DB error (23505) to failedRows without aborting remaining rows in chunk', async () => {
      const mockDb = createMockAdminClient({
        onInsert: (_table, payload) => {
          if (payload.nisn === '0555555555') {
            return {
              data: null,
              error: { code: '23505', message: 'duplicate key value violates unique constraint "idx_siswa_nisn_unique"' },
            };
          }
          return null;
        },
      });
      mockCreateAdminClient.mockResolvedValue(mockDb.client);

      const { commitImportSiswaBatchAction } = await import('../import-actions');

      const res = await commitImportSiswaBatchAction({
        tahunAjaran: '2026/2027',
        duplicateStrategy: 'skip',
        importSessionId: 'sess-err-1',
        chunkIndex: 1,
        totalChunks: 1,
        rows: [
          {
            rowNumber: 2,
            raw: { nama_lengkap: 'Baris Gagal 23505', nisn: '0555555555' },
          },
          {
            rowNumber: 3,
            raw: { nama_lengkap: 'Baris Sukses', nisn: '0666666666' },
          },
          {
            rowNumber: 4,
            raw: { nama_lengkap: '' }, // validation error isolated too
          },
        ],
      });

      expect(res.success).toBe(true);
      expect(res.result?.inserted).toBe(1);
      expect(res.result?.updated).toBe(0);
      expect(res.result?.skipped).toBe(0);
      expect(res.result?.failedRows).toHaveLength(2);
      expect(res.result?.failedRows[0].rowNumber).toBe(2);
      expect(res.result?.failedRows[0].identifier).toBe('0555555555');
      expect(res.result?.failedRows[0].reason).toMatch(/23505|duplikat|unik/i);
      expect(res.result?.failedRows[1].rowNumber).toBe(4);
    });

    it('still returns committed result even if recordAuditLog throws', async () => {
      const mockDb = createMockAdminClient();
      mockCreateAdminClient.mockResolvedValue(mockDb.client);
      mockRecordAuditLog.mockRejectedValue(new Error('audit DB down'));

      const { commitImportSiswaBatchAction } = await import('../import-actions');

      const res = await commitImportSiswaBatchAction({
        tahunAjaran: '2026/2027',
        duplicateStrategy: 'skip',
        importSessionId: 'sess-audit-fail',
        chunkIndex: 1,
        totalChunks: 1,
        rows: [{ rowNumber: 2, raw: { nama_lengkap: 'Tetap Masuk', nisn: '0777777777' } }],
      });

      expect(res.success).toBe(true);
      expect(res.result?.inserted).toBe(1);
    });
  });
});
