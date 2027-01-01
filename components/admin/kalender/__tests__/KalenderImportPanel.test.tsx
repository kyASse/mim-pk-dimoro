import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import React from 'react';
import type { ParsedSpreadsheetResult } from '@/lib/import/spreadsheet';
import type {
  KalenderImportDryRunMeta,
  KalenderNormalizedRow,
} from '@/lib/import/adapters/kalender';
import type { DryRunResponse } from '@/lib/import/types';

const mockDryRunImportKalenderAction = vi.fn();
const mockPrepareImportKalenderCategoriesAction = vi.fn();
const mockCommitImportKalenderBatchAction = vi.fn();
const mockParseSpreadsheetFile = vi.fn<
  (file: File, options?: { sheetName?: string }) => Promise<ParsedSpreadsheetResult>
>();
const mockPush = vi.fn();
const mockRefresh = vi.fn();
const mockToastError = vi.fn();
const mockToastSuccess = vi.fn();

vi.mock('@/app/admin/kalender/import-actions', () => ({
  dryRunImportKalenderAction: (...args: unknown[]) =>
    mockDryRunImportKalenderAction(...args),
  prepareImportKalenderCategoriesAction: (...args: unknown[]) =>
    mockPrepareImportKalenderCategoriesAction(...args),
  commitImportKalenderBatchAction: (...args: unknown[]) =>
    mockCommitImportKalenderBatchAction(...args),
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

import KalenderImportPanel from '../KalenderImportPanel';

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

function makeXlsxFile(name = 'kalender-2026.xlsx'): File {
  return new File([new Uint8Array(1024)], name, {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

function makeUnresolvedDryRun(): DryRunResponse<
  KalenderNormalizedRow,
  KalenderImportDryRunMeta
> {
  return {
    rows: [
      {
        rowNumber: 2,
        status: 'valid',
        data: {
          judul: 'Pelatihan Pramuka',
          tanggal: '2026-08-14',
          tanggal_berakhir: '2026-08-15',
          kategori: 'Ekstrakurikuler Baru',
          waktu: '07:00 - 15:00 WIB',
          deskripsi: 'Persami kelas 5 dan 6',
        },
        errors: [],
        warnings: [
          'Kategori "Ekstrakurikuler Baru" belum terdaftar aktif di Master Kategori.',
        ],
        rawSnapshot: {
          judul: 'Pelatihan Pramuka',
          tanggal: '2026-08-14',
          kategori: 'Ekstrakurikuler Baru',
        },
      },
      {
        rowNumber: 3,
        status: 'valid',
        data: {
          judul: 'Upacara Kemerdekaan',
          tanggal: '2026-08-17',
          tanggal_berakhir: null,
          kategori: 'Upacara Khusus',
          waktu: '07:00 WIB',
          deskripsi: null,
        },
        errors: [],
        warnings: [
          'Kategori "Upacara Khusus" belum terdaftar aktif di Master Kategori.',
        ],
        rawSnapshot: {
          judul: 'Upacara Kemerdekaan',
          tanggal: '2026-08-17',
          kategori: 'Upacara Khusus',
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
      ],
      unresolvedCategories: [
        {
          rawName: 'Ekstrakurikuler Baru',
          normalizedKey: 'ekstrakurikuler baru',
          rowCount: 1,
          isArchivedMatch: false,
        },
        {
          rawName: 'Upacara Khusus',
          normalizedKey: 'upacara khusus',
          rowCount: 1,
          isArchivedMatch: false,
        },
      ],
    },
  };
}

async function advanceToPreviewWithUnresolved() {
  mockParseSpreadsheetFile.mockResolvedValueOnce({
    sheetNames: ['Kalender'],
    activeSheetName: 'Kalender',
    matrix: [
      ['Judul Kegiatan', 'Tanggal Mulai', 'Tanggal Berakhir', 'Kategori', 'Waktu'],
      ['Pelatihan Pramuka', '2026-08-14', '2026-08-15', 'Ekstrakurikuler Baru', '07:00 - 15:00 WIB'],
      ['Upacara Kemerdekaan', '2026-08-17', '', 'Upacara Khusus', '07:00 WIB'],
    ],
  });
  mockDryRunImportKalenderAction.mockResolvedValueOnce({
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

describe('KalenderImportPanel', () => {
  it('renders CategoryResolutionCard with allowEmpty=false and showColorPicker=true, keeping Mulai Import disabled until resolved', async () => {
    render(<KalenderImportPanel />);
    await advanceToPreviewWithUnresolved();

    // Preview column headers match contract
    for (const col of ['Judul Kegiatan', 'Tanggal', 'Kategori', 'Waktu']) {
      expect(screen.getByRole('columnheader', { name: col })).toBeInTheDocument();
    }

    // No icons inside individual key-value preview table cells
    const previewRow = screen.getByText('Pelatihan Pramuka').closest('tr');
    expect(previewRow).not.toBeNull();
    const cells = within(previewRow as HTMLElement).getAllByRole('cell');
    const titleCell = cells.find((c) => c.textContent?.includes('Pelatihan Pramuka'));
    const categoryCell = cells.find((c) => c.textContent?.includes('Ekstrakurikuler Baru'));
    const dateCell = cells.find((c) => c.textContent?.includes('2026-08-14'));
    const timeCell = cells.find((c) => c.textContent?.includes('07:00 - 15:00 WIB'));
    for (const cell of [titleCell, categoryCell, dateCell, timeCell]) {
      expect(cell).toBeDefined();
      expect(cell?.querySelector('svg')).toBeNull();
    }

    // allowEmpty=false: no Kosongkan button anywhere in resolution card
    expect(screen.queryByRole('button', { name: /kosongkan/i })).not.toBeInTheDocument();

    const startBtn = screen.getByRole('button', { name: /mulai import/i });
    expect(startBtn).toBeDisabled();

    // showColorPicker=true: selecting create displays color picker combobox
    const rowEkstra = screen.getByTestId('unresolved-category-ekstrakurikuler baru');
    fireEvent.click(within(rowEkstra).getByRole('button', { name: /buat kategori baru/i }));
    expect(
      within(rowEkstra).getByRole('combobox', {
        name: /warna kategori ekstrakurikuler baru/i,
      }),
    ).toBeInTheDocument();
    expect(startBtn).toBeDisabled();
  });

  it('calls prepareImportKalenderCategoriesAction before commitImportKalenderBatchAction, forwards categoryMapping and 1-based chunkIndex, and navigates back on complete', async () => {
    const callOrder: string[] = [];
    mockPrepareImportKalenderCategoriesAction.mockImplementationOnce(async () => {
      callOrder.push('prepare');
      return {
        success: true,
        resolvedMap: {
          'Ekstrakurikuler Baru': {
            nama: 'Ekstrakurikuler Baru',
            warna: '#16a34a',
          },
          'ekstrakurikuler baru': {
            nama: 'Ekstrakurikuler Baru',
            warna: '#16a34a',
          },
        },
      };
    });
    mockCommitImportKalenderBatchAction.mockImplementationOnce(async () => {
      callOrder.push('commit');
      return {
        success: true,
        result: { inserted: 2, updated: 0, skipped: 0, failedRows: [] },
      };
    });

    render(<KalenderImportPanel />);
    await advanceToPreviewWithUnresolved();

    const startBtn = screen.getByRole('button', { name: /mulai import/i });
    expect(startBtn).toBeDisabled();

    // 1) Resolve "Ekstrakurikuler Baru" -> create with emerald color token
    const rowEkstra = screen.getByTestId('unresolved-category-ekstrakurikuler baru');
    fireEvent.click(within(rowEkstra).getByRole('button', { name: /buat kategori baru/i }));
    fireEvent.click(
      within(rowEkstra).getByRole('combobox', {
        name: /warna kategori ekstrakurikuler baru/i,
      }),
    );
    fireEvent.click(
      await screen.findByRole('option', { name: /hijau zamrud \(emerald\)/i }),
    );
    expect(startBtn).toBeDisabled();

    // 2) Resolve "Upacara Khusus" -> map to active "Kegiatan Sekolah"
    const rowUpacara = screen.getByTestId('unresolved-category-upacara khusus');
    fireEvent.click(
      within(rowUpacara).getByRole('button', { name: /petakan ke kategori aktif/i }),
    );
    fireEvent.click(
      within(rowUpacara).getByRole('combobox', {
        name: /pilih kategori tujuan upacara khusus/i,
      }),
    );
    fireEvent.click(await screen.findByRole('option', { name: /kegiatan sekolah/i }));

    await waitFor(() => {
      expect(startBtn).not.toBeDisabled();
    });

    fireEvent.click(startBtn);

    await waitFor(() => {
      expect(mockPrepareImportKalenderCategoriesAction).toHaveBeenCalledTimes(1);
      expect(mockCommitImportKalenderBatchAction).toHaveBeenCalledTimes(1);
    });

    expect(callOrder).toEqual(['prepare', 'commit']);
    expect(mockPrepareImportKalenderCategoriesAction).toHaveBeenCalledWith({
      categoriesToCreate: [
        {
          rawName: 'Ekstrakurikuler Baru',
          nama: 'Ekstrakurikuler Baru',
          color_token: 'emerald',
        },
      ],
    });

    const commitPayload = mockCommitImportKalenderBatchAction.mock.calls[0][0];
    expect(commitPayload.chunkIndex).toBe(1);
    expect(commitPayload.totalChunks).toBe(1);
    expect(commitPayload.categoryMapping).toMatchObject({
      'Ekstrakurikuler Baru': {
        nama: 'Ekstrakurikuler Baru',
        warna: '#16a34a',
      },
      'Upacara Khusus': {
        nama: 'Kegiatan Sekolah',
        warna: '#16a34a',
      },
    });

    const doneBtn = await screen.findByRole('button', { name: /selesai & lihat data/i });
    fireEvent.click(doneBtn);
    expect(mockPush).toHaveBeenCalledWith('/admin/kalender');
    expect(mockRefresh).toHaveBeenCalledTimes(1);
  });

  it('aborts commit and shows toast error if prepareImportKalenderCategoriesAction fails', async () => {
    mockPrepareImportKalenderCategoriesAction.mockResolvedValueOnce({
      success: false,
      message: 'Kategori berstatus arsip.',
    });

    render(<KalenderImportPanel />);
    await advanceToPreviewWithUnresolved();

    const rowEkstra = screen.getByTestId('unresolved-category-ekstrakurikuler baru');
    fireEvent.click(within(rowEkstra).getByRole('button', { name: /buat kategori baru/i }));

    const rowUpacara = screen.getByTestId('unresolved-category-upacara khusus');
    fireEvent.click(
      within(rowUpacara).getByRole('button', { name: /petakan ke kategori aktif/i }),
    );
    fireEvent.click(
      within(rowUpacara).getByRole('combobox', {
        name: /pilih kategori tujuan upacara khusus/i,
      }),
    );
    fireEvent.click(await screen.findByRole('option', { name: /kegiatan sekolah/i }));

    const startBtn = screen.getByRole('button', { name: /mulai import/i });
    await waitFor(() => expect(startBtn).not.toBeDisabled());
    fireEvent.click(startBtn);

    await waitFor(() => {
      expect(mockPrepareImportKalenderCategoriesAction).toHaveBeenCalledTimes(1);
    });
    expect(mockCommitImportKalenderBatchAction).not.toHaveBeenCalled();
    expect(mockToastError).toHaveBeenCalledWith('Kategori berstatus arsip.');
  });
});
