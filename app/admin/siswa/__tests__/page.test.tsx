import { describe, it, expect, vi, beforeAll } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import React from 'react';
import KelolaSiswaClient from '@/components/admin/siswa/KelolaSiswaClient';

beforeAll(() => {
  class MockResizeObserver {
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
  }
  global.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;

  window.HTMLElement.prototype.scrollIntoView = vi.fn();
  window.HTMLElement.prototype.hasPointerCapture = vi.fn();
  window.HTMLElement.prototype.releasePointerCapture = vi.fn();
});

// Mock router & redirect
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  redirect: vi.fn(),
}));

const mockServerSupabase = {
  auth: {
    getUser: vi.fn(),
  },
  from: vi.fn(),
};

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(() => Promise.resolve(mockServerSupabase)),
}));

// Mock server actions
vi.mock('@/app/admin/siswa/actions', () => ({
  createRombelAction: vi.fn(() => Promise.resolve({ success: true })),
  updateRombelAction: vi.fn(() => Promise.resolve({ success: true })),
  toggleArchiveRombelAction: vi.fn(() => Promise.resolve({ success: true })),
  deleteRombelAction: vi.fn(() => Promise.resolve({ success: true })),
  createSiswaAction: vi.fn(() => Promise.resolve({ success: true })),
  updateSiswaAction: vi.fn(() => Promise.resolve({ success: true })),
  assignSiswaRombelAction: vi.fn(() => Promise.resolve({ success: true })),
  searchParentProfilesAction: vi.fn(() => Promise.resolve({ success: true, data: [] })),
  linkExistingParentAccountAction: vi.fn(() => Promise.resolve({ success: true })),
  unlinkParentAccountAction: vi.fn(() => Promise.resolve({ success: true })),
  linkOrCreateParentAccountAction: vi.fn(() => Promise.resolve({ success: true })),
  deleteSiswaAction: vi.fn(() => Promise.resolve({ success: true })),
  importSiswaFromPendaftarAction: vi.fn(() => Promise.resolve({ success: true })),
}));

vi.mock('@/app/admin/siswa/import-actions', () => ({
  dryRunImportSiswaAction: vi.fn(() => Promise.resolve({ success: true })),
  prepareImportRombelsAction: vi.fn(() => Promise.resolve({ success: true, resolvedMap: {} })),
  commitImportSiswaBatchAction: vi.fn(() => Promise.resolve({ success: true })),
}));

const mockSiswaList = [
  {
    id: 'siswa-1',
    nama_lengkap: 'Fatimah Zahra',
    tanggal_lahir: '2019-08-20',
    kelompok: 'Kelas 1A',
    rombel_id: 'rombel-1a',
    profile_orang_tua_id: 'parent-1',
    parentProfile: {
      id: 'parent-1',
      nama_lengkap: 'Bambang Sutrisno',
      email: 'bambang@example.com',
    },
    rombel: {
      id: 'rombel-1a',
      nama: 'Kelas 1A',
      wali_kelas_nama: 'Ustz. Siti Rahmawati, S.Pd.I',
    },
  },
  {
    id: 'siswa-2',
    nama_lengkap: 'Abdullah Al-Ghazi',
    tanggal_lahir: '2017-03-15',
    kelompok: 'Kelas 3A',
    rombel_id: 'rombel-3a',
    profile_orang_tua_id: 'parent-1', // Same parent: multi-child!
    parentProfile: {
      id: 'parent-1',
      nama_lengkap: 'Bambang Sutrisno',
      email: 'bambang@example.com',
    },
    rombel: {
      id: 'rombel-3a',
      nama: 'Kelas 3A',
      wali_kelas_nama: 'Ust. Muhammad Ridwan, M.Pd.',
    },
  },
];

