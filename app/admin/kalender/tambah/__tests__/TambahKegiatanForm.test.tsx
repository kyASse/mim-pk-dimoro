import { describe, it, expect, vi, beforeEach } from 'vitest';
import '@testing-library/jest-dom';
import React from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import TambahKegiatanForm from '../TambahKegiatanForm';
import type { MasterKategoriRecord } from '@/lib/utils/kategori';

// Mock ResizeObserver for Radix UI components in JSDOM
global.ResizeObserver = class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
};

// Mock next/navigation
const mockPush = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
  }),
}));

// Mock server actions
vi.mock('../../actions', () => ({
  createKegiatanAction: vi.fn(),
}));

vi.mock('@/app/admin/actions/kategori', () => ({
  listCategoriesAction: vi.fn().mockResolvedValue({ success: true, data: [] }),
  createCategoryAction: vi.fn(),
  updateCategoryAction: vi.fn(),
  toggleCategoryActiveAction: vi.fn(),
  deleteCategoryAction: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

const mockKalenderCategories: MasterKategoriRecord[] = [
  {
    id: 'cat-1',
    modul: 'kalender',
    nama: 'Libur Umum',
    slug: 'libur-umum',
    warna: '#e11d48',
    color_token: 'rose',
    urutan: 1,
    is_active: true,
  },
  {
    id: 'cat-2',
    modul: 'kalender',
    nama: 'Parenting',
    slug: 'parenting',
    warna: '#2563eb',
    color_token: 'blue',
    urutan: 2,
    is_active: true,
  },
  {
    id: 'cat-3',
    modul: 'kalender',
    nama: 'Kegiatan Sekolah',
    slug: 'kegiatan-sekolah',
    warna: '#16a34a',
    color_token: 'emerald',
    urutan: 3,
    is_active: true,
  },
  {
    id: 'cat-4',
    modul: 'kalender',
    nama: 'Market Day',
    slug: 'market-day',
    warna: '#4f46e5',
    color_token: 'indigo',
    urutan: 4,
    is_active: true,
  },
  {
    id: 'cat-5',
    modul: 'kalender',
    nama: 'Libur Semester',
    slug: 'libur-semester',
    warna: '#0284c7',
    color_token: 'sky',
    urutan: 5,
    is_active: true,
  },
  {
    id: 'cat-6',
    modul: 'kalender',
    nama: 'Kajian Bulanan',
    slug: 'kajian-bulanan',
    warna: '#0f766e',
    color_token: 'teal',
    urutan: 6,
    is_active: true,
  },
  {
    id: 'cat-7',
    modul: 'kalender',
    nama: 'Rapat Wali Murid',
    slug: 'rapat-wali-murid',
    warna: 'invalid-hex',
    color_token: 'purple',
    urutan: 7,
    is_active: true,
  },
  {
    id: 'cat-inactive',
    modul: 'kalender',
    nama: 'Agenda Nonaktif',
    slug: 'agenda-nonaktif',
    warna: '#db2777',
    color_token: 'pink',
    urutan: 0,
    is_active: false,
  },
];

describe('TambahKegiatanForm Component (app/admin/kalender/tambah/TambahKegiatanForm.tsx)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders input fields, sections, and live preview card', () => {
    render(<TambahKegiatanForm />);

    expect(screen.getByLabelText(/Judul Kegiatan/i)).toBeDefined();
    expect(screen.getByLabelText(/Tanggal Mulai/i)).toBeDefined();
    expect(screen.getByLabelText(/Tanggal Berakhir/i)).toBeDefined();
    expect(screen.getByText(/Pratinjau Langsung \(Live\)/i)).toBeDefined();
    expect(screen.getByText(/Judul Kegiatan Belum Diisi/i)).toBeDefined();
  });

  it('updates live preview title dynamically as user types', () => {
    render(<TambahKegiatanForm />);

    const judulInput = screen.getByPlaceholderText(/Contoh: Penilaian Tengah Semester/i);
    fireEvent.change(judulInput, { target: { value: 'Kemah Santri 2026' } });

    expect(screen.getByText('Kemah Santri 2026')).toBeDefined();
  });

  it('toggles waktu input when switching all-day switch', () => {
    render(<TambahKegiatanForm />);

    const switchToggle = screen.getByRole('switch');
    expect(switchToggle).toBeDefined();

    // Default is all day (isAllDay = true) -> Waktu input is hidden
    expect(screen.queryByPlaceholderText(/07:30 - 12:00 WIB/i)).toBeNull();

    // Switch off all-day
    fireEvent.click(switchToggle);

    // Waktu input should appear
    const waktuInput = screen.getByPlaceholderText(/07:30 - 12:00 WIB/i);
    expect(waktuInput).toBeDefined();

    // Type in waktu
    fireEvent.change(waktuInput, { target: { value: '08:00 - 11:00 WIB' } });
    expect(screen.getByText('08:00 - 11:00 WIB')).toBeDefined();
  });

  it('renders DynamicCategoryCombobox with up to 6 active quick category pills excluding inactive items', () => {
    render(<TambahKegiatanForm categories={mockKalenderCategories} />);

    // Combobox replaces native/static Select
    const combobox = screen.getByRole('combobox');
    expect(combobox).toBeInTheDocument();
    expect(combobox).toHaveTextContent('Libur Umum');
    expect(document.querySelector('select')).toBeNull();

    // Manage button from DynamicCategoryCombobox is rendered
    expect(screen.getByRole('button', { name: /Kelola/i })).toBeInTheDocument();

    // Top 6 active sorted quick category pills are rendered; 7th active & inactive are excluded
    const quickPillLabels = [
      'Libur Umum',
      'Parenting',
      'Kegiatan Sekolah',
      'Market Day',
      'Libur Semester',
      'Kajian Bulanan',
    ];
    for (const label of quickPillLabels) {
      expect(screen.getByRole('button', { name: label })).toBeInTheDocument();
    }
    expect(screen.queryByRole('button', { name: 'Rapat Wali Murid' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Agenda Nonaktif' })).toBeNull();

    // Hidden inputs carry default active category & resolved color hex
    const hiddenKategori = document.querySelector('input[type="hidden"][name="kategori"]') as HTMLInputElement | null;
    const hiddenWarna = document.querySelector('input[type="hidden"][name="warna"]') as HTMLInputElement | null;
    expect(hiddenKategori?.value).toBe('Libur Umum');
    expect(hiddenWarna?.value).toBe('#e11d48');
  });

  it('updates live preview badge, dot color, and hidden warna input when selecting a custom category', () => {
    render(<TambahKegiatanForm categories={mockKalenderCategories} />);

    const combobox = screen.getByRole('combobox');
    fireEvent.click(combobox);

    const kajianOption = screen.getByRole('option', { name: 'Kajian Bulanan' });
    fireEvent.click(kajianOption);

    // Hidden inputs updated via resolveCalendarCategoryColorHex
    const hiddenKategori = document.querySelector('input[type="hidden"][name="kategori"]') as HTMLInputElement | null;
    const hiddenWarna = document.querySelector('input[type="hidden"][name="warna"]') as HTMLInputElement | null;
    expect(hiddenKategori?.value).toBe('Kajian Bulanan');
    expect(hiddenWarna?.value).toBe('#0f766e');

    // Live Preview badge has teal WCAG AA light/dark classes and custom hex dot
    const previewHeading = screen.getByText('Judul Kegiatan Belum Diisi');
    const previewContent = previewHeading.parentElement as HTMLElement;
    const previewBadge = within(previewContent).getByText('Kajian Bulanan');
    expect(previewBadge).toHaveClass('bg-teal-50', 'border-teal-200', 'text-teal-900', 'dark:bg-teal-950/40', 'dark:text-teal-200');

    const badgeDot = previewBadge.querySelector('span');
    expect(badgeDot).toHaveStyle({ backgroundColor: '#0f766e' });
  });

  it('falls back to token dotColor in hidden warna input when custom hex override is invalid', () => {
    render(<TambahKegiatanForm categories={mockKalenderCategories} />);

    const combobox = screen.getByRole('combobox');
    fireEvent.click(combobox);

    const invalidHexOption = screen.getByRole('option', { name: 'Rapat Wali Murid' });
    fireEvent.click(invalidHexOption);

    const hiddenWarna = document.querySelector('input[type="hidden"][name="warna"]') as HTMLInputElement | null;
    expect(hiddenWarna?.value).toBe('#9333ea');

    const previewHeading = screen.getByText('Judul Kegiatan Belum Diisi');
    const previewContent = previewHeading.parentElement as HTMLElement;
    const previewBadge = within(previewContent).getByText('Rapat Wali Murid');
    expect(previewBadge).toHaveClass('bg-purple-50', 'text-purple-900', 'dark:text-purple-200');
    expect(previewBadge.querySelector('span')).toHaveStyle({ backgroundColor: '#9333ea' });
  });
});
