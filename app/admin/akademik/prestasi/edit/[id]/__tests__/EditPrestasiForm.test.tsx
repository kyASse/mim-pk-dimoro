import React from 'react';
import '@testing-library/jest-dom';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import EditPrestasiForm from '../EditPrestasiForm';
import { updatePrestasiAction } from '@/app/admin/akademik/actions';
import type { MasterKategoriRecord } from '@/lib/utils/kategori';

beforeAll(() => {
  global.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

vi.mock('next/image', () => ({
  default: ({
    fill: _fill,
    alt = '',
    ...props
  }: React.ImgHTMLAttributes<HTMLImageElement> & { fill?: boolean }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img alt={alt} {...props} />
  ),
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

vi.mock('@/app/admin/akademik/actions', () => ({
  updatePrestasiAction: vi.fn(),
}));

const mockCategories: MasterKategoriRecord[] = [
  {
    id: 'cat-akademik',
    modul: 'prestasi',
    nama: 'Akademik',
    slug: 'akademik',
    warna: '#2563eb',
    color_token: 'blue',
    urutan: 1,
    is_active: true,
  },
  {
    id: 'cat-tahfidz',
    modul: 'prestasi',
    nama: 'Keagamaan & Tahfidz',
    slug: 'keagamaan-tahfidz',
    warna: '#16a34a',
    color_token: 'emerald',
    urutan: 2,
    is_active: true,
  },
  {
    id: 'cat-inactive',
    modul: 'prestasi',
    nama: 'Kategori Lama',
    slug: 'kategori-lama',
    warna: '#64748b',
    color_token: 'slate',
    urutan: 3,
    is_active: false,
  },
];

const basePrestasi = {
  id: 17,
  tahun: 2026,
  nama_prestasi: 'Juara 1 KSM Matematika',
  tingkat: 'Nasional',
  kategori: 'Akademik',
  nama_siswa: 'Nadia Safira',
  deskripsi: 'Kemenag Kabupaten',
  dokumentasi_url: null,
};

describe('EditPrestasiForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(updatePrestasiAction).mockResolvedValue({
      success: true,
      message: 'Aksi berhasil dijalankan.',
    });
  });

  it('renders pre-filled prestasi.kategori in DynamicCategoryCombobox and hidden input', () => {
    render(
      <EditPrestasiForm
        prestasi={basePrestasi}
        imageUrl={null}
        categories={mockCategories}
      />,
    );

    const combobox = screen.getByRole('combobox');
    expect(combobox).toHaveTextContent('Akademik');

    const hiddenInput = document.querySelector(
      'input[type="hidden"][name="kategori"]',
    ) as HTMLInputElement | null;
    expect(hiddenInput).toBeInTheDocument();
    expect(hiddenInput?.value).toBe('Akademik');
  });

  it('handles legacy prestasi.kategori === null safely with placeholder and empty hidden input', () => {
    render(
      <EditPrestasiForm
        prestasi={{ ...basePrestasi, kategori: null }}
        imageUrl={null}
        categories={mockCategories}
      />,
    );

    const combobox = screen.getByRole('combobox');
    expect(combobox).toHaveTextContent(/pilih kategori prestasi \(opsional\)/i);

    const hiddenInput = document.querySelector(
      'input[type="hidden"][name="kategori"]',
    ) as HTMLInputElement | null;
    expect(hiddenInput).toBeInTheDocument();
    expect(hiddenInput?.value).toBe('');
  });

  it('supports allowClear (Tanpa Kategori) and submits cleared kategori in FormData', async () => {
    render(
      <EditPrestasiForm
        prestasi={basePrestasi}
        imageUrl={null}
        categories={mockCategories}
      />,
    );

    const combobox = screen.getByRole('combobox');
    fireEvent.click(combobox);

    const clearOption = screen.getByRole('option', { name: /tanpa kategori/i });
    fireEvent.click(clearOption);

    expect(combobox).toHaveTextContent(/pilih kategori prestasi \(opsional\)/i);
    const hiddenInput = document.querySelector(
      'input[type="hidden"][name="kategori"]',
    ) as HTMLInputElement;
    expect(hiddenInput.value).toBe('');

    fireEvent.click(screen.getByRole('button', { name: /simpan perubahan teks/i }));

    await waitFor(() => {
      expect(updatePrestasiAction).toHaveBeenCalledTimes(1);
    });

    const [calledId, submittedFormData] = vi.mocked(updatePrestasiAction).mock.calls[0];
    expect(calledId).toBe(17);
    expect(submittedFormData.get('action')).toBe('update_text');
    expect(submittedFormData.get('kategori')).toBe('');
  });

  it('submits updated kategori inside FormData with action=update_text', async () => {
    render(
      <EditPrestasiForm
        prestasi={{ ...basePrestasi, kategori: null }}
        imageUrl={null}
        categories={mockCategories}
      />,
    );

    const combobox = screen.getByRole('combobox');
    fireEvent.click(combobox);
    fireEvent.click(screen.getByRole('option', { name: /keagamaan & tahfidz/i }));

    expect(combobox).toHaveTextContent('Keagamaan & Tahfidz');

    fireEvent.click(screen.getByRole('button', { name: /simpan perubahan teks/i }));

    await waitFor(() => {
      expect(updatePrestasiAction).toHaveBeenCalledTimes(1);
    });

    const [calledId, submittedFormData] = vi.mocked(updatePrestasiAction).mock.calls[0];
    expect(calledId).toBe(17);
    expect(submittedFormData.get('action')).toBe('update_text');
    expect(submittedFormData.get('kategori')).toBe('Keagamaan & Tahfidz');
    expect(submittedFormData.get('tingkat')).toBe('Nasional');
    expect(submittedFormData.get('nama_siswa')).toBe('Nadia Safira');
  });

  it('preserves inactive legacy prestasi.kategori value in combobox and hidden input', () => {
    render(
      <EditPrestasiForm
        prestasi={{ ...basePrestasi, kategori: 'Kategori Lama' }}
        imageUrl={null}
        categories={mockCategories}
      />,
    );

    const combobox = screen.getByRole('combobox');
    expect(combobox).toHaveTextContent('Kategori Lama');

    const hiddenInput = document.querySelector(
      'input[type="hidden"][name="kategori"]',
    ) as HTMLInputElement | null;
    expect(hiddenInput?.value).toBe('Kategori Lama');

    fireEvent.click(combobox);
    const inactiveOption = screen.getByRole('option', {
      name: /Kategori Lama • Nonaktif/i,
    });
    expect(inactiveOption).toBeDisabled();
  });
});
