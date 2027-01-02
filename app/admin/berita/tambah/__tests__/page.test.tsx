import { describe, it, expect, vi, beforeEach, beforeAll } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import TambahBeritaForm from '../TambahBeritaForm';
import { toast } from 'sonner';
import * as beritaActions from '@/app/admin/berita/actions';
import * as imageCompression from '@/lib/utils/image-compression';
import type { MasterKategoriRecord } from '@/lib/utils/kategori';

beforeAll(() => {
  class MockResizeObserver {
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
  }
  global.ResizeObserver = MockResizeObserver as any;

  class MockIntersectionObserver {
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
  }
  global.IntersectionObserver = MockIntersectionObserver as any;

  window.HTMLElement.prototype.scrollIntoView = vi.fn();
  window.HTMLElement.prototype.hasPointerCapture = vi.fn();
  window.HTMLElement.prototype.releasePointerCapture = vi.fn();
});

// Mock useRouter
const mockPush = vi.fn();
const mockRefresh = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
    refresh: mockRefresh,
  }),
}));

// Mock sonner
vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

// Mock createBeritaAction
vi.mock('@/app/admin/berita/actions', () => ({
  createBeritaAction: vi.fn(),
}));

// Mock kategori server actions used by DynamicCategoryCombobox
vi.mock('@/app/admin/actions/kategori', () => ({
  createCategoryAction: vi.fn(),
  updateCategoryAction: vi.fn(),
  deleteCategoryAction: vi.fn(),
}));

// Mock RichTextEditor
vi.mock('@/components/admin/berita/RichTextEditor', () => ({
  default: ({ value, onChange, placeholder, disabled }: any) => (
    <textarea
      data-testid="rich-text-editor"
      value={value}
      placeholder={placeholder}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
    />
  ),
}));

// Mock next/image
vi.mock('next/image', () => ({
  default: (props: any) => <img {...props} />,
}));

const mockCategories: MasterKategoriRecord[] = [
  {
    id: 'cat-1',
    modul: 'berita',
    nama: 'Pengumuman',
    slug: 'pengumuman',
    warna: '#d97706',
    color_token: 'amber',
    urutan: 1,
    is_active: true,
  },
  {
    id: 'cat-2',
    modul: 'berita',
    nama: 'PPDB',
    slug: 'ppdb',
    warna: '#2563eb',
    color_token: 'blue',
    urutan: 2,
    is_active: true,
  },
  {
    id: 'cat-3',
    modul: 'berita',
    nama: 'Arsip Lama',
    slug: 'arsip-lama',
    warna: '#64748b',
    color_token: 'slate',
    urutan: 3,
    is_active: false,
  },
];

