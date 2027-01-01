import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import React from 'react';
import SiswaFormDialog from '../SiswaFormDialog';
import type { SiswaItem } from '../SiswaTable';

const mockCreateSiswaAction = vi.fn();
const mockUpdateSiswaAction = vi.fn();
const mockRefresh = vi.fn();
const mockToastSuccess = vi.fn();
const mockToastError = vi.fn();

vi.mock('@/app/admin/siswa/actions', () => ({
  createSiswaAction: (...args: unknown[]) => mockCreateSiswaAction(...args),
  updateSiswaAction: (...args: unknown[]) => mockUpdateSiswaAction(...args),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: mockRefresh }),
}));

vi.mock('sonner', () => ({
  toast: {
    success: (...args: unknown[]) => mockToastSuccess(...args),
    error: (...args: unknown[]) => mockToastError(...args),
  },
}));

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

beforeEach(() => {
  vi.clearAllMocks();
});

const mockRombels = [
  { id: 'rombel-1a', nama: 'Kelas 1A', tahun_ajaran: '2026/2027', is_active: true, tingkat: 1, urutan: 1 },
  { id: 'rombel-3a', nama: 'Kelas 3A', tahun_ajaran: '2026/2027', is_active: true, tingkat: 3, urutan: 1 },
  { id: 'rombel-arsip', nama: 'Kelas 1 Lama', tahun_ajaran: '2025/2026', is_active: false, tingkat: 1, urutan: 2 },
];

const existingSiswa: SiswaItem = {
  id: 'siswa-42',
  nama_lengkap: 'Fatimah Zahra',
  nisn: '0123456789',
  nik: '3315012008190001',
  nis_lokal: '2026/042',
  jenis_kelamin: 'P',
  tempat_lahir: 'Grobogan',
  tanggal_lahir: '2019-08-20',
  rombel_id: 'rombel-1a',
  kelompok: 'Kelas 1A',
  status_siswa: 'lulus',
  tahun_masuk: 2020,
  nama_ayah: 'Bambang Sutrisno',
  nama_ibu: 'Siti Aminah',
  nomor_telepon_ortu: '081234567890',
  alamat: 'Jl. Raya Dimoro No. 10',
};

