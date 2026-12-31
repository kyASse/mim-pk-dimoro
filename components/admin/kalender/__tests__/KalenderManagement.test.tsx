import { describe, it, expect, vi, beforeEach } from 'vitest';
import '@testing-library/jest-dom';
import React from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import KalenderManagement, { type KegiatanAkademik } from '../KalenderManagement';
import type { MasterKategoriRecord } from '@/lib/utils/kategori';

global.ResizeObserver = class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
};

// Mock child components
vi.mock('@/app/admin/kalender/DeleteKegiatanButton', () => ({
  default: ({ kegiatanId }: { kegiatanId: number }) => (
    <button data-testid={`delete-btn-${kegiatanId}`}>Hapus</button>
  ),
}));

const legacyEvents: KegiatanAkademik[] = [
  {
    id: 1,
    judul: 'Penilaian Tengah Semester (PTS)',
    tanggal: '2026-10-15',
    tanggal_berakhir: '2026-10-20',
    waktu: '07:30 - 11:30',
    kategori: 'Kegiatan Sekolah',
    deskripsi: 'Pelaksanaan ujian tengah semester ganjil untuk seluruh kelas.',
  },
  {
    id: 2,
    judul: 'Libur Hari Santri Nasional',
    tanggal: '2026-10-22',
    tanggal_berakhir: null,
    waktu: null,
    kategori: 'Libur Umum',
    deskripsi: 'Libur peringatan Hari Santri Nasional.',
  },
  {
    id: 3,
    judul: 'Workshop Parenting Madrasah',
    tanggal: '2026-11-05',
    tanggal_berakhir: null,
    waktu: '08:00 - 12:00',
    kategori: 'Parenting',
    deskripsi: 'Sosialisasi sinergi madrasah dan wali murid.',
  },
];

const mockCategories: MasterKategoriRecord[] = [
  {
    id: 'cat-1',
    modul: 'kalender',
    nama: 'Kajian Bulanan',
    slug: 'kajian-bulanan',
    warna: '#0f766e',
    color_token: 'teal',
    urutan: 1,
    is_active: true,
  },
  {
    id: 'cat-2',
    modul: 'kalender',
    nama: 'Rapat Wali',
    slug: 'rapat-wali',
    warna: '#2563eb',
    color_token: 'blue',
    urutan: 2,
    is_active: true,
  },
  {
    id: 'cat-unused-inactive',
    modul: 'kalender',
    nama: 'Arsip Kosong',
    slug: 'arsip-kosong',
    warna: '#64748b',
    color_token: 'slate',
    urutan: 3,
    is_active: false,
  },
  {
    id: 'cat-used-inactive',
    modul: 'kalender',
    nama: 'Pekan Muharram Lama',
    slug: 'pekan-muharram-lama',
    warna: '#c026d3',
    color_token: 'fuchsia',
    urutan: 4,
    is_active: false,
  },
];

const dynamicEvents: KegiatanAkademik[] = [
  {
    id: 1,
    judul: 'Kajian Tafsir Pagi',
    tanggal: '2026-08-10',
    tanggal_berakhir: null,
    waktu: '08:00 - 09:30 WIB',
    kategori: 'Kajian Bulanan',
    deskripsi: 'Kajian rutin guru dan wali murid.',
    warna: '#0f766e',
  },
  {
    id: 2,
    judul: 'Pawai Tahun Baru Hijriah',
    tanggal: '2026-07-07',
    tanggal_berakhir: null,
    waktu: null,
    kategori: 'Pekan Muharram Lama',
    deskripsi: 'Agenda historis.',
    warna: '#c026d3',
  },
];

