import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import '@testing-library/jest-dom';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import GaleriUploadForm from '../GaleriUploadForm';
import { DEFAULT_KATEGORI_BY_MODUL } from '@/lib/constants/kategori';
import type { MasterKategoriRecord } from '@/lib/utils/kategori';
import { createCategoryAction } from '@/app/admin/actions/kategori';

// Mock next/image
vi.mock('next/image', () => ({
  default: ({ fill, ...props }: React.ImgHTMLAttributes<HTMLImageElement> & { fill?: boolean }) => <img {...props} />,
}));

// Mock next/navigation
const mockPush = vi.fn();
const mockRefresh = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
    refresh: mockRefresh,
  }),
}));

// Mock kategori actions & sonner for DynamicCategoryCombobox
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

// Mock Supabase client
const mockUpload = vi.fn().mockResolvedValue({ error: null });
const mockGetPublicUrl = vi.fn().mockReturnValue({
  data: { publicUrl: 'https://example.com/storage/v1/object/public/konten-publik/galeri/test.jpg' },
});
const mockInsert = vi.fn().mockResolvedValue({ error: null });

vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    storage: {
      from: () => ({
        upload: mockUpload,
        getPublicUrl: mockGetPublicUrl,
      }),
    },
    from: () => ({
      insert: mockInsert,
    }),
  }),
}));

const customInitialCategories: MasterKategoriRecord[] = [
  {
    id: 'cat-inactive',
    modul: 'galeri',
    nama: 'Arsip Lama',
    slug: 'arsip-lama',
    warna: '#64748b',
    color_token: 'slate',
    urutan: 1,
    is_active: false,
  },
  {
    id: 'cat-pramuka',
    modul: 'galeri',
    nama: 'Dokumentasi Pramuka',
    slug: 'dokumentasi-pramuka',
    warna: '#16a34a',
    color_token: 'emerald',
    urutan: 2,
    is_active: true,
  },
  {
    id: 'cat-kbm',
    modul: 'galeri',
    nama: 'Kegiatan Belajar',
    slug: 'kegiatan-belajar',
    warna: '#0284c7',
    color_token: 'sky',
    urutan: 3,
    is_active: true,
  },
];

describe('GaleriUploadForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders form inputs, category selector, dropzone, and tips card', () => {
    render(<GaleriUploadForm />);

    expect(screen.getByText(/Keterangan \/ Judul Foto/i)).toBeDefined();
    expect(screen.getByPlaceholderText(/Tuliskan keterangan foto/i)).toBeDefined();
    expect(screen.getAllByText(/Kategori/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Pilih foto atau drag & drop/i)).toBeDefined();
    expect(screen.getByText(/Panduan Unggah Foto/i)).toBeDefined();
  });

  it('displays image preview when a file is selected', () => {
    render(<GaleriUploadForm />);

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    expect(fileInput).toBeDefined();

    const file = new File(['dummy-image'], 'kegiatan-sekolah.jpg', { type: 'image/jpeg' });
    Object.defineProperty(file, 'size', { value: 1024 * 500 }); // 500 KB

    // Mock URL.createObjectURL
    const mockCreateObjectURL = vi.fn().mockReturnValue('blob:http://localhost/test-preview');
    global.URL.createObjectURL = mockCreateObjectURL;
    global.URL.revokeObjectURL = vi.fn();

    fireEvent.change(fileInput, { target: { files: [file] } });

    expect(mockCreateObjectURL).toHaveBeenCalledWith(file);
    expect(screen.getByText(/kegiatan-sekolah\.jpg/i)).toBeDefined();
  });

  it('uses DynamicCategoryCombobox with DEFAULT_KATEGORI_BY_MODUL.galeri (excluding Bermain) when initialCategories is omitted', () => {
    render(<GaleriUploadForm />);

    const combobox = screen.getByRole('combobox');
    expect(combobox).toHaveTextContent('Kegiatan Belajar');

    fireEvent.click(combobox);

    for (const item of DEFAULT_KATEGORI_BY_MODUL.galeri) {
      expect(screen.getByRole('option', { name: new RegExp(item.nama, 'i') })).toBeInTheDocument();
    }
    expect(screen.queryByRole('option', { name: /^Bermain$/i })).not.toBeInTheDocument();
  });

  it('defaults to first active category from initialCategories, hides inactive choices, and allows selecting another category', () => {
    render(<GaleriUploadForm initialCategories={customInitialCategories} />);

    const combobox = screen.getByRole('combobox');
    expect(combobox).toHaveTextContent('Dokumentasi Pramuka');

    fireEvent.click(combobox);
    expect(screen.queryByRole('option', { name: /Arsip Lama/i })).not.toBeInTheDocument();

    const kbmOption = screen.getByRole('option', { name: /Kegiatan Belajar/i });
    fireEvent.click(kbmOption);

    expect(combobox).toHaveTextContent('Kegiatan Belajar');
  });

  it('supports adding a new category inline via DynamicCategoryCombobox', async () => {
    vi.mocked(createCategoryAction).mockResolvedValueOnce({
      success: true,
      data: {
        id: 'cat-robotik',
        modul: 'galeri',
        nama: 'Robotik',
        slug: 'robotik',
        warna: '#64748b',
        color_token: 'slate',
        urutan: 4,
        is_active: true,
      },
    });

    render(<GaleriUploadForm initialCategories={customInitialCategories} />);

    const combobox = screen.getByRole('combobox');
    fireEvent.click(combobox);

    const newInput = screen.getByLabelText(/nama kategori baru/i);
    fireEvent.change(newInput, { target: { value: 'Robotik' } });
    fireEvent.click(screen.getByRole('button', { name: /^tambah$/i }));

    await waitFor(() => {
      expect(createCategoryAction).toHaveBeenCalledWith({
        modul: 'galeri',
        nama: 'Robotik',
        color_token: 'slate',
      });
    });

    expect(combobox).toHaveTextContent('Robotik');
  });
});