describe('SiswaFormDialog', () => {
  it('submits create mode with EMIS fields to createSiswaAction and hides archived rombels', async () => {
    mockCreateSiswaAction.mockResolvedValueOnce({ success: true });
    const onOpenChange = vi.fn();
    const onSuccess = vi.fn();

    render(
      <SiswaFormDialog
        mode="create"
        open={true}
        onOpenChange={onOpenChange}
        rombels={mockRombels}
        onSuccess={onSuccess}
      />
    );

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: /Identitas Siswa/i })).toBeInTheDocument();
    expect(within(dialog).getByRole('heading', { name: /Orang Tua & Alamat/i })).toBeInTheDocument();

    const namaInput = within(dialog).getByLabelText(/nama lengkap/i);
    expect(namaInput.className).toContain('h-10');
    expect(namaInput.className).toContain('sm:h-9');

    fireEvent.change(namaInput, { target: { value: 'Ahmad Fauzan' } });
    fireEvent.change(within(dialog).getByLabelText(/^nisn/i), { target: { value: '0098765432' } });
    fireEvent.change(within(dialog).getByLabelText(/^nik/i), { target: { value: '3309011201180005' } });
    fireEvent.change(within(dialog).getByLabelText(/nis lokal/i), { target: { value: '2026-099' } });
    fireEvent.change(within(dialog).getByLabelText(/tempat lahir/i), { target: { value: 'Boyolali' } });
    fireEvent.change(within(dialog).getByLabelText(/tanggal lahir/i), { target: { value: '2018-01-12' } });
    fireEvent.change(within(dialog).getByLabelText(/tahun masuk/i), { target: { value: '2026' } });
    fireEvent.change(within(dialog).getByLabelText(/nama ayah/i), { target: { value: 'Hendra Wijaya' } });
    fireEvent.change(within(dialog).getByLabelText(/nama ibu/i), { target: { value: 'Dewi Lestari' } });
    fireEvent.change(within(dialog).getByLabelText(/telepon.*orang tua|no\. hp/i), {
      target: { value: '085611223344' },
    });
    fireEvent.change(within(dialog).getByLabelText(/alamat/i), {
      target: { value: 'Dk. Dimoro RT 01/RW 02' },
    });

    // Jenis Kelamin
    const jkSelect = within(dialog).getByRole('combobox', { name: /jenis kelamin/i });
    fireEvent.click(jkSelect);
    fireEvent.click(await screen.findByRole('option', { name: /laki-laki/i }));

    // Rombel: archived rombel must NOT be offered
    const rombelSelect = within(dialog).getByRole('combobox', { name: /rombel/i });
    fireEvent.click(rombelSelect);
    expect(screen.queryByRole('option', { name: /Kelas 1 Lama/i })).toBeNull();
    fireEvent.click(await screen.findByRole('option', { name: /Kelas 1A/i }));

    // Status Siswa
    const statusSelect = within(dialog).getByRole('combobox', { name: /status siswa/i });
    fireEvent.click(statusSelect);
    fireEvent.click(await screen.findByRole('option', { name: /^Aktif$/i }));

    fireEvent.click(within(dialog).getByRole('button', { name: /simpan siswa/i }));

    await waitFor(() => {
      expect(mockCreateSiswaAction).toHaveBeenCalledTimes(1);
    });

    const fd = mockCreateSiswaAction.mock.calls[0][0] as FormData;
    expect(fd.get('nama_lengkap')).toBe('Ahmad Fauzan');
    expect(fd.get('nisn')).toBe('0098765432');
    expect(fd.get('nik')).toBe('3309011201180005');
    expect(fd.get('nis_lokal')).toBe('2026-099');
    expect(fd.get('jenis_kelamin')).toBe('L');
    expect(fd.get('tempat_lahir')).toBe('Boyolali');
    expect(fd.get('tanggal_lahir')).toBe('2018-01-12');
    expect(fd.get('rombel_id')).toBe('rombel-1a');
    expect(fd.get('status_siswa')).toBe('aktif');
    expect(fd.get('tahun_masuk')).toBe('2026');
    expect(fd.get('nama_ayah')).toBe('Hendra Wijaya');
    expect(fd.get('nama_ibu')).toBe('Dewi Lestari');
    expect(fd.get('nomor_telepon_ortu')).toBe('085611223344');
    expect(fd.get('alamat')).toBe('Dk. Dimoro RT 01/RW 02');

    await waitFor(() => {
      expect(onOpenChange).toHaveBeenCalledWith(false);
      expect(onSuccess).toHaveBeenCalledTimes(1);
    });
  });

  it('pre-fills values in edit mode and submits to updateSiswaAction(id, fd)', async () => {
    mockUpdateSiswaAction.mockResolvedValueOnce({ success: true });
    const onOpenChange = vi.fn();

    render(
      <SiswaFormDialog
        mode="edit"
        open={true}
        onOpenChange={onOpenChange}
        rombels={mockRombels}
        initialSiswa={existingSiswa}
      />
    );

    const dialog = screen.getByRole('dialog');
    expect((within(dialog).getByLabelText(/nama lengkap/i) as HTMLInputElement).value).toBe('Fatimah Zahra');
    expect((within(dialog).getByLabelText(/^nisn/i) as HTMLInputElement).value).toBe('0123456789');
    expect((within(dialog).getByLabelText(/^nik/i) as HTMLInputElement).value).toBe('3315012008190001');
    expect((within(dialog).getByLabelText(/nis lokal/i) as HTMLInputElement).value).toBe('2026/042');
    expect((within(dialog).getByLabelText(/tempat lahir/i) as HTMLInputElement).value).toBe('Grobogan');
    expect((within(dialog).getByLabelText(/tanggal lahir/i) as HTMLInputElement).value).toBe('2019-08-20');
    expect((within(dialog).getByLabelText(/tahun masuk/i) as HTMLInputElement).value).toBe('2020');
    expect((within(dialog).getByLabelText(/nama ayah/i) as HTMLInputElement).value).toBe('Bambang Sutrisno');
    expect((within(dialog).getByLabelText(/nama ibu/i) as HTMLInputElement).value).toBe('Siti Aminah');
    expect((within(dialog).getByLabelText(/telepon.*orang tua|no\. hp/i) as HTMLInputElement).value).toBe('081234567890');
    expect((within(dialog).getByLabelText(/alamat/i) as HTMLTextAreaElement).value).toBe('Jl. Raya Dimoro No. 10');

    expect(within(dialog).getByRole('combobox', { name: /status siswa/i }).textContent).toContain('Lulus');
    expect(within(dialog).getByRole('combobox', { name: /jenis kelamin/i }).textContent).toContain('Perempuan');

    fireEvent.change(within(dialog).getByLabelText(/nama ayah/i), {
      target: { value: 'Bambang Santoso' },
    });

    fireEvent.click(within(dialog).getByRole('button', { name: /simpan perubahan/i }));

    await waitFor(() => {
      expect(mockUpdateSiswaAction).toHaveBeenCalledTimes(1);
    });

    expect(mockUpdateSiswaAction.mock.calls[0][0]).toBe('siswa-42');
    const fd = mockUpdateSiswaAction.mock.calls[0][1] as FormData;
    expect(fd.get('nama_lengkap')).toBe('Fatimah Zahra');
    expect(fd.get('nisn')).toBe('0123456789');
    expect(fd.get('nama_ayah')).toBe('Bambang Santoso');
    expect(fd.get('status_siswa')).toBe('lulus');
    expect(fd.get('jenis_kelamin')).toBe('P');
    expect(fd.get('rombel_id')).toBe('rombel-1a');

    await waitFor(() => {
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });
  });

  it('preserves archived assigned rombel as disabled option in edit mode', async () => {
    const archivedStudent: SiswaItem = {
      ...existingSiswa,
      id: 'siswa-arsip',
      rombel_id: 'rombel-arsip',
      kelompok: 'Kelas 1 Lama',
    };

    render(
      <SiswaFormDialog
        mode="edit"
        open={true}
        onOpenChange={vi.fn()}
        rombels={mockRombels}
        initialSiswa={archivedStudent}
      />
    );

    const dialog = screen.getByRole('dialog');
    const rombelSelect = within(dialog).getByRole('combobox', { name: /rombel/i });
    expect(rombelSelect.textContent).toContain('Kelas 1 Lama');
    expect(rombelSelect.textContent).toContain('Arsip');

    fireEvent.click(rombelSelect);
    const archivedOption = await screen.findByRole('option', { name: /Kelas 1 Lama.*Arsip/i });
    expect(archivedOption.getAttribute('aria-disabled')).toBe('true');
  });
});
