import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { render, screen } from '@testing-library/react';
import BeritaPagination from '../BeritaPagination';
import type { BeritaQueryState, PaginationMeta } from '@/lib/utils/berita-archive';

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

describe('BeritaPagination', () => {
  const baseState: BeritaQueryState = {
    tab: 'arsip',
    tahun: 2025,
    q: 'pramuka',
    page: 1,
  };

  it('returns null when totalPages <= 1', () => {
    const pagination: PaginationMeta = {
      page: 1,
      totalPages: 1,
      totalItems: 6,
      pageSize: 9,
      from: 0,
      to: 8,
    };

    const { container } = render(
      <BeritaPagination pagination={pagination} state={baseState} />
    );

    expect(container.firstChild).toBeNull();
  });

  it('renders range summary, disabled previous on page 1, and preserves query params', () => {
    const pagination: PaginationMeta = {
      page: 1,
      totalPages: 3,
      totalItems: 22,
      pageSize: 9,
      from: 0,
      to: 8,
    };

    render(<BeritaPagination pagination={pagination} state={baseState} />);

    expect(screen.getByText(/Menampilkan 1–9 dari 22 berita/i)).toBeDefined();
    expect(screen.queryByRole('link', { name: /Sebelumnya/i })).toBeNull();

    const activePage = screen.getByRole('link', { name: '1' });
    expect(activePage.getAttribute('aria-current')).toBe('page');

    const page2 = screen.getByRole('link', { name: '2' });
    const nextLink = screen.getByRole('link', { name: /Berikutnya/i });
    expect(page2.getAttribute('href')).toBe('/berita?tab=arsip&tahun=2025&q=pramuka&page=2');
    expect(nextLink.getAttribute('href')).toBe('/berita?tab=arsip&tahun=2025&q=pramuka&page=2');
  });

  it('disables next on last page and clamps range end to totalItems', () => {
    const pagination: PaginationMeta = {
      page: 3,
      totalPages: 3,
      totalItems: 22,
      pageSize: 9,
      from: 18,
      to: 26,
    };

    render(<BeritaPagination pagination={pagination} state={{ ...baseState, page: 3 }} />);

    expect(screen.getByText(/Menampilkan 19–22 dari 22 berita/i)).toBeDefined();
    expect(screen.queryByRole('link', { name: /Berikutnya/i })).toBeNull();

    const prevLink = screen.getByRole('link', { name: /Sebelumnya/i });
    expect(prevLink.getAttribute('href')).toBe('/berita?tab=arsip&tahun=2025&q=pramuka&page=2');
  });
});
