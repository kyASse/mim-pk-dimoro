import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { render, screen } from '@testing-library/react';
import KelolaGaleriPage from '../page';
import type { MasterKategoriRecord } from '@/lib/utils/kategori';

// Mock Supabase Server Client
vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(),
}));

// Mock Kategori Service
vi.mock('@/lib/services/kategori', () => ({
  getCategoriesByModul: vi.fn(),
}));

// Mock next/navigation
vi.mock('next/navigation', () => ({
  redirect: vi.fn(),
}));

// Mock GaleriAdminHub
vi.mock('@/components/admin/galeri/GaleriAdminHub', () => ({
  default: ({
    items,
    initialCategories,
  }: {
    items: unknown[];
    initialCategories?: MasterKategoriRecord[];
  }) => (
    <div
      data-testid="galeri-admin-hub"
      data-item-count={items.length}
      data-category-count={initialCategories?.length ?? -1}
      data-categories={initialCategories?.map((c) => c.nama).join(',') ?? ''}
    >
      GaleriAdminHub Mock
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

import { createClient } from '@/lib/supabase/server';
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
    nama: 'Ibadah',
    slug: 'ibadah',
    warna: '#16a34a',
    color_token: 'emerald',
    urutan: 2,
    is_active: false,
  },
];

describe('KelolaGaleriPage Server Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getCategoriesByModul).mockResolvedValue(mockCategories);
  });

  it('renders breadcrumbs, title, public gallery shortcut link, and GaleriAdminHub with initialCategories', async () => {
    const mockSupabase = {
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: { user: { id: 'admin-123' } },
        }),
      },
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          order: vi.fn().mockResolvedValue({
            data: [
              { id: 1, image_url: 'https://example.com/1.jpg', keterangan: 'Foto 1', kategori: 'Ibadah' },
            ],
            error: null,
          }),
        }),
      }),
    };

    vi.mocked(createClient).mockResolvedValue(mockSupabase as unknown as Awaited<ReturnType<typeof createClient>>);

    const jsx = await KelolaGaleriPage();
    render(jsx);

    expect(screen.getByText('Dasbor')).toBeDefined();
    expect(screen.getByText('Manajemen Galeri Madrasah')).toBeDefined();
    expect(screen.getByText('Lihat Galeri Publik')).toBeDefined();
    expect(getCategoriesByModul).toHaveBeenCalledWith('galeri', { includeInactive: true });

    const hub = screen.getByTestId('galeri-admin-hub');
    expect(hub.getAttribute('data-item-count')).toBe('1');
    expect(hub.getAttribute('data-category-count')).toBe('2');
    expect(hub.getAttribute('data-categories')).toBe('Kegiatan Belajar,Ibadah');
  });
});
