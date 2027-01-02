import { describe, it, expect, vi, beforeEach } from 'vitest';
import { revalidatePath } from 'next/cache';
import { requireAdminSession } from '@/lib/auth/guard';
import { recordAuditLog } from '@/lib/auth/guards';
import { SISWA_IMPORT_ALLOWED_ROLES } from '@/lib/validations/siswa';
import {
  createRombelAction,
  updateRombelAction,
  toggleArchiveRombelAction,
  deleteRombelAction,
  assignSiswaRombelAction,
  createSiswaAction,
  updateSiswaAction,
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

vi.mock('@/lib/auth/guards', () => ({
  recordAuditLog: vi.fn().mockResolvedValue({ success: true }),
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
        nisn: null,
        nik: null,
        nis_lokal: null,
        jenis_kelamin: null,
        tempat_lahir: null,
        nama_ayah: null,
        nama_ibu: null,
        nomor_telepon_ortu: null,
        alamat: null,
        status_siswa: 'aktif',
        tahun_masuk: null,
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
                    nomor_induk: null,
                    jenis_kelamin: null,
                    tempat_lahir: null,
                    nama_ayah_kandung: null,
                    nama_ibu_kandung: null,
                    nomor_telepon: null,
                    alamat_lengkap: null,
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
        nik: null,
        nis_lokal: null,
        jenis_kelamin: null,
        tempat_lahir: null,
        nama_ayah: null,
        nama_ibu: null,
        nomor_telepon_ortu: null,
        alamat: null,
        status_siswa: 'aktif',
      });
      expect(revalidatePath).toHaveBeenCalledWith('/admin/siswa');
      expect(revalidatePath).toHaveBeenCalledWith('/admin');
    });
  });

  describe('createSiswaAction (EMIS fields & validation)', () => {
    it('inserts full EMIS fields cleanly when valid', async () => {
      const mockSiswaInsert = vi.fn().mockResolvedValue({ error: null });
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'rombel') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({
                  data: { id: 'rombel-1a', nama: 'Kelas 1A', is_active: true },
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

      const fd = new FormData();
      fd.append('nama_lengkap', '  Fatimah Zahra  ');
      fd.append('tanggal_lahir', '2019-08-20');
      fd.append('rombel_id', 'rombel-1a');
      fd.append('nisn', '0123456789');
      fd.append('nik', '3315012008190001');
      fd.append('nis_lokal', '2026/001');
      fd.append('jenis_kelamin', 'P');
      fd.append('tempat_lahir', '  Grobogan  ');
      fd.append('nama_ayah', '  Bambang  ');
      fd.append('nama_ibu', '  Aminah  ');
      fd.append('nomor_telepon_ortu', '081234567890');
      fd.append('alamat', '  Jl. Raya Dimoro No. 1  ');
      fd.append('status_siswa', 'aktif');
      fd.append('tahun_masuk', '2026');

      const res = await createSiswaAction(fd);
      expect(res.success).toBe(true);
      expect(mockSiswaInsert).toHaveBeenCalledWith({
        nama_lengkap: 'Fatimah Zahra',
        tanggal_lahir: '2019-08-20',
        rombel_id: 'rombel-1a',
        kelompok: 'Kelas 1A',
        nisn: '0123456789',
        nik: '3315012008190001',
        nis_lokal: '2026/001',
        jenis_kelamin: 'P',
        tempat_lahir: 'Grobogan',
        nama_ayah: 'Bambang',
        nama_ibu: 'Aminah',
        nomor_telepon_ortu: '081234567890',
        alamat: 'Jl. Raya Dimoro No. 1',
        status_siswa: 'aktif',
        tahun_masuk: 2026,
      });
      expect(revalidatePath).toHaveBeenCalledWith('/admin/siswa');
      expect(revalidatePath).toHaveBeenCalledWith('/admin');
    });

    it('rejects invalid NISN without hitting DB and maps DB 23505 to friendly message', async () => {
      const invalidFd = new FormData();
      invalidFd.append('nama_lengkap', 'Fatimah Zahra');
      invalidFd.append('nisn', '12345');

      const invalidRes = await createSiswaAction(invalidFd);
      expect(invalidRes.success).toBe(false);
      expect(invalidRes.message).toContain('NISN');
      expect(mockSupabase.from).not.toHaveBeenCalled();

      const mockSiswaInsert = vi.fn().mockResolvedValue({
        error: { code: '23505', message: 'duplicate key value violates unique constraint' },
      });
      mockSupabase.from.mockReturnValue({ insert: mockSiswaInsert });

      const dupFd = new FormData();
      dupFd.append('nama_lengkap', 'Fatimah Zahra');
      dupFd.append('nisn', '0123456789');

      const dupRes = await createSiswaAction(dupFd);
      expect(dupRes).toEqual({
        success: false,
        message: 'NISN sudah terdaftar pada siswa lain.',
      });
      expect(revalidatePath).not.toHaveBeenCalled();
    });
  });

  describe('updateSiswaAction', () => {
    const EXISTING_SISWA_ROW = {
      id: 'siswa-1',
      nama_lengkap: 'Fatimah Zahra',
      tanggal_lahir: '2019-08-20',
      kelompok: 'Kelas 1A',
      rombel_id: 'rombel-1a',
      nisn: '0123456789',
      nik: '3315012008190001',
      nis_lokal: '2026/001',
      jenis_kelamin: 'P',
      tempat_lahir: 'Grobogan',
      nama_ayah: 'Bambang',
      nama_ibu: 'Aminah',
      nomor_telepon_ortu: '081234567890',
      alamat: 'Dimoro',
      status_siswa: 'aktif',
      tahun_masuk: 2026,
    };

    it('requires SISWA_IMPORT_ALLOWED_ROLES, syncs kelompok from active rombel, records audit log with oldData, and revalidates routes', async () => {
      const mockFetchMaybeSingle = vi.fn().mockResolvedValue({
        data: EXISTING_SISWA_ROW,
        error: null,
      });
      const mockMaybeSingle = vi.fn().mockResolvedValue({ data: { id: 'siswa-1' }, error: null });
      const mockSelect = vi.fn().mockReturnValue({ maybeSingle: mockMaybeSingle });
      const mockEq = vi.fn().mockReturnValue({ select: mockSelect });
      const mockUpdate = vi.fn().mockReturnValue({ eq: mockEq });

      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'rombel') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({
                  data: { id: 'rombel-2a', nama: 'Kelas 2A', is_active: true },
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
                maybeSingle: mockFetchMaybeSingle,
              }),
            }),
            update: mockUpdate,
          };
        }
        return {};
      });

      const fd = new FormData();
      fd.append('nama_lengkap', '  Fatimah Zahra Update  ');
      fd.append('tanggal_lahir', '2019-08-20');
      fd.append('rombel_id', 'rombel-2a');
      fd.append('nisn', '0123456789');
      fd.append('nik', '3315012008190001');
      fd.append('nis_lokal', '2026/001');
      fd.append('jenis_kelamin', 'P');
      fd.append('tempat_lahir', 'Grobogan');
      fd.append('nama_ayah', 'Bambang');
      fd.append('nama_ibu', 'Aminah');
      fd.append('nomor_telepon_ortu', '081234567890');
      fd.append('alamat', 'Dimoro');
      fd.append('status_siswa', 'mutasi');
      fd.append('tahun_masuk', '2026');

      const res = await updateSiswaAction('siswa-1', fd);
      expect(res.success).toBe(true);
      expect(requireAdminSession).toHaveBeenCalledWith(SISWA_IMPORT_ALLOWED_ROLES);
      expect(mockUpdate).toHaveBeenCalledWith({
        nama_lengkap: 'Fatimah Zahra Update',
        tanggal_lahir: '2019-08-20',
        rombel_id: 'rombel-2a',
        kelompok: 'Kelas 2A',
        nisn: '0123456789',
        nik: '3315012008190001',
        nis_lokal: '2026/001',
        jenis_kelamin: 'P',
        tempat_lahir: 'Grobogan',
        nama_ayah: 'Bambang',
        nama_ibu: 'Aminah',
        nomor_telepon_ortu: '081234567890',
        alamat: 'Dimoro',
        status_siswa: 'mutasi',
        tahun_masuk: 2026,
      });
      expect(mockEq).toHaveBeenCalledWith('id', 'siswa-1');
      expect(mockSelect).toHaveBeenCalledWith('id');
      expect(recordAuditLog).toHaveBeenCalledWith(
        mockSupabase,
        expect.objectContaining({
          userId: 'admin-1',
          tableName: 'siswa',
          action: 'UPDATE',
          recordId: 'siswa-1',
          oldData: EXISTING_SISWA_ROW,
        }),
      );
      expect(revalidatePath).toHaveBeenCalledWith('/admin/siswa');
      expect(revalidatePath).toHaveBeenCalledWith('/admin');
    });

    it('allows editing status_siswa/nisn while keeping an unchanged archived rombel_id without rejecting', async () => {
      const archivedExisting = {
        ...EXISTING_SISWA_ROW,
        rombel_id: 'rombel-arsip',
        kelompok: 'Kelas 6 Arsip 2024/2025',
      };
      const mockRombelLookup = vi.fn();
      const mockMaybeSingle = vi.fn().mockResolvedValue({ data: { id: 'siswa-1' }, error: null });
      const mockSelect = vi.fn().mockReturnValue({ maybeSingle: mockMaybeSingle });
      const mockEq = vi.fn().mockReturnValue({ select: mockSelect });
      const mockUpdate = vi.fn().mockReturnValue({ eq: mockEq });

      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'rombel') {
          mockRombelLookup();
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({
                  data: { id: 'rombel-arsip', nama: 'Kelas 6 Arsip 2024/2025', is_active: false },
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
                maybeSingle: vi.fn().mockResolvedValue({ data: archivedExisting, error: null }),
              }),
            }),
            update: mockUpdate,
          };
        }
        return {};
      });

      const fd = new FormData();
      fd.append('nama_lengkap', 'Fatimah Zahra');
      fd.append('rombel_id', 'rombel-arsip');
      fd.append('nisn', '9876543210');
      fd.append('status_siswa', 'lulus');

      const res = await updateSiswaAction('siswa-1', fd);
      expect(res.success).toBe(true);
      expect(mockRombelLookup).not.toHaveBeenCalled();
      expect(mockUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          rombel_id: 'rombel-arsip',
          kelompok: 'Kelas 6 Arsip 2024/2025',
          nisn: '9876543210',
          status_siswa: 'lulus',
        }),
      );
      expect(recordAuditLog).toHaveBeenCalledWith(
        mockSupabase,
        expect.objectContaining({
          userId: 'admin-1',
          tableName: 'siswa',
          action: 'UPDATE',
          recordId: 'siswa-1',
          oldData: archivedExisting,
        }),
      );
      expect(revalidatePath).toHaveBeenCalledWith('/admin/siswa');
      expect(revalidatePath).toHaveBeenCalledWith('/admin');
    });

    it('clears kelompok when rombel_id is null and still succeeds if recordAuditLog throws', async () => {
      vi.mocked(recordAuditLog).mockRejectedValueOnce(new Error('audit down'));
      const mockMaybeSingle = vi.fn().mockResolvedValue({ data: { id: 'siswa-1' }, error: null });
      const mockSelect = vi.fn().mockReturnValue({ maybeSingle: mockMaybeSingle });
      const mockEq = vi.fn().mockReturnValue({ select: mockSelect });
      const mockUpdate = vi.fn().mockReturnValue({ eq: mockEq });
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({ data: EXISTING_SISWA_ROW, error: null }),
          }),
        }),
        update: mockUpdate,
      });

      const fd = new FormData();
      fd.append('nama_lengkap', 'Fatimah');
      fd.append('rombel_id', 'NONE');

      const res = await updateSiswaAction('siswa-1', fd);
      expect(res.success).toBe(true);
      expect(mockUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          rombel_id: null,
          kelompok: null,
          status_siswa: 'aktif',
        }),
      );
      expect(revalidatePath).toHaveBeenCalledWith('/admin/siswa');
      expect(revalidatePath).toHaveBeenCalledWith('/admin');
    });

    it('rejects changing to archived rombel, empty siswaId, not-found row, fetch error, and maps 23505', async () => {
      const fd = new FormData();
      fd.append('nama_lengkap', 'Fatimah');

      const emptyRes = await updateSiswaAction('   ', fd);
      expect(emptyRes).toEqual({ success: false, message: 'ID siswa tidak valid.' });
      expect(mockSupabase.from).not.toHaveBeenCalled();

      // Fetch error
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({
              data: null,
              error: { message: 'db read failure' },
            }),
          }),
        }),
      });
      const fetchErrRes = await updateSiswaAction('siswa-1', fd);
      expect(fetchErrRes).toEqual({ success: false, message: 'db read failure' });
      expect(recordAuditLog).not.toHaveBeenCalled();
      expect(revalidatePath).not.toHaveBeenCalled();

      // Changing to archived rombel
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'siswa') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({ data: EXISTING_SISWA_ROW, error: null }),
              }),
            }),
          };
        }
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
        return {};
      });
      const archivedFd = new FormData();
      archivedFd.append('nama_lengkap', 'Fatimah');
      archivedFd.append('rombel_id', 'rombel-arsip');

      const archivedRes = await updateSiswaAction('siswa-1', archivedFd);
      expect(archivedRes).toEqual({
        success: false,
        message: 'Rombel sudah diarsipkan dan tidak dapat menerima siswa baru.',
      });

      // Not found
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
          }),
        }),
      });
      const nfRes = await updateSiswaAction('siswa-missing', fd);
      expect(nfRes).toEqual({
        success: false,
        message: 'Data siswa tidak ditemukan.',
      });
      expect(recordAuditLog).not.toHaveBeenCalled();
      expect(revalidatePath).not.toHaveBeenCalled();

      // 23505 duplicate NISN
      const mockDup = vi.fn().mockResolvedValue({
        data: null,
        error: { code: '23505', message: 'duplicate key value' },
      });
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({ data: EXISTING_SISWA_ROW, error: null }),
          }),
        }),
        update: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            select: vi.fn().mockReturnValue({ maybeSingle: mockDup }),
          }),
        }),
      });
      const dupRes = await updateSiswaAction('siswa-1', fd);
      expect(dupRes).toEqual({
        success: false,
        message: 'NISN sudah terdaftar pada siswa lain.',
      });
      expect(revalidatePath).not.toHaveBeenCalled();
    });
  });

  describe('importSiswaFromPendaftarAction (EMIS mapping)', () => {
    it('copies 16-digit nomor_induk to nik and normalizes Laki-laki + parent/address fields', async () => {
      const mockSelectPendaftar = vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({
            data: {
              id: 'pend-nik',
              nama_lengkap: 'Muhammad Ali',
              tanggal_lahir: '2019-01-15',
              status_pendaftaran: 'Diterima',
              diterima_di_kelas: 'Kelas 1A',
              nomor_induk: ' 3315011501190002 ',
              jenis_kelamin: 'Laki-laki',
              tempat_lahir: ' Grobogan ',
              nama_ayah_kandung: ' Hasan ',
              nama_ibu_kandung: ' Fatimah ',
              nomor_telepon: ' 08123456789 ',
              alamat_lengkap: ' Ds. Dimoro ',
            },
            error: null,
          }),
        }),
      });
      const mockSiswaInsert = vi.fn().mockResolvedValue({ error: null });

      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'pendaftar') return { select: mockSelectPendaftar };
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
        return {};
      });

      const fd = new FormData();
      fd.append('pendaftar_id', 'pend-nik');

      const res = await importSiswaFromPendaftarAction(fd);
      expect(res.success).toBe(true);
      expect(mockSelectPendaftar).toHaveBeenCalledWith(
        'id, nama_lengkap, tanggal_lahir, status_pendaftaran, diterima_di_kelas, nomor_induk, jenis_kelamin, tempat_lahir, nama_ayah_kandung, nama_ibu_kandung, nomor_telepon, alamat_lengkap',
      );
      expect(mockSiswaInsert).toHaveBeenCalledWith({
        nama_lengkap: 'Muhammad Ali',
        tanggal_lahir: '2019-01-15',
        rombel_id: null,
        kelompok: 'Kelas 1A',
        pendaftar_asli_id: 'pend-nik',
        nik: '3315011501190002',
        nis_lokal: null,
        jenis_kelamin: 'L',
        tempat_lahir: 'Grobogan',
        nama_ayah: 'Hasan',
        nama_ibu: 'Fatimah',
        nomor_telepon_ortu: '08123456789',
        alamat: 'Ds. Dimoro',
        status_siswa: 'aktif',
      });
    });

    it('copies non-16-digit nomor_induk (truncated to 40 chars) to nis_lokal and invalid gender to null', async () => {
      const mockSiswaInsert = vi.fn().mockResolvedValue({ error: null });
      const longNomorInduk = `NIS-${'1'.repeat(45)}`;

      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'pendaftar') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({
                  data: {
                    id: 'pend-nis',
                    nama_lengkap: 'Aisyah',
                    tanggal_lahir: '2019-02-20',
                    status_pendaftaran: 'Akun Dibuat',
                    diterima_di_kelas: 'Kelas 1B',
                    nomor_induk: longNomorInduk,
                    jenis_kelamin: 'Tidak diketahui',
                    tempat_lahir: '   ',
                    nama_ayah_kandung: '',
                    nama_ibu_kandung: 'Khadijah',
                    nomor_telepon: '   ',
                    alamat_lengkap: null,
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
        return {};
      });

      const fd = new FormData();
      fd.append('pendaftar_id', 'pend-nis');

      const res = await importSiswaFromPendaftarAction(fd);
      expect(res.success).toBe(true);
      expect(mockSiswaInsert).toHaveBeenCalledWith({
        nama_lengkap: 'Aisyah',
        tanggal_lahir: '2019-02-20',
        rombel_id: null,
        kelompok: 'Kelas 1B',
        pendaftar_asli_id: 'pend-nis',
        nik: null,
        nis_lokal: longNomorInduk.slice(0, 40),
        jenis_kelamin: null,
        tempat_lahir: null,
        nama_ayah: null,
        nama_ibu: 'Khadijah',
        nomor_telepon_ortu: null,
        alamat: null,
        status_siswa: 'aktif',
      });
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
