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

  it('master_kategori mutation actions should reject unauthorized/non-manager roles and require KATEGORI_ALLOWED_ROLES', async () => {
    const { KATEGORI_ALLOWED_ROLES } = await import('@/lib/constants/kategori');
    const {
      listCategoriesAction,
      createCategoryAction,
      updateCategoryAction,
      toggleCategoryActiveAction,
      deleteCategoryAction,
    } = await import('@/app/admin/actions/kategori');

    expect(KATEGORI_ALLOWED_ROLES).toEqual(['super_admin', 'admin', 'admin_tu']);
    const disallowedRoles = [
      'guru_mapel',
      'wali_kelas',
      'bendahara',
      'kepala_madrasah',
      'orang_tua',
    ] as const;
    for (const disallowedRole of disallowedRoles) {
      expect(KATEGORI_ALLOWED_ROLES).not.toContain(disallowedRole);
    }

    const mockRequireAdmin = guardModule.requireAdminSession as unknown as ReturnType<typeof vi.fn>;

    for (const disallowedRole of disallowedRoles) {
      mockRequireAdmin.mockRejectedValue(
        new Error(
          `FORBIDDEN: Role '${disallowedRole}' does not possess required administrative privileges`,
        ),
      );

      const createRes = await createCategoryAction({
        modul: 'galeri',
        nama: 'Kegiatan Baru',
        color_token: 'emerald',
      });
      expect(createRes.success).toBe(false);
      expect(createRes.message).toContain('FORBIDDEN');
      expect(mockRequireAdmin).toHaveBeenLastCalledWith(KATEGORI_ALLOWED_ROLES);

      const updateRes = await updateCategoryAction({
        id: 'kat-1',
        modul: 'galeri',
        nama: 'Kegiatan Ubah',
      });
      expect(updateRes.success).toBe(false);
      expect(updateRes.message).toContain('FORBIDDEN');
      expect(mockRequireAdmin).toHaveBeenLastCalledWith(KATEGORI_ALLOWED_ROLES);

      const toggleRes = await toggleCategoryActiveAction({
        id: 'kat-1',
        modul: 'prestasi',
        is_active: false,
      });
      expect(toggleRes.success).toBe(false);
      expect(toggleRes.message).toContain('FORBIDDEN');
      expect(mockRequireAdmin).toHaveBeenLastCalledWith(KATEGORI_ALLOWED_ROLES);

      const deleteRes = await deleteCategoryAction({
        id: 'kat-1',
        modul: 'ruang_perspektif',
      });
      expect(deleteRes.success).toBe(false);
      expect(deleteRes.message).toContain('FORBIDDEN');
      expect(mockRequireAdmin).toHaveBeenLastCalledWith(KATEGORI_ALLOWED_ROLES);
    }

    mockRequireAdmin.mockRejectedValue(
      new Error('UNAUTHORIZED: Session invalid or expired'),
    );
    const unauthCreateRes = await createCategoryAction({
      modul: 'berita',
      nama: 'Kegiatan Unauth',
    });
    expect(unauthCreateRes.success).toBe(false);
    expect(unauthCreateRes.message).toContain('UNAUTHORIZED');
    expect(mockRequireAdmin).toHaveBeenLastCalledWith(KATEGORI_ALLOWED_ROLES);

    const listRes = await listCategoriesAction('galeri');
    expect(listRes.success).toBe(false);
    expect(listRes.message).toContain('UNAUTHORIZED');
    expect(mockRequireAdmin).toHaveBeenLastCalledWith();
  });

  it('kalender_akademik mutation actions should reject unauthorized/non-manager roles and require KATEGORI_ALLOWED_ROLES', async () => {
    const { KATEGORI_ALLOWED_ROLES } = await import('@/lib/constants/kategori');
    const {
      createKegiatanAction,
      updateKegiatanAction,
      deleteKegiatanAction,
    } = await import('@/app/admin/kalender/actions');

    const disallowedRoles = [
      'guru_mapel',
      'wali_kelas',
      'bendahara',
      'kepala_madrasah',
      'orang_tua',
    ] as const;

    const formData = new FormData();
    formData.append('judul', 'Rapat Guru');
    formData.append('tanggal', '2026-08-20');
    formData.append('kategori', 'Kegiatan Sekolah');

    const mockRequireAdmin = guardModule.requireAdminSession as unknown as ReturnType<typeof vi.fn>;

    for (const disallowedRole of disallowedRoles) {
      mockRequireAdmin.mockRejectedValue(
        new Error(
          `FORBIDDEN: Role '${disallowedRole}' does not possess required administrative privileges`,
        ),
      );

      const createRes = await createKegiatanAction({}, formData);
      expect(createRes.success).toBe(false);
      expect(createRes.message).toContain('FORBIDDEN');
      expect(mockRequireAdmin).toHaveBeenLastCalledWith(KATEGORI_ALLOWED_ROLES);

      const updateRes = await updateKegiatanAction(1, {}, formData);
      expect(updateRes.success).toBe(false);
      expect(updateRes.message).toContain('FORBIDDEN');
      expect(mockRequireAdmin).toHaveBeenLastCalledWith(KATEGORI_ALLOWED_ROLES);

      const deleteRes = await deleteKegiatanAction(1);
      expect(deleteRes.success).toBe(false);
      expect(deleteRes.message).toContain('FORBIDDEN');
      expect(mockRequireAdmin).toHaveBeenLastCalledWith(KATEGORI_ALLOWED_ROLES);
    }

    mockRequireAdmin.mockRejectedValue(
      new Error('UNAUTHORIZED: Session invalid or expired'),
    );

    const unauthCreateRes = await createKegiatanAction({}, formData);
    expect(unauthCreateRes.success).toBe(false);
    expect(unauthCreateRes.message).toContain('UNAUTHORIZED');
    expect(mockRequireAdmin).toHaveBeenLastCalledWith(KATEGORI_ALLOWED_ROLES);

    const unauthUpdateRes = await updateKegiatanAction(1, {}, formData);
    expect(unauthUpdateRes.success).toBe(false);
    expect(unauthUpdateRes.message).toContain('UNAUTHORIZED');
    expect(mockRequireAdmin).toHaveBeenLastCalledWith(KATEGORI_ALLOWED_ROLES);

    const unauthDeleteRes = await deleteKegiatanAction(1);
    expect(unauthDeleteRes.success).toBe(false);
    expect(unauthDeleteRes.message).toContain('UNAUTHORIZED');
    expect(mockRequireAdmin).toHaveBeenLastCalledWith(KATEGORI_ALLOWED_ROLES);
  });

  it('siswa bulk import actions should reject unauthorized/non-manager roles and require SISWA_IMPORT_ALLOWED_ROLES', async () => {
    const { SISWA_IMPORT_ALLOWED_ROLES } = await import('@/lib/validations/siswa');
    const {
      dryRunImportSiswaAction,
      prepareImportRombelsAction,
      commitImportSiswaBatchAction,
    } = await import('@/app/admin/siswa/import-actions');

    expect(SISWA_IMPORT_ALLOWED_ROLES).toEqual(['super_admin', 'admin', 'admin_tu']);
    const disallowedRoles = [
      'guru_mapel',
      'wali_kelas',
      'bendahara',
      'kepala_madrasah',
      'orang_tua',
    ] as const;
    for (const disallowedRole of disallowedRoles) {
      expect(SISWA_IMPORT_ALLOWED_ROLES).not.toContain(disallowedRole);
    }

    const mockRequireAdmin = guardModule.requireAdminSession as unknown as ReturnType<typeof vi.fn>;

    for (const disallowedRole of disallowedRoles) {
      mockRequireAdmin.mockRejectedValue(
        new Error(
          `FORBIDDEN: Role '${disallowedRole}' does not possess required administrative privileges`,
        ),
      );

      const dryRes = await dryRunImportSiswaAction({
        tahunAjaran: '2026/2027',
        rows: [{ rowNumber: 2, raw: { nama_lengkap: 'Ahmad' } }],
      });
      expect(dryRes.success).toBe(false);
      expect(dryRes.message).toContain('FORBIDDEN');
      expect(mockRequireAdmin).toHaveBeenLastCalledWith(SISWA_IMPORT_ALLOWED_ROLES);

      const prepRes = await prepareImportRombelsAction({
        tahunAjaran: '2026/2027',
        rombelsToCreate: [{ rawName: 'Kelas 1C', nama: 'Kelas 1C', tingkat: 1 }],
      });
      expect(prepRes.success).toBe(false);
      expect(prepRes.message).toContain('FORBIDDEN');
      expect(mockRequireAdmin).toHaveBeenLastCalledWith(SISWA_IMPORT_ALLOWED_ROLES);

      const commitRes = await commitImportSiswaBatchAction({
        tahunAjaran: '2026/2027',
        duplicateStrategy: 'skip',
        importSessionId: 'sess-sec-1',
        chunkIndex: 1,
        totalChunks: 1,
        rows: [{ rowNumber: 2, raw: { nama_lengkap: 'Ahmad' } }],
      });
      expect(commitRes.success).toBe(false);
      expect(commitRes.message).toContain('FORBIDDEN');
      expect(mockRequireAdmin).toHaveBeenLastCalledWith(SISWA_IMPORT_ALLOWED_ROLES);
    }

    mockRequireAdmin.mockRejectedValue(
      new Error('UNAUTHORIZED: Session invalid or expired'),
    );

    const unauthDryRes = await dryRunImportSiswaAction({
      tahunAjaran: '2026/2027',
      rows: [{ rowNumber: 2, raw: { nama_lengkap: 'Ahmad' } }],
    });
    expect(unauthDryRes.success).toBe(false);
    expect(unauthDryRes.message).toContain('UNAUTHORIZED');
    expect(mockRequireAdmin).toHaveBeenLastCalledWith(SISWA_IMPORT_ALLOWED_ROLES);

    const unauthPrepRes = await prepareImportRombelsAction({
      tahunAjaran: '2026/2027',
      rombelsToCreate: [{ rawName: 'Kelas 1C', nama: 'Kelas 1C', tingkat: 1 }],
    });
    expect(unauthPrepRes.success).toBe(false);
    expect(unauthPrepRes.message).toContain('UNAUTHORIZED');
    expect(mockRequireAdmin).toHaveBeenLastCalledWith(SISWA_IMPORT_ALLOWED_ROLES);

    const unauthCommitRes = await commitImportSiswaBatchAction({
      tahunAjaran: '2026/2027',
      duplicateStrategy: 'skip',
      importSessionId: 'sess-sec-unauth',
      chunkIndex: 1,
      totalChunks: 1,
      rows: [{ rowNumber: 2, raw: { nama_lengkap: 'Ahmad' } }],
    });
    expect(unauthCommitRes.success).toBe(false);
    expect(unauthCommitRes.message).toContain('UNAUTHORIZED');
    expect(mockRequireAdmin).toHaveBeenLastCalledWith(SISWA_IMPORT_ALLOWED_ROLES);
  });

  it('updateSiswaAction should reject unauthorized/non-manager roles and require SISWA_IMPORT_ALLOWED_ROLES', async () => {
    const { SISWA_IMPORT_ALLOWED_ROLES } = await import('@/lib/validations/siswa');
    const { updateSiswaAction } = await import('@/app/admin/siswa/actions');

    const disallowedRoles = [
      'guru_mapel',
      'wali_kelas',
      'bendahara',
      'kepala_madrasah',
      'orang_tua',
    ] as const;

    const fd = new FormData();
    fd.append('nama_lengkap', 'Ahmad');

    const mockRequireAdmin = guardModule.requireAdminSession as unknown as ReturnType<typeof vi.fn>;

    for (const disallowedRole of disallowedRoles) {
      mockRequireAdmin.mockRejectedValue(
        new Error(
          `FORBIDDEN: Role '${disallowedRole}' does not possess required administrative privileges`,
        ),
      );

      const res = await updateSiswaAction('siswa-1', fd);
      expect(res.success).toBe(false);
      expect(res.message).toContain('FORBIDDEN');
      expect(mockRequireAdmin).toHaveBeenLastCalledWith(SISWA_IMPORT_ALLOWED_ROLES);
    }

    mockRequireAdmin.mockRejectedValue(
      new Error('UNAUTHORIZED: Session invalid or expired'),
    );

    const unauthRes = await updateSiswaAction('siswa-1', fd);
    expect(unauthRes.success).toBe(false);
    expect(unauthRes.message).toContain('UNAUTHORIZED');
    expect(mockRequireAdmin).toHaveBeenLastCalledWith(SISWA_IMPORT_ALLOWED_ROLES);
  });

  it('kalender bulk import actions should reject unauthorized/non-manager roles and require KATEGORI_ALLOWED_ROLES', async () => {
    const { KATEGORI_ALLOWED_ROLES } = await import('@/lib/constants/kategori');
    const {
      dryRunImportKalenderAction,
      prepareImportKalenderCategoriesAction,
      commitImportKalenderBatchAction,
    } = await import('@/app/admin/kalender/import-actions');

    const disallowedRoles = [
      'guru_mapel',
      'wali_kelas',
      'bendahara',
      'kepala_madrasah',
      'orang_tua',
    ] as const;

    const mockRequireAdmin = guardModule.requireAdminSession as unknown as ReturnType<typeof vi.fn>;

    for (const disallowedRole of disallowedRoles) {
      mockRequireAdmin.mockRejectedValue(
        new Error(
          `FORBIDDEN: Role '${disallowedRole}' does not possess required administrative privileges`,
        ),
      );

      const dryRes = await dryRunImportKalenderAction({
        rows: [{ rowNumber: 2, raw: { judul: 'MPLS', tanggal: '2026-07-13', kategori: 'Kegiatan Sekolah' } }],
      });
      expect(dryRes.success).toBe(false);
      expect(dryRes.message).toContain('FORBIDDEN');
      expect(mockRequireAdmin).toHaveBeenLastCalledWith(KATEGORI_ALLOWED_ROLES);

      const prepRes = await prepareImportKalenderCategoriesAction({
        categoriesToCreate: [{ rawName: 'Outing', nama: 'Outing', color_token: 'emerald' }],
      });
      expect(prepRes.success).toBe(false);
      expect(prepRes.message).toContain('FORBIDDEN');
      expect(mockRequireAdmin).toHaveBeenLastCalledWith(KATEGORI_ALLOWED_ROLES);

      const commitRes = await commitImportKalenderBatchAction({
        duplicateStrategy: 'skip',
        importSessionId: 'sess-kal-sec',
        chunkIndex: 1,
        totalChunks: 1,
        rows: [{ rowNumber: 2, raw: { judul: 'MPLS', tanggal: '2026-07-13', kategori: 'Kegiatan Sekolah' } }],
      });
      expect(commitRes.success).toBe(false);
      expect(commitRes.message).toContain('FORBIDDEN');
      expect(mockRequireAdmin).toHaveBeenLastCalledWith(KATEGORI_ALLOWED_ROLES);
    }

    mockRequireAdmin.mockRejectedValue(
      new Error('UNAUTHORIZED: Session invalid or expired'),
    );

    const unauthDryRes = await dryRunImportKalenderAction({
      rows: [{ rowNumber: 2, raw: { judul: 'MPLS', tanggal: '2026-07-13', kategori: 'Kegiatan Sekolah' } }],
    });
    expect(unauthDryRes.success).toBe(false);
    expect(unauthDryRes.message).toContain('UNAUTHORIZED');
    expect(mockRequireAdmin).toHaveBeenLastCalledWith(KATEGORI_ALLOWED_ROLES);

    const unauthPrepRes = await prepareImportKalenderCategoriesAction({
      categoriesToCreate: [{ rawName: 'Outing', nama: 'Outing', color_token: 'emerald' }],
    });
    expect(unauthPrepRes.success).toBe(false);
    expect(unauthPrepRes.message).toContain('UNAUTHORIZED');
    expect(mockRequireAdmin).toHaveBeenLastCalledWith(KATEGORI_ALLOWED_ROLES);

    const unauthCommitRes = await commitImportKalenderBatchAction({
      duplicateStrategy: 'skip',
      importSessionId: 'sess-kal-unauth',
      chunkIndex: 1,
      totalChunks: 1,
      rows: [{ rowNumber: 2, raw: { judul: 'MPLS', tanggal: '2026-07-13', kategori: 'Kegiatan Sekolah' } }],
    });
    expect(unauthCommitRes.success).toBe(false);
    expect(unauthCommitRes.message).toContain('UNAUTHORIZED');
    expect(mockRequireAdmin).toHaveBeenLastCalledWith(KATEGORI_ALLOWED_ROLES);
  });

  it('pendaftar bulk import actions should reject unauthorized/non-manager roles and require PENDAFTAR_IMPORT_ALLOWED_ROLES', async () => {
    const { PENDAFTAR_IMPORT_ALLOWED_ROLES } = await import('@/lib/import/adapters/pendaftar-offline');
    const {
      dryRunImportPendaftarAction,
      commitImportPendaftarBatchAction,
    } = await import('@/app/admin/pendaftar/import-actions');

    expect(PENDAFTAR_IMPORT_ALLOWED_ROLES).toEqual(['super_admin', 'admin', 'admin_tu']);
    const disallowedRoles = [
      'guru_mapel',
      'wali_kelas',
      'bendahara',
      'kepala_madrasah',
      'orang_tua',
    ] as const;
    for (const disallowedRole of disallowedRoles) {
      expect(PENDAFTAR_IMPORT_ALLOWED_ROLES).not.toContain(disallowedRole);
    }

    const mockRequireAdmin = guardModule.requireAdminSession as unknown as ReturnType<typeof vi.fn>;

    for (const disallowedRole of disallowedRoles) {
      mockRequireAdmin.mockRejectedValue(
        new Error(
          `FORBIDDEN: Role '${disallowedRole}' does not possess required administrative privileges`,
        ),
      );

      const dryRes = await dryRunImportPendaftarAction({
        rows: [{ rowNumber: 2, raw: { nama_lengkap: 'Aisyah' } }],
      });
      expect(dryRes.success).toBe(false);
      expect(dryRes.message).toContain('FORBIDDEN');
      expect(mockRequireAdmin).toHaveBeenLastCalledWith(PENDAFTAR_IMPORT_ALLOWED_ROLES);

      const commitRes = await commitImportPendaftarBatchAction({
        duplicateStrategy: 'skip',
        importSessionId: 'sess-ppdb-sec',
        chunkIndex: 1,
        totalChunks: 1,
        rows: [{ rowNumber: 2, raw: { nama_lengkap: 'Aisyah' } }],
      });
      expect(commitRes.success).toBe(false);
      expect(commitRes.message).toContain('FORBIDDEN');
      expect(mockRequireAdmin).toHaveBeenLastCalledWith(PENDAFTAR_IMPORT_ALLOWED_ROLES);
    }

    mockRequireAdmin.mockRejectedValue(
      new Error('UNAUTHORIZED: Session invalid or expired'),
    );

    const unauthDryRes = await dryRunImportPendaftarAction({
      rows: [{ rowNumber: 2, raw: { nama_lengkap: 'Aisyah' } }],
    });
    expect(unauthDryRes.success).toBe(false);
    expect(unauthDryRes.message).toContain('UNAUTHORIZED');
    expect(mockRequireAdmin).toHaveBeenLastCalledWith(PENDAFTAR_IMPORT_ALLOWED_ROLES);

    const unauthCommitRes = await commitImportPendaftarBatchAction({
      duplicateStrategy: 'skip',
      importSessionId: 'sess-ppdb-unauth',
      chunkIndex: 1,
      totalChunks: 1,
      rows: [{ rowNumber: 2, raw: { nama_lengkap: 'Aisyah' } }],
    });
    expect(unauthCommitRes.success).toBe(false);
    expect(unauthCommitRes.message).toContain('UNAUTHORIZED');
    expect(mockRequireAdmin).toHaveBeenLastCalledWith(PENDAFTAR_IMPORT_ALLOWED_ROLES);
  });

  it('prestasi bulk import actions should reject unauthorized/non-manager roles and require KATEGORI_ALLOWED_ROLES', async () => {
    const { KATEGORI_ALLOWED_ROLES } = await import('@/lib/constants/kategori');
    const {
      dryRunImportPrestasiAction,
      prepareImportPrestasiCategoriesAction,
      commitImportPrestasiBatchAction,
    } = await import('@/app/admin/akademik/prestasi/import-actions');

    const disallowedRoles = [
      'guru_mapel',
      'wali_kelas',
      'bendahara',
      'kepala_madrasah',
      'orang_tua',
    ] as const;

    const mockRequireAdmin = guardModule.requireAdminSession as unknown as ReturnType<typeof vi.fn>;

    for (const disallowedRole of disallowedRoles) {
      mockRequireAdmin.mockRejectedValue(
        new Error(
          `FORBIDDEN: Role '${disallowedRole}' does not possess required administrative privileges`,
        ),
      );

      const dryRes = await dryRunImportPrestasiAction({
        rows: [
          {
            rowNumber: 2,
            raw: {
              tahun: 2026,
              nama_prestasi: 'Juara 1 Olimpiade Matematika',
              tingkat: 'Kabupaten',
              nama_siswa: 'Ahmad Fauzan',
            },
          },
        ],
      });
      expect(dryRes.success).toBe(false);
      expect(dryRes.message).toContain('FORBIDDEN');
      expect(mockRequireAdmin).toHaveBeenLastCalledWith(KATEGORI_ALLOWED_ROLES);

      const prepRes = await prepareImportPrestasiCategoriesAction({
        categoriesToCreate: [
          { rawName: 'Robotik', nama: 'Robotik', color_token: 'blue' },
        ],
      });
      expect(prepRes.success).toBe(false);
      expect(prepRes.message).toContain('FORBIDDEN');
      expect(mockRequireAdmin).toHaveBeenLastCalledWith(KATEGORI_ALLOWED_ROLES);

      const commitRes = await commitImportPrestasiBatchAction({
        duplicateStrategy: 'skip',
        importSessionId: 'sess-pres-sec',
        chunkIndex: 1,
        totalChunks: 1,
        rows: [
          {
            rowNumber: 2,
            raw: {
              tahun: 2026,
              nama_prestasi: 'Juara 1 Olimpiade Matematika',
              tingkat: 'Kabupaten',
              nama_siswa: 'Ahmad Fauzan',
            },
          },
        ],
      });
      expect(commitRes.success).toBe(false);
      expect(commitRes.message).toContain('FORBIDDEN');
      expect(mockRequireAdmin).toHaveBeenLastCalledWith(KATEGORI_ALLOWED_ROLES);
    }

    mockRequireAdmin.mockRejectedValue(
      new Error('UNAUTHORIZED: Session invalid or expired'),
    );

    const unauthDryRes = await dryRunImportPrestasiAction({
      rows: [
        {
          rowNumber: 2,
          raw: {
            tahun: 2026,
            nama_prestasi: 'Juara 1 Olimpiade Matematika',
            tingkat: 'Kabupaten',
            nama_siswa: 'Ahmad Fauzan',
          },
        },
      ],
    });
    expect(unauthDryRes.success).toBe(false);
    expect(unauthDryRes.message).toContain('UNAUTHORIZED');
    expect(mockRequireAdmin).toHaveBeenLastCalledWith(KATEGORI_ALLOWED_ROLES);

    const unauthPrepRes = await prepareImportPrestasiCategoriesAction({
      categoriesToCreate: [
        { rawName: 'Robotik', nama: 'Robotik', color_token: 'blue' },
      ],
    });
    expect(unauthPrepRes.success).toBe(false);
    expect(unauthPrepRes.message).toContain('UNAUTHORIZED');
    expect(mockRequireAdmin).toHaveBeenLastCalledWith(KATEGORI_ALLOWED_ROLES);

    const unauthCommitRes = await commitImportPrestasiBatchAction({
      duplicateStrategy: 'skip',
      importSessionId: 'sess-pres-unauth',
      chunkIndex: 1,
      totalChunks: 1,
      rows: [
        {
          rowNumber: 2,
          raw: {
            tahun: 2026,
            nama_prestasi: 'Juara 1 Olimpiade Matematika',
            tingkat: 'Kabupaten',
            nama_siswa: 'Ahmad Fauzan',
          },
        },
      ],
    });
    expect(unauthCommitRes.success).toBe(false);
    expect(unauthCommitRes.message).toContain('UNAUTHORIZED');
    expect(mockRequireAdmin).toHaveBeenLastCalledWith(KATEGORI_ALLOWED_ROLES);
  });
});
