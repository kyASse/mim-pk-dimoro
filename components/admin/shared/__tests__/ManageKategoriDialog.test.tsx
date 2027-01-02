import React from 'react';
import '@testing-library/jest-dom';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import ManageKategoriDialog from '../ManageKategoriDialog';
import {
  deleteCategoryAction,
  listCategoriesAction,
  toggleCategoryActiveAction,
  updateCategoryAction,
} from '@/app/admin/actions/kategori';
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
    id: 'cat-used',
    modul: 'galeri',
    nama: 'Kegiatan Belajar',
    slug: 'kegiatan-belajar',
    warna: '#0284c7',
    color_token: 'sky',
    urutan: 1,
    is_active: true,
    usageCount: 4,
  },
  {
    id: 'cat-unused',
    modul: 'galeri',
    nama: 'Acara Khusus',
    slug: 'acara-khusus',
    warna: '#d97706',
    color_token: 'amber',
    urutan: 2,
    is_active: true,
    usageCount: 0,
  },
  {
    id: 'cat-inactive',
    modul: 'galeri',
    nama: 'Bermain',
    slug: 'bermain',
    warna: '#64748b',
    color_token: 'slate',
    urutan: 3,
    is_active: false,
    usageCount: 2,
  },
];

describe('ManageKategoriDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(listCategoriesAction).mockResolvedValue({
      success: true,
      data: mockCategories,
    });
  });

  it('loads fresh categories with includeInactive & withUsageCount on open and does not fetch when closed', async () => {
    const { rerender } = render(
      <ManageKategoriDialog
        open={false}
        onOpenChange={vi.fn()}
        modul="galeri"
      />,
    );

    expect(listCategoriesAction).not.toHaveBeenCalled();

    rerender(
      <ManageKategoriDialog
        open={true}
        onOpenChange={vi.fn()}
        modul="galeri"
      />,
    );

    await waitFor(() => {
      expect(listCategoriesAction).toHaveBeenCalledWith('galeri', {
        includeInactive: true,
        withUsageCount: true,
      });
    });

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Kegiatan Belajar')).toBeInTheDocument();
    expect(within(dialog).getByText('4 dipakai')).toBeInTheDocument();
    expect(within(dialog).getByText('0 dipakai')).toBeInTheDocument();
  });

  it('hides inactive categories by default and reveals them when Tampilkan Nonaktif toggle is clicked', async () => {
    render(
      <ManageKategoriDialog
        open={true}
        onOpenChange={vi.fn()}
        modul="galeri"
      />,
    );

    const dialog = await screen.findByRole('dialog');
    await waitFor(() => {
      expect(within(dialog).getByText('Kegiatan Belajar')).toBeInTheDocument();
    });

    expect(within(dialog).queryByText('Bermain')).not.toBeInTheDocument();

    const toggleBtn = within(dialog).getByRole('button', { name: /tampilkan nonaktif \(1\)/i });
    fireEvent.click(toggleBtn);

    const inactiveRow = within(dialog).getByTestId('manage-kategori-row-cat-inactive');
    expect(within(inactiveRow).getByText('Bermain')).toBeInTheDocument();
    expect(within(inactiveRow).getByText('Nonaktif')).toBeInTheDocument();
    expect(within(inactiveRow).getByText('2 dipakai')).toBeInTheDocument();
    expect(within(inactiveRow).getByRole('button', { name: /aktifkan berm/i })).toBeInTheDocument();
  });

  it('filters rows via search input and uses h-10 text-sm sm:h-9 sm:text-xs on inputs', async () => {
    render(
      <ManageKategoriDialog
        open={true}
        onOpenChange={vi.fn()}
        modul="galeri"
      />,
    );

    const dialog = await screen.findByRole('dialog');
    await waitFor(() => {
      expect(within(dialog).getByText('Kegiatan Belajar')).toBeInTheDocument();
    });

    const searchInput = within(dialog).getByPlaceholderText(/cari kategori/i);
    expect(searchInput).toHaveClass('h-10', 'text-sm', 'sm:h-9', 'sm:text-xs');

    fireEvent.change(searchInput, { target: { value: 'acara' } });
    expect(within(dialog).queryByText('Kegiatan Belajar')).not.toBeInTheDocument();
    expect(within(dialog).getByText('Acara Khusus')).toBeInTheDocument();
  });

  it('edits category name, urutan, color token with usage sync warning and triggers callbacks', async () => {
    const updatedRecord: MasterKategoriRecord = {
      ...mockCategories[0],
      nama: 'Pembelajaran Aktif',
      slug: 'pembelajaran-aktif',
      color_token: 'emerald',
      warna: '#16a34a',
      urutan: 5,
    };
    vi.mocked(updateCategoryAction).mockResolvedValueOnce({
      success: true,
      data: updatedRecord,
    });

    const onCategoryRenamed = vi.fn();
    const onCategoriesUpdated = vi.fn();

    render(
      <ManageKategoriDialog
        open={true}
        onOpenChange={vi.fn()}
        modul="galeri"
        showColorPicker
        onCategoryRenamed={onCategoryRenamed}
        onCategoriesUpdated={onCategoriesUpdated}
      />,
    );

    const dialog = await screen.findByRole('dialog');
    await waitFor(() => {
      expect(within(dialog).getByText('Kegiatan Belajar')).toBeInTheDocument();
    });

    const usedRow = within(dialog).getByTestId('manage-kategori-row-cat-used');
    fireEvent.click(within(usedRow).getByRole('button', { name: /edit kegiatan belajar/i }));

    expect(
      within(usedRow).getByText(/Mengubah nama akan otomatis memperbarui 4 data terkait/i),
    ).toBeInTheDocument();

    const namaInput = within(usedRow).getByLabelText(/nama kategori/i);
    const urutanInput = within(usedRow).getByLabelText(/urutan/i);
    expect(namaInput).toHaveClass('h-10', 'text-sm', 'sm:h-9', 'sm:text-xs');
    expect(urutanInput).toHaveClass('h-10', 'text-sm', 'sm:h-9', 'sm:text-xs');

    fireEvent.change(namaInput, { target: { value: 'Pembelajaran Aktif' } });
    fireEvent.change(urutanInput, { target: { value: '5' } });
    fireEvent.click(within(usedRow).getByRole('button', { name: /pilih warna Hijau Zamrud/i }));
    fireEvent.click(within(usedRow).getByRole('button', { name: /simpan/i }));

    await waitFor(() => {
      expect(updateCategoryAction).toHaveBeenCalledWith({
        id: 'cat-used',
        modul: 'galeri',
        nama: 'Pembelajaran Aktif',
        color_token: 'emerald',
        urutan: 5,
      });
    });

    expect(onCategoryRenamed).toHaveBeenCalledWith('Kegiatan Belajar', 'Pembelajaran Aktif');
    expect(onCategoriesUpdated).toHaveBeenCalledTimes(1);
    const updatedList = onCategoriesUpdated.mock.calls[0][0];
    const updatedRowInList = updatedList.find((c: MasterKategoriRecord) => c.id === 'cat-used');
    expect(updatedRowInList?.usageCount).toBe(4);
    expect(toast.success).toHaveBeenCalled();
  });

  it('toggles active status via toggleCategoryActiveAction and preserves usageCount', async () => {
    vi.mocked(toggleCategoryActiveAction).mockResolvedValueOnce({
      success: true,
      data: {
        ...mockCategories[0],
        is_active: false,
      },
    });

    const onCategoriesUpdated = vi.fn();

    render(
      <ManageKategoriDialog
        open={true}
        onOpenChange={vi.fn()}
        modul="galeri"
        onCategoriesUpdated={onCategoriesUpdated}
      />,
    );

    const dialog = await screen.findByRole('dialog');
    await waitFor(() => {
      expect(within(dialog).getByText('Kegiatan Belajar')).toBeInTheDocument();
    });

    const usedRow = within(dialog).getByTestId('manage-kategori-row-cat-used');
    fireEvent.click(within(usedRow).getByRole('button', { name: /nonaktifkan kegiatan belajar/i }));

    await waitFor(() => {
      expect(toggleCategoryActiveAction).toHaveBeenCalledWith({
        id: 'cat-used',
        modul: 'galeri',
        is_active: false,
      });
    });

    expect(onCategoriesUpdated).toHaveBeenCalledTimes(1);
    expect(toast.success).toHaveBeenCalled();
  });

  it('disables Hapus when usageCount > 0 and opens AlertDialog confirmation when usageCount === 0', async () => {
    vi.mocked(deleteCategoryAction).mockResolvedValueOnce({
      success: true,
    });

    const onCategoriesUpdated = vi.fn();

    render(
      <ManageKategoriDialog
        open={true}
        onOpenChange={vi.fn()}
        modul="galeri"
        onCategoriesUpdated={onCategoriesUpdated}
      />,
    );

    const dialog = await screen.findByRole('dialog');
    await waitFor(() => {
      expect(within(dialog).getByText('Kegiatan Belajar')).toBeInTheDocument();
    });

    const usedRow = within(dialog).getByTestId('manage-kategori-row-cat-used');
    const disabledDeleteBtn = within(usedRow).getByRole('button', {
      name: /hapus kegiatan belajar/i,
    }) as HTMLButtonElement;
    expect(disabledDeleteBtn).toBeDisabled();
    expect(disabledDeleteBtn.getAttribute('title')).toMatch(/4 data|masih dipakai/i);

    const unusedRow = within(dialog).getByTestId('manage-kategori-row-cat-unused');
    const enabledDeleteBtn = within(unusedRow).getByRole('button', {
      name: /hapus acara khusus/i,
    });
    expect(enabledDeleteBtn).toBeEnabled();

    fireEvent.click(enabledDeleteBtn);

    const alertDialog = await screen.findByRole('alertdialog');
    expect(within(alertDialog).getByRole('heading', { name: /hapus kategori/i })).toBeInTheDocument();
    expect(within(alertDialog).getByText(/Acara Khusus/i)).toBeInTheDocument();

    fireEvent.click(within(alertDialog).getByRole('button', { name: /ya, hapus/i }));

    await waitFor(() => {
      expect(deleteCategoryAction).toHaveBeenCalledWith({
        id: 'cat-unused',
        modul: 'galeri',
      });
    });

    expect(onCategoriesUpdated).toHaveBeenCalledTimes(1);
    const nextList = onCategoriesUpdated.mock.calls[0][0];
    expect(nextList.some((c: MasterKategoriRecord) => c.id === 'cat-unused')).toBe(false);
    expect(toast.success).toHaveBeenCalled();
  });

  it('allows cancelling inline edit without saving and reports server errors via toast.error', async () => {
    vi.mocked(updateCategoryAction).mockResolvedValueOnce({
      success: false,
      message: 'Duplikat kategori',
    });

    render(
      <ManageKategoriDialog
        open={true}
        onOpenChange={vi.fn()}
        modul="galeri"
      />,
    );

    const dialog = await screen.findByRole('dialog');
    await waitFor(() => {
      expect(within(dialog).getByText('Acara Khusus')).toBeInTheDocument();
    });

    // No nested <form> elements inside dialog
    expect(dialog.querySelector('form')).toBeNull();

    const unusedRow = within(dialog).getByTestId('manage-kategori-row-cat-unused');
    fireEvent.click(within(unusedRow).getByRole('button', { name: /edit acara khusus/i }));
    fireEvent.click(within(unusedRow).getByRole('button', { name: /batal/i }));

    expect(updateCategoryAction).not.toHaveBeenCalled();
    expect(within(unusedRow).getByText('Acara Khusus')).toBeInTheDocument();

    fireEvent.click(within(unusedRow).getByRole('button', { name: /edit acara khusus/i }));
    fireEvent.change(within(unusedRow).getByLabelText(/nama kategori/i), {
      target: { value: 'Kegiatan Belajar' },
    });
    fireEvent.click(within(unusedRow).getByRole('button', { name: /simpan/i }));

    await waitFor(() => {
      expect(updateCategoryAction).toHaveBeenCalledTimes(1);
    });
    expect(toast.error).toHaveBeenCalledWith('Duplikat kategori');
  });

  it('shows Memeriksa... and disables Edit, Nonaktifkan/Aktifkan, and Hapus while usageCount is loading, then enables them after usageCount: 0 resolves', async () => {
    let resolveList!: (val: { success: boolean; data: MasterKategoriRecord[] }) => void;
    const pendingPromise = new Promise<{ success: boolean; data: MasterKategoriRecord[] }>(
      (resolve) => {
        resolveList = resolve;
      },
    );
    vi.mocked(listCategoriesAction).mockReturnValueOnce(pendingPromise);

    const initialWithoutUsage: MasterKategoriRecord[] = [
      {
        id: 'cat-pending',
        modul: 'galeri',
        nama: 'Acara Khusus',
        slug: 'acara-khusus',
        warna: '#d97706',
        color_token: 'amber',
        urutan: 1,
        is_active: true,
      },
    ];

    render(
      <ManageKategoriDialog
        open={true}
        onOpenChange={vi.fn()}
        modul="galeri"
        initialCategories={initialWithoutUsage}
      />,
    );

    const dialog = await screen.findByRole('dialog');
    const row = within(dialog).getByTestId('manage-kategori-row-cat-pending');

    expect(within(row).getByText('Memeriksa...')).toBeInTheDocument();
    expect(within(row).queryByText('0 dipakai')).not.toBeInTheDocument();
    expect(within(row).getByRole('button', { name: /edit acara khusus/i })).toBeDisabled();
    expect(within(row).getByRole('button', { name: /nonaktifkan acara khusus/i })).toBeDisabled();
    expect(within(row).getByRole('button', { name: /hapus acara khusus/i })).toBeDisabled();

    resolveList({
      success: true,
      data: [
        {
          ...initialWithoutUsage[0],
          usageCount: 0,
        },
      ],
    });

    await waitFor(() => {
      expect(within(row).getByText('0 dipakai')).toBeInTheDocument();
    });
    expect(within(row).getByRole('button', { name: /edit acara khusus/i })).toBeEnabled();
    expect(within(row).getByRole('button', { name: /nonaktifkan acara khusus/i })).toBeEnabled();
    expect(within(row).getByRole('button', { name: /hapus acara khusus/i })).toBeEnabled();
  });
});
