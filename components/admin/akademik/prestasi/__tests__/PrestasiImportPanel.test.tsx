import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import React from 'react';
import type { ParsedSpreadsheetResult } from '@/lib/import/spreadsheet';
import type {
  PrestasiImportDryRunMeta,
  PrestasiNormalizedRow,
} from '@/lib/import/adapters/prestasi';
import type { DryRunResponse } from '@/lib/import/types';

const mockDryRunImportPrestasiAction = vi.fn();
const mockPrepareImportPrestasiCategoriesAction = vi.fn();
const mockCommitImportPrestasiBatchAction = vi.fn();
const mockParseSpreadsheetFile = vi.fn<
  (file: File, options?: { sheetName?: string }) => Promise<ParsedSpreadsheetResult>
>();
const mockPush = vi.fn();
const mockRefresh = vi.fn();
const mockToastError = vi.fn();
const mockToastSuccess = vi.fn();

vi.mock('@/app/admin/akademik/prestasi/import-actions', () => ({
  dryRunImportPrestasiAction: (...args: unknown[]) =>
    mockDryRunImportPrestasiAction(...args),
  prepareImportPrestasiCategoriesAction: (...args: unknown[]) =>
    mockPrepareImportPrestasiCategoriesAction(...args),
  commitImportPrestasiBatchAction: (...args: unknown[]) =>
    mockCommitImportPrestasiBatchAction(...args),
}));

vi.mock('@/lib/import/spreadsheet', async () => {
  const actual = await vi.importActual<typeof import('@/lib/import/spreadsheet')>(
    '@/lib/import/spreadsheet',
  );
  return {
    ...actual,
    parseSpreadsheetFile: (
      ...args: Parameters<typeof actual.parseSpreadsheetFile>
    ) => mockParseSpreadsheetFile(...args),
  };
});

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
    refresh: mockRefresh,
  }),
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...args: unknown[]) => mockToastError(...args),
    success: (...args: unknown[]) => mockToastSuccess(...args),
  },
}));

import PrestasiImportPanel from '../PrestasiImportPanel';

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

beforeEach(() => {
  vi.clearAllMocks();
});

