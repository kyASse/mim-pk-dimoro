import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as guardModule from '@/lib/auth/guard';

vi.mock('@/lib/auth/guard', () => ({
  requireAdminSession: vi.fn(),
  requireAuthenticatedUser: vi.fn(),
}));

describe('Security Actions: Admin Server Actions Guard Verification', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('updateStatusPendaftaran should reject if requireAdminSession throws', async () => {
    (guardModule.requireAdminSession as unknown as ReturnType<typeof vi.fn>).mockRejectedValue(new Error('FORBIDDEN'));
    const { updateStatusPendaftaran } = await import('@/app/admin/pendaftar/actions');

    const res = await updateStatusPendaftaran('p-1', 'Diterima');
    expect(res.success).toBe(false);
    expect(res.message).toContain('FORBIDDEN');
  });

  it('rombel CRUD actions should reject if requireAdminSession throws', async () => {
    (guardModule.requireAdminSession as unknown as ReturnType<typeof vi.fn>).mockRejectedValue(new Error('UNAUTHORIZED'));
    const {
      createRombelAction,
      updateRombelAction,
      toggleArchiveRombelAction,
      deleteRombelAction,
    } = await import('@/app/admin/siswa/actions');

    const formData = new FormData();
    formData.append('nama', 'Kelas 1A');
    formData.append('tingkat', '1');
    formData.append('tahun_ajaran', '2026/2027');
    formData.append('kapasitas', '28');
    formData.append('urutan', '1');

    const createRes = await createRombelAction(formData);
    expect(createRes.success).toBe(false);
    expect(createRes.message).toContain('UNAUTHORIZED');

    const updateRes = await updateRombelAction('rombel-1', formData);
    expect(updateRes.success).toBe(false);
    expect(updateRes.message).toContain('UNAUTHORIZED');

    const archiveRes = await toggleArchiveRombelAction('rombel-1', false);
    expect(archiveRes.success).toBe(false);
    expect(archiveRes.message).toContain('UNAUTHORIZED');

    const deleteRes = await deleteRombelAction('rombel-1');
    expect(deleteRes.success).toBe(false);
    expect(deleteRes.message).toContain('UNAUTHORIZED');
  });

  it('createTestimoniAction should reject if requireAdminSession throws', async () => {
    (guardModule.requireAdminSession as unknown as ReturnType<typeof vi.fn>).mockRejectedValue(new Error('FORBIDDEN'));
    const { createTestimoniAction } = await import('@/app/admin/testimoni/actions');

    const formData = new FormData();
    formData.append('nama_orang_tua', 'Ahmad');
    formData.append('isi_testimoni', 'Bagus');
    const res = await createTestimoniAction(formData);
    expect(res.success).toBe(false);
    expect(res.message).toContain('FORBIDDEN');
  });
});
