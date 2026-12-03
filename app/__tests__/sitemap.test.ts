import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockOrder, mockIn, mockSelect, mockFrom, mockCreateAnonClient } = vi.hoisted(() => {
  const order = vi.fn();
  const inFn = vi.fn(() => ({ order }));
  const select = vi.fn(() => ({ in: inFn }));
  const from = vi.fn(() => ({ select }));
  const createAnonClient = vi.fn(() => ({ from }));
  return {
    mockOrder: order,
    mockIn: inFn,
    mockSelect: select,
    mockFrom: from,
    mockCreateAnonClient: createAnonClient,
  };
});

vi.mock('@supabase/supabase-js', () => ({
  createClient: mockCreateAnonClient,
}));

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(() => {
    throw new Error('DYNAMIC_SERVER_USAGE: cookies() should not be called in sitemap');
  }),
}));

import sitemap, { dynamic } from '../sitemap';

describe('app/sitemap.ts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';
  });

  it('exports force-dynamic and emits static /berita plus published and archived berita URLs without selecting updated_at', async () => {
    expect(dynamic).toBe('force-dynamic');

    mockOrder.mockResolvedValue({
      data: [
        {
          id: 10,
          created_at: '2026-05-01T08:00:00Z',
          tanggal_terbit: '2026-05-01',
          status: 'terbit',
        },
        {
          id: 11,
          created_at: '2025-02-10T08:00:00Z',
          tanggal_terbit: '2025-02-10',
          status: 'arsip',
        },
      ],
      error: null,
    });

    const entries = await sitemap();

    expect(mockFrom).toHaveBeenCalledWith('berita');
    expect(mockSelect).toHaveBeenCalledWith('id, created_at, tanggal_terbit, status');
    expect(mockIn).toHaveBeenCalledWith('status', ['terbit', 'arsip']);

    const urls = entries.map((e) => e.url);
    expect(urls.some((u) => u.endsWith('/berita'))).toBe(true);

    const publishedEntry = entries.find((e) => e.url.endsWith('/berita/10'));
    const archivedEntry = entries.find((e) => e.url.endsWith('/berita/11'));

    expect(publishedEntry?.priority).toBe(0.6);
    expect(publishedEntry?.changeFrequency).toBe('weekly');
    expect(archivedEntry?.priority).toBe(0.4);
    expect(archivedEntry?.changeFrequency).toBe('monthly');
  });
});