const mockRombels = [
  {
    id: 'rombel-1a',
    nama: 'Kelas 1A',
    tingkat: 1,
    tahun_ajaran: '2026/2027',
    wali_kelas_nama: 'Ustz. Siti Rahmawati, S.Pd.I',
    kapasitas: 28,
    is_active: true,
    urutan: 1,
    siswaCount: 1,
  },
  {
    id: 'rombel-3a',
    nama: 'Kelas 3A',
    tingkat: 3,
    tahun_ajaran: '2026/2027',
    wali_kelas_nama: 'Ust. Muhammad Ridwan, M.Pd.',
    kapasitas: 28,
    is_active: true,
    urutan: 1,
    siswaCount: 1,
  },
  {
    id: 'rombel-arsip',
    nama: 'Kelas 1 Lama',
    tingkat: 1,
    tahun_ajaran: '2025/2026',
    wali_kelas_nama: 'Ustz. Aminah',
    kapasitas: 25,
    is_active: false,
    urutan: 2,
    siswaCount: 0,
  },
];

const mockAcceptedApplicants = [
  {
    id: 'pendaftar-1',
    nama_lengkap: 'Tariq Bin Ziyad',
    status_pendaftaran: 'Diterima',
    created_at: '2026-08-15T08:00:00Z',
    diterima_di_kelas: 'Kelas 1A',
  },
];

describe('KelolaSiswaClient Integration View', () => {
  it('renders metric cards with active rombel count (2, not 3) and Master Rombel tab metric', () => {
    render(
      <KelolaSiswaClient
        siswaList={mockSiswaList}
        rombels={mockRombels}
        acceptedApplicants={mockAcceptedApplicants}
      />
    );

    expect(screen.getByText('Total Siswa')).toBeDefined();
    expect(screen.getByText('Akun Wali Terhubung')).toBeDefined();
    const rombelLabel = screen.getByText('Rombel Aktif');
    expect(rombelLabel).toBeDefined();
    expect(within(rombelLabel.parentElement!).getByText('2')).toBeDefined();
    expect(screen.getByRole('tab', { name: /Master Rombel \(2\)/i })).toBeDefined();
    expect(screen.queryByRole('tab', { name: /Master Rombel \(3\)/i })).toBeNull();
    expect(screen.getAllByText('Fatimah Zahra').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Abdullah Al-Ghazi').length).toBeGreaterThanOrEqual(1);
  });

  it('does not offer archived rombels in Tambah Siswa Baru modal', async () => {
    render(
      <KelolaSiswaClient
        siswaList={mockSiswaList}
        rombels={mockRombels}
        acceptedApplicants={mockAcceptedApplicants}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /tambah siswa baru/i }));

    const dialog = await screen.findByRole('dialog');
    const rombelSelect = within(dialog).getByRole('combobox', { name: /rombel/i });
    fireEvent.click(rombelSelect);

    expect(screen.getByRole('option', { name: /Kelas 1A/i })).toBeDefined();
    expect(screen.getByRole('option', { name: /Kelas 3A/i })).toBeDefined();
    expect(screen.queryByRole('option', { name: /Kelas 1 Lama/i })).toBeNull();
  });

  it('renders Master Rombel tab when selected', () => {
    render(
      <KelolaSiswaClient
        siswaList={mockSiswaList}
        rombels={mockRombels}
        acceptedApplicants={mockAcceptedApplicants}
        defaultTab="rombel"
      />
    );

    expect(screen.getByText('Ustz. Siti Rahmawati, S.Pd.I')).toBeDefined();
    expect(screen.getByText('Ust. Muhammad Ridwan, M.Pd.')).toBeDefined();
  });

  it('renders Import PPDB tab when selected and only lists active rombels', () => {
    render(
      <KelolaSiswaClient
        siswaList={mockSiswaList}
        rombels={mockRombels}
        acceptedApplicants={mockAcceptedApplicants}
        defaultTab="import"
      />
    );

    expect(screen.getByText('Tariq Bin Ziyad')).toBeDefined();

    const importSelect = screen.getByRole('combobox');
    fireEvent.click(importSelect);

    expect(screen.getByRole('option', { name: /Kelas 1A/i })).toBeDefined();
    expect(screen.getByRole('option', { name: /Kelas 3A/i })).toBeDefined();
    expect(screen.queryByRole('option', { name: /Kelas 1 Lama/i })).toBeNull();
  });

  it('switches to Import Excel / EMIS tab when Import EMIS shortcut button is clicked', async () => {
    render(
      <KelolaSiswaClient
        siswaList={mockSiswaList}
        rombels={mockRombels}
        acceptedApplicants={mockAcceptedApplicants}
      />
    );

    const emisTab = screen.getByRole('tab', { name: /Import Excel \/ EMIS/i });
    expect(emisTab.className).toContain('shrink-0');
    expect(emisTab.className).toContain('whitespace-nowrap');
    expect(emisTab.className).toContain('min-w-max');
    expect(emisTab.className).toContain('px-4');

    const shortcutBtn = screen.getByRole('button', { name: /Import EMIS/i });
    fireEvent.click(shortcutBtn);

    expect(emisTab.getAttribute('aria-selected')).toBe('true');
    expect(await screen.findByText(/Tahun Ajaran Import/i)).toBeDefined();
  });
});

