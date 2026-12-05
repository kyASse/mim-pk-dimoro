import React from 'react';
import '@testing-library/jest-dom';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import EditImageButton from '../EditImageButton';
import { updateGaleriAction } from '../actions';
import { createCategoryAction } from '@/app/admin/actions/kategori';
import type { MasterKategoriRecord } from '@/lib/utils/kategori';

beforeAll(() => {
  class MockResizeObserver {
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
  }
  global.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;
});

vi.mock('next/image', () => ({
  default: ({
    fill,
    unoptimized,
    ...props
  }: React.ImgHTMLAttributes<HTMLImageElement> & { fill?: boolean; unoptimized?: boolean }) => (
    <img {...props} />
  ),
}));

vi.mock('../actions', () => ({
  updateGaleriAction: vi.fn(),
  deleteGaleriAction: vi.fn(),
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
  },
}));

const mockCategories: MasterKategoriRecord[] = [
  {
    id: 'cat-1',
    modul: 'galeri',
    nama: 'Kegiatan Belajar',
    slug: 'kegiatan-belajar',
    warna: '#0284c7',
    color_token: 'sky',
    urutan: 1,
    is_active: true,
  },
  {
    id: 'cat-2',
    modul: 'galeri',
    nama: 'Ibadah',
    slug: 'ibadah',
    warna: '#16a34a',
    color_token: 'emerald',
    urutan: 2,
    is_active: true,
  },
  {
    id: 'cat-inactive',
    modul: 'galeri',
    nama: 'Kategori Lama',
    slug: 'kategori-lama',
    warna: '#64748b',
    color_token: 'slate',
    urutan: 3,
    is_active: false,
  },
];

describe('EditImageButton', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(updateGaleriAction).mockResolvedValue({
      success: true,
      message: 'Galeri berhasil diperbarui.',
    });
  });

  it('uses DynamicCategoryCombobox without hardcoded Bermain, preserves mobile input classes, and submits selected category', async () => {
    render(
      <EditImageButton
        galeriId={42}
        imageUrl="https://example.com/foto.jpg"
        keterangan="Keterangan Awal"
        kategori="Kegiatan Belajar"
        categories={mockCategories}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /edit/i }));

    const captionInput = screen.getByLabelText(/keterangan \/ judul foto/i);
    expect(captionInput).toHaveClass('h-10', 'text-sm', 'sm:h-9', 'sm:text-xs');

    const combobox = screen.getByRole('combobox');
    expect(combobox).toHaveTextContent('Kegiatan Belajar');

    fireEvent.click(combobox);
    expect(screen.queryByRole('option', { name: /^Bermain$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /Kategori Lama/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('option', { name: /Ibadah/i }));
    expect(combobox).toHaveTextContent('Ibadah');

    fireEvent.change(captionInput, { target: { value: 'Keterangan Baru' } });
    fireEvent.click(screen.getByRole('button', { name: /simpan perubahan/i }));

    await waitFor(() => {
      expect(updateGaleriAction).toHaveBeenCalledWith(42, {
        keterangan: 'Keterangan Baru',
        kategori: 'Ibadah',
        image: null,
      });
    });
  });

  it('preserves legacy Bermain value safely via DynamicCategoryCombobox Nonaktif option', () => {
    render(
      <EditImageButton
        galeriId={99}
        imageUrl="https://example.com/legacy.jpg"
        keterangan="Foto Bermain Lama"
        kategori="Bermain"
        categories={mockCategories}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /edit/i }));

    const combobox = screen.getByRole('combobox');
    expect(combobox).toHaveTextContent('Bermain');

    fireEvent.click(combobox);
    const inactiveOption = screen.getByRole('option', { name: /Bermain • Nonaktif/i });
    expect(inactiveOption).toBeDisabled();
  });

  it('propagates onCategoriesChange when adding a new category inline', async () => {
    const onCategoriesChange = vi.fn();
    vi.mocked(createCategoryAction).mockResolvedValueOnce({
      success: true,
      data: {
        id: 'cat-new',
        modul: 'galeri',
        nama: 'Tahfidz',
        slug: 'tahfidz',
        warna: '#64748b',
        color_token: 'slate',
        urutan: 4,
        is_active: true,
      },
    });

    render(
      <EditImageButton
        galeriId={55}
        imageUrl="https://example.com/tahfidz.jpg"
        keterangan="Tahfidz Pagi"
        kategori="Ibadah"
        categories={mockCategories}
        onCategoriesChange={onCategoriesChange}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /edit/i }));
    fireEvent.click(screen.getByRole('combobox'));

    fireEvent.change(screen.getByLabelText(/nama kategori baru/i), {
      target: { value: 'Tahfidz' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^tambah$/i }));

    await waitFor(() => {
      expect(onCategoriesChange).toHaveBeenCalledTimes(1);
    });
    expect(screen.getByRole('combobox')).toHaveTextContent('Tahfidz');
  });

  it('closes only the category combobox dropdown on Escape without closing the Edit Informasi Foto dialog', () => {
    render(
      <EditImageButton
        galeriId={42}
        imageUrl="https://example.com/foto.jpg"
        keterangan="Keterangan Awal"
        kategori="Kegiatan Belajar"
        categories={mockCategories}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /edit/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    const captionInput = screen.getByLabelText(/keterangan \/ judul foto/i) as HTMLInputElement;
    fireEvent.change(captionInput, { target: { value: 'Draft Belum Disimpan' } });

    const combobox = screen.getByRole('combobox');
    fireEvent.click(combobox);
    expect(screen.getByRole('listbox')).toBeInTheDocument();

    const searchInput = screen.getByLabelText(/cari kategori/i);
    fireEvent.keyDown(searchInput, { key: 'Escape', code: 'Escape' });

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(captionInput.value).toBe('Draft Belum Disimpan');

    // Pressing Escape a second time (now that combobox is closed) closes the parent dialog
    fireEvent.keyDown(document, { key: 'Escape', code: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