describe('KalenderManagement Component (components/admin/kalender/KalenderManagement.tsx)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders metric cards with calculated numbers correctly', () => {
    render(<KalenderManagement initialKegiatan={legacyEvents} />);

    // Total kegiatan card
    const totalLabel = screen.getByText('Total Kegiatan');
    const totalCard = totalLabel.closest('div')!;
    expect(within(totalCard).getByText('3')).toBeDefined();

    // Summary text
    expect(screen.getByText(/Menampilkan 3 dari 3 agenda/i)).toBeDefined();
  });

  it('filters data in real time when typing in search input', () => {
    render(<KalenderManagement initialKegiatan={legacyEvents} />);

    const searchInput = screen.getByPlaceholderText(/Cari judul atau deskripsi/i);
    fireEvent.change(searchInput, { target: { value: 'Santri' } });

    // Should show delete button for item 2, but not 1 or 3
    expect(screen.getAllByTestId('delete-btn-2').length).toBeGreaterThan(0);
    expect(screen.queryByTestId('delete-btn-1')).toBeNull();
    expect(screen.queryByTestId('delete-btn-3')).toBeNull();
    expect(screen.getByText(/Menampilkan 1 dari 3 agenda/i)).toBeDefined();
  });

  it('filters data when selecting category pill tabs', () => {
    render(<KalenderManagement initialKegiatan={legacyEvents} />);

    // Click 'Parenting' category pill tab
    const parentingTab = screen.getByRole('button', { name: /Parenting/i });
    fireEvent.click(parentingTab);

    expect(screen.getAllByTestId('delete-btn-3').length).toBeGreaterThan(0);
    expect(screen.queryByTestId('delete-btn-1')).toBeNull();
    expect(screen.queryByTestId('delete-btn-2')).toBeNull();
  });

  it('displays empty state when search returns no matching events', () => {
    render(<KalenderManagement initialKegiatan={legacyEvents} />);

    const searchInput = screen.getByPlaceholderText(/Cari judul atau deskripsi/i);
    fireEvent.change(searchInput, { target: { value: 'Kata Kunci Tidak Ada' } });

    expect(screen.getAllByText('Tidak Ada Kegiatan').length).toBeGreaterThan(0);
    expect(screen.getByText(/Menampilkan 0 dari 3 agenda/i)).toBeDefined();
  });

  it('resets filter when clicking Reset Filter button', () => {
    render(<KalenderManagement initialKegiatan={legacyEvents} />);

    const searchInput = screen.getByPlaceholderText(/Cari judul atau deskripsi/i);
    fireEvent.change(searchInput, { target: { value: 'Santri' } });

    const resetBtn = screen.getByRole('button', { name: /Reset Filter/i });
    fireEvent.click(resetBtn);

    expect(screen.getByText(/Menampilkan 3 dari 3 agenda/i)).toBeDefined();
  });

  it('builds filter pill tabs via mergeKategoriTabs with mobile safeguard classes and includes used inactive categories', () => {
    render(<KalenderManagement initialKegiatan={dynamicEvents} categories={mockCategories} />);

    const semuaTab = screen.getByRole('button', { name: /Semua \(2\)/i });
    const kajianTab = screen.getByRole('button', { name: /Kajian Bulanan\s*1/i });
    const rapatTab = screen.getByRole('button', { name: /Rapat Wali\s*0/i });
    const inactiveUsedTab = screen.getByRole('button', { name: /Pekan Muharram Lama\s*1/i });

    // Unused inactive category must not appear as a tab
    expect(screen.queryByRole('button', { name: /Arsip Kosong/i })).toBeNull();

    // All tabs follow mobile horizontal scroll safeguards
    for (const tab of [semuaTab, kajianTab, rapatTab, inactiveUsedTab]) {
      expect(tab).toHaveClass('shrink-0', 'whitespace-nowrap', 'min-w-max');
    }

    // Active tabs appear before historical used inactive categories
    const tabButtons = [semuaTab, kajianTab, rapatTab, inactiveUsedTab];
    for (let i = 0; i < tabButtons.length - 1; i++) {
      expect(tabButtons[i].compareDocumentPosition(tabButtons[i + 1]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }

    // Tab dot colors come from master_kategori
    expect(kajianTab.querySelector('span')).toHaveStyle({ backgroundColor: '#0f766e' });
    expect(inactiveUsedTab.querySelector('span')).toHaveStyle({ backgroundColor: '#c026d3' });
  });

  it('applies custom token badge classes and dot colors in both KalenderTable and KalenderMobileList', () => {
    const { container } = render(
      <KalenderManagement initialKegiatan={dynamicEvents} categories={mockCategories} />,
    );

    // Desktop Table badges
    const table = screen.getByRole('table');
    const tableKajianBadge = within(table).getByText('Kajian Bulanan');
    const tableInactiveBadge = within(table).getByText('Pekan Muharram Lama');

    expect(tableKajianBadge).toHaveClass(
      'bg-teal-50',
      'border-teal-200',
      'text-teal-900',
      'dark:bg-teal-950/40',
      'dark:text-teal-200',
    );
    expect(tableKajianBadge.querySelector('span')).toHaveStyle({ backgroundColor: '#0f766e' });
    expect(tableInactiveBadge).toHaveClass(
      'bg-fuchsia-50',
      'border-fuchsia-200',
      'text-fuchsia-900',
      'dark:bg-fuchsia-950/40',
      'dark:text-fuchsia-200',
    );
    expect(tableInactiveBadge.querySelector('span')).toHaveStyle({ backgroundColor: '#c026d3' });

    // Mobile List badges
    const mobileList = container.querySelector('.md\\:hidden') as HTMLElement;
    expect(mobileList).toBeInTheDocument();
    const mobileKajianBadge = within(mobileList).getByText('Kajian Bulanan');
    const mobileInactiveBadge = within(mobileList).getByText('Pekan Muharram Lama');

    expect(mobileKajianBadge).toHaveClass(
      'bg-teal-50',
      'border-teal-200',
      'text-teal-900',
      'dark:bg-teal-950/40',
      'dark:text-teal-200',
    );
    expect(mobileKajianBadge.querySelector('span')).toHaveStyle({ backgroundColor: '#0f766e' });
    expect(mobileInactiveBadge).toHaveClass(
      'bg-fuchsia-50',
      'border-fuchsia-200',
      'text-fuchsia-900',
      'dark:bg-fuchsia-950/40',
      'dark:text-fuchsia-200',
    );
    expect(mobileInactiveBadge.querySelector('span')).toHaveStyle({ backgroundColor: '#c026d3' });
  });

  it('filters desktop and mobile rows properly with dynamic category pill tabs', () => {
    render(<KalenderManagement initialKegiatan={dynamicEvents} categories={mockCategories} />);

    fireEvent.click(screen.getByRole('button', { name: /Pekan Muharram Lama\s*1/i }));
    expect(screen.getByText(/Menampilkan 1 dari 2 agenda/i)).toBeInTheDocument();

    const table = screen.getByRole('table');
    expect(within(table).getByText('Pawai Tahun Baru Hijriah')).toBeInTheDocument();
    expect(within(table).queryByText('Kajian Tafsir Pagi')).toBeNull();

    // Selecting empty active category shows empty state
    fireEvent.click(screen.getByRole('button', { name: /Rapat Wali\s*0/i }));
    expect(screen.getByText(/Menampilkan 0 dari 2 agenda/i)).toBeInTheDocument();
    expect(within(table).getByText('Tidak Ada Kegiatan')).toBeInTheDocument();
  });
});
