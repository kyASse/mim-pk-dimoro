import { describe, it, expect } from 'vitest';
import {
  normalizeCategoryMatchKey,
  matchActiveCategory,
  collectUnresolvedCategories,
  isCategoryResolutionComplete,
  buildCategoryLookupMap,
  type ActiveCategoryMatchCandidate,
} from '../category-resolution';

const SAMPLE_CATEGORIES: ActiveCategoryMatchCandidate[] = [
  {
    id: 'cat-1',
    nama: 'Kegiatan Sekolah',
    warna: '#16a34a',
    color_token: 'emerald',
    is_active: true,
  },
  {
    id: 'cat-2',
    nama: 'Libur Umum',
    warna: '#e11d48',
    color_token: 'rose',
    is_active: true,
  },
  {
    id: 'cat-3',
    nama: 'Arsip Lama',
    warna: '#64748b',
    color_token: 'slate',
    is_active: false,
  },
];

describe('normalizeCategoryMatchKey', () => {
  it('trims, collapses multiple spaces, and lowercases', () => {
    expect(normalizeCategoryMatchKey('  Kegiatan   Sekolah  ')).toBe('kegiatan sekolah');
    expect(normalizeCategoryMatchKey('\tLibur\n  Umum ')).toBe('libur umum');
    expect(normalizeCategoryMatchKey('')).toBe('');
    expect(normalizeCategoryMatchKey('   ')).toBe('');
  });
});

describe('matchActiveCategory', () => {
  it('matches active categories case-insensitively with collapsed whitespace', () => {
    const matched = matchActiveCategory('  kegiatan   SEKOLAH ', SAMPLE_CATEGORIES);
    expect(matched).toEqual(SAMPLE_CATEGORIES[0]);
  });

  it('returns null for archived (is_active: false) categories', () => {
    expect(matchActiveCategory('Arsip Lama', SAMPLE_CATEGORIES)).toBeNull();
    expect(matchActiveCategory('arsip lama', SAMPLE_CATEGORIES)).toBeNull();
  });

  it('returns null for unknown or empty names', () => {
    expect(matchActiveCategory('Workshop Baru', SAMPLE_CATEGORIES)).toBeNull();
    expect(matchActiveCategory('', SAMPLE_CATEGORIES)).toBeNull();
    expect(matchActiveCategory('   ', SAMPLE_CATEGORIES)).toBeNull();
  });
});

describe('collectUnresolvedCategories', () => {
  it('aggregates row counts, skips empty and active matches, and flags archived conflicts', () => {
    const result = collectUnresolvedCategories(
      [
        '',
        '   ',
        'Kegiatan Sekolah',
        'kegiatan   sekolah',
        'Workshop Guru',
        '  workshop   guru ',
        'Arsip Lama',
        'arsip lama',
        'Parenting Khusus',
      ],
      SAMPLE_CATEGORIES,
    );

    expect(result).toEqual([
      {
        rawName: 'Workshop Guru',
        normalizedKey: 'workshop guru',
        rowCount: 2,
        isArchivedMatch: false,
      },
      {
        rawName: 'Arsip Lama',
        normalizedKey: 'arsip lama',
        rowCount: 2,
        isArchivedMatch: true,
        archivedName: 'Arsip Lama',
      },
      {
        rawName: 'Parenting Khusus',
        normalizedKey: 'parenting khusus',
        rowCount: 1,
        isArchivedMatch: false,
      },
    ]);
  });
});

describe('isCategoryResolutionComplete', () => {
  it('returns false when choice is undefined', () => {
    expect(isCategoryResolutionComplete(undefined, SAMPLE_CATEGORIES, true)).toBe(false);
    expect(isCategoryResolutionComplete(undefined, SAMPLE_CATEGORIES, false)).toBe(false);
  });

  it('enforces allowEmpty for empty mode', () => {
    expect(isCategoryResolutionComplete({ mode: 'empty' }, SAMPLE_CATEGORIES, true)).toBe(true);
    expect(isCategoryResolutionComplete({ mode: 'empty' }, SAMPLE_CATEGORIES, false)).toBe(false);
  });

  it('enforces active membership for map mode', () => {
    expect(
      isCategoryResolutionComplete(
        { mode: 'map', categoryName: 'Kegiatan Sekolah' },
        SAMPLE_CATEGORIES,
        false,
      ),
    ).toBe(true);
    expect(
      isCategoryResolutionComplete(
        { mode: 'map', categoryName: '  kegiatan   sekolah ' },
        SAMPLE_CATEGORIES,
        false,
      ),
    ).toBe(true);
    expect(
      isCategoryResolutionComplete(
        { mode: 'map', categoryName: 'Arsip Lama' },
        SAMPLE_CATEGORIES,
        false,
      ),
    ).toBe(false);
    expect(
      isCategoryResolutionComplete(
        { mode: 'map', categoryName: '' },
        SAMPLE_CATEGORIES,
        false,
      ),
    ).toBe(false);
    expect(
      isCategoryResolutionComplete(
        { mode: 'map', categoryName: 'Tidak Ada' },
        SAMPLE_CATEGORIES,
        false,
      ),
    ).toBe(false);
  });

  it('enforces 2..60 char length and valid color token for create mode', () => {
    expect(
      isCategoryResolutionComplete(
        { mode: 'create', nama: 'Workshop', color_token: 'blue' },
        SAMPLE_CATEGORIES,
        false,
      ),
    ).toBe(true);
    expect(
      isCategoryResolutionComplete(
        { mode: 'create', nama: ' A ', color_token: 'blue' },
        SAMPLE_CATEGORIES,
        false,
      ),
    ).toBe(false);
    expect(
      isCategoryResolutionComplete(
        { mode: 'create', nama: 'x'.repeat(61), color_token: 'blue' },
        SAMPLE_CATEGORIES,
        false,
      ),
    ).toBe(false);
    expect(
      isCategoryResolutionComplete(
        {
          mode: 'create',
          nama: 'Valid Name',
          color_token: 'neon' as ActiveCategoryMatchCandidate['color_token'],
        },
        SAMPLE_CATEGORIES,
        false,
      ),
    ).toBe(false);
  });
});

describe('buildCategoryLookupMap', () => {
  it('returns an empty map when mapping is undefined', () => {
    const map = buildCategoryLookupMap(undefined);
    expect(map.size).toBe(0);
  });

  it('normalizes lookup keys cleanly', () => {
    const map = buildCategoryLookupMap({
      '  Workshop   Guru ': { nama: 'Workshop Guru', warna: '#2563eb' },
      'Kosong': { nama: null, warna: null },
      '   ': { nama: 'Ignored', warna: '#000000' },
    });

    expect(map.size).toBe(2);
    expect(map.get('workshop guru')).toEqual({ nama: 'Workshop Guru', warna: '#2563eb' });
    expect(map.get('kosong')).toEqual({ nama: null, warna: null });
  });
});
