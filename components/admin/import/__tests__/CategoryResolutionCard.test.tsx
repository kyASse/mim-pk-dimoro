import { describe, it, expect, vi, beforeAll } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import CategoryResolutionCard from '../CategoryResolutionCard';
import type {
  ActiveCategoryMatchCandidate,
  UnresolvedCategorySummary,
} from '@/lib/import/category-resolution';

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

const ACTIVE_CATEGORIES: ActiveCategoryMatchCandidate[] = [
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
];

const UNRESOLVED_ITEMS: UnresolvedCategorySummary[] = [
  {
    rawName: 'Workshop Guru',
    normalizedKey: 'workshop guru',
    rowCount: 3,
    isArchivedMatch: false,
  },
  {
    rawName: 'Arsip Lama',
    normalizedKey: 'arsip lama',
    rowCount: 2,
    isArchivedMatch: true,
    archivedName: 'Arsip Lama',
  },
];

describe('CategoryResolutionCard', () => {
  it('returns null when unresolvedCategories is empty', () => {
    const { container } = render(
      <CategoryResolutionCard
        modul="kalender"
        unresolvedCategories={[]}
        activeCategories={ACTIVE_CATEGORIES}
        resolutions={{}}
        allowEmpty={false}
        showColorPicker={true}
        onChangeResolution={vi.fn()}
      />,
    );

    expect(container.firstChild).toBeNull();
  });

  it('renders raw name, row count badge, and archived conflict warning', () => {
    render(
      <CategoryResolutionCard
        modul="kalender"
        unresolvedCategories={UNRESOLVED_ITEMS}
        activeCategories={ACTIVE_CATEGORIES}
        resolutions={{}}
        allowEmpty={false}
        showColorPicker={true}
        onChangeResolution={vi.fn()}
      />,
    );

    expect(screen.getByText('Workshop Guru')).toBeInTheDocument();
    expect(screen.getByText('3 baris')).toBeInTheDocument();
    expect(screen.getByText('Arsip Lama')).toBeInTheDocument();
    expect(screen.getByText('2 baris')).toBeInTheDocument();
    expect(screen.getByText(/status arsip/i)).toBeInTheDocument();
  });

  it('hides Kosongkan option when allowEmpty is false and shows it when true', () => {
    const { rerender } = render(
      <CategoryResolutionCard
        modul="prestasi"
        unresolvedCategories={[UNRESOLVED_ITEMS[0]]}
        activeCategories={ACTIVE_CATEGORIES}
        resolutions={{}}
        allowEmpty={false}
        showColorPicker={false}
        onChangeResolution={vi.fn()}
      />,
    );

    expect(screen.queryByRole('button', { name: /kosongkan/i })).not.toBeInTheDocument();

    rerender(
      <CategoryResolutionCard
        modul="kalender"
        unresolvedCategories={[UNRESOLVED_ITEMS[0]]}
        activeCategories={ACTIVE_CATEGORIES}
        resolutions={{}}
        allowEmpty={true}
        showColorPicker={true}
        onChangeResolution={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: /kosongkan/i })).toBeInTheDocument();
  });

  it('shows color token picker only when showColorPicker is true and mode is create', () => {
    const { rerender } = render(
      <CategoryResolutionCard
        modul="kalender"
        unresolvedCategories={[UNRESOLVED_ITEMS[0]]}
        activeCategories={ACTIVE_CATEGORIES}
        resolutions={{
          'workshop guru': {
            mode: 'create',
            nama: 'Workshop Guru',
            color_token: 'blue',
          },
        }}
        allowEmpty={true}
        showColorPicker={true}
        onChangeResolution={vi.fn()}
      />,
    );

    const colorSelect = screen.getByLabelText(/warna kategori workshop guru/i);
    expect(colorSelect).toBeInTheDocument();
    expect(colorSelect.className).toContain('h-10');
    expect(colorSelect.className).toContain('sm:h-9');

    const nameInput = screen.getByLabelText(/nama kategori baru/i);
    expect(nameInput.className).toContain('h-10');
    expect(nameInput.className).toContain('sm:h-9');

    rerender(
      <CategoryResolutionCard
        modul="prestasi"
        unresolvedCategories={[UNRESOLVED_ITEMS[0]]}
        activeCategories={ACTIVE_CATEGORIES}
        resolutions={{
          'workshop guru': {
            mode: 'create',
            nama: 'Workshop Guru',
            color_token: 'slate',
          },
        }}
        allowEmpty={false}
        showColorPicker={false}
        onChangeResolution={vi.fn()}
      />,
    );

    expect(screen.queryByLabelText(/warna kategori workshop guru/i)).not.toBeInTheDocument();
  });

  it('triggers onChangeResolution when switching mode and editing create name', () => {
    const onChangeResolution = vi.fn();

    const { rerender } = render(
      <CategoryResolutionCard
        modul="kalender"
        unresolvedCategories={[UNRESOLVED_ITEMS[0]]}
        activeCategories={ACTIVE_CATEGORIES}
        resolutions={{}}
        allowEmpty={true}
        showColorPicker={true}
        onChangeResolution={onChangeResolution}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /buat kategori baru/i }));
    expect(onChangeResolution).toHaveBeenCalledWith('workshop guru', {
      mode: 'create',
      nama: 'Workshop Guru',
      color_token: 'slate',
    });

    fireEvent.click(screen.getByRole('button', { name: /kosongkan/i }));
    expect(onChangeResolution).toHaveBeenCalledWith('workshop guru', { mode: 'empty' });

    fireEvent.click(screen.getByRole('button', { name: /petakan ke kategori aktif/i }));
    expect(onChangeResolution).toHaveBeenCalledWith('workshop guru', {
      mode: 'map',
      categoryName: '',
    });

    rerender(
      <CategoryResolutionCard
        modul="kalender"
        unresolvedCategories={[UNRESOLVED_ITEMS[0]]}
        activeCategories={ACTIVE_CATEGORIES}
        resolutions={{
          'workshop guru': {
            mode: 'create',
            nama: 'Workshop Guru',
            color_token: 'emerald',
          },
        }}
        allowEmpty={true}
        showColorPicker={true}
        onChangeResolution={onChangeResolution}
      />,
    );

    fireEvent.change(screen.getByLabelText(/nama kategori baru/i), {
      target: { value: 'Workshop Inovasi' },
    });
    expect(onChangeResolution).toHaveBeenCalledWith('workshop guru', {
      mode: 'create',
      nama: 'Workshop Inovasi',
      color_token: 'emerald',
    });
  });

  it('renders touch-safe h-10 sm:h-9 classes on map select trigger', () => {
    render(
      <CategoryResolutionCard
        modul="kalender"
        unresolvedCategories={[UNRESOLVED_ITEMS[0]]}
        activeCategories={ACTIVE_CATEGORIES}
        resolutions={{
          'workshop guru': {
            mode: 'map',
            categoryName: '',
          },
        }}
        allowEmpty={true}
        showColorPicker={true}
        onChangeResolution={vi.fn()}
      />,
    );

    const mapSelect = screen.getByLabelText(/pilih kategori tujuan workshop guru/i);
    expect(mapSelect.className).toContain('h-10');
    expect(mapSelect.className).toContain('sm:h-9');
  });
});
