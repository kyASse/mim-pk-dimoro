import { describe, it, expect, vi, beforeEach } from 'vitest';
import { revalidatePath } from 'next/cache';
import { requireAdminSession } from '@/lib/auth/guard';
import {
  createRombelAction,
  updateRombelAction,
  toggleArchiveRombelAction,
  deleteRombelAction,
  assignSiswaRombelAction,
  createSiswaAction,
  importSiswaFromPendaftarAction,
  searchParentProfilesAction,
  linkExistingParentAccountAction,
  unlinkParentAccountAction,
} from '../actions';

// Mock next/cache
vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}));

vi.mock('@/lib/auth/guard', () => ({
  requireAdminSession: vi.fn().mockResolvedValue({
    user: { id: 'admin-1', email: 'admin@mim.sch.id' },
    role: 'admin',
    profile: { id: 'admin-1', role: 'admin', nama_lengkap: 'Admin' },
  }),
}));

// Mock Supabase clients
const mockSupabase = {
  from: vi.fn(),
  auth: {
    getUser: vi.fn(),
  },
};

const mockAdminSupabase = {
  from: vi.fn(),
  auth: {
    admin: {
      listUsers: vi.fn(),
      createUser: vi.fn(),
      updateUserById: vi.fn(),
    },
  },
};

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(() => Promise.resolve(mockSupabase)),
}));

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: vi.fn(() => Promise.resolve(mockAdminSupabase)),
}));

