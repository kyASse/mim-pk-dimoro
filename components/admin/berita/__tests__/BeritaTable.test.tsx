import { describe, it, expect, vi, beforeEach, beforeAll } from 'vitest';
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import BeritaTable, { BeritaItem } from '../BeritaTable';
import type { MasterKategoriRecord } from '@/lib/utils/kategori';

beforeAll(() => {
  class MockResizeObserver {
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
  }
  global.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;

  window.HTMLElement.prototype.scrollIntoView = vi.fn();
  window.HTMLElement.prototype.hasPointerCapture = vi.fn();
  window.HTMLElement.prototype.releasePointerCapture = vi.fn();
});

// Mock next/image
vi.mock('next/image', () => ({
  default: ({ fill, ...props }: any) => <img {...props} />,
}));

// Mock next/link
vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: any) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

// Mock DeleteButton
vi.mock('@/app/admin/berita/DeleteButton', () => ({
  default: ({ beritaId }: { beritaId: number }) => (
    <button data-testid={`delete-btn-${beritaId}`}>Hapus</button>
  ),
}));

// Mock ArchiveStatusButton
vi.mock('@/components/admin/berita/ArchiveStatusButton', () => ({
  default: ({ beritaId, currentStatus }: { beritaId: number; currentStatus: string }) => (
    <button data-testid={`archive-btn-${beritaId}`} data-status={currentStatus}>
      {currentStatus === 'arsip' ? 'Terbitkan' : 'Arsipkan'}
    </button>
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
    warna: '#0284c7',
    color_token: 'sky',
    urutan: 2,
    is_active: true,
  },
];

const mockBerita: BeritaItem[] = [
  {
    id: 1,
    judul: 'Kegiatan Pondok Ramadhan 1447 H',
    ringkasan: 'Seluruh siswa antusias mengikuti kegiatan pondok ramadhan.',
    tanggal_terbit: '2026-03-15T08:00:00Z',
    image_url: 'https://test.com/ramadhan.jpg',
    status: 'terbit',
    kategori: 'Pengumuman',
  },
  {
    id: 2,
    judul: 'Prestasi Juara 1 Robotik Tingkat Provinsi',
    ringkasan: 'Tim robotik MIM PK Dimoro menjuarai ajang kompetisi.',
    tanggal_terbit: '2026-03-20T10:00:00Z',
    image_url: 'https://test.com/robotik.jpg',
    status: 'published',
    kategori: 'PPDB',
  },
  {
    id: 3,
    judul: 'Rencana Pelaksanaan Outing Class 2026',
    ringkasan: 'Informasi rencana kegiatan outing class semester genap.',
    tanggal_terbit: '2026-04-01T07:30:00Z',
    image_url: 'https://test.com/outing.jpg',
    status: 'draft',
    kategori: null,
  },
  {
    id: 4,
    judul: 'Dokumentasi Wisuda Tahfidz 2024',
    ringkasan: 'Arsip kegiatan wisuda tahfidz angkatan sebelumnya.',
    tanggal_terbit: '2024-06-15T08:00:00Z',
    image_url: 'https://test.com/wisuda.jpg',
    status: 'arsip',
    kategori: 'Prestasi',
  },
];

describe('BeritaTable component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders metric cards with correct counts including archive', () => {
    render(<BeritaTable berita={mockBerita} categories={mockCategories} />);

    // Total: 4, Diterbitkan: 2, Draft: 1, Arsip: 1
    expect(screen.getByText('Total Berita')).toBeDefined();
    expect(screen.getAllByText('Diterbitkan').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Draft').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Arsip').length).toBeGreaterThan(0);

    const totalCount = screen.getByTestId('stat-total-count');
    const publishedCount = screen.getByTestId('stat-published-count');
    const draftCount = screen.getByTestId('stat-draft-count');
    const archivedCount = screen.getByTestId('stat-archived-count');

    expect(totalCount.textContent).toBe('4');
    expect(publishedCount.textContent).toBe('2');
    expect(draftCount.textContent).toBe('1');
    expect(archivedCount.textContent).toBe('1');
  });

  it('filters data when status pill tabs are clicked and enforces mobile tab safeguards', () => {
    render(<BeritaTable berita={mockBerita} categories={mockCategories} />);

    // Click Draft tab
    const draftTab = screen.getByRole('button', { name: /^draft/i });
    expect(draftTab.className).toContain('shrink-0');
    expect(draftTab.className).toContain('whitespace-nowrap');
    expect(draftTab.className).toContain('min-w-max');
    expect(draftTab.className).toContain('px-4');

    fireEvent.click(draftTab);

    expect(screen.queryByText('Kegiatan Pondok Ramadhan 1447 H')).toBeNull();
    expect(screen.queryByText('Prestasi Juara 1 Robotik Tingkat Provinsi')).toBeNull();
    expect(screen.queryByText('Dokumentasi Wisuda Tahfidz 2024')).toBeNull();
    expect(screen.getAllByText('Rencana Pelaksanaan Outing Class 2026').length).toBeGreaterThan(0);

    // Click Arsip tab
    const arsipTab = screen.getByRole('button', { name: /^arsip \(1\)/i });
    expect(arsipTab.className).toContain('shrink-0');
    expect(arsipTab.className).toContain('whitespace-nowrap');
    expect(arsipTab.className).toContain('min-w-max');
    expect(arsipTab.className).toContain('px-4');

    fireEvent.click(arsipTab);

    expect(screen.queryByText('Rencana Pelaksanaan Outing Class 2026')).toBeNull();
    expect(screen.getAllByText('Dokumentasi Wisuda Tahfidz 2024').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Diarsipkan').length).toBeGreaterThan(0);
    expect(screen.getAllByTestId('archive-btn-4').length).toBeGreaterThan(0);
  });

  it('filters data by search query matching title, summary, or kategori', () => {
    render(<BeritaTable berita={mockBerita} categories={mockCategories} />);

    const searchInput = screen.getByPlaceholderText(/Cari berita berdasarkan judul/i);
    fireEvent.change(searchInput, { target: { value: 'Robotik' } });

    expect(screen.queryByText('Kegiatan Pondok Ramadhan 1447 H')).toBeNull();
    expect(screen.getAllByText('Prestasi Juara 1 Robotik Tingkat Provinsi').length).toBeGreaterThan(0);

    fireEvent.change(searchInput, { target: { value: 'Pengumuman' } });
    expect(screen.getAllByText('Kegiatan Pondok Ramadhan 1447 H').length).toBeGreaterThan(0);
    expect(screen.queryByText('Prestasi Juara 1 Robotik Tingkat Provinsi')).toBeNull();
    expect(screen.queryByText('Rencana Pelaksanaan Outing Class 2026')).toBeNull();
  });

  it('renders category badges only for non-null items using custom color tokens', () => {
    render(<BeritaTable berita={mockBerita} categories={mockCategories} />);

    const pengumumanBadges = screen.getAllByText('Pengumuman');
    expect(pengumumanBadges.length).toBeGreaterThan(0);
    expect(pengumumanBadges[0].className).toContain('bg-amber-50');
    expect(pengumumanBadges[0].className).toContain('text-amber-900');

    const ppdbBadges = screen.getAllByText('PPDB');
    expect(ppdbBadges.length).toBeGreaterThan(0);
    expect(ppdbBadges[0].className).toContain('bg-sky-50');
    expect(ppdbBadges[0].className).toContain('text-sky-900');

    expect(screen.queryByText('Tanpa Kategori')).toBeNull();
  });

  it('supports dynamic category dropdown filter including Tanpa Kategori and Reset Filter', () => {
    render(<BeritaTable berita={mockBerita} categories={mockCategories} />);

    const kategoriTrigger = screen.getByLabelText(/Filter kategori/i);
    expect(kategoriTrigger.className).toContain('h-10');
    expect(kategoriTrigger.className).toContain('sm:h-9');
    expect(kategoriTrigger.className).toContain('sm:text-xs');

    fireEvent.click(kategoriTrigger);
    expect(screen.getByRole('option', { name: 'Semua Kategori' })).toBeDefined();
    expect(screen.getByRole('option', { name: 'Pengumuman' })).toBeDefined();
    expect(screen.getByRole('option', { name: 'PPDB' })).toBeDefined();
    expect(screen.getByRole('option', { name: 'Prestasi' })).toBeDefined();
    expect(screen.getByRole('option', { name: 'Tanpa Kategori' })).toBeDefined();

    // Filter by Pengumuman
    fireEvent.click(screen.getByRole('option', { name: 'Pengumuman' }));
    expect(screen.getAllByText('Kegiatan Pondok Ramadhan 1447 H').length).toBeGreaterThan(0);
    expect(screen.queryByText('Prestasi Juara 1 Robotik Tingkat Provinsi')).toBeNull();
    expect(screen.queryByText('Rencana Pelaksanaan Outing Class 2026')).toBeNull();

    // Filter by Tanpa Kategori
    fireEvent.click(kategoriTrigger);
    fireEvent.click(screen.getByRole('option', { name: 'Tanpa Kategori' }));
    expect(screen.getAllByText('Rencana Pelaksanaan Outing Class 2026').length).toBeGreaterThan(0);
    expect(screen.queryByText('Kegiatan Pondok Ramadhan 1447 H')).toBeNull();

    // Combine with Draft filter -> still 1; switch to Terbitkan -> empty -> Reset Filter
    fireEvent.click(screen.getByRole('button', { name: /^diterbitkan \(2\)/i }));
    expect(screen.getByRole('button', { name: /Reset Filter/i })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: /Reset Filter/i }));
    expect(screen.getAllByText('Kegiatan Pondok Ramadhan 1447 H').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Rencana Pelaksanaan Outing Class 2026').length).toBeGreaterThan(0);
  });

  it('hides Tanpa Kategori filter option when all berita items have kategori', () => {
    const categorizedOnly = mockBerita.filter((item) => Boolean(item.kategori));
    render(<BeritaTable berita={categorizedOnly} categories={mockCategories} />);

    fireEvent.click(screen.getByLabelText(/Filter kategori/i));
    expect(screen.queryByRole('option', { name: 'Tanpa Kategori' })).toBeNull();
  });

  it('shows empty state when no news matches query or list is empty', () => {
    render(<BeritaTable berita={[]} />);

    expect(screen.getByText('Belum Ada Berita')).toBeDefined();
    expect(screen.getByText(/Mulai publikasikan artikel/i)).toBeDefined();
    expect(screen.getByRole('link', { name: /Tambah Berita/i })).toBeDefined();
  });
});