describe('KelolaSiswaPage Server Component EMIS data pass-through', () => {
  it('selects all 11 EMIS columns from siswa and passes them through to KelolaSiswaClient', async () => {
    const { default: KelolaSiswaPage } = await import('@/app/admin/siswa/page');
    const mockSiswaSelect = vi.fn().mockReturnValue({
      order: vi.fn().mockResolvedValue({
        data: [
          {
            id: 'siswa-emis-1',
            nama_lengkap: 'Fatimah Zahra',
            tanggal_lahir: '2019-08-20',
            kelompok: 'Kelas 1A',
            rombel_id: 'rombel-1a',
            profile_orang_tua_id: null,
            pendaftar_asli_id: null,
            nisn: '0123456789',
            nik: '3315012008190001',
            nis_lokal: '2026/001',
            jenis_kelamin: 'P',
            tempat_lahir: 'Grobogan',
            nama_ayah: 'Bambang',
            nama_ibu: 'Aminah',
            nomor_telepon_ortu: '081234567890',
            alamat: 'Jl. Raya Dimoro',
            status_siswa: 'aktif',
            tahun_masuk: 2026,
            parentProfile: null,
            rombel: { id: 'rombel-1a', nama: 'Kelas 1A', tingkat: 1, wali_kelas_nama: 'Ustz. Siti' },
          },
        ],
        error: null,
      }),
    });

    mockServerSupabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'admin-1' } } });
    mockServerSupabase.from.mockImplementation((table: string) => {
      if (table === 'rombel') {
        return {
          select: vi.fn().mockReturnValue({
            order: vi.fn().mockReturnValue({
              order: vi.fn().mockReturnValue({
                order: vi.fn().mockResolvedValue({ data: [], error: null }),
              }),
            }),
          }),
        };
      }
      if (table === 'siswa') {
        return { select: mockSiswaSelect };
      }
      if (table === 'pendaftar') {
        return {
          select: vi.fn().mockReturnValue({
            in: vi.fn().mockReturnValue({
              order: vi.fn().mockResolvedValue({ data: [], error: null }),
            }),
          }),
        };
      }
      return {};
    });

    const element = await KelolaSiswaPage();
    const selectClause = mockSiswaSelect.mock.calls[0]?.[0] as string;
    for (const col of [
      'nisn',
      'nik',
      'nis_lokal',
      'jenis_kelamin',
      'tempat_lahir',
      'nama_ayah',
      'nama_ibu',
      'nomor_telepon_ortu',
      'alamat',
      'status_siswa',
      'tahun_masuk',
    ]) {
      expect(selectClause).toContain(col);
    }

    const clientElement = (element as React.ReactElement<{
      children: React.ReactElement<{ siswaList: Record<string, unknown>[] }>;
    }>).props.children;
    expect(clientElement.props.siswaList[0]).toMatchObject({
      id: 'siswa-emis-1',
      nisn: '0123456789',
      nik: '3315012008190001',
      nis_lokal: '2026/001',
      jenis_kelamin: 'P',
      tempat_lahir: 'Grobogan',
      nama_ayah: 'Bambang',
      nama_ibu: 'Aminah',
      nomor_telepon_ortu: '081234567890',
      alamat: 'Jl. Raya Dimoro',
      status_siswa: 'aktif',
      tahun_masuk: 2026,
    });
  });
});
