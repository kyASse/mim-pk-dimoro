import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import '@testing-library/jest-dom';
import { render, screen, fireEvent } from '@testing-library/react';
import GaleriAdminHub from '../GaleriAdminHub';
import { GaleriItem } from '../GaleriCard';
import { DEFAULT_KATEGORI_BY_MODUL } from '@/lib/constants/kategori';
import type { MasterKategoriRecord } from '@/lib/utils/kategori';

// Mock next/image
vi.mock('next/image', () => ({
  default: ({ fill, ...props }: React.ImgHTMLAttributes<HTMLImageElement> & { fill?: boolean }) => <img {...props} />,
}));

// Mock next/link
vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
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

const mockItems: GaleriItem[] = [
  {
    id: 1,
    image_url: 'https://example.com/kbm.jpg',
    keterangan: 'Praktik Sains di Laboratorium',
    kategori: 'Kegiatan Belajar',
    created_at: '2026-10-01T08:00:00Z',
  },
  {
    id: 2,
    image_url: 'https://example.com/sholat.jpg',
    keterangan: 'Sholat Dhuha Berjamaah',
    kategori: 'Ibadah',
    created_at: '2026-10-05T08:00:00Z',
  },
  {
    id: 3,
    image_url: 'https://example.com/lomba.jpg',
    keterangan: 'Juara Lomba Tahfidz Tingkat Kabupaten',
    kategori: 'Acara Khusus',
    created_at: '2026-10-10T08:00:00Z',
  },
  {
    id: 4,
    image_url: 'https://example.com/lukis.jpg',
    keterangan: 'Pameran Seni Kaligrafi',
    kategori: 'Seni & Kreativitas',
    created_at: '2026-10-12T08:00:00Z',
  },
];

const customCategories: MasterKategoriRecord[] = [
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
    is_active: true,
  },
  {
    id: 'cat-3',
    modul: 'galeri',
    nama: 'Ekstrakurikuler',
    slug: 'ekstrakurikuler',
    warna: '#e11d48',
    color_token: 'rose',
    urutan: 3,
    is_active: true,
  },
  {
    id: 'cat-4',
    modul: 'galeri',
    nama: 'Arsip 2024',
    slug: 'arsip-2024',
    warna: '#64748b',
    color_token: 'slate',
    urutan: 4,
    is_active: false,
  },
  {
    id: 'cat-5',
    modul: 'galeri',
    nama: 'Nonaktif Kosong',
    slug: 'nonaktif-kosong',
    warna: '#64748b',
    color_token: 'slate',
    urutan: 5,
    is_active: false,
  },
];

