import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { render, screen } from '@testing-library/react';
import BeritaArchiveNav from '../BeritaArchiveNav';
import type { ArchiveYearStat, BeritaQueryState } from '@/lib/utils/berita-archive';
import type { MasterKategoriRecord } from '@/lib/utils/kategori';

vi.mock('next/link', () => ({
  default: ({
    children,
    href,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

const sampleYearStats: ArchiveYearStat[] = [
  {
    tahun: 2026,
    count: 5,
    months: [
      { bulan: 11, label: 'November', count: 3 },
      { bulan: 5, label: 'Mei', count: 2 },
    ],
  },
  {
    tahun: 2025,
    count: 4,
    months: [{ bulan: 8, label: 'Agustus', count: 4 }],
  },
];

describe('BeritaArchiveNav', () => {
  it('renders primary tabs with mobile safeguards and counts', () => {
    const state: BeritaQueryState = { tab: 'terbaru', q: '', page: 1 };

    render(
      <BeritaArchiveNav
        state={state}
        terbaruCount={12}
        arsipCount={9}
        yearStats={sampleYearStats}
      />
    );

    const terbaruLink = screen.getByRole('link', { name: /Berita Terbaru/i });
    const arsipLink = screen.getByRole('link', { name: /Arsip Berita/i });

    expect(terbaruLink.textContent).toContain('12');
    expect(arsipLink.textContent).toContain('9');
    expect(terbaruLink.getAttribute('href')).toBe('/berita');
    expect(arsipLink.getAttribute('href')).toBe('/berita?tab=arsip');

    for (const link of [terbaruLink, arsipLink]) {
      expect(link.className).toContain('shrink-0');
      expect(link.className).toContain('whitespace-nowrap');
      expect(link.className).toContain('min-w-max');
      expect(link.className).toContain('px-4');
    }

    expect(screen.queryByText(/Arsip per Tahun/i)).toBeNull();
  });

  it('renders yearly archive classification when tab is arsip', () => {
    const state: BeritaQueryState = { tab: 'arsip', q: 'tahfidz', page: 2 };

    render(
      <BeritaArchiveNav
        state={state}
        terbaruCount={12}
        arsipCount={9}
        yearStats={sampleYearStats}
      />
    );

    expect(screen.getByText(/Arsip per Tahun/i)).toBeDefined();

    const allYearsLink = screen.getByRole('link', { name: /Semua Tahun/i });
    const year2026Link = screen.getByRole('link', { name: /2026 \(5\)/i });
    const year2025Link = screen.getByRole('link', { name: /2025 \(4\)/i });

    expect(allYearsLink.getAttribute('href')).toBe('/berita?tab=arsip&q=tahfidz');
    expect(year2026Link.getAttribute('href')).toBe('/berita?tab=arsip&tahun=2026&q=tahfidz');
    expect(year2025Link.getAttribute('href')).toBe('/berita?tab=arsip&tahun=2025&q=tahfidz');
    expect(year2026Link.className).toContain('shrink-0');
    expect(year2026Link.className).toContain('whitespace-nowrap');
    expect(year2026Link.className).toContain('min-w-max');
    expect(year2026Link.className).toContain('px-4');

    expect(screen.queryByRole('link', { name: /Semua Bulan/i })).toBeNull();
  });

  it('renders month sub-filter pills when a specific year is selected', () => {
    const state: BeritaQueryState = {
      tab: 'arsip',
      tahun: 2026,
      bulan: 11,
      q: '',
      page: 1,
    };

    render(
      <BeritaArchiveNav
        state={state}
        terbaruCount={12}
        arsipCount={9}
        yearStats={sampleYearStats}
      />
    );

    const allMonthsLink = screen.getByRole('link', { name: /Semua Bulan/i });
    const novLink = screen.getByRole('link', { name: /November \(3\)/i });
    const meiLink = screen.getByRole('link', { name: /Mei \(2\)/i });

    expect(allMonthsLink.getAttribute('href')).toBe('/berita?tab=arsip&tahun=2026');
    expect(novLink.getAttribute('href')).toBe('/berita?tab=arsip&tahun=2026&bulan=11');
    expect(meiLink.getAttribute('href')).toBe('/berita?tab=arsip&tahun=2026&bulan=5');
  });

  it('renders category filter pills with mobile safeguards, dot colors, and preserves kategori across links', () => {
    const categories: MasterKategoriRecord[] = [
      {
        id: 'cat-1',
        modul: 'berita',
        nama: 'PPDB',
        slug: 'ppdb',
        warna: '#2563eb',
        color_token: 'blue',
        urutan: 1,
        is_active: true,
      },
      {
        id: 'cat-2',
        modul: 'berita',
        nama: 'Prestasi',
        slug: 'prestasi',
        warna: '#7c3aed',
        color_token: 'purple',
        urutan: 2,
        is_active: true,
      },
    ];

    const state: BeritaQueryState = {
      tab: 'arsip',
      tahun: 2026,
      bulan: 11,
      kategori: 'PPDB',
      q: 'tahfidz',
      page: 3,
    };

    render(
      <BeritaArchiveNav
        state={state}
        terbaruCount={4}
        arsipCount={5}
        yearStats={sampleYearStats}
        categories={categories}
        categoryOptions={['PPDB', 'Prestasi', 'Arsip Lama']}
      />
    );

    const allCatsLink = screen.getByRole('link', { name: /Semua Kategori/i });
    const ppdbLink = screen.getByRole('link', { name: /^PPDB$/i });
    const prestasiLink = screen.getByRole('link', { name: /^Prestasi$/i });
    const legacyLink = screen.getByRole('link', { name: /^Arsip Lama$/i });

    expect(allCatsLink.getAttribute('href')).toBe(
      '/berita?tab=arsip&tahun=2026&bulan=11&q=tahfidz'
    );
    expect(ppdbLink.getAttribute('href')).toBe(
      '/berita?tab=arsip&tahun=2026&bulan=11&kategori=PPDB&q=tahfidz'
    );
    expect(prestasiLink.getAttribute('href')).toBe(
      '/berita?tab=arsip&tahun=2026&bulan=11&kategori=Prestasi&q=tahfidz'
    );
    expect(legacyLink.getAttribute('href')).toBe(
      '/berita?tab=arsip&tahun=2026&bulan=11&kategori=Arsip+Lama&q=tahfidz'
    );

    for (const pill of [allCatsLink, ppdbLink, prestasiLink, legacyLink]) {
      expect(pill.className).toContain('shrink-0');
      expect(pill.className).toContain('whitespace-nowrap');
      expect(pill.className).toContain('min-w-max');
      expect(pill.className).toContain('px-4');
    }

    const ppdbDot = ppdbLink.querySelector('span[aria-hidden="true"]') as HTMLElement | null;
    const prestasiDot = prestasiLink.querySelector('span[aria-hidden="true"]') as HTMLElement | null;
    expect(ppdbDot?.style.backgroundColor).toBe('rgb(37, 99, 235)');
    expect(prestasiDot?.style.backgroundColor).toBe('rgb(124, 58, 237)');

    // Ensure kategori is preserved and page is omitted across tab, year, and month links
    const terbaruLink = screen.getByRole('link', { name: /Berita Terbaru/i });
    const arsipLink = screen.getByRole('link', { name: /Arsip Berita/i });
    const allYearsLink = screen.getByRole('link', { name: /Semua Tahun/i });
    const year2026Link = screen.getByRole('link', { name: /2026 \(5\)/i });
    const allMonthsLink = screen.getByRole('link', { name: /Semua Bulan/i });
    const novLink = screen.getByRole('link', { name: /November \(3\)/i });

    expect(terbaruLink.getAttribute('href')).toBe('/berita?kategori=PPDB&q=tahfidz');
    expect(arsipLink.getAttribute('href')).toBe('/berita?tab=arsip&kategori=PPDB&q=tahfidz');
    expect(allYearsLink.getAttribute('href')).toBe('/berita?tab=arsip&kategori=PPDB&q=tahfidz');
    expect(year2026Link.getAttribute('href')).toBe(
      '/berita?tab=arsip&tahun=2026&kategori=PPDB&q=tahfidz'
    );
    expect(allMonthsLink.getAttribute('href')).toBe(
      '/berita?tab=arsip&tahun=2026&kategori=PPDB&q=tahfidz'
    );
    expect(novLink.getAttribute('href')).toBe(
      '/berita?tab=arsip&tahun=2026&bulan=11&kategori=PPDB&q=tahfidz'
    );
  });

  it('hides category pill bar when categoryOptions is empty or omitted', () => {
    const state: BeritaQueryState = { tab: 'terbaru', q: '', page: 1 };

    render(
      <BeritaArchiveNav
        state={state}
        terbaruCount={2}
        arsipCount={0}
        yearStats={[]}
        categoryOptions={[]}
      />
    );

    expect(screen.queryByRole('link', { name: /Semua Kategori/i })).toBeNull();
  });
});