describe('TambahBeritaForm (app/admin/berita/tambah/TambahBeritaForm.tsx)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders all form fields, 2-column sections, DynamicCategoryCombobox with allowClear, and RichTextEditor', () => {
    render(<TambahBeritaForm categories={mockCategories} />);

    expect(screen.getByText('Tambah Berita Baru')).toBeDefined();
    expect(screen.getByPlaceholderText(/Masukkan judul berita yang menarik/i)).toBeDefined();
    expect(screen.getByPlaceholderText(/Tulis ringkasan singkat tentang berita ini/i)).toBeDefined();
    expect(screen.getByTestId('rich-text-editor')).toBeDefined();
    expect(screen.getByText(/Tambahkan foto dan judul ke galeri/i)).toBeDefined();
    expect(screen.getAllByRole('button', { name: /Simpan Berita/i }).length).toBeGreaterThan(0);

    const kategoriTrigger = screen.getByLabelText(/Kategori/i);
    expect(kategoriTrigger).toBeDefined();
    fireEvent.click(kategoriTrigger);
    expect(screen.getByRole('option', { name: 'Tanpa Kategori' })).toBeDefined();
    expect(screen.getByRole('option', { name: 'Pengumuman' })).toBeDefined();
    expect(screen.getByRole('option', { name: 'PPDB' })).toBeDefined();
    expect(screen.queryByRole('option', { name: 'Arsip Lama' })).toBeNull();
  });

  it('shows error toast if submitted without an image', async () => {
    render(<TambahBeritaForm categories={mockCategories} />);

    fireEvent.change(screen.getByPlaceholderText(/Masukkan judul berita yang menarik/i), {
      target: { value: 'Judul Berita Test' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Tulis ringkasan singkat tentang berita ini/i), {
      target: { value: 'Ringkasan Berita Test' },
    });
    fireEvent.change(screen.getByTestId('rich-text-editor'), {
      target: { value: '<p>Konten berita lengkap</p>' },
    });

    const submitBtns = screen.getAllByRole('button', { name: /Simpan Berita/i });
    fireEvent.click(submitBtns[0]);

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Silakan pilih gambar untuk berita');
    });
  });

  it('compresses image and submits form data with empty kategori by default', async () => {
    const rawFile = new File(['raw image data'], 'cover.png', { type: 'image/png' });
    const compressedFile = new File(['compressed webp data'], 'cover.webp', { type: 'image/webp' });

    const compressSpy = vi
      .spyOn(imageCompression, 'compressImageToWebP')
      .mockResolvedValue(compressedFile);

    const createActionMock = vi
      .mocked(beritaActions.createBeritaAction)
      .mockResolvedValue({ success: true, message: 'Berhasil' } as any);

    render(<TambahBeritaForm categories={mockCategories} />);

    // Fill form
    fireEvent.change(screen.getByPlaceholderText(/Masukkan judul berita yang menarik/i), {
      target: { value: 'Inovasi Pembelajaran MIM PK' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Tulis ringkasan singkat tentang berita ini/i), {
      target: { value: 'Ringkasan inovasi pembelajaran modern.' },
    });
    fireEvent.change(screen.getByTestId('rich-text-editor'), {
      target: { value: '<p>Isi artikel <strong>inovatif</strong></p>' },
    });

    // Upload image
    const fileInput = document.getElementById('image-upload') as HTMLInputElement;
    fireEvent.change(fileInput, { target: { files: [rawFile] } });

    // Submit
    const submitBtns = screen.getAllByRole('button', { name: /Simpan Berita/i });
    fireEvent.click(submitBtns[0]);

    await waitFor(() => {
      expect(compressSpy).toHaveBeenCalledWith(rawFile);
      expect(createActionMock).toHaveBeenCalledTimes(1);

      const passedFormData = createActionMock.mock.calls[0][0];
      expect(passedFormData.get('judul')).toBe('Inovasi Pembelajaran MIM PK');
      expect(passedFormData.get('ringkasan')).toBe('Ringkasan inovasi pembelajaran modern.');
      expect(passedFormData.get('isiLengkap')).toBe('<p>Isi artikel <strong>inovatif</strong></p>');
      expect(passedFormData.get('kategori')).toBe('');
      expect(passedFormData.get('image')).toEqual(compressedFile);

      expect(toast.success).toHaveBeenCalledWith('Berita berhasil ditambahkan!');
      expect(mockPush).toHaveBeenCalledWith('/admin/berita');
      expect(mockRefresh).toHaveBeenCalled();
    });
  });

  it('submits selected kategori in FormData', async () => {
    const rawFile = new File(['raw image data'], 'cover.png', { type: 'image/png' });
    const compressedFile = new File(['compressed webp data'], 'cover.webp', { type: 'image/webp' });
    vi.spyOn(imageCompression, 'compressImageToWebP').mockResolvedValue(compressedFile);

    const createActionMock = vi
      .mocked(beritaActions.createBeritaAction)
      .mockResolvedValue({ success: true, message: 'Berhasil' });

    render(<TambahBeritaForm categories={mockCategories} />);

    fireEvent.change(screen.getByPlaceholderText(/Masukkan judul berita yang menarik/i), {
      target: { value: 'Info Penerimaan Siswa Baru' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Tulis ringkasan singkat tentang berita ini/i), {
      target: { value: 'Ringkasan PPDB terbaru.' },
    });
    fireEvent.change(screen.getByTestId('rich-text-editor'), {
      target: { value: '<p>Isi lengkap PPDB</p>' },
    });

    fireEvent.click(screen.getByLabelText(/Kategori/i));
    fireEvent.click(screen.getByRole('option', { name: 'Pengumuman' }));

    const fileInput = document.getElementById('image-upload') as HTMLInputElement;
    fireEvent.change(fileInput, { target: { files: [rawFile] } });

    const submitBtns = screen.getAllByRole('button', { name: /Simpan Berita/i });
    fireEvent.click(submitBtns[0]);

    await waitFor(() => {
      expect(createActionMock).toHaveBeenCalledTimes(1);
      expect(createActionMock.mock.calls[0][0].get('kategori')).toBe('Pengumuman');
    });
  });

  it('handles server action errors gracefully', async () => {
    const rawFile = new File(['raw image data'], 'cover.png', { type: 'image/png' });
    vi.spyOn(imageCompression, 'compressImageToWebP').mockResolvedValue(rawFile);

    vi.mocked(beritaActions.createBeritaAction).mockResolvedValue({
      success: false,
      message: 'Gagal membuat berita',
    } as any);

    render(<TambahBeritaForm categories={mockCategories} />);

    fireEvent.change(screen.getByPlaceholderText(/Masukkan judul berita yang menarik/i), {
      target: { value: 'Inovasi Pembelajaran' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Tulis ringkasan singkat tentang berita ini/i), {
      target: { value: 'Ringkasan' },
    });
    fireEvent.change(screen.getByTestId('rich-text-editor'), {
      target: { value: '<p>Isi</p>' },
    });

    const fileInput = document.getElementById('image-upload') as HTMLInputElement;
    fireEvent.change(fileInput, { target: { files: [rawFile] } });

    const submitBtns = screen.getAllByRole('button', { name: /Simpan Berita/i });
    fireEvent.click(submitBtns[0]);

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Gagal membuat berita');
    });
  });

  it('offers Diarsipkan status option in status selector', () => {
    render(<TambahBeritaForm categories={mockCategories} />);

    const statusTrigger = screen.getByLabelText(/Status Publikasi/i);
    fireEvent.click(statusTrigger);

    expect(screen.getByRole('option', { name: /Diarsipkan/i })).toBeDefined();
  });
});
