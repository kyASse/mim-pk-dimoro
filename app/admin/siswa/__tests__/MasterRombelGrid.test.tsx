import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import React from 'react';
import MasterRombelGrid, { type RombelItem } from '@/components/admin/siswa/MasterRombelGrid';
import {
  createRombelAction,
  updateRombelAction,
  toggleArchiveRombelAction,
  deleteRombelAction,
} from '@/app/admin/siswa/actions';
import { toast } from 'sonner';

const mockRefresh = vi.fn();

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

vi.mock('@/app/admin/siswa/actions', () => ({
  createRombelAction: vi.fn(() => Promise.resolve({ success: true })),
  updateRombelAction: vi.fn(() => Promise.resolve({ success: true })),
  toggleArchiveRombelAction: vi.fn(() => Promise.resolve({ success: true })),
  deleteRombelAction: vi.fn(() => Promise.resolve({ success: true })),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: mockRefresh }),
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

const mockRombels: RombelItem[] = [
  {
    id: 'rombel-khusus',
    nama: 'Kelas Khusus Tahfidz',
    tingkat: 0,
    tahun_ajaran: '2026/2027',
    wali_kelas_nama: 'Ust. Hakim',
    kapasitas: 15,
    is_active: true,
    urutan: 1,
    siswaCount: 5,
  },
  {
    id: 'rombel-2a',
    nama: 'Kelas 2A',
    tingkat: 2,
    tahun_ajaran: '2025/2026',
    wali_kelas_nama: 'Ust. Ahmad Fauzi',
    kapasitas: 30,
    is_active: true,
    urutan: 1,
    siswaCount: 18,
  },
  {
    id: 'rombel-1a',
    nama: 'Kelas 1A',
    tingkat: 1,
    tahun_ajaran: '2026/2027',
    wali_kelas_nama: 'Ustz. Siti Rahmawati, S.Pd.I',
    kapasitas: 28,
    is_active: true,
    urutan: 1,
    siswaCount: 20,
  },
  {
    id: 'rombel-kosong',
    nama: 'Kelas 1B',
    tingkat: 1,
    tahun_ajaran: '2026/2027',
    wali_kelas_nama: 'Ustz. Nur Hidayah, S.Pd.',
    kapasitas: 28,
    is_active: true,
    urutan: 2,
    siswaCount: 0,
  },
  {
    id: 'rombel-arsip',
    nama: 'Kelas 1C Arsip',
    tingkat: 1,
    tahun_ajaran: '2026/2027',
    wali_kelas_nama: 'Ustz. Aminah',
    kapasitas: 25,
    is_active: false,
    urutan: 3,
    siswaCount: 12,
  },
];

describe('MasterRombelGrid Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders active rombels sorted via sortRombels with formatTingkatLabel and hides archived rombels by default', () => {
    const { container } = render(<MasterRombelGrid rombels={mockRombels} />);

    expect(screen.queryByText(/Daftar 12 rombel aktif/i)).toBeNull();
    expect(screen.queryByText('Kelas 1C Arsip')).toBeNull();

    const cards = Array.from(container.querySelectorAll('[data-testid^="rombel-card-"]'));
    expect(cards.map((card) => card.getAttribute('data-testid'))).toEqual([
      'rombel-card-rombel-1a',
      'rombel-card-rombel-kosong',
      'rombel-card-rombel-2a',
      'rombel-card-rombel-khusus',
    ]);

    expect(screen.getAllByText('Tingkat 1 Madrasah Ibtidaiyah').length).toBe(2);
    expect(screen.getByText('Tingkat 2 Madrasah Ibtidaiyah')).toBeDefined();
    expect(screen.getByText('Khusus / Lintas Tingkat')).toBeDefined();
    expect(screen.getByText('Ustz. Siti Rahmawati, S.Pd.I')).toBeDefined();
    expect(screen.getByText(/20 \/ 28/)).toBeDefined();
  });

  it('reveals archived rombels with Arsip badge and Pulihkan action when Tampilkan Arsip toggle is clicked', () => {
    render(<MasterRombelGrid rombels={mockRombels} />);

    expect(screen.queryByText('Kelas 1C Arsip')).toBeNull();

    const toggleButton = screen.getByRole('button', { name: /tampilkan arsip \(1\)/i });
    fireEvent.click(toggleButton);

    const archivedCard = screen.getByTestId('rombel-card-rombel-arsip');
    expect(within(archivedCard).getByText('Kelas 1C Arsip')).toBeDefined();
    expect(within(archivedCard).getByText('Arsip')).toBeDefined();
    expect(within(archivedCard).getByRole('button', { name: /pulihkan/i })).toBeDefined();
  });

  it('narrows visible cards when selecting a specific Tahun Ajaran filter', () => {
    render(<MasterRombelGrid rombels={mockRombels} />);

    expect(screen.getByText('Kelas 1A')).toBeDefined();
    expect(screen.getByText('Kelas 2A')).toBeDefined();

    const tahunSelect = screen.getByRole('combobox', { name: /filter tahun ajaran/i });
    fireEvent.click(tahunSelect);

    const option2025 = screen.getByRole('option', { name: '2025/2026' });
    fireEvent.click(option2025);

    expect(screen.getByText('Kelas 2A')).toBeDefined();
    expect(screen.queryByText('Kelas 1A')).toBeNull();
    expect(screen.queryByText('Kelas 1B')).toBeNull();
    expect(screen.queryByText('Kelas Khusus Tahfidz')).toBeNull();
  });

  it('opens RombelFormDialog in create mode and calls createRombelAction on submit', async () => {
    render(<MasterRombelGrid rombels={mockRombels} />);

    const addButton = screen.getByRole('button', { name: /\+ tambah rombel/i });
    fireEvent.click(addButton);

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/tambah rombel baru/i)).toBeDefined();

    fireEvent.change(within(dialog).getByLabelText(/nama rombel/i), {
      target: { value: 'Kelas 3A' },
    });

    const tingkatSelect = within(dialog).getByRole('combobox', { name: /tingkat/i });
    fireEvent.click(tingkatSelect);
    fireEvent.click(screen.getByRole('option', { name: /tingkat 3/i }));

    fireEvent.change(within(dialog).getByLabelText(/tahun ajaran/i), {
      target: { value: '2026/2027' },
    });
    fireEvent.change(within(dialog).getByLabelText(/nama guru wali kelas/i), {
      target: { value: 'Ust. Yusuf' },
    });
    fireEvent.change(within(dialog).getByLabelText(/kapasitas/i), {
      target: { value: '32' },
    });
    fireEvent.change(within(dialog).getByLabelText(/urutan/i), {
      target: { value: '5' },
    });

    const submitButton = within(dialog).getByRole('button', { name: /simpan rombel/i });
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(createRombelAction).toHaveBeenCalledTimes(1);
    });

    const submittedFormData = vi.mocked(createRombelAction).mock.calls[0][0];
    expect(submittedFormData.get('nama')).toBe('Kelas 3A');
    expect(submittedFormData.get('tingkat')).toBe('3');
    expect(submittedFormData.get('tahun_ajaran')).toBe('2026/2027');
    expect(submittedFormData.get('wali_kelas_nama')).toBe('Ust. Yusuf');
    expect(submittedFormData.get('kapasitas')).toBe('32');
    expect(submittedFormData.get('urutan')).toBe('5');
    expect(toast.success).toHaveBeenCalled();
    expect(mockRefresh).toHaveBeenCalled();
  });

  it('opens RombelFormDialog prefilled with rombel data on Atur Rombel and calls updateRombelAction on submit', async () => {
    render(<MasterRombelGrid rombels={mockRombels} />);

    const card1a = screen.getByTestId('rombel-card-rombel-1a');
    fireEvent.click(within(card1a).getByRole('button', { name: /atur rombel/i }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/atur rombel \(kelas 1a\)/i)).toBeDefined();
    expect((within(dialog).getByLabelText(/nama rombel/i) as HTMLInputElement).value).toBe('Kelas 1A');
    expect(within(dialog).getByRole('combobox', { name: /tingkat/i }).textContent).toMatch(/tingkat 1/i);
    expect((within(dialog).getByLabelText(/tahun ajaran/i) as HTMLInputElement).value).toBe('2026/2027');
    expect((within(dialog).getByLabelText(/nama guru wali kelas/i) as HTMLInputElement).value).toBe(
      'Ustz. Siti Rahmawati, S.Pd.I',
    );
    expect((within(dialog).getByLabelText(/kapasitas/i) as HTMLInputElement).value).toBe('28');
    expect((within(dialog).getByLabelText(/urutan/i) as HTMLInputElement).value).toBe('1');

    fireEvent.change(within(dialog).getByLabelText(/nama rombel/i), {
      target: { value: 'Kelas 1A Unggulan' },
    });
    fireEvent.change(within(dialog).getByLabelText(/kapasitas/i), {
      target: { value: '30' },
    });

    fireEvent.click(within(dialog).getByRole('button', { name: /simpan perubahan/i }));

    await waitFor(() => {
      expect(updateRombelAction).toHaveBeenCalledTimes(1);
    });

    const [rombelIdArg, submittedFormData] = vi.mocked(updateRombelAction).mock.calls[0];
    expect(rombelIdArg).toBe('rombel-1a');
    expect(submittedFormData.get('nama')).toBe('Kelas 1A Unggulan');
    expect(submittedFormData.get('tingkat')).toBe('1');
    expect(submittedFormData.get('tahun_ajaran')).toBe('2026/2027');
    expect(submittedFormData.get('wali_kelas_nama')).toBe('Ustz. Siti Rahmawati, S.Pd.I');
    expect(submittedFormData.get('kapasitas')).toBe('30');
    expect(submittedFormData.get('urutan')).toBe('1');
    expect(toast.success).toHaveBeenCalled();
    expect(mockRefresh).toHaveBeenCalled();
  });

  it('shows siswaCount confirmation when clicking Arsipkan on non-empty rombel and calls toggleArchiveRombelAction on confirm', async () => {
    render(<MasterRombelGrid rombels={mockRombels} />);

    const card1a = screen.getByTestId('rombel-card-rombel-1a');
    fireEvent.click(within(card1a).getByRole('button', { name: /arsipkan/i }));

    expect(await screen.findByText(/20 siswa/i)).toBeDefined();

    const confirmButton = screen.getByRole('button', { name: /ya, arsipkan/i });
    fireEvent.click(confirmButton);

    await waitFor(() => {
      expect(toggleArchiveRombelAction).toHaveBeenCalledWith('rombel-1a', false);
    });

    expect(toast.success).toHaveBeenCalled();
    expect(mockRefresh).toHaveBeenCalled();
  });

  it('disables Hapus for non-empty rombels with helper title and calls deleteRombelAction when confirming delete on empty rombel', async () => {
    render(<MasterRombelGrid rombels={mockRombels} />);

    const card1a = screen.getByTestId('rombel-card-rombel-1a');
    const disabledDeleteBtn = within(card1a).getByRole('button', {
      name: /hapus/i,
    }) as HTMLButtonElement;
    expect(disabledDeleteBtn.disabled).toBe(true);
    expect(disabledDeleteBtn.getAttribute('title')).toMatch(/20 siswa|masih memiliki/i);

    const cardKosong = screen.getByTestId('rombel-card-rombel-kosong');
    const enabledDeleteBtn = within(cardKosong).getByRole('button', {
      name: /hapus/i,
    }) as HTMLButtonElement;
    expect(enabledDeleteBtn.disabled).toBe(false);

    fireEvent.click(enabledDeleteBtn);

    expect(await screen.findByText(/hapus rombel/i)).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: /ya, hapus/i }));

    await waitFor(() => {
      expect(deleteRombelAction).toHaveBeenCalledWith('rombel-kosong');
    });

    expect(toast.success).toHaveBeenCalled();
    expect(mockRefresh).toHaveBeenCalled();
  });

  it('prevents dismissing RombelFormDialog with Escape while createRombelAction is pending', async () => {
    let resolveCreate!: (value: { success: boolean; message?: string }) => void;
    vi.mocked(createRombelAction).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveCreate = resolve;
        }),
    );

    render(<MasterRombelGrid rombels={mockRombels} />);

    fireEvent.click(screen.getByRole('button', { name: /\+ tambah rombel/i }));
    const dialog = await screen.findByRole('dialog');

    fireEvent.change(within(dialog).getByLabelText(/nama rombel/i), {
      target: { value: 'Kelas 4A' },
    });

    fireEvent.click(within(dialog).getByRole('button', { name: /simpan rombel/i }));

    await waitFor(() => {
      expect(createRombelAction).toHaveBeenCalledTimes(1);
    });

    // While pending, pressing Escape must not dismiss the dialog
    fireEvent.keyDown(dialog, { key: 'Escape', code: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeNull();

    // Once resolved, the dialog closes normally
    resolveCreate({ success: true });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });
});
