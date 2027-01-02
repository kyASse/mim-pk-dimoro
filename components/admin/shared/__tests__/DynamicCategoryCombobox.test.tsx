import React from 'react';
import '@testing-library/jest-dom';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import DynamicCategoryCombobox from '../DynamicCategoryCombobox';
import {
  createCategoryAction,
  listCategoriesAction,
  updateCategoryAction,
} from '@/app/admin/actions/kategori';
import { DEFAULT_KATEGORI_BY_MODUL, KATEGORI_COLOR_TOKEN_KEYS } from '@/lib/constants/kategori';
import type { MasterKategoriRecord } from '@/lib/utils/kategori';
import { toast } from 'sonner';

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

vi.mock('@/app/admin/actions/kategori', () => ({
  listCategoriesAction: vi.fn(),
  createCategoryAction: vi.fn(),
  updateCategoryAction: vi.fn(),
  toggleCategoryActiveAction: vi.fn(),
  deleteCategoryAction: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

const mockCategories: MasterKategoriRecord[] = [
  {
    id: 'cat-2',
    modul: 'galeri',
    nama: 'Ibadah',
    slug: 'ibadah',
    warna: '#16a34a',
    color_token: 'emerald',
    urutan: 2,
    is_active: true,
    usageCount: 3,
  },
  {
    id: 'cat-1',
    modul: 'galeri',
    nama: 'Kegiatan Belajar',
    slug: 'kegiatan-belajar',
    warna: '#0284c7',
    color_token: 'sky',
    urutan: 1,
    is_active: true,
    usageCount: 5,
  },
  {
    id: 'cat-inactive',
    modul: 'galeri',
    nama: 'Bermain Lama',
    slug: 'bermain-lama',
    warna: '#64748b',
    color_token: 'slate',
    urutan: 3,
    is_active: false,
    usageCount: 1,
  },
];

describe('DynamicCategoryCombobox', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(listCategoriesAction).mockResolvedValue({
      success: true,
      data: mockCategories,
    });
  });

  it('initializes from DEFAULT_KATEGORI_BY_MODUL when categories prop is omitted and renders hidden input', () => {
    render(
      <div>
        <label htmlFor="kategori-field">Kategori</label>
        <DynamicCategoryCombobox
          id="kategori-field"
          name="kategori"
          modul="galeri"
          value="Kegiatan Belajar"
          onChange={vi.fn()}
        />
      </div>,
    );

    const trigger = screen.getByRole('combobox', { name: /kategori/i });
    expect(trigger).toHaveTextContent('Kegiatan Belajar');

    const hiddenInput = document.querySelector('input[type="hidden"][name="kategori"]') as HTMLInputElement;
    expect(hiddenInput).toBeInTheDocument();
    expect(hiddenInput.value).toBe('Kegiatan Belajar');

    fireEvent.click(trigger);

    for (const item of DEFAULT_KATEGORI_BY_MODUL.galeri) {
      expect(screen.getByRole('option', { name: new RegExp(item.nama, 'i') })).toBeInTheDocument();
    }
  });

  it('sorts active categories, filters via search input with mobile touch classes, and calls onChange on selection', () => {
    const onChange = vi.fn();
    render(
      <DynamicCategoryCombobox
        modul="galeri"
        value=""
        placeholder="Pilih kategori foto"
        categories={mockCategories}
        onChange={onChange}
      />,
    );

    const trigger = screen.getByRole('combobox');
    expect(trigger).toHaveTextContent('Pilih kategori foto');

    fireEvent.click(trigger);

    const options = screen.getAllByRole('option');
    expect(options.map((el) => el.textContent?.trim())).toEqual([
      'Kegiatan Belajar',
      'Ibadah',
    ]);
    expect(screen.queryByRole('option', { name: /Bermain Lama/i })).not.toBeInTheDocument();

    const searchInput = screen.getByPlaceholderText(/cari kategori/i);
    expect(searchInput).toHaveClass('h-10', 'text-sm', 'sm:h-9', 'sm:text-xs');

    fireEvent.change(searchInput, { target: { value: 'ibad' } });
    expect(screen.queryByRole('option', { name: /Kegiatan Belajar/i })).not.toBeInTheDocument();
    const ibadahOption = screen.getByRole('option', { name: /Ibadah/i });

    fireEvent.click(ibadahOption);
    expect(onChange).toHaveBeenCalledWith('Ibadah');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('closes dropdown on Escape key and outside click', () => {
    render(
      <DynamicCategoryCombobox
        modul="galeri"
        value="Ibadah"
        categories={mockCategories}
        onChange={vi.fn()}
      />,
    );

    const trigger = screen.getByRole('combobox');
    fireEvent.click(trigger);
    expect(screen.getByRole('listbox')).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    fireEvent.click(trigger);
    expect(screen.getByRole('listbox')).toBeInTheDocument();

    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('supports allowClear option ("Tanpa Kategori") calling onChange with empty string', () => {
    const onChange = vi.fn();
    render(
      <DynamicCategoryCombobox
        modul="prestasi"
        value="Akademik"
        allowClear
        onChange={onChange}
      />,
    );

    fireEvent.click(screen.getByRole('combobox'));
    const clearOption = screen.getByRole('option', { name: /Tanpa Kategori/i });
    fireEvent.click(clearOption);

    expect(onChange).toHaveBeenCalledWith('');
  });

  it('retains inactive or unknown legacy category value and renders it as a disabled "• Nonaktif" option', () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <DynamicCategoryCombobox
        modul="galeri"
        name="kategori"
        value="Bermain Lama"
        categories={mockCategories}
        onChange={onChange}
      />,
    );

    expect(screen.getByRole('combobox')).toHaveTextContent('Bermain Lama');
    const hidden = document.querySelector('input[type="hidden"][name="kategori"]') as HTMLInputElement;
    expect(hidden.value).toBe('Bermain Lama');

    fireEvent.click(screen.getByRole('combobox'));
    const inactiveOption = screen.getByRole('option', { name: /Bermain Lama • Nonaktif/i });
    expect(inactiveOption).toBeDisabled();
    expect(onChange).not.toHaveBeenCalled();

    rerender(
      <DynamicCategoryCombobox
        modul="galeri"
        name="kategori"
        value="Kategori Historis"
        categories={mockCategories}
        onChange={onChange}
      />,
    );

    expect(screen.getByRole('combobox')).toHaveTextContent('Kategori Historis');
    const unknownOption = screen.getByRole('option', { name: /Kategori Historis • Nonaktif/i });
    expect(unknownOption).toBeDisabled();
    expect(onChange).not.toHaveBeenCalled();

    rerender(
      <DynamicCategoryCombobox
        modul="galeri"
        name="kategori"
        value="bermain lama"
        categories={mockCategories}
        onChange={onChange}
      />,
    );

    expect(screen.getByRole('combobox')).toHaveTextContent('Bermain Lama');
    const casingMatchOption = screen.getByRole('option', { name: 'Bermain Lama • Nonaktif' });
    expect(casingMatchOption).toBeDisabled();
  });

  it('adds a new category inline without nested <form>, supports 13 color dots when showColorPicker=true, and selects it', async () => {
    const createdCategory: MasterKategoriRecord = {
      id: 'cat-new',
      modul: 'kalender',
      nama: 'Pramuka',
      slug: 'pramuka',
      warna: '#e11d48',
      color_token: 'rose',
      urutan: 0,
      is_active: true,
    };
    vi.mocked(createCategoryAction).mockResolvedValueOnce({
      success: true,
      data: createdCategory,
    });

    const onParentSubmit = vi.fn((e: React.FormEvent) => e.preventDefault());
    const onChange = vi.fn();
    const onCategoriesChange = vi.fn();

    const { container } = render(
      <form onSubmit={onParentSubmit}>
        <DynamicCategoryCombobox
          modul="kalender"
          value="Libur Umum"
          showColorPicker
          onChange={onChange}
          onCategoriesChange={onCategoriesChange}
        />
      </form>,
    );

    fireEvent.click(screen.getByRole('combobox'));

    // Ensure no nested <form> exists inside the outer form
    expect(container.querySelectorAll('form')).toHaveLength(1);

    const colorButtons = screen.getAllByRole('button', { name: /pilih warna/i });
    expect(colorButtons).toHaveLength(KATEGORI_COLOR_TOKEN_KEYS.length);

    fireEvent.click(screen.getByRole('button', { name: /pilih warna Mawar \(Rose\)/i }));

    const addInput = screen.getByLabelText(/nama kategori baru/i);
    expect(addInput).toHaveClass('h-10', 'text-sm', 'sm:h-9', 'sm:text-xs');

    fireEvent.change(addInput, { target: { value: 'Pramuka' } });
    fireEvent.keyDown(addInput, { key: 'Enter', code: 'Enter' });

    await waitFor(() => {
      expect(createCategoryAction).toHaveBeenCalledWith({
        modul: 'kalender',
        nama: 'Pramuka',
        color_token: 'rose',
      });
    });

    expect(onParentSubmit).not.toHaveBeenCalled();
    expect(onCategoriesChange).toHaveBeenCalledTimes(1);
    const updatedList = onCategoriesChange.mock.calls[0][0];
    expect(updatedList.some((c: MasterKategoriRecord) => c.nama === 'Pramuka')).toBe(true);
    expect(onChange).toHaveBeenCalledWith('Pramuka');
    expect(toast.success).toHaveBeenCalled();
  });

  it('hides 13 color dots when showColorPicker is false and shows toast.error when createCategoryAction fails', async () => {
    vi.mocked(createCategoryAction).mockResolvedValueOnce({
      success: false,
      message: 'Kategori sudah ada',
    });

    render(
      <DynamicCategoryCombobox
        modul="galeri"
        value="Ibadah"
        categories={mockCategories}
        onChange={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('combobox'));
    expect(screen.queryByRole('button', { name: /pilih warna/i })).not.toBeInTheDocument();

    const addInput = screen.getByLabelText(/nama kategori baru/i);
    fireEvent.change(addInput, { target: { value: 'Ibadah' } });
    fireEvent.click(screen.getByRole('button', { name: /^tambah$/i }));

    await waitFor(() => {
      expect(createCategoryAction).toHaveBeenCalledWith({
        modul: 'galeri',
        nama: 'Ibadah',
        color_token: 'slate',
      });
    });

    expect(toast.error).toHaveBeenCalledWith('Kategori sudah ada');
  });

  it('opens ManageKategoriDialog via Kelola button and updates selected value automatically when renamed', async () => {
    const renamedCategory: MasterKategoriRecord = {
      ...mockCategories[0],
      nama: 'Ibadah & Tahfidz',
      slug: 'ibadah-tahfidz',
    };
    vi.mocked(updateCategoryAction).mockResolvedValueOnce({
      success: true,
      data: renamedCategory,
    });

    const onChange = vi.fn();
    const onCategoriesChange = vi.fn();

    render(
      <DynamicCategoryCombobox
        modul="galeri"
        value="Ibadah"
        categories={mockCategories}
        onChange={onChange}
        onCategoriesChange={onCategoriesChange}
      />,
    );

    const kelolaBtn = screen.getByRole('button', { name: /kelola/i });
    fireEvent.click(kelolaBtn);

    const dialog = await screen.findByRole('dialog');
    await waitFor(() => {
      expect(listCategoriesAction).toHaveBeenCalledWith('galeri', {
        includeInactive: true,
        withUsageCount: true,
      });
    });

    const row = within(dialog).getByTestId('manage-kategori-row-cat-2');
    fireEvent.click(within(row).getByRole('button', { name: /edit ibadah/i }));

    const namaInput = within(row).getByLabelText(/nama kategori/i);
    fireEvent.change(namaInput, { target: { value: 'Ibadah & Tahfidz' } });
    fireEvent.click(within(row).getByRole('button', { name: /simpan/i }));

    await waitFor(() => {
      expect(updateCategoryAction).toHaveBeenCalled();
    });

    expect(onChange).toHaveBeenCalledWith('Ibadah & Tahfidz');
    expect(onCategoriesChange).toHaveBeenCalled();
  });

  it('hides Kelola button when showManageButton is false', () => {
    render(
      <DynamicCategoryCombobox
        modul="galeri"
        value="Ibadah"
        categories={mockCategories}
        showManageButton={false}
        onChange={vi.fn()}
      />,
    );

    expect(screen.queryByRole('button', { name: /kelola/i })).not.toBeInTheDocument();
  });
});
