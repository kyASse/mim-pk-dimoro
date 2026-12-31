import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { render, screen } from '@testing-library/react';
import KelolaBeritaPage from '../page';
import * as serverLib from '@/lib/supabase/server';
import { getCategoriesByModul } from '@/lib/services/kategori';
import type { MasterKategoriRecord } from '@/lib/utils/kategori';

// Mock redirect
const mockRedirect = vi.fn();
vi.mock('next/navigation', () => ({
  redirect: (path: string) => mockRedirect(path),
}));

// Mock kategori service
vi.mock('@/lib/services/kategori', () => ({
  getCategoriesByModul: vi.fn(),
}));

// Mock next/link
vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: any) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

// Mock BeritaTable
vi.mock('@/components/admin/berita/BeritaTable', () => ({
  default: ({
    berita,
    categories,
  }: {
    berita: any[];
    categories?: MasterKategoriRecord[];
  }) => (
    <div
      data-testid="mock-berita-table"
      data-count={berita.length}
      data-category-count={categories?.length ?? -1}
      data-categories={categories?.map((c) => c.nama).join(',') ?? ''}
    >
      BeritaTable Mock ({berita.length} items)
    </div>
  ),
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
    is_active: false,
  },
];

describe('KelolaBeritaPage (app/admin/berita/page.tsx)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getCategoriesByModul).mockResolvedValue(mockCategories);
  });

  it('redirects to login when user is not authenticated', async () => {
    vi.spyOn(serverLib, 'createClient').mockResolvedValueOnce({
      auth: {
        getUser: vi.fn().mockResolvedValueOnce({ data: { user: null } }),
      },
    } as any);

    await KelolaBeritaPage();
    expect(mockRedirect).toHaveBeenCalledWith('/auth/login');
    expect(getCategoriesByModul).not.toHaveBeenCalled();
  });

  it('requests kategori column and passes master categories to BeritaTable when authenticated', async () => {
    const mockData = [
      {
        id: 1,
        judul: 'Berita Sekolah 1',
        ringkasan: 'Ringkasan 1',
        tanggal_terbit: '2026-03-01',
        image_url: 'https://test.com/1.jpg',
        status: 'terbit',
        kategori: 'Pengumuman',
      },
    ];

    const mockOrder = vi.fn().mockResolvedValueOnce({ data: mockData, error: null });
    const mockSelect = vi.fn().mockReturnValueOnce({ order: mockOrder });

    vi.spyOn(serverLib, 'createClient').mockResolvedValueOnce({
      auth: {
        getUser: vi.fn().mockResolvedValueOnce({ data: { user: { id: 'user-1' } } }),
      },
      from: vi.fn().mockReturnValueOnce({
        select: mockSelect,
      }),
    } as any);

    const jsx = await KelolaBeritaPage();
    render(jsx as React.ReactElement);

    expect(mockSelect).toHaveBeenCalledWith(
      'id, judul, ringkasan, tanggal_terbit, image_url, status, kategori'
    );
    expect(getCategoriesByModul).toHaveBeenCalledWith('berita', { includeInactive: true });
    expect(screen.getByText('Kelola Berita & Artikel')).toBeDefined();
    expect(screen.getByRole('link', { name: /Tambah Berita/i })).toBeDefined();
    const tableEl = screen.getByTestId('mock-berita-table');
    expect(tableEl).toBeDefined();
    expect(tableEl.getAttribute('data-count')).toBe('1');
    expect(tableEl.getAttribute('data-category-count')).toBe('2');
    expect(tableEl.getAttribute('data-categories')).toBe('Pengumuman,PPDB');
  });
});
