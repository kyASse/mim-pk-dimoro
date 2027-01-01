import { describe, it, expect, vi, beforeAll } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import React from 'react';
import SiswaTable from '@/components/admin/siswa/SiswaTable';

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

// Mock server actions
vi.mock('@/app/admin/siswa/actions', () => ({
  assignSiswaRombelAction: vi.fn(() => Promise.resolve({ success: true })),
  deleteSiswaAction: vi.fn(() => Promise.resolve({ success: true })),
  createSiswaAction: vi.fn(() => Promise.resolve({ success: true })),
  updateSiswaAction: vi.fn(() => Promise.resolve({ success: true })),
  searchParentProfilesAction: vi.fn(() => Promise.resolve({ success: true, data: [] })),
  linkExistingParentAccountAction: vi.fn(() => Promise.resolve({ success: true })),
  unlinkParentAccountAction: vi.fn(() => Promise.resolve({ success: true })),
}));

// Mock router
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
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
  },
  {
    id: 'siswa-2',
    nama_lengkap: 'Abdullah Al-Ghazi',
    tanggal_lahir: '2017-03-15',
    kelompok: 'Kelas 3A',
    rombel_id: 'rombel-3a',
    profile_orang_tua_id: null,
  },
];

const mockRombels = [
  { id: 'rombel-1a', nama: 'Kelas 1A' },
  { id: 'rombel-3a', nama: 'Kelas 3A' },
];

