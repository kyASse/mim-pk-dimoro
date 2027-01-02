import { describe, it, expect, vi, beforeEach, beforeAll } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import EditForm from '../EditForm';
import { toast } from 'sonner';
import { updateBeritaAction } from '@/app/admin/berita/actions';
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

// Mock actions (both relative to EditForm and alias)
vi.mock('../actions', () => ({
  updateBeritaAction: vi.fn(),
}));
vi.mock('@/app/admin/berita/actions', () => ({
  updateBeritaAction: vi.fn(),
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
    nama: 'Buletin Lama',
    slug: 'buletin-lama',
    warna: '#0d9488',
    color_token: 'teal',
    urutan: 3,
    is_active: false,
  },
];

describe('EditForm Component (app/admin/berita/edit/EditForm.tsx)', () => {
  const mockBerita = {
    id: 101,
    judul: 'Kegiatan Pondok Ramadhan 1447 H',
    ringkasan: 'Seluruh santri mengikuti kegiatan pondok ramadhan.',
    isi_lengkap: '<p>Kegiatan dimulai dengan <strong>sholat dhuha</strong> berjamaah.</p>',
    image_url: '/images/ramadhan.jpg',
    status: 'terbit',
    tanggal_terbit: '2026-03-15T08:00:00.000Z',
    kategori: null as string | null,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('initializes form fields with existing berita data including isi_lengkap in RichTextEditor', () => {
    render(<EditForm berita={mockBerita} categories={mockCategories} />);

    const judulInput = screen.getByPlaceholderText(/Masukkan judul berita yang menarik/i) as HTMLInputElement;
    const ringkasanInput = screen.getByPlaceholderText(/Tulis ringkasan singkat tentang berita ini/i) as HTMLTextAreaElement;
    const editor = screen.getByTestId('rich-text-editor') as HTMLTextAreaElement;
    const kategoriTrigger = screen.getByLabelText(/Kategori/i);

    expect(judulInput.value).toBe(mockBerita.judul);
    expect(ringkasanInput.value).toBe(mockBerita.ringkasan);
    expect(editor.value).toBe(mockBerita.isi_lengkap);
    expect(kategoriTrigger.textContent).toContain('Pilih kategori berita');
  });

  it('submits updated data to updateBeritaAction successfully with kategori null when empty', async () => {
    const updateActionMock = vi
      .mocked(updateBeritaAction)
      .mockResolvedValue({ success: true, message: 'Berhasil' } as any);

    render(<EditForm berita={mockBerita} categories={mockCategories} />);

    // Edit judul and isiLengkap
    const judulInput = screen.getByPlaceholderText(/Masukkan judul berita yang menarik/i);
    fireEvent.change(judulInput, { target: { value: 'Judul Baru Ramadhan 1447 H' } });

    const editor = screen.getByTestId('rich-text-editor');
    fireEvent.change(editor, { target: { value: '<p>Konten yang diperbarui dengan RichTextEditor.</p>' } });

    const submitBtn = screen.getByRole('button', { name: /Simpan Perubahan/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(updateActionMock).toHaveBeenCalledTimes(1);
      expect(updateActionMock).toHaveBeenCalledWith(101, {
        judul: 'Judul Baru Ramadhan 1447 H',
        ringkasan: mockBerita.ringkasan,
        isi_lengkap: '<p>Konten yang diperbarui dengan RichTextEditor.</p>',
        status: 'terbit',
        tanggal_terbit: '2026-03-15',
        kategori: null,
      });

      expect(toast.success).toHaveBeenCalledWith('Berita berhasil diperbarui!');
      expect(mockPush).toHaveBeenCalledWith('/admin/berita');
      expect(mockRefresh).toHaveBeenCalled();
    });
  });

  it('handles submission errors gracefully', async () => {
    vi.mocked(updateBeritaAction).mockResolvedValue({
      success: false,
      message: 'Gagal memperbarui berita',
    } as any);

    render(<EditForm berita={mockBerita} categories={mockCategories} />);

    const submitBtn = screen.getByRole('button', { name: /Simpan Perubahan/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Terjadi kesalahan saat memperbarui berita');
    });
  });

  it('preserves archived status when editing an archived article', async () => {
    const updateActionMock = vi
      .mocked(updateBeritaAction)
      .mockResolvedValue({ success: true, message: 'Berhasil' });

    render(
      <EditForm
        berita={{
          ...mockBerita,
          status: 'arsip',
          kategori: 'Pengumuman',
        }}
        categories={mockCategories}
      />
    );

    expect(screen.getByLabelText(/Status/i).textContent).toContain('Diarsipkan');

    const submitBtn = screen.getByRole('button', { name: /Simpan Perubahan/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(updateActionMock).toHaveBeenCalledWith(101, {
        judul: mockBerita.judul,
        ringkasan: mockBerita.ringkasan,
        isi_lengkap: mockBerita.isi_lengkap,
        status: 'arsip',
        tanggal_terbit: '2026-03-15',
        kategori: 'Pengumuman',
      });
    });
  });

  it('initializes kategori from berita, allows clearing to null, and renders trimmed string when set', async () => {
    const updateActionMock = vi
      .mocked(updateBeritaAction)
      .mockResolvedValue({ success: true, message: 'Berhasil' });

    render(
      <EditForm
        berita={{
          ...mockBerita,
          kategori: '  Pengumuman  ',
        }}
        categories={mockCategories}
      />
    );

    const kategoriTrigger = screen.getByLabelText(/Kategori/i);
    expect(kategoriTrigger.textContent).toContain('Pengumuman');

    fireEvent.click(kategoriTrigger);
    fireEvent.click(screen.getByRole('option', { name: 'Tanpa Kategori' }));

    fireEvent.click(screen.getByRole('button', { name: /Simpan Perubahan/i }));

    await waitFor(() => {
      expect(updateActionMock).toHaveBeenCalledWith(101, {
        judul: mockBerita.judul,
        ringkasan: mockBerita.ringkasan,
        isi_lengkap: mockBerita.isi_lengkap,
        status: 'terbit',
        tanggal_terbit: '2026-03-15',
        kategori: null,
      });
    });
  });

  it('renders inactive historical category safely with Nonaktif label and preserves value on submit', async () => {
    const updateActionMock = vi
      .mocked(updateBeritaAction)
      .mockResolvedValue({ success: true, message: 'Berhasil' });

    render(
      <EditForm
        berita={{
          ...mockBerita,
          kategori: 'Buletin Lama',
        }}
        categories={mockCategories}
      />
    );

    const kategoriTrigger = screen.getByLabelText(/Kategori/i);
    expect(kategoriTrigger.textContent).toContain('Buletin Lama');

    fireEvent.click(kategoriTrigger);
    expect(screen.getByRole('option', { name: /Buletin Lama • Nonaktif/i })).toBeDefined();

    // Close popover before submit
    fireEvent.click(kategoriTrigger);
    fireEvent.click(screen.getByRole('button', { name: /Simpan Perubahan/i }));

    await waitFor(() => {
      expect(updateActionMock).toHaveBeenCalledWith(101, {
        judul: mockBerita.judul,
        ringkasan: mockBerita.ringkasan,
        isi_lengkap: mockBerita.isi_lengkap,
        status: 'terbit',
        tanggal_terbit: '2026-03-15',
        kategori: 'Buletin Lama',
      });
    });
  });
});