describe('GaleriAdminHub', () => {
  it('renders 4 metric cards with correct counts', () => {
    render(<GaleriAdminHub items={mockItems} />);

    expect(screen.getByText('Total Foto')).toBeDefined();
    expect(screen.getAllByText('Kegiatan Belajar').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Ibadah & Karakter').length).toBeGreaterThan(0);

    const statTotal = screen.getByTestId('stat-total-count');
    const statBelajar = screen.getByTestId('stat-belajar-count');
    const statIbadah = screen.getByTestId('stat-ibadah-count');
    const statAcara = screen.getByTestId('stat-acara-count');

    expect(statTotal.textContent).toBe('4');
    expect(statBelajar.textContent).toBe('1');
    expect(statIbadah.textContent).toBe('1');
    expect(statAcara.textContent).toBe('2');
  });

  it('filters photos by category pill tab', () => {
    render(<GaleriAdminHub items={mockItems} />);

    // Click "Kegiatan Belajar" tab
    const kbmTab = screen.getByRole('button', { name: /^kegiatan belajar/i });
    fireEvent.click(kbmTab);

    expect(screen.getByText('Praktik Sains di Laboratorium')).toBeDefined();
    expect(screen.queryByText('Sholat Dhuha Berjamaah')).toBeNull();
    expect(screen.queryByText('Juara Lomba Tahfidz Tingkat Kabupaten')).toBeNull();
  });

  it('filters photos by live search query', () => {
    render(<GaleriAdminHub items={mockItems} />);

    const searchInput = screen.getByPlaceholderText(/Cari foto berdasarkan keterangan/i);
    fireEvent.change(searchInput, { target: { value: 'Tahfidz' } });

    expect(screen.queryByText('Praktik Sains di Laboratorium')).toBeNull();
    expect(screen.getByText('Juara Lomba Tahfidz Tingkat Kabupaten')).toBeDefined();
  });

  it('shows empty state when no items match filter and resets on click', () => {
    render(<GaleriAdminHub items={mockItems} />);

    const searchInput = screen.getByPlaceholderText(/Cari foto berdasarkan keterangan/i);
    fireEvent.change(searchInput, { target: { value: 'KataKunciTidakAda' } });

    expect(screen.getByText(/Tidak ada foto yang cocok/i)).toBeDefined();

    const resetBtn = screen.getByRole('button', { name: /Reset Filter/i });
    fireEvent.click(resetBtn);

    expect(screen.getByText('Praktik Sains di Laboratorium')).toBeDefined();
  });

  it('builds fallback tabs from DEFAULT_KATEGORI_BY_MODUL.galeri (without Bermain when unused) and preserves mobile pill classes', () => {
    render(<GaleriAdminHub items={mockItems} />);

    for (const defCat of DEFAULT_KATEGORI_BY_MODUL.galeri) {
      const tab = screen.getByRole('button', { name: new RegExp(`^${defCat.nama}`, 'i') });
      expect(tab).toHaveClass('shrink-0', 'whitespace-nowrap', 'min-w-max');
    }

    expect(screen.queryByRole('button', { name: /^Bermain/i })).not.toBeInTheDocument();
  });

  it('preserves legacy Bermain and used inactive category tabs while excluding unused inactive categories and counting metric #4 dynamically', () => {
    const legacyAndCustomItems: GaleriItem[] = [
      ...mockItems,
      {
        id: 5,
        image_url: 'https://example.com/bermain.jpg',
        keterangan: 'Permainan Tradisional Halaman',
        kategori: 'Bermain',
      },
      {
        id: 6,
        image_url: 'https://example.com/arsip.jpg',
        keterangan: 'Dokumentasi Tahun Lalu',
        kategori: 'Arsip 2024',
      },
      {
        id: 7,
        image_url: 'https://example.com/ekskul.jpg',
        keterangan: 'Latihan Pramuka Siaga',
        kategori: 'Ekstrakurikuler',
      },
    ];

    render(
      <GaleriAdminHub items={legacyAndCustomItems} initialCategories={customCategories} />,
    );

    // Metric #4 counts all items except Kegiatan Belajar (1) and Ibadah (1) => 5 items
    expect(screen.getByTestId('stat-total-count').textContent).toBe('7');
    expect(screen.getByTestId('stat-belajar-count').textContent).toBe('1');
    expect(screen.getByTestId('stat-ibadah-count').textContent).toBe('1');
    expect(screen.getByTestId('stat-acara-count').textContent).toBe('5');

    // Legacy Bermain and used inactive Arsip 2024 appear as filter tabs; unused Nonaktif Kosong does not
    const bermainTab = screen.getByRole('button', { name: /^Bermain/i });
    expect(bermainTab).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Arsip 2024/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Ekstrakurikuler/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Nonaktif Kosong/i })).not.toBeInTheDocument();

    fireEvent.click(bermainTab);
    expect(screen.getByText('Permainan Tradisional Halaman')).toBeInTheDocument();
    expect(screen.queryByText('Praktik Sains di Laboratorium')).not.toBeInTheDocument();
  });

  it('applies dynamic category badge classes in table view and passes categories to EditImageButton', () => {
    const itemsWithCustom: GaleriItem[] = [
      {
        id: 11,
        image_url: 'https://example.com/pramuka.jpg',
        keterangan: 'Kegiatan Pramuka Mingguan',
        kategori: 'Ekstrakurikuler',
      },
    ];

    render(
      <GaleriAdminHub items={itemsWithCustom} initialCategories={customCategories} />,
    );

    // Grid view passes categories to EditImageButton (via GaleriCard)
    expect(screen.getByTestId('edit-btn-11').getAttribute('data-category-count')).toBe('5');

    // Switch to Table view
    fireEvent.click(screen.getByRole('button', { name: /Tabel/i }));

    const tableBadge = screen.getAllByText('Ekstrakurikuler').find((el) =>
      el.className.includes('bg-rose-50'),
    );
    expect(tableBadge).toBeDefined();
    expect(screen.getByTestId('edit-btn-11').getAttribute('data-category-count')).toBe('5');
  });

  it('normalizes whitespace and casing when counting stats, tab badges, and filtering items', () => {
    const messyItems: GaleriItem[] = [
      {
        id: 21,
        image_url: 'https://example.com/ibadah-messy.jpg',
        keterangan: 'Kultum Pagi Siswa',
        kategori: '  ibadah ',
      },
      {
        id: 22,
        image_url: 'https://example.com/kbm-messy.jpg',
        keterangan: 'Praktik Membaca',
        kategori: ' kegiatan belajar ',
      },
    ];

    render(<GaleriAdminHub items={messyItems} initialCategories={customCategories} />);

    expect(screen.getByTestId('stat-total-count').textContent).toBe('2');
    expect(screen.getByTestId('stat-belajar-count').textContent).toBe('1');
    expect(screen.getByTestId('stat-ibadah-count').textContent).toBe('1');
    expect(screen.getByTestId('stat-acara-count').textContent).toBe('0');

    const ibadahTab = screen.getByRole('button', { name: /^Ibadah/i });
    expect(ibadahTab).toHaveTextContent('1');

    fireEvent.click(ibadahTab);
    expect(screen.getByText('Kultum Pagi Siswa')).toBeInTheDocument();
    expect(screen.queryByText('Praktik Membaca')).not.toBeInTheDocument();
  });
});