describe('SiswaTable Component', () => {
  it('renders both desktop table and mobile cards seamlessly', () => {
    render(<SiswaTable siswaList={mockSiswaList} rombels={mockRombels} />);

    expect(screen.getAllByText('Fatimah Zahra').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Abdullah Al-Ghazi').length).toBeGreaterThanOrEqual(1);
  });

  it('filters students by search input', () => {
    render(<SiswaTable siswaList={mockSiswaList} rombels={mockRombels} />);

    const searchInput = screen.getByPlaceholderText(/cari nama siswa, nisn\/nik, atau nama\/email wali/i);
    fireEvent.change(searchInput, { target: { value: 'Fatimah' } });

    expect(screen.getAllByText('Fatimah Zahra').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText('Abdullah Al-Ghazi')).toBeNull();
  });

  it('preserves archived rombel display on assigned student instead of falling back to Belum Ditetapkan', () => {
    const siswaWithArchived = [
      ...mockSiswaList,
      {
        id: 'siswa-arsip',
        nama_lengkap: 'Zaid Arsip',
        tanggal_lahir: '2018-05-10',
        kelompok: 'Kelas 1 Lama',
        rombel_id: 'rombel-arsip',
        profile_orang_tua_id: null,
      },
    ];

    const rombelsWithArchived = [
      { id: 'rombel-1a', nama: 'Kelas 1A', is_active: true, tingkat: 1, urutan: 1 },
      { id: 'rombel-3a', nama: 'Kelas 3A', is_active: true, tingkat: 3, urutan: 1 },
      { id: 'rombel-arsip', nama: 'Kelas 1 Lama', is_active: false, tingkat: 1, urutan: 2 },
      { id: 'rombel-arsip-kosong', nama: 'Kelas 2 Lama', is_active: false, tingkat: 2, urutan: 1 },
    ];

    render(<SiswaTable siswaList={siswaWithArchived} rombels={rombelsWithArchived} />);

    const table = screen.getByRole('table');
    const zaidRow = within(table).getByText('Zaid Arsip').closest('tr');
    expect(zaidRow).not.toBeNull();

    const rowTrigger = within(zaidRow!).getByRole('combobox');
    expect(rowTrigger.textContent).toContain('Kelas 1 Lama • Arsip');
    expect(rowTrigger.textContent).not.toContain('Belum Ditetapkan');

    fireEvent.click(rowTrigger);

    const archivedOption = screen.getByRole('option', { name: 'Kelas 1 Lama • Arsip' });
    expect(archivedOption.getAttribute('aria-disabled')).toBe('true');
    expect(screen.queryByRole('option', { name: /Kelas 2 Lama/i })).toBeNull();
  });

  it('filters accurately by rombel_id without matching another year rombel with the same name', () => {
    const multiYearRombels = [
      {
        id: 'rombel-1a-2025',
        nama: 'Kelas 1A',
        tahun_ajaran: '2025/2026',
        is_active: false,
        tingkat: 1,
        urutan: 1,
      },
      {
        id: 'rombel-1a-2026',
        nama: 'Kelas 1A',
        tahun_ajaran: '2026/2027',
        is_active: true,
        tingkat: 1,
        urutan: 1,
      },
      {
        id: 'rombel-empty-arsip',
        nama: 'Kelas Kosong Arsip',
        tahun_ajaran: '2024/2025',
        is_active: false,
        tingkat: 1,
        urutan: 2,
      },
    ];

    const multiYearSiswa = [
      {
        id: 'siswa-2025',
        nama_lengkap: 'Ahmad Angkatan 2025',
        kelompok: 'Kelas 1A',
        rombel_id: 'rombel-1a-2025',
        profile_orang_tua_id: null,
      },
      {
        id: 'siswa-2026',
        nama_lengkap: 'Budi Angkatan 2026',
        kelompok: 'Kelas 1A',
        rombel_id: 'rombel-1a-2026',
        profile_orang_tua_id: null,
      },
      {
        id: 'siswa-legacy',
        nama_lengkap: 'Citra Legacy',
        kelompok: 'Kelas 1A',
        rombel_id: null,
        profile_orang_tua_id: null,
      },
    ];

    render(<SiswaTable siswaList={multiYearSiswa} rombels={multiYearRombels} />);

    const rombelFilterTrigger = screen
      .getAllByRole('combobox')
      .find((el) => el.textContent?.includes('Semua Rombel'));
    expect(rombelFilterTrigger).toBeDefined();

    fireEvent.click(rombelFilterTrigger!);

    expect(screen.queryByRole('option', { name: /Kelas Kosong Arsip/i })).toBeNull();
    const option2025 = screen.getByRole('option', { name: 'Kelas 1A (2025/2026) • Arsip' });
    expect(screen.getByRole('option', { name: 'Kelas 1A (2026/2027)' })).toBeDefined();

    fireEvent.click(option2025);

    expect(screen.getAllByText('Ahmad Angkatan 2025').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText('Budi Angkatan 2026')).toBeNull();
    expect(screen.queryByText('Citra Legacy')).toBeNull();

    // Switch filter to 2026/2027 active rombel
    fireEvent.click(rombelFilterTrigger!);
    fireEvent.click(screen.getByRole('option', { name: 'Kelas 1A (2026/2027)' }));

    expect(screen.queryByText('Ahmad Angkatan 2025')).toBeNull();
    expect(screen.getAllByText('Budi Angkatan 2026').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Citra Legacy').length).toBeGreaterThanOrEqual(1);
  });

  it('resets filterRombel back to ALL when the last student leaves a selected archived rombel', () => {
    const rombelsWithArchived = [
      { id: 'rombel-1a', nama: 'Kelas 1A', is_active: true, tingkat: 1, urutan: 1 },
      { id: 'rombel-3a', nama: 'Kelas 3A', is_active: true, tingkat: 3, urutan: 1 },
      { id: 'rombel-arsip', nama: 'Kelas 1 Lama', is_active: false, tingkat: 1, urutan: 2 },
    ];

    const initialSiswa = [
      ...mockSiswaList,
      {
        id: 'siswa-arsip',
        nama_lengkap: 'Zaid Arsip',
        tanggal_lahir: '2018-05-10',
        kelompok: 'Kelas 1 Lama',
        rombel_id: 'rombel-arsip',
        profile_orang_tua_id: null,
      },
    ];

    const { rerender } = render(
      <SiswaTable siswaList={initialSiswa} rombels={rombelsWithArchived} />
    );

    const rombelFilterTrigger = screen.getByRole('combobox', { name: 'Filter Rombel' });
    fireEvent.click(rombelFilterTrigger);
    fireEvent.click(screen.getByRole('option', { name: 'Kelas 1 Lama • Arsip' }));

    expect(screen.getAllByText('Zaid Arsip').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText('Fatimah Zahra')).toBeNull();
    expect(screen.queryByText('Abdullah Al-Ghazi')).toBeNull();

    // Last student moves out of archived rombel (e.g. moved to active rombel-1a)
    const updatedSiswa = [
      ...mockSiswaList,
      {
        id: 'siswa-arsip',
        nama_lengkap: 'Zaid Arsip',
        tanggal_lahir: '2018-05-10',
        kelompok: 'Kelas 1A',
        rombel_id: 'rombel-1a',
        profile_orang_tua_id: null,
      },
    ];

    rerender(<SiswaTable siswaList={updatedSiswa} rombels={rombelsWithArchived} />);

    expect(screen.getByRole('combobox', { name: 'Filter Rombel' }).textContent).toContain(
      'Semua Rombel'
    );
    expect(screen.getAllByText('Fatimah Zahra').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Abdullah Al-Ghazi').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Zaid Arsip').length).toBeGreaterThanOrEqual(1);
  });

  it('displays NISN, L/P code, and status badge (defaulting to Aktif when null)', () => {
    const siswaWithEmis = [
      {
        id: 'siswa-emis-1',
        nama_lengkap: 'Fatimah Zahra',
        nisn: '0123456789',
        jenis_kelamin: 'P' as const,
        status_siswa: 'lulus' as const,
        kelompok: 'Kelas 1A',
        rombel_id: 'rombel-1a',
      },
      {
        id: 'siswa-emis-2',
        nama_lengkap: 'Abdullah Al-Ghazi',
        nisn: null,
        jenis_kelamin: 'L' as const,
        status_siswa: null,
        kelompok: 'Kelas 3A',
        rombel_id: 'rombel-3a',
      },
    ];

    render(<SiswaTable siswaList={siswaWithEmis} rombels={mockRombels} />);

    const table = screen.getByRole('table');
    const fatimahRow = within(table).getByText('Fatimah Zahra').closest('tr')!;
    expect(within(fatimahRow).getByText(/0123456789/)).toBeDefined();
    expect(within(fatimahRow).getByText('P')).toBeDefined();
    expect(within(fatimahRow).getByText('Lulus')).toBeDefined();

    const abdullahRow = within(table).getByText('Abdullah Al-Ghazi').closest('tr')!;
    expect(within(abdullahRow).getByText('L')).toBeDefined();
    expect(within(abdullahRow).getByText('Aktif')).toBeDefined();
  });

  it('filters students by status_siswa (aktif, lulus, mutasi, nonaktif)', () => {
    const siswaStatuses = [
      { id: 's-1', nama_lengkap: 'Siswa Aktif', status_siswa: 'aktif' as const, rombel_id: 'rombel-1a' },
      { id: 's-2', nama_lengkap: 'Siswa Lulus', status_siswa: 'lulus' as const, rombel_id: 'rombel-1a' },
      { id: 's-3', nama_lengkap: 'Siswa Mutasi', status_siswa: 'mutasi' as const, rombel_id: 'rombel-1a' },
      { id: 's-4', nama_lengkap: 'Siswa Nonaktif', status_siswa: 'nonaktif' as const, rombel_id: 'rombel-1a' },
      { id: 's-5', nama_lengkap: 'Siswa Default', status_siswa: null, rombel_id: 'rombel-1a' },
    ];

    render(<SiswaTable siswaList={siswaStatuses} rombels={mockRombels} />);

    const statusFilter = screen.getByRole('combobox', { name: /filter status siswa/i });

    fireEvent.click(statusFilter);
    fireEvent.click(screen.getByRole('option', { name: 'Lulus' }));
    expect(screen.getAllByText('Siswa Lulus').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText('Siswa Aktif')).toBeNull();
    expect(screen.queryByText('Siswa Default')).toBeNull();

    fireEvent.click(statusFilter);
    fireEvent.click(screen.getByRole('option', { name: 'Mutasi' }));
    expect(screen.getAllByText('Siswa Mutasi').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText('Siswa Lulus')).toBeNull();

    fireEvent.click(statusFilter);
    fireEvent.click(screen.getByRole('option', { name: 'Aktif' }));
    expect(screen.getAllByText('Siswa Aktif').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Siswa Default').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText('Siswa Mutasi')).toBeNull();
  });

  it('searches by nisn, nik, nis_lokal, nama_ayah, and nama_ibu', () => {
    const siswaExtended = [
      {
        id: 's-a',
        nama_lengkap: 'Siswa A',
        nisn: '0011223344',
        nik: '3309011201180001',
        nis_lokal: 'LOK-777',
        nama_ayah: 'Ayah Unik',
        nama_ibu: 'Ibu Spesial',
        rombel_id: 'rombel-1a',
      },
      {
        id: 's-b',
        nama_lengkap: 'Siswa B',
        nisn: '9988776655',
        nik: '3309011201189999',
        nis_lokal: 'LOK-888',
        nama_ayah: 'Ayah Lain',
        nama_ibu: 'Ibu Lain',
        rombel_id: 'rombel-1a',
      },
    ];

    render(<SiswaTable siswaList={siswaExtended} rombels={mockRombels} />);
    const searchInput = screen.getByPlaceholderText(/cari nama siswa/i);

    for (const query of ['0011223344', '3309011201180001', 'lok-777', 'ayah unik', 'ibu spesial']) {
      fireEvent.change(searchInput, { target: { value: query } });
      expect(screen.getAllByText('Siswa A').length).toBeGreaterThanOrEqual(1);
      expect(screen.queryByText('Siswa B')).toBeNull();
    }
  });

  it('opens SiswaFormDialog in edit mode when Edit Biodata button is clicked', async () => {
    const siswaWithEmis = [
      {
        id: 'siswa-edit-1',
        nama_lengkap: 'Fatimah Zahra',
        nisn: '0123456789',
        jenis_kelamin: 'P' as const,
        status_siswa: 'aktif' as const,
        kelompok: 'Kelas 1A',
        rombel_id: 'rombel-1a',
      },
    ];

    render(<SiswaTable siswaList={siswaWithEmis} rombels={mockRombels} />);

    const table = screen.getByRole('table');
    const editBtn = within(table).getByRole('button', { name: /edit biodata fatimah zahra/i });
    fireEvent.click(editBtn);

    const dialog = await screen.findByRole('dialog');
    expect((within(dialog).getByLabelText(/nama lengkap/i) as HTMLInputElement).value).toBe('Fatimah Zahra');
    expect((within(dialog).getByLabelText(/^nisn/i) as HTMLInputElement).value).toBe('0123456789');
  });
});
