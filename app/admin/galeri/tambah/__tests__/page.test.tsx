import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { render, screen } from '@testing-library/react';
import TambahGaleriPage from '../page';
import type { MasterKategoriRecord } from '@/lib/utils/kategori';

// Mock Kategori Service
vi.mock('@/lib/services/kategori', () => ({
  getCategoriesByModul: vi.fn(),
}));

// Mock GaleriUploadForm
vi.mock('@/components/admin/galeri/GaleriUploadForm', () => ({
  default: ({ initialCategories }: { initialCategories?: MasterKategoriRecord[] }) => (
    <div
      data-testid="galeri-upload-form"
      data-category-count={initialCategories?.length ?? -1}
      data-categories={initialCategories?.map((c) => c.nama).join(',') ?? ''}
    >
      GaleriUploadForm Mock
    </div>
  ),
}));

// Mock next/link
vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

import { getCategoriesByModul } from '@/lib/services/kategori';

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
    nama: 'Seni & Kreativitas',
    slug: 'seni-kreativitas',
    warna: '#9333ea',
    color_token: 'purple',
    urutan: 2,
    is_active: true,
  },
];

describe('TambahGaleriPage Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getCategoriesByModul).mockResolvedValue(mockCategories);
  });

  it('renders breadcrumbs, title, back link, and GaleriUploadForm with initialCategories', async () => {
    render(await TambahGaleriPage());

    expect(screen.getByText('Dasbor')).toBeDefined();
    expect(screen.getByText('Galeri Foto')).toBeDefined();
    expect(screen.getByText('Studio Unggah Foto')).toBeDefined();
    expect(screen.getByText('Kembali')).toBeDefined();
    expect(getCategoriesByModul).toHaveBeenCalledWith('galeri', { includeInactive: true });

    const form = screen.getByTestId('galeri-upload-form');
    expect(form).toBeDefined();
    expect(form.getAttribute('data-category-count')).toBe('2');
    expect(form.getAttribute('data-categories')).toBe('Kegiatan Belajar,Seni & Kreativitas');
  });
});