function makeXlsxFile(name = 'prestasi-2026.xlsx'): File {
  return new File([new Uint8Array(1024)], name, {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

function makeUnresolvedDryRun(): DryRunResponse<
  PrestasiNormalizedRow,
  PrestasiImportDryRunMeta
> {
  return {
    rows: [
      {
        rowNumber: 2,
        status: 'valid',
        data: {
          tahun: 2026,
          nama_prestasi: 'Juara 1 Robotik',
          tingkat: 'Provinsi',
          nama_siswa: 'Aisyah Putri',
          kategori: 'Teknologi Baru',
          deskripsi: 'Lomba madrasah tingkat provinsi',
        },
        errors: [],
        warnings: [
          'Kategori "Teknologi Baru" belum terdaftar aktif di Master Kategori.',
        ],
        rawSnapshot: {
          tahun: '2026',
          nama_prestasi: 'Juara 1 Robotik',
          tingkat: 'Provinsi',
          nama_siswa: 'Aisyah Putri',
          kategori: 'Teknologi Baru',
        },
      },
      {
        rowNumber: 3,
        status: 'valid',
        data: {
          tahun: 2026,
          nama_prestasi: 'Juara 2 Kaligrafi',
          tingkat: 'Kabupaten',
          nama_siswa: 'Budi Santoso',
          kategori: 'Seni Islami',
          deskripsi: null,
        },
        errors: [],
        warnings: [
          'Kategori "Seni Islami" belum terdaftar aktif di Master Kategori.',
        ],
        rawSnapshot: {
          tahun: '2026',
          nama_prestasi: 'Juara 2 Kaligrafi',
          tingkat: 'Kabupaten',
          nama_siswa: 'Budi Santoso',
          kategori: 'Seni Islami',
        },
      },
    ],
    summary: {
      total: 2,
      valid: 2,
      duplicate: 0,
      error: 0,
    },
    meta: {
      activeCategories: [
        {
          id: 'cat-1',
          nama: 'Akademik',
          warna: '#2563eb',
          color_token: 'blue',
          is_active: true,
        },
        {
          id: 'cat-2',
          nama: 'Keagamaan & Tahfidz',
          warna: '#16a34a',
          color_token: 'emerald',
          is_active: true,
        },
      ],
      unresolvedCategories: [
        {
          rawName: 'Teknologi Baru',
          normalizedKey: 'teknologi baru',
          rowCount: 1,
          isArchivedMatch: false,
        },
        {
          rawName: 'Seni Islami',
          normalizedKey: 'seni islami',
          rowCount: 1,
          isArchivedMatch: false,
        },
      ],
    },
  };
}

async function advanceToPreviewWithUnresolved() {
  mockParseSpreadsheetFile.mockResolvedValueOnce({
    sheetNames: ['Prestasi'],
    activeSheetName: 'Prestasi',
    matrix: [
      ['Tahun', 'Nama Prestasi', 'Tingkat', 'Nama Siswa', 'Kategori', 'Deskripsi'],
      ['2026', 'Juara 1 Robotik', 'Provinsi', 'Aisyah Putri', 'Teknologi Baru', 'Lomba madrasah tingkat provinsi'],
      ['2026', 'Juara 2 Kaligrafi', 'Kabupaten', 'Budi Santoso', 'Seni Islami', ''],
    ],
  });
  mockDryRunImportPrestasiAction.mockResolvedValueOnce({
    success: true,
    result: makeUnresolvedDryRun(),
  });

  const input = document.querySelector('input[type="file"]') as HTMLInputElement;
  fireEvent.change(input, { target: { files: [makeXlsxFile()] } });
  await waitFor(() => {
    expect(screen.getByRole('button', { name: /lanjut ke pemetaan/i })).not.toBeDisabled();
  });
  fireEvent.click(screen.getByRole('button', { name: /lanjut ke pemetaan/i }));
  fireEvent.click(
    await screen.findByRole('button', { name: /jalankan pratinjau & validasi/i }),
  );
  await screen.findByText(/resolusi kategori belum terdaftar/i);
}

describe('PrestasiImportPanel', () => {
  it('renders CategoryResolutionCard with allowEmpty=true and showColorPicker=false, and renders preview cells without icons', async () => {
    render(<PrestasiImportPanel />);
    await advanceToPreviewWithUnresolved();

    for (const col of ['Tahun', 'Prestasi', 'Tingkat', 'Siswa / Tim', 'Kategori']) {
      expect(screen.getByRole('columnheader', { name: col })).toBeInTheDocument();
    }

    const previewRow = screen.getByText('Juara 1 Robotik').closest('tr');
    expect(previewRow).not.toBeNull();
    const cells = within(previewRow as HTMLElement).getAllByRole('cell');
    const yearCell = cells.find((c) => c.textContent?.includes('2026'));
    const prestasiCell = cells.find((c) => c.textContent?.includes('Juara 1 Robotik'));
    const tingkatCell = cells.find((c) => c.textContent?.includes('Provinsi'));
    const siswaCell = cells.find((c) => c.textContent?.includes('Aisyah Putri'));
    const kategoriCell = cells.find((c) => c.textContent?.includes('Teknologi Baru'));
    for (const cell of [yearCell, prestasiCell, tingkatCell, siswaCell, kategoriCell]) {
      expect(cell).toBeDefined();
      expect(cell?.querySelector('svg')).toBeNull();
    }

    // allowEmpty=true: Kosongkan button is present
    const rowTeknologi = screen.getByTestId('unresolved-category-teknologi baru');
    expect(
      within(rowTeknologi).getByRole('button', { name: /kosongkan/i }),
    ).toBeInTheDocument();

    const startBtn = screen.getByRole('button', { name: /mulai import/i });
    expect(startBtn).toBeDisabled();

    // showColorPicker=false: selecting create does NOT show color picker combobox
    fireEvent.click(
      within(rowTeknologi).getByRole('button', { name: /buat kategori baru/i }),
    );
    expect(
      within(rowTeknologi).queryByRole('combobox', {
        name: /warna kategori teknologi baru/i,
      }),
    ).not.toBeInTheDocument();
    expect(
      within(rowTeknologi).getByLabelText(/nama kategori baru/i),
    ).toBeInTheDocument();
  });

  it('enables Mulai Import when choosing Kosongkan without calling prepareImportPrestasiCategoriesAction and sends { nama: null, warna: null } with 1-based chunkIndex', async () => {
    mockCommitImportPrestasiBatchAction.mockResolvedValueOnce({
      success: true,
      result: { inserted: 2, updated: 0, skipped: 0, failedRows: [] },
    });

    render(<PrestasiImportPanel />);
    await advanceToPreviewWithUnresolved();

    const startBtn = screen.getByRole('button', { name: /mulai import/i });
    expect(startBtn).toBeDisabled();

    const rowTeknologi = screen.getByTestId('unresolved-category-teknologi baru');
    fireEvent.click(within(rowTeknologi).getByRole('button', { name: /kosongkan/i }));
    expect(startBtn).toBeDisabled();

    const rowSeni = screen.getByTestId('unresolved-category-seni islami');
    fireEvent.click(within(rowSeni).getByRole('button', { name: /kosongkan/i }));

    await waitFor(() => {
      expect(startBtn).not.toBeDisabled();
    });

    fireEvent.click(startBtn);

    await waitFor(() => {
      expect(mockCommitImportPrestasiBatchAction).toHaveBeenCalledTimes(1);
    });

    expect(mockPrepareImportPrestasiCategoriesAction).not.toHaveBeenCalled();

    const commitPayload = mockCommitImportPrestasiBatchAction.mock.calls[0][0];
    expect(commitPayload.chunkIndex).toBe(1);
    expect(commitPayload.totalChunks).toBe(1);
    expect(commitPayload.categoryMapping).toMatchObject({
      'Teknologi Baru': { nama: null, warna: null },
      'teknologi baru': { nama: null, warna: null },
      'Seni Islami': { nama: null, warna: null },
      'seni islami': { nama: null, warna: null },
    });

    const doneBtn = await screen.findByRole('button', { name: /selesai & lihat data/i });
    fireEvent.click(doneBtn);
    expect(mockPush).toHaveBeenCalledWith('/admin/akademik/prestasi');
    expect(mockRefresh).toHaveBeenCalledTimes(1);
  });

  it('calls prepareImportPrestasiCategoriesAction before commitImportPrestasiBatchAction when choosing create', async () => {
    const callOrder: string[] = [];
    mockPrepareImportPrestasiCategoriesAction.mockImplementationOnce(async () => {
      callOrder.push('prepare');
      return {
        success: true,
        resolvedMap: {
          'Teknologi Baru': { nama: 'Teknologi Baru', warna: '#64748b' },
          'teknologi baru': { nama: 'Teknologi Baru', warna: '#64748b' },
        },
      };
    });
    mockCommitImportPrestasiBatchAction.mockImplementationOnce(async () => {
      callOrder.push('commit');
      return {
        success: true,
        result: { inserted: 2, updated: 0, skipped: 0, failedRows: [] },
      };
    });

    render(<PrestasiImportPanel />);
    await advanceToPreviewWithUnresolved();

    const rowTeknologi = screen.getByTestId('unresolved-category-teknologi baru');
    fireEvent.click(
      within(rowTeknologi).getByRole('button', { name: /buat kategori baru/i }),
    );

    const rowSeni = screen.getByTestId('unresolved-category-seni islami');
    fireEvent.click(
      within(rowSeni).getByRole('button', { name: /petakan ke kategori aktif/i }),
    );
    fireEvent.click(
      within(rowSeni).getByRole('combobox', {
        name: /pilih kategori tujuan seni islami/i,
      }),
    );
    fireEvent.click(await screen.findByRole('option', { name: /^akademik$/i }));

    const startBtn = screen.getByRole('button', { name: /mulai import/i });
    await waitFor(() => {
      expect(startBtn).not.toBeDisabled();
    });

    fireEvent.click(startBtn);

    await waitFor(() => {
      expect(mockPrepareImportPrestasiCategoriesAction).toHaveBeenCalledTimes(1);
      expect(mockCommitImportPrestasiBatchAction).toHaveBeenCalledTimes(1);
    });

    expect(callOrder).toEqual(['prepare', 'commit']);
    expect(mockPrepareImportPrestasiCategoriesAction).toHaveBeenCalledWith({
      categoriesToCreate: [
        {
          rawName: 'Teknologi Baru',
          nama: 'Teknologi Baru',
          color_token: 'slate',
        },
      ],
    });

    const commitPayload = mockCommitImportPrestasiBatchAction.mock.calls[0][0];
    expect(commitPayload.chunkIndex).toBe(1);
    expect(commitPayload.totalChunks).toBe(1);
    expect(commitPayload.categoryMapping).toMatchObject({
      'Teknologi Baru': { nama: 'Teknologi Baru', warna: '#64748b' },
      'Seni Islami': { nama: 'Akademik', warna: '#2563eb' },
    });
  });

  it('aborts commit and shows toast error if prepareImportPrestasiCategoriesAction fails', async () => {
    mockPrepareImportPrestasiCategoriesAction.mockResolvedValueOnce({
      success: false,
      message: 'Kategori berstatus arsip.',
    });

    render(<PrestasiImportPanel />);
    await advanceToPreviewWithUnresolved();

    const rowTeknologi = screen.getByTestId('unresolved-category-teknologi baru');
    fireEvent.click(
      within(rowTeknologi).getByRole('button', { name: /buat kategori baru/i }),
    );

    const rowSeni = screen.getByTestId('unresolved-category-seni islami');
    fireEvent.click(within(rowSeni).getByRole('button', { name: /kosongkan/i }));

    const startBtn = screen.getByRole('button', { name: /mulai import/i });
    await waitFor(() => expect(startBtn).not.toBeDisabled());
    fireEvent.click(startBtn);

    await waitFor(() => {
      expect(mockPrepareImportPrestasiCategoriesAction).toHaveBeenCalledTimes(1);
    });
    expect(mockCommitImportPrestasiBatchAction).not.toHaveBeenCalled();
    expect(mockToastError).toHaveBeenCalledWith('Kategori berstatus arsip.');
  });
});
