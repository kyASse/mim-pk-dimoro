import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import '@testing-library/jest-dom';
import { render, screen, fireEvent } from '@testing-library/react';
import GaleriCard, { GaleriItem, getCategoryBadgeClass } from '../GaleriCard';
import type { MasterKategoriRecord } from '@/lib/utils/kategori';

// Mock next/image
vi.mock('next/image', () => ({
  default: ({ fill, ...props }: React.ImgHTMLAttributes<HTMLImageElement> & { fill?: boolean }) => <img {...props} />,
}));

// Mock EditImageButton and DeleteImageButton
vi.mock('@/app/admin/galeri/EditImageButton', () => ({
  default: ({
    galeriId,
    categories,
  }: {
    galeriId: number;
    categories?: MasterKategoriRecord[];
  }) => (
    <button
      data-testid={`edit-btn-${galeriId}`}
      data-category-count={categories?.length ?? -1}
    >
      Edit
    </button>
  ),
}));

vi.mock('@/app/admin/galeri/DeleteImageButton', () => ({
  default: ({ galeriId }: { galeriId: number }) => (
    <button data-testid={`delete-btn-${galeriId}`}>Hapus</button>
  ),
}));

const mockItem: GaleriItem = {
  id: 10,
  image_url: 'https://example.com/kegiatan.jpg',
  keterangan: 'Upacara Hari Santri 2026 di Lapangan Madrasah',
  kategori: 'Ibadah',
  created_at: '2026-10-22T08:00:00Z',
};

const mockCategories: MasterKategoriRecord[] = [
  {
    id: 'cat-1',
    modul: 'galeri',
    nama: 'Ibadah',
    slug: 'ibadah',
    warna: '#16a34a',
    color_token: 'emerald',
    urutan: 1,
    is_active: true,
  },
  {
    id: 'cat-2',
    modul: 'galeri',
    nama: 'Ekstrakurikuler',
    slug: 'ekstrakurikuler',
    warna: '#e11d48',
    color_token: 'rose',
    urutan: 2,
    is_active: true,
  },
];

describe('GaleriCard', () => {
  it('renders image, caption, category badge, and action triggers correctly', () => {
    const handlePreview = vi.fn();
    render(<GaleriCard item={mockItem} onPreview={handlePreview} />);

    expect(screen.getByText('Upacara Hari Santri 2026 di Lapangan Madrasah')).toBeDefined();
    expect(screen.getByText('Ibadah')).toBeDefined();
    expect(screen.getByTestId('edit-btn-10')).toBeDefined();
    expect(screen.getByTestId('delete-btn-10')).toBeDefined();

    const img = screen.getByAltText('Upacara Hari Santri 2026 di Lapangan Madrasah');
    expect(img.getAttribute('src')).toBe('https://example.com/kegiatan.jpg');
  });

  it('triggers onPreview when preview button is clicked', () => {
    const handlePreview = vi.fn();
    render(<GaleriCard item={mockItem} onPreview={handlePreview} />);

    const previewBtn = screen.getByTestId('preview-btn-10');
    fireEvent.click(previewBtn);

    expect(handlePreview).toHaveBeenCalledTimes(1);
    expect(handlePreview).toHaveBeenCalledWith(mockItem);
  });

  it('forwards categories to EditImageButton and applies dynamic color badge class from categories', () => {
    const customItem: GaleriItem = {
      ...mockItem,
      id: 11,
      kategori: 'Ekstrakurikuler',
    };

    render(
      <GaleriCard
        item={customItem}
        categories={mockCategories}
        onPreview={vi.fn()}
      />,
    );

    const badge = screen.getByText('Ekstrakurikuler');
    expect(badge.className).toContain('bg-rose-50');
    expect(screen.getByTestId('edit-btn-11').getAttribute('data-category-count')).toBe('2');
  });

  it('renders legacy Bermain item safely with orange fallback badge when absent from categories', () => {
    const legacyItem: GaleriItem = {
      ...mockItem,
      id: 12,
      kategori: 'Bermain',
    };

    render(
      <GaleriCard
        item={legacyItem}
        categories={mockCategories}
        onPreview={vi.fn()}
      />,
    );

    const badge = screen.getByText('Bermain');
    expect(badge.className).toContain('bg-orange-50');
    expect(getCategoryBadgeClass('Bermain', mockCategories)).toContain('bg-orange-50');
    expect(getCategoryBadgeClass('Ekstrakurikuler', mockCategories)).toContain('bg-rose-50');
    expect(getCategoryBadgeClass('Tidak Dikenal', mockCategories)).toContain('bg-slate-50');
  });

  it('defaults categories to DEFAULT_GALERI_CATEGORIES in getCategoryBadgeClass when omitted', () => {
    expect(getCategoryBadgeClass('Ibadah')).toContain('bg-emerald-50');
    expect(getCategoryBadgeClass('Kegiatan Belajar')).toContain('bg-sky-50');
  });
});
