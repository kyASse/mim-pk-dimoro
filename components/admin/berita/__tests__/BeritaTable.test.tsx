import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import BeritaTable, { BeritaItem } from '../BeritaTable';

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

const mockBerita: BeritaItem[] = [
  {
    id: 1,
    judul: 'Kegiatan Pondok Ramadhan 1447 H',
    ringkasan: 'Seluruh siswa antusias mengikuti kegiatan pondok ramadhan.',
    tanggal_terbit: '2026-03-15T08:00:00Z',
    image_url: 'https://test.com/ramadhan.jpg',
    status: 'terbit',
  },
  {
    id: 2,
    judul: 'Prestasi Juara 1 Robotik Tingkat Provinsi',
    ringkasan: 'Tim robotik MIM PK Dimoro menjuarai ajang kompetisi.',
    tanggal_terbit: '2026-03-20T10:00:00Z',
    image_url: 'https://test.com/robotik.jpg',
    status: 'published',
  },
  {
    id: 3,
    judul: 'Rencana Pelaksanaan Outing Class 2026',
    ringkasan: 'Informasi rencana kegiatan outing class semester genap.',
    tanggal_terbit: '2026-04-01T07:30:00Z',
    image_url: 'https://test.com/outing.jpg',
    status: 'draft',
  },
  {
    id: 4,
    judul: 'Dokumentasi Wisuda Tahfidz 2024',
    ringkasan: 'Arsip kegiatan wisuda tahfidz angkatan sebelumnya.',
    tanggal_terbit: '2024-06-15T08:00:00Z',
    image_url: 'https://test.com/wisuda.jpg',
    status: 'arsip',
  },
];

describe('BeritaTable component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders metric cards with correct counts including archive', () => {
    render(<BeritaTable berita={mockBerita} />);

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
    render(<BeritaTable berita={mockBerita} />);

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

  it('filters data by search query matching title or summary', () => {
    render(<BeritaTable berita={mockBerita} />);

    const searchInput = screen.getByPlaceholderText(/Cari berita berdasarkan judul/i);
    fireEvent.change(searchInput, { target: { value: 'Robotik' } });

    expect(screen.queryByText('Kegiatan Pondok Ramadhan 1447 H')).toBeNull();
    expect(screen.getAllByText('Prestasi Juara 1 Robotik Tingkat Provinsi').length).toBeGreaterThan(0);
  });

  it('shows empty state when no news matches query or list is empty', () => {
    render(<BeritaTable berita={[]} />);

    expect(screen.getByText('Belum Ada Berita')).toBeDefined();
    expect(screen.getByText(/Mulai publikasikan artikel/i)).toBeDefined();
    expect(screen.getByRole('link', { name: /Tambah Berita/i })).toBeDefined();
  });
});
