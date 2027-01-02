import { describe, it, expect, vi, beforeEach } from 'vitest';
import '@testing-library/jest-dom';
import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import EditKegiatanForm from '../EditKegiatanForm';
import { updateKegiatanAction } from '../../../actions';
import type { MasterKategoriRecord } from '@/lib/utils/kategori';

global.ResizeObserver = class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const mockPush = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
  }),
}));

vi.mock('../../../actions', () => ({
  updateKegiatanAction: vi.fn(),
}));

vi.mock('@/app/admin/actions/kategori', () => ({
  listCategoriesAction: vi.fn().mockResolvedValue({ success: true, data: [] }),
  createCategoryAction: vi.fn(),
  updateCategoryAction: vi.fn(),
  toggleCategoryActiveAction: vi.fn(),
  deleteCategoryAction: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

const mockCategories: MasterKategoriRecord[] = [
  {
    id: 'cat-active-1',
    modul: 'kalender',
    nama: 'Kegiatan Sekolah',
    slug: 'kegiatan-sekolah',
    warna: '#16a34a',
    color_token: 'emerald',
    urutan: 1,
    is_active: true,
  },
  {
    id: 'cat-active-2',
    modul: 'kalender',
    nama: 'Parenting',
    slug: 'parenting',
    warna: '#2563eb',
    color_token: 'blue',
    urutan: 2,
    is_active: true,
  },
  {
    id: 'cat-inactive',
    modul: 'kalender',
    nama: 'Pekan Muharram Lama',
    slug: 'pekan-muharram-lama',
    warna: '#c026d3',
    color_token: 'fuchsia',
    urutan: 3,
    is_active: false,
  },
];

const inactiveEvent = {
  id: 42,
  judul: 'Pawai Tahun Baru Hijriah',
  tanggal: '2026-07-07',
  tanggal_berakhir: null,
  waktu: '07:30 - 10:00 WIB',
  kategori: 'Pekan Muharram Lama',
  deskripsi: 'Kegiatan historis tahun ajaran sebelumnya.',
  warna: '#c026d3',
};

describe('EditKegiatanForm Component (app/admin/kalender/edit/[id]/EditKegiatanForm.tsx)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(updateKegiatanAction).mockResolvedValue({
      success: true,
      message: 'Kegiatan berhasil diperbarui.',
    });
  });

  it('preserves inactive historical category in DynamicCategoryCombobox with Nonaktif label and custom colors', () => {
    render(<EditKegiatanForm kegiatan={inactiveEvent} categories={mockCategories} />);

    // Combobox renders inactive historical value without falling back
    const combobox = screen.getByRole('combobox');
    expect(combobox).toHaveTextContent('Pekan Muharram Lama');

    // Quick category pills exclude inactive categories
    expect(screen.getByRole('button', { name: 'Kegiatan Sekolah' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Parenting' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Pekan Muharram Lama' })).toBeNull();

    // Live Preview preserves custom fuchsia token classes & dot color
    const previewTitle = screen.getByText('Pawai Tahun Baru Hijriah');
    const previewCard = previewTitle.parentElement as HTMLElement;
    const previewBadge = within(previewCard).getByText('Pekan Muharram Lama');
    expect(previewBadge).toHaveClass(
      'bg-fuchsia-50',
      'border-fuchsia-200',
      'text-fuchsia-900',
      'dark:bg-fuchsia-950/40',
      'dark:text-fuchsia-200',
    );
    expect(previewBadge.querySelector('span')).toHaveStyle({ backgroundColor: '#c026d3' });

    // Hidden inputs preserve kategori and resolved warna hex
    const hiddenKategori = document.querySelector('input[type="hidden"][name="kategori"]') as HTMLInputElement | null;
    const hiddenWarna = document.querySelector('input[type="hidden"][name="warna"]') as HTMLInputElement | null;
    expect(hiddenKategori?.value).toBe('Pekan Muharram Lama');
    expect(hiddenWarna?.value).toBe('#c026d3');

    // Opening combobox shows disabled Nonaktif option
    fireEvent.click(combobox);
    const inactiveOption = screen.getByRole('option', { name: /Pekan Muharram Lama • Nonaktif/i });
    expect(inactiveOption).toBeDisabled();
    expect(inactiveOption).toHaveAttribute('aria-selected', 'true');
  });

  it('submits unchanged inactive category cleanly', async () => {
    const { container } = render(
      <EditKegiatanForm kegiatan={inactiveEvent} categories={mockCategories} />,
    );

    const form = container.querySelector('form') as HTMLFormElement;
    fireEvent.submit(form);

    await waitFor(() => {
      expect(updateKegiatanAction).toHaveBeenCalledTimes(1);
    });

    const [kegiatanId, _prevState, submittedFormData] = vi.mocked(updateKegiatanAction).mock.calls[0];
    expect(kegiatanId).toBe(42);
    expect(submittedFormData.get('judul')).toBe('Pawai Tahun Baru Hijriah');
    expect(submittedFormData.get('kategori')).toBe('Pekan Muharram Lama');
    expect(submittedFormData.get('warna')).toBe('#c026d3');
  });
});