describe('Admin Siswa & Master Rombel Server Actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSupabase.from.mockReset();
    mockAdminSupabase.from.mockReset();
  });

  describe('createRombelAction', () => {
    it('inserts validated payload with is_active=true and revalidates /admin/siswa and /admin', async () => {
      const mockInsert = vi.fn().mockResolvedValue({ error: null });
      mockSupabase.from.mockReturnValue({ insert: mockInsert });

      const formData = new FormData();
      formData.append('nama', '  Kelas 1 Abu Bakar  ');
      formData.append('tingkat', '1');
      formData.append('tahun_ajaran', '2026/2027');
      formData.append('wali_kelas_nama', '  Ust. Budi, M.Pd.  ');
      formData.append('kapasitas', '30');
      formData.append('urutan', '1');

      const res = await createRombelAction(formData);
      expect(res.success).toBe(true);
      expect(requireAdminSession).toHaveBeenCalled();
      expect(mockSupabase.from).toHaveBeenCalledWith('rombel');
      expect(mockInsert).toHaveBeenCalledWith({
        nama: 'Kelas 1 Abu Bakar',
        tingkat: 1,
        tahun_ajaran: '2026/2027',
        wali_kelas_nama: 'Ust. Budi, M.Pd.',
        kapasitas: 30,
        urutan: 1,
        is_active: true,
      });
      expect(revalidatePath).toHaveBeenCalledWith('/admin/siswa');
      expect(revalidatePath).toHaveBeenCalledWith('/admin');
    });

    it('supports tingkat 0 (Khusus / Lintas Tingkat) and normalizes blank wali_kelas_nama to null', async () => {
      const mockInsert = vi.fn().mockResolvedValue({ error: null });
      mockSupabase.from.mockReturnValue({ insert: mockInsert });

      const formData = new FormData();
      formData.append('nama', 'Program Tahfidz');
      formData.append('tingkat', '0');
      formData.append('tahun_ajaran', '2026/2027');
      formData.append('wali_kelas_nama', '   ');

      const res = await createRombelAction(formData);
      expect(res.success).toBe(true);
      expect(mockInsert).toHaveBeenCalledWith({
        nama: 'Program Tahfidz',
        tingkat: 0,
        tahun_ajaran: '2026/2027',
        wali_kelas_nama: null,
        kapasitas: 28,
        urutan: 0,
        is_active: true,
      });
    });

    it('returns validation error for invalid tahun_ajaran (2026/2028) without calling DB', async () => {
      const formData = new FormData();
      formData.append('nama', 'Kelas 1A');
      formData.append('tingkat', '1');
      formData.append('tahun_ajaran', '2026/2028');
      formData.append('kapasitas', '28');
      formData.append('urutan', '0');

      const res = await createRombelAction(formData);
      expect(res.success).toBe(false);
      expect(res.message).toContain('Tahun ajaran');
      expect(mockSupabase.from).not.toHaveBeenCalled();
      expect(revalidatePath).not.toHaveBeenCalled();
    });

    it('maps Postgres unique violation (23505) to friendly duplicate rombel message', async () => {
      const mockInsert = vi.fn().mockResolvedValue({
        error: { code: '23505', message: 'duplicate key value violates unique constraint' },
      });
      mockSupabase.from.mockReturnValue({ insert: mockInsert });

      const formData = new FormData();
      formData.append('nama', 'Kelas 1A');
      formData.append('tingkat', '1');
      formData.append('tahun_ajaran', '2026/2027');

      const res = await createRombelAction(formData);
      expect(res.success).toBe(false);
      expect(res.message).toBe('Rombel dengan nama dan tahun ajaran tersebut sudah ada.');
      expect(revalidatePath).not.toHaveBeenCalled();
    });
  });

  describe('updateRombelAction', () => {
    it('updates rombel fields and revalidates /admin/siswa and /admin', async () => {
      const mockMaybeSingle = vi.fn().mockResolvedValue({ data: { id: 'rombel-1' }, error: null });
      const mockSelect = vi.fn().mockReturnValue({ maybeSingle: mockMaybeSingle });
      const mockEq = vi.fn().mockReturnValue({ select: mockSelect });
      const mockUpdate = vi.fn().mockReturnValue({ eq: mockEq });
      mockSupabase.from.mockReturnValue({ update: mockUpdate });

      const formData = new FormData();
      formData.append('nama', 'Kelas 1A Unggulan');
      formData.append('tingkat', '1');
      formData.append('tahun_ajaran', '2026/2027');
      formData.append('wali_kelas_nama', 'Ust. Budi, M.Pd.');
      formData.append('kapasitas', '32');
      formData.append('urutan', '2');

      const res = await updateRombelAction('rombel-1', formData);
      expect(res.success).toBe(true);
      expect(requireAdminSession).toHaveBeenCalled();
      expect(mockSupabase.from).toHaveBeenCalledWith('rombel');
      expect(mockUpdate).toHaveBeenCalledWith({
        nama: 'Kelas 1A Unggulan',
        tingkat: 1,
        tahun_ajaran: '2026/2027',
        wali_kelas_nama: 'Ust. Budi, M.Pd.',
        kapasitas: 32,
        urutan: 2,
      });
      expect(mockEq).toHaveBeenCalledWith('id', 'rombel-1');
      expect(mockSelect).toHaveBeenCalledWith('id');
      expect(revalidatePath).toHaveBeenCalledWith('/admin/siswa');
      expect(revalidatePath).toHaveBeenCalledWith('/admin');
    });

    it('returns not-found error without revalidating when update affects zero rows', async () => {
      const mockMaybeSingle = vi.fn().mockResolvedValue({ data: null, error: null });
      const mockSelect = vi.fn().mockReturnValue({ maybeSingle: mockMaybeSingle });
      const mockEq = vi.fn().mockReturnValue({ select: mockSelect });
      const mockUpdate = vi.fn().mockReturnValue({ eq: mockEq });
      mockSupabase.from.mockReturnValue({ update: mockUpdate });

      const formData = new FormData();
      formData.append('nama', 'Kelas 1B');
      formData.append('tingkat', '1');
      formData.append('tahun_ajaran', '2026/2027');

      const res = await updateRombelAction('rombel-missing', formData);
      expect(res).toEqual({
        success: false,
        message: 'Rombel tidak ditemukan.',
      });
      expect(mockSelect).toHaveBeenCalledWith('id');
      expect(revalidatePath).not.toHaveBeenCalled();
    });

    it('maps Postgres unique violation (23505) cleanly on update', async () => {
      const mockMaybeSingle = vi.fn().mockResolvedValue({
        data: null,
        error: { code: '23505', message: 'duplicate key value violates unique constraint' },
      });
      const mockSelect = vi.fn().mockReturnValue({ maybeSingle: mockMaybeSingle });
      const mockEq = vi.fn().mockReturnValue({ select: mockSelect });
      const mockUpdate = vi.fn().mockReturnValue({ eq: mockEq });
      mockSupabase.from.mockReturnValue({ update: mockUpdate });

      const formData = new FormData();
      formData.append('nama', 'Kelas 1B');
      formData.append('tingkat', '1');
      formData.append('tahun_ajaran', '2026/2027');

      const res = await updateRombelAction('rombel-1', formData);
      expect(res.success).toBe(false);
      expect(res.message).toBe('Rombel dengan nama dan tahun ajaran tersebut sudah ada.');
      expect(revalidatePath).not.toHaveBeenCalled();
    });

    it('rejects empty rombelId without querying DB', async () => {
      const formData = new FormData();
      formData.append('nama', 'Kelas 1B');
      formData.append('tingkat', '1');
      formData.append('tahun_ajaran', '2026/2027');

      const res = await updateRombelAction('   ', formData);
      expect(res.success).toBe(false);
      expect(res.message).toBe('ID rombel tidak valid.');
      expect(mockSupabase.from).not.toHaveBeenCalled();
    });
  });

  describe('toggleArchiveRombelAction', () => {
    it('archives (is_active=false) and restores (is_active=true) a rombel and revalidates both paths', async () => {
      const mockMaybeSingle = vi.fn().mockResolvedValue({ data: { id: 'rombel-1' }, error: null });
      const mockSelect = vi.fn().mockReturnValue({ maybeSingle: mockMaybeSingle });
      const mockEq = vi.fn().mockReturnValue({ select: mockSelect });
      const mockUpdate = vi.fn().mockReturnValue({ eq: mockEq });
      mockSupabase.from.mockReturnValue({ update: mockUpdate });

      const archiveRes = await toggleArchiveRombelAction('rombel-1', false);
      expect(archiveRes.success).toBe(true);
      expect(requireAdminSession).toHaveBeenCalled();
      expect(mockSupabase.from).toHaveBeenCalledWith('rombel');
      expect(mockUpdate).toHaveBeenCalledWith({ is_active: false });
      expect(mockEq).toHaveBeenCalledWith('id', 'rombel-1');
      expect(mockSelect).toHaveBeenCalledWith('id');
      expect(revalidatePath).toHaveBeenCalledWith('/admin/siswa');
      expect(revalidatePath).toHaveBeenCalledWith('/admin');

      vi.clearAllMocks();
      const restoreRes = await toggleArchiveRombelAction('rombel-1', true);
      expect(restoreRes.success).toBe(true);
      expect(mockUpdate).toHaveBeenCalledWith({ is_active: true });
      expect(mockEq).toHaveBeenCalledWith('id', 'rombel-1');
      expect(mockSelect).toHaveBeenCalledWith('id');
      expect(revalidatePath).toHaveBeenCalledWith('/admin/siswa');
      expect(revalidatePath).toHaveBeenCalledWith('/admin');
    });

    it('returns not-found error without revalidating when archive toggle affects zero rows', async () => {
      const mockMaybeSingle = vi.fn().mockResolvedValue({ data: null, error: null });
      const mockSelect = vi.fn().mockReturnValue({ maybeSingle: mockMaybeSingle });
      const mockEq = vi.fn().mockReturnValue({ select: mockSelect });
      const mockUpdate = vi.fn().mockReturnValue({ eq: mockEq });
      mockSupabase.from.mockReturnValue({ update: mockUpdate });

      const res = await toggleArchiveRombelAction('rombel-missing', false);
      expect(res).toEqual({
        success: false,
        message: 'Rombel tidak ditemukan.',
      });
      expect(mockSelect).toHaveBeenCalledWith('id');
      expect(revalidatePath).not.toHaveBeenCalled();
    });

    it('rejects empty rombelId and unauthorized session without querying DB', async () => {
      const invalidRes = await toggleArchiveRombelAction('', false);
      expect(invalidRes.success).toBe(false);
      expect(invalidRes.message).toBe('ID rombel tidak valid.');
      expect(mockSupabase.from).not.toHaveBeenCalled();

      vi.mocked(requireAdminSession).mockRejectedValueOnce(new Error('FORBIDDEN: Admin only'));
      const unauthRes = await toggleArchiveRombelAction('rombel-1', false);
      expect(unauthRes.success).toBe(false);
      expect(unauthRes.message).toBe('FORBIDDEN: Admin only');
      expect(mockSupabase.from).not.toHaveBeenCalled();
    });
  });

  describe('deleteRombelAction', () => {
    it('rejects deletion when rombel still has 3 linked students without calling .delete()', async () => {
      const mockSiswaEq = vi.fn().mockResolvedValue({ count: 3, error: null });
      const mockSelect = vi.fn().mockReturnValue({ eq: mockSiswaEq });
      const mockDelete = vi.fn();

      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'siswa') return { select: mockSelect };
        if (table === 'rombel') return { delete: mockDelete };
        return {};
      });

      const res = await deleteRombelAction('rombel-1a');
      expect(res.success).toBe(false);
      expect(res.message).toContain('masih memiliki 3 siswa');
      expect(mockSelect).toHaveBeenCalledWith('id', { count: 'exact', head: true });
      expect(mockSiswaEq).toHaveBeenCalledWith('rombel_id', 'rombel-1a');
      expect(mockDelete).not.toHaveBeenCalled();
      expect(revalidatePath).not.toHaveBeenCalled();
    });

    it('deletes empty rombel (count === 0) and revalidates /admin/siswa and /admin', async () => {
      const mockSiswaEq = vi.fn().mockResolvedValue({ count: 0, error: null });
      const mockSelect = vi.fn().mockReturnValue({ eq: mockSiswaEq });
      const mockDeleteEq = vi.fn().mockResolvedValue({ error: null });
      const mockDelete = vi.fn().mockReturnValue({ eq: mockDeleteEq });

      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'siswa') return { select: mockSelect };
        if (table === 'rombel') return { delete: mockDelete };
        return {};
      });

      const res = await deleteRombelAction('rombel-kosong');
      expect(res.success).toBe(true);
      expect(requireAdminSession).toHaveBeenCalled();
      expect(mockDelete).toHaveBeenCalled();
      expect(mockDeleteEq).toHaveBeenCalledWith('id', 'rombel-kosong');
      expect(revalidatePath).toHaveBeenCalledWith('/admin/siswa');
      expect(revalidatePath).toHaveBeenCalledWith('/admin');
    });

    it('maps Postgres FK violation (23503) on race condition to friendly non-empty rombel error', async () => {
      const mockSiswaEq = vi.fn().mockResolvedValue({ count: 0, error: null });
      const mockSelect = vi.fn().mockReturnValue({ eq: mockSiswaEq });
      const mockDeleteEq = vi.fn().mockResolvedValue({
        error: { code: '23503', message: 'update or delete on table "rombel" violates foreign key constraint' },
      });
      const mockDelete = vi.fn().mockReturnValue({ eq: mockDeleteEq });

      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'siswa') return { select: mockSelect };
        if (table === 'rombel') return { delete: mockDelete };
        return {};
      });

      const res = await deleteRombelAction('rombel-race');
      expect(res.success).toBe(false);
      expect(res.message).toBe(
        'Rombel tidak dapat dihapus permanen karena masih memiliki siswa. Pindahkan siswa terlebih dahulu atau arsipkan rombel.'
      );
      expect(revalidatePath).not.toHaveBeenCalled();
    });
  });

  describe('assignSiswaRombelAction & archive guards', () => {
    it('rejects blank siswaId with Zod validation without calling Supabase', async () => {
      const emptyRes = await assignSiswaRombelAction('', 'rombel-1');
      expect(emptyRes).toEqual({
        success: false,
        message: 'ID siswa tidak valid.',
      });

      const whitespaceRes = await assignSiswaRombelAction('   ', null);
      expect(whitespaceRes).toEqual({
        success: false,
        message: 'ID siswa tidak valid.',
      });

      expect(requireAdminSession).toHaveBeenCalledTimes(2);
      expect(mockSupabase.from).not.toHaveBeenCalled();
      expect(revalidatePath).not.toHaveBeenCalled();
    });

    it('rejects assigning a student to an archived rombel (is_active: false)', async () => {
      const mockSiswaUpdate = vi.fn();
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'rombel') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({
                  data: { id: 'rombel-arsip', nama: 'Kelas 1 Lama', is_active: false },
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === 'siswa') {
          return { update: mockSiswaUpdate };
        }
        return {};
      });

      const res = await assignSiswaRombelAction('siswa-1', 'rombel-arsip');
      expect(res).toEqual({
        success: false,
        message: 'Rombel sudah diarsipkan dan tidak dapat menerima siswa baru.',
      });
      expect(mockSiswaUpdate).not.toHaveBeenCalled();
      expect(revalidatePath).not.toHaveBeenCalled();
    });

    it('assigns a student to an active rombel (is_active: true) and updates kelompok name', async () => {
      const mockSiswaEq = vi.fn().mockResolvedValue({ error: null });
      const mockSiswaUpdate = vi.fn().mockReturnValue({ eq: mockSiswaEq });

      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'rombel') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({
                  data: { id: 'rombel-1', nama: 'Kelas 1A', is_active: true },
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === 'siswa') {
          return { update: mockSiswaUpdate };
        }
        return {};
      });

      const res = await assignSiswaRombelAction('siswa-1', 'rombel-1');
      expect(res.success).toBe(true);
      expect(mockSiswaUpdate).toHaveBeenCalledWith({
        rombel_id: 'rombel-1',
        kelompok: 'Kelas 1A',
      });
      expect(mockSiswaEq).toHaveBeenCalledWith('id', 'siswa-1');
      expect(revalidatePath).toHaveBeenCalledWith('/admin/siswa');
      expect(revalidatePath).toHaveBeenCalledWith('/admin');
    });

    it('allows unassigning student (rombelId=null) and rejects missing rombel', async () => {
      const mockSiswaEq = vi.fn().mockResolvedValue({ error: null });
      const mockSiswaUpdate = vi.fn().mockReturnValue({ eq: mockSiswaEq });

      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'siswa') return { update: mockSiswaUpdate };
        if (table === 'rombel') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({ data: null, error: null }),
              }),
            }),
          };
        }
        return {};
      });

      const unassignRes = await assignSiswaRombelAction('siswa-1', null);
      expect(unassignRes.success).toBe(true);
      expect(mockSiswaUpdate).toHaveBeenCalledWith({ rombel_id: null, kelompok: null });

      vi.clearAllMocks();
      const missingRes = await assignSiswaRombelAction('siswa-1', 'rombel-missing');
      expect(missingRes).toEqual({
        success: false,
        message: 'Rombel tidak ditemukan.',
      });
    });

    it('rejects createSiswaAction when target rombel is archived and succeeds when active', async () => {
      const mockSiswaInsert = vi.fn().mockResolvedValue({ error: null });
      let isActive = false;

      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'rombel') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({
                  data: { id: 'rombel-arsip', nama: 'Kelas 1 Lama', is_active: isActive },
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === 'siswa') {
          return { insert: mockSiswaInsert };
        }
        return {};
      });

      const archivedFd = new FormData();
      archivedFd.append('nama_lengkap', 'Ahmad');
      archivedFd.append('rombel_id', 'rombel-arsip');
      archivedFd.append('tanggal_lahir', '2019-05-01');

      const rejected = await createSiswaAction(archivedFd);
      expect(rejected).toEqual({
        success: false,
        message: 'Rombel sudah diarsipkan dan tidak dapat menerima siswa baru.',
      });
      expect(mockSiswaInsert).not.toHaveBeenCalled();

      isActive = true;
      const activeFd = new FormData();
      activeFd.append('nama_lengkap', 'Ahmad');
      activeFd.append('rombel_id', 'rombel-arsip');
      activeFd.append('tanggal_lahir', '2019-05-01');

      const accepted = await createSiswaAction(activeFd);
      expect(accepted.success).toBe(true);
      expect(mockSiswaInsert).toHaveBeenCalledWith({
        nama_lengkap: 'Ahmad',
        tanggal_lahir: '2019-05-01',
        rombel_id: 'rombel-arsip',
        kelompok: 'Kelas 1 Lama',
      });
      expect(revalidatePath).toHaveBeenCalledWith('/admin/siswa');
      expect(revalidatePath).toHaveBeenCalledWith('/admin');
    });

    it('rejects importSiswaFromPendaftarAction when target rombel is archived and succeeds when active', async () => {
      const mockSiswaInsert = vi.fn().mockResolvedValue({ error: null });
      let isActive = false;

      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'pendaftar') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({
                  data: {
                    id: 'pend-1',
                    nama_lengkap: 'Siti Aminah',
                    tanggal_lahir: '2019-03-10',
                    status_pendaftaran: 'Diterima',
                    diterima_di_kelas: 'Kelas 1A',
                  },
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === 'siswa') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
              }),
            }),
            insert: mockSiswaInsert,
          };
        }
        if (table === 'rombel') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({
                  data: { id: 'rombel-arsip', nama: 'Kelas 1 Lama', is_active: isActive },
                  error: null,
                }),
              }),
            }),
          };
        }
        return {};
      });

      const archivedFd = new FormData();
      archivedFd.append('pendaftar_id', 'pend-1');
      archivedFd.append('rombel_id', 'rombel-arsip');

      const rejected = await importSiswaFromPendaftarAction(archivedFd);
      expect(rejected).toEqual({
        success: false,
        message: 'Rombel sudah diarsipkan dan tidak dapat menerima siswa baru.',
      });
      expect(mockSiswaInsert).not.toHaveBeenCalled();

      isActive = true;
      const activeFd = new FormData();
      activeFd.append('pendaftar_id', 'pend-1');
      activeFd.append('rombel_id', 'rombel-arsip');

      const accepted = await importSiswaFromPendaftarAction(activeFd);
      expect(accepted.success).toBe(true);
      expect(mockSiswaInsert).toHaveBeenCalledWith({
        nama_lengkap: 'Siti Aminah',
        tanggal_lahir: '2019-03-10',
        rombel_id: 'rombel-arsip',
        kelompok: 'Kelas 1 Lama',
        pendaftar_asli_id: 'pend-1',
      });
      expect(revalidatePath).toHaveBeenCalledWith('/admin/siswa');
      expect(revalidatePath).toHaveBeenCalledWith('/admin');
    });
  });

  describe('searchParentProfilesAction', () => {
    it('searches parent profiles by name or email with linked children count', async () => {
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            or: vi.fn().mockReturnValue({
              limit: vi.fn().mockResolvedValue({
                data: [
                  {
                    id: 'parent-1',
                    nama_lengkap: 'Bambang Sutrisno',
                    role: 'orang_tua',
                    siswa: [{ id: 'siswa-1', nama_lengkap: 'Fatimah' }],
                  },
                ],
                error: null,
              }),
            }),
          }),
        }),
      });

      const res = await searchParentProfilesAction('Bambang');
      expect(res.success).toBe(true);
      expect(res.data).toHaveLength(1);
      expect(res.data[0].nama_lengkap).toBe('Bambang Sutrisno');
    });
  });

  describe('linkExistingParentAccountAction', () => {
    it('links an existing parent profile to a student (supporting multi-child)', async () => {
      const mockUpdate = vi.fn().mockReturnValue({
        eq: vi.fn().mockResolvedValue({ error: null }),
      });
      mockAdminSupabase.from.mockReturnValue({ update: mockUpdate });

      const res = await linkExistingParentAccountAction('siswa-2', 'parent-1');
      expect(res.success).toBe(true);
      expect(mockAdminSupabase.from).toHaveBeenCalledWith('siswa');
      expect(mockUpdate).toHaveBeenCalledWith({ profile_orang_tua_id: 'parent-1' });
    });
  });

  describe('unlinkParentAccountAction', () => {
    it('removes parent profile association from a student', async () => {
      const mockUpdate = vi.fn().mockReturnValue({
        eq: vi.fn().mockResolvedValue({ error: null }),
      });
      mockAdminSupabase.from.mockReturnValue({ update: mockUpdate });

      const res = await unlinkParentAccountAction('siswa-2');
      expect(res.success).toBe(true);
      expect(mockAdminSupabase.from).toHaveBeenCalledWith('siswa');
      expect(mockUpdate).toHaveBeenCalledWith({ profile_orang_tua_id: null });
    });
  });
});
