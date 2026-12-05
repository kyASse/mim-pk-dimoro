import React from 'react';
import '@testing-library/jest-dom';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import Achievements from '../Achievements';
import type { MasterKategoriRecord } from '@/lib/utils/kategori';

beforeAll(() => {
  global.IntersectionObserver = vi.fn().mockImplementation(function () {
    return {
      observe: vi.fn(),
      unobserve: vi.fn(),
      disconnect: vi.fn(),
    };
  }) as unknown as typeof IntersectionObserver;
});

const mockSelect = vi.fn();

vi.mock('@/lib/supabase/client', () => ({
  createClient: vi.fn(() => ({
    from: vi.fn(() => ({
      select: mockSelect,
    })),
  })),
}));

vi.mock('next/image', () => ({
  default: ({
    fill: _fill,
    alt = '',
    ...props
  }: React.ImgHTMLAttributes<HTMLImageElement> & { fill?: boolean }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img alt={alt} {...props} />
  ),
}));

vi.mock('motion/react', () => ({
  motion: {
    div: ({
      children,
      initial: _initial,
      whileInView: _whileInView,
      transition: _transition,
      viewport: _viewport,
      ...props
    }: React.HTMLAttributes<HTMLDivElement> & {
      initial?: unknown;
      whileInView?: unknown;
      transition?: unknown;
      viewport?: unknown;
    }) => <div {...props}>{children}</div>,
  },
  useReducedMotion: () => false,
}));

const samplePrestasi = [
  {
    nama_prestasi: 'Juara 1 KSM Matematika',
    tingkat: 'Nasional',
    tahun: 2026,
    kategori: 'Akademik',
    nama_siswa: 'Nadia Safira',
    deskripsi: 'Kemenag RI',
    dokumentasi_url: null,
  },
  {
    nama_prestasi: 'Juara 1 Musabaqah Hifdzil Quran',
    tingkat: 'Provinsi',
    tahun: 2026,
    kategori: 'Keagamaan & Tahfidz',
    nama_siswa: 'Ahmad Fauzi',
    deskripsi: 'MTQ Provinsi',
    dokumentasi_url: null,
  },
  {
    nama_prestasi: 'Juara 2 Lomba Mewarnai',
    tingkat: 'Kabupaten',
    tahun: 2025,
    kategori: null,
    nama_siswa: 'Rania Putri',
    deskripsi: 'Arsip prestasi tanpa kategori',
    dokumentasi_url: null,
  },
];

describe('Achievements', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSelect.mockResolvedValue({ data: samplePrestasi, error: null });
  });

  it('renders legacy kategori: null items safely without crashing and displays category badges when present', async () => {
    render(<Achievements />);

    expect(await screen.findByText('Juara 1 KSM Matematika')).toBeInTheDocument();
    expect(screen.getByText('Juara 1 Musabaqah Hifdzil Quran')).toBeInTheDocument();
    expect(screen.getByText('Juara 2 Lomba Mewarnai')).toBeInTheDocument();

    // Category badges appear inside cards for categorized items (and also as filter pills)
    expect(screen.getAllByText('Akademik').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('Keagamaan & Tahfidz').length).toBeGreaterThanOrEqual(2);
  });

  it('uses custom/recolored categories prop token classes on achievement category badges', async () => {
    const customRecoloredCategories: MasterKategoriRecord[] = [
      {
        id: 'cat-akademik',
        modul: 'prestasi',
        nama: 'Akademik',
        slug: 'akademik',
        warna: '#e11d48',
        color_token: 'rose',
        urutan: 1,
        is_active: true,
      },
      {
        id: 'cat-tahfidz',
        modul: 'prestasi',
        nama: 'Keagamaan & Tahfidz',
        slug: 'keagamaan-tahfidz',
        warna: '#9333ea',
        color_token: 'purple',
        urutan: 2,
        is_active: true,
      },
    ];

    render(<Achievements categories={customRecoloredCategories} />);

    await screen.findByText('Juara 1 KSM Matematika');

    const akademikBadge = screen
      .getAllByText('Akademik')
      .find((el) => el.tagName.toLowerCase() !== 'button');
    expect(akademikBadge).toBeDefined();
    expect(akademikBadge?.className).toContain('bg-rose-50');
    expect(akademikBadge?.className).not.toContain('bg-blue-50');

    const tahfidzBadge = screen
      .getAllByText('Keagamaan & Tahfidz')
      .find((el) => el.tagName.toLowerCase() !== 'button');
    expect(tahfidzBadge).toBeDefined();
    expect(tahfidzBadge?.className).toContain('bg-purple-50');
  });

  it('filters achievement cards cleanly when clicking public category pill tabs (Semua vs specific category)', async () => {
    render(<Achievements />);

    await screen.findByText('Juara 1 KSM Matematika');

    const filterGroup = screen.getByRole('group', { name: /filter kategori prestasi/i });
    const semuaBtn = within(filterGroup).getByRole('button', { name: 'Semua' });
    const akademikBtn = within(filterGroup).getByRole('button', { name: 'Akademik' });
    const tahfidzBtn = within(filterGroup).getByRole('button', { name: 'Keagamaan & Tahfidz' });

    expect(semuaBtn).toHaveClass('shrink-0', 'whitespace-nowrap', 'min-w-max');
    expect(akademikBtn).toHaveClass('shrink-0', 'whitespace-nowrap', 'min-w-max');
    expect(semuaBtn).toHaveAttribute('aria-pressed', 'true');

    // Filter to Akademik
    fireEvent.click(akademikBtn);
    expect(akademikBtn).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Juara 1 KSM Matematika')).toBeInTheDocument();
    expect(screen.queryByText('Juara 1 Musabaqah Hifdzil Quran')).not.toBeInTheDocument();
    expect(screen.queryByText('Juara 2 Lomba Mewarnai')).not.toBeInTheDocument();

    // Filter to Keagamaan & Tahfidz
    fireEvent.click(tahfidzBtn);
    expect(tahfidzBtn).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByText('Juara 1 KSM Matematika')).not.toBeInTheDocument();
    expect(screen.getByText('Juara 1 Musabaqah Hifdzil Quran')).toBeInTheDocument();
    expect(screen.queryByText('Juara 2 Lomba Mewarnai')).not.toBeInTheDocument();

    // Restore all including legacy kategori: null item
    fireEvent.click(semuaBtn);
    expect(semuaBtn).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Juara 1 KSM Matematika')).toBeInTheDocument();
    expect(screen.getByText('Juara 1 Musabaqah Hifdzil Quran')).toBeInTheDocument();
    expect(screen.getByText('Juara 2 Lomba Mewarnai')).toBeInTheDocument();
  });
});
