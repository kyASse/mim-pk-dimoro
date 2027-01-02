import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import React from 'react';
import type {
  ImportModuleConfig,
  DryRunResponse,
  DryRunRowResult,
  BatchCommitChunkResult,
  DuplicateStrategy,
} from '@/lib/import/types';
import type { ParsedSpreadsheetResult } from '@/lib/import/spreadsheet';

const mockParseSpreadsheetFile = vi.fn<
  (file: File, options?: { sheetName?: string }) => Promise<ParsedSpreadsheetResult>
>();
const mockDownloadImportTemplate = vi.fn<
  (config: ImportModuleConfig) => Promise<void>
>();
const mockExportFailedRowsCsv = vi.fn<
  (headers: string[], rows: Array<Array<string | number>>, filename: string) => void
>();
const mockToastError = vi.fn();
const mockToastSuccess = vi.fn();

vi.mock('@/lib/import/spreadsheet', async () => {
  const actual = await vi.importActual<typeof import('@/lib/import/spreadsheet')>(
    '@/lib/import/spreadsheet'
  );
  return {
    ...actual,
    parseSpreadsheetFile: (...args: Parameters<typeof actual.parseSpreadsheetFile>) =>
      mockParseSpreadsheetFile(...args),
    exportFailedRowsCsv: (...args: Parameters<typeof actual.exportFailedRowsCsv>) =>
      mockExportFailedRowsCsv(...args),
  };
});

vi.mock('@/lib/import/template', async () => {
  const actual = await vi.importActual<typeof import('@/lib/import/template')>(
    '@/lib/import/template'
  );
  return {
    ...actual,
    downloadImportTemplate: (...args: Parameters<typeof actual.downloadImportTemplate>) =>
      mockDownloadImportTemplate(...args),
  };
});

vi.mock('sonner', () => ({
  toast: {
    error: (...args: unknown[]) => mockToastError(...args),
    success: (...args: unknown[]) => mockToastSuccess(...args),
  },
}));

import BulkImportWizard from '../BulkImportWizard';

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

interface MockStudentRow {
  nama: string;
  nisn: string;
  kelas?: string;
}

const TEST_CONFIG: ImportModuleConfig<'nama' | 'nisn' | 'kelas'> = {
  moduleId: 'siswa-test',
  title: 'Import Siswa Uji',
  templateFilename: 'template-siswa-uji.xlsx',
  sheetName: 'Data Siswa',
  guideNotes: ['Pastikan NISN terdiri dari 10 digit.'],
  fields: [
    {
      key: 'nama',
      label: 'Nama Lengkap',
      required: true,
      description: 'Nama lengkap siswa',
      aliases: ['Nama Siswa', 'Nama'],
      exampleValues: ['Ahmad Fauzan', 'Siti Aminah'],
    },
    {
      key: 'nisn',
      label: 'NISN',
      required: true,
      description: 'Nomor Induk Siswa Nasional',
      aliases: ['No NISN'],
      exampleValues: ['0012345678', '0012345679'],
    },
    {
      key: 'kelas',
      label: 'Kelas',
      required: false,
      description: 'Nama kelas/rombel',
      aliases: ['Rombel', 'Tingkat'],
      exampleValues: ['Kelas 1A', 'Kelas 1B'],
    },
  ],
};

function makeXlsxFile(name = 'data-siswa.xlsx', size = 2048): File {
  const content = new Uint8Array(size);
  return new File([content], name, {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

function createDryRunResponse(
  overrides?: Partial<DryRunResponse<MockStudentRow>>
): DryRunResponse<MockStudentRow> {
  const defaultRows: DryRunRowResult<MockStudentRow>[] = [
    {
      rowNumber: 2,
      status: 'valid',
      data: { nama: 'Ahmad Fauzan', nisn: '0012345678', kelas: '1A' },
      errors: [],
      warnings: [],
      rawSnapshot: { nama: 'Ahmad Fauzan', nisn: '0012345678' },
    },
    {
      rowNumber: 3,
      status: 'duplicate',
      data: { nama: 'Siti Aminah', nisn: '0012345679', kelas: '1A' },
      duplicateKey: '0012345679',
      duplicateReason: 'NISN sudah terdaftar',
      existingId: 'existing-1',
      errors: [],
      warnings: [],
      rawSnapshot: { nama: 'Siti Aminah', nisn: '0012345679' },
    },
    {
      rowNumber: 4,
      status: 'error',
      data: { nama: 'Budi', nisn: '123', kelas: '1B' },
      errors: ['NISN tidak valid'],
      warnings: [],
      rawSnapshot: { nama: 'Budi', nisn: '123' },
    },
  ];

  return {
    rows: defaultRows,
    summary: {
      total: 3,
      valid: 1,
      duplicate: 1,
      error: 1,
    },
    ...overrides,
  };
}

function renderWizard(
  overrides?: Partial<React.ComponentProps<typeof BulkImportWizard<MockStudentRow>>>
) {
  const onDryRun =
    overrides?.onDryRun ??
    vi.fn(async () => ({ success: true, result: createDryRunResponse() }));
  const onCommitChunk =
    overrides?.onCommitChunk ??
    vi.fn(async () => ({
      success: true,
      result: { inserted: 1, updated: 0, skipped: 1, failedRows: [] },
    }));
  const onComplete = overrides?.onComplete ?? vi.fn();

  const view = render(
    <BulkImportWizard<MockStudentRow>
      config={TEST_CONFIG}
      previewColumns={['Nama', 'NISN', 'Kelas']}
      renderPreviewRowCells={(row) => (
        <>
          <td>{row.data.nama}</td>
          <td>{row.data.nisn}</td>
          <td>{row.data.kelas ?? '-'}</td>
        </>
      )}
      onDryRun={onDryRun}
      onCommitChunk={onCommitChunk}
      onComplete={onComplete}
      {...overrides}
    />
  );

  return { ...view, onDryRun, onCommitChunk, onComplete };
}

describe('BulkImportWizard', () => {
  it('Step 1: downloads template and shows sheet selector when multiple sheets exist', async () => {
    mockDownloadImportTemplate.mockResolvedValueOnce();
    mockParseSpreadsheetFile.mockImplementation(async (_file, options) => {
      if (options?.sheetName === 'Cadangan') {
        return {
          sheetNames: ['Utama', 'Cadangan'],
          activeSheetName: 'Cadangan',
          matrix: [
            ['Nama Siswa', 'NISN'],
            ['Zainab', '0099999999'],
          ],
        };
      }
      return {
        sheetNames: ['Utama', 'Cadangan'],
        activeSheetName: 'Utama',
        matrix: [
          ['Nama Lengkap', 'NISN', 'Kelas'],
          ['Ahmad', '0012345678', '1A'],
        ],
      };
    });

    renderWizard();

    const downloadBtn = screen.getByRole('button', { name: /unduh template \(\.xlsx\)/i });
    fireEvent.click(downloadBtn);
    await waitFor(() => {
      expect(mockDownloadImportTemplate).toHaveBeenCalledWith(TEST_CONFIG);
    });

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    expect(input).not.toBeNull();
    fireEvent.change(input, { target: { files: [makeXlsxFile()] } });

    const sheetTrigger = await screen.findByRole('combobox', { name: /pilih sheet/i });
    expect(sheetTrigger.textContent).toContain('Utama');

    fireEvent.click(sheetTrigger);
    const cadanganOption = await screen.findByRole('option', { name: 'Cadangan' });
    fireEvent.click(cadanganOption);

    await waitFor(() => {
      expect(mockParseSpreadsheetFile).toHaveBeenCalledWith(expect.any(File), {
        sheetName: 'Cadangan',
      });
    });

    const nextBtn = screen.getByRole('button', { name: /lanjut ke pemetaan/i });
    expect(nextBtn).not.toBeDisabled();
  });

  it('Step 1: blocks legacy .xls files and shows error when row count exceeds maxRows', async () => {
    const fileLimitConfig: ImportModuleConfig = {
      ...TEST_CONFIG,
      maxRows: 2,
    };

    renderWizard({ config: fileLimitConfig });

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    const xlsFile = new File([new Uint8Array(100)], 'legacy.xls');
    fireEvent.change(input, { target: { files: [xlsFile] } });

    expect(await screen.findByText(/format \.xls lama tidak didukung/i)).toBeDefined();
    expect(screen.getByRole('button', { name: /lanjut ke pemetaan/i })).toBeDisabled();

    mockParseSpreadsheetFile.mockResolvedValueOnce({
      sheetNames: ['Data'],
      activeSheetName: 'Data',
      matrix: [
        ['Nama Lengkap', 'NISN'],
        ['Siswa 1', '0000000001'],
        ['Siswa 2', '0000000002'],
        ['Siswa 3', '0000000003'],
      ],
    });

    fireEvent.change(input, { target: { files: [makeXlsxFile('terlalu-banyak.xlsx')] } });
    expect(await screen.findByText(/melebihi batas maksimal 2 baris/i)).toBeDefined();
    expect(screen.getByRole('button', { name: /lanjut ke pemetaan/i })).toBeDisabled();
  });

  it('Step 2: auto-maps headers, disables submit when required field unmapped, and updates on header row override', async () => {
    mockParseSpreadsheetFile.mockResolvedValueOnce({
      sheetNames: ['EMIS'],
      activeSheetName: 'EMIS',
      matrix: [
        ['DAFTAR SISWA EMIS', null, null],
        ['TAHUN 2026', null, null],
        ['Nama Siswa', 'No NISN', 'Rombel'],
        ['Ahmad', '0011111111', '1A'],
        ['Siti', '0022222222', '1A'],
        ['Budi', '0033333333', '1B'],
        ['Citra', '0044444444', '1B'],
        ['Dewi', '0055555555', '2A'],
        ['Eko', '0066666666', '2A'],
      ],
    });

    const { onDryRun } = renderWizard();

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [makeXlsxFile()] } });

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /lanjut ke pemetaan/i })).not.toBeDisabled();
    });
    fireEvent.click(screen.getByRole('button', { name: /lanjut ke pemetaan/i }));

    // Auto-detected header row should be row 3 (1-based)
    const headerRowInput = (await screen.findByLabelText(/baris header/i)) as HTMLInputElement;
    expect(headerRowInput.value).toBe('3');

    // First 5 raw data rows should be shown, 6th (Eko) should not
    expect(screen.getByText('Ahmad')).toBeDefined();
    expect(screen.getByText('Dewi')).toBeDefined();
    expect(screen.queryByText('Eko')).toBeNull();

    // All required fields are auto-mapped so submit button is enabled
    const dryRunBtn = screen.getByRole('button', {
      name: /jalankan pratinjau & validasi/i,
    });
    expect(dryRunBtn).not.toBeDisabled();

    // Clear required NISN mapping -> submit must become disabled
    const nisnSelect = screen.getByRole('combobox', { name: /pemetaan kolom nisn/i });
    fireEvent.click(nisnSelect);
    fireEvent.click(await screen.findByRole('option', { name: /lewati kolom ini/i }));
    expect(dryRunBtn).toBeDisabled();

    // Override header row to 1 -> headers refresh and preview 5 rows shift
    fireEvent.change(headerRowInput, { target: { value: '1' } });
    await waitFor(() => {
      expect(screen.getByText('TAHUN 2026')).toBeDefined();
    });
    expect(dryRunBtn).toBeDisabled();

    // Restore header row to 3 -> auto-mapping runs again and enables submit
    fireEvent.change(headerRowInput, { target: { value: '3' } });
    await waitFor(() => {
      expect(dryRunBtn).not.toBeDisabled();
    });

    fireEvent.click(dryRunBtn);
    await waitFor(() => {
      expect(onDryRun).toHaveBeenCalledTimes(1);
    });

    const firstCallRows = (onDryRun as ReturnType<typeof vi.fn>).mock.calls[0][0] as Array<{
      rowNumber: number;
      raw: Record<string, unknown>;
    }>;
    expect(firstCallRows).toHaveLength(6);
    expect(firstCallRows[0].rowNumber).toBe(4);
    expect(firstCallRows[0].raw).toMatchObject({
      nama: 'Ahmad',
      nisn: '0011111111',
      kelas: '1A',
    });
  });

  it('Step 3: displays metrics, filters via mobile-safe pill tabs, and toggles duplicate strategy', async () => {
    mockParseSpreadsheetFile.mockResolvedValueOnce({
      sheetNames: ['Data'],
      activeSheetName: 'Data',
      matrix: [
        ['Nama Lengkap', 'NISN', 'Kelas'],
        ['Ahmad Fauzan', '0012345678', '1A'],
        ['Siti Aminah', '0012345679', '1A'],
        ['Budi', '123', '1B'],
      ],
    });

    const onCommitChunk = vi.fn(async () => ({
      success: true,
      result: { inserted: 1, updated: 1, skipped: 0, failedRows: [] },
    }));

    renderWizard({ onCommitChunk });

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [makeXlsxFile()] } });
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /lanjut ke pemetaan/i })).not.toBeDisabled();
    });
    fireEvent.click(screen.getByRole('button', { name: /lanjut ke pemetaan/i }));
    fireEvent.click(
      await screen.findByRole('button', { name: /jalankan pratinjau & validasi/i })
    );

    // Metrics cards visible
    const metricsRegion = await screen.findByRole('region', {
      name: /ringkasan hasil validasi/i,
    });
    expect(within(metricsRegion).getByText('Total')).toBeDefined();
    expect(within(metricsRegion).getByText('Valid Baru')).toBeDefined();
    expect(within(metricsRegion).getByText('Duplikat')).toBeDefined();
    expect(within(metricsRegion).getByText('Error')).toBeDefined();

    // Verify horizontal pill tabs carry mobile-safe classes from GEMINI.md and valid tab ARIA
    const semuaTab = screen.getByRole('tab', { name: /^semua/i });
    const validTab = screen.getByRole('tab', { name: /^valid/i });
    const duplikatTab = screen.getByRole('tab', { name: /^duplikat/i });
    const errorTab = screen.getByRole('tab', { name: /^error/i });
    expect(semuaTab.getAttribute('aria-selected')).toBe('true');
    expect(validTab.getAttribute('aria-selected')).toBe('false');
    for (const tab of [semuaTab, validTab, duplikatTab, errorTab]) {
      expect(tab.className).toContain('shrink-0');
      expect(tab.className).toContain('whitespace-nowrap');
      expect(tab.className).toContain('min-w-max');
      expect(tab.className).toContain('px-4');
    }

    // Filter rows
    fireEvent.click(errorTab);
    expect(errorTab.getAttribute('aria-selected')).toBe('true');
    expect(semuaTab.getAttribute('aria-selected')).toBe('false');
    expect(screen.getByText('Budi')).toBeDefined();
    expect(screen.queryByText('Ahmad Fauzan')).toBeNull();
    expect(screen.queryByText('Siti Aminah')).toBeNull();

    fireEvent.click(duplikatTab);
    expect(screen.getByText('Siti Aminah')).toBeDefined();
    expect(screen.queryByText('Budi')).toBeNull();

    // Default duplicate strategy is 'skip'
    const skipRadio = screen.getByRole('radio', { name: /lewati \(skip\)/i });
    const updateRadio = screen.getByRole('radio', { name: /perbarui \(update\)/i });
    expect(skipRadio).toBeChecked();
    expect(updateRadio).not.toBeChecked();

    fireEvent.click(updateRadio);
    expect(updateRadio).toBeChecked();

    fireEvent.click(screen.getByRole('button', { name: /mulai import/i }));
    await waitFor(() => {
      expect(onCommitChunk).toHaveBeenCalledTimes(1);
    });
    const payload = (onCommitChunk as ReturnType<typeof vi.fn>).mock.calls[0][0] as {
      duplicateStrategy: DuplicateStrategy;
      rows: Array<{ rowNumber: number }>;
    };
    expect(payload.duplicateStrategy).toBe('update');
    // Error row (row 4) must NOT be sent
    expect(payload.rows.map((r) => r.rowNumber)).toEqual([2, 3]);
  });

  it('Step 4: chunks 65 rows into 50 + 15, aggregates summary, and exports failed rows CSV', async () => {
    const matrix: Array<Array<string | null>> = [['Nama Lengkap', 'NISN', 'Kelas']];
    const dryRows: DryRunRowResult<MockStudentRow>[] = [];
    for (let i = 1; i <= 65; i += 1) {
      const nisn = String(1000000000 + i);
      matrix.push([`Siswa ${i}`, nisn, '1A']);
      dryRows.push({
        rowNumber: i + 1,
        status: 'valid',
        data: { nama: `Siswa ${i}`, nisn, kelas: '1A' },
        errors: [],
        warnings: [],
        rawSnapshot: { nama: `Siswa ${i}`, nisn },
      });
    }

    mockParseSpreadsheetFile.mockResolvedValueOnce({
      sheetNames: ['Data'],
      activeSheetName: 'Data',
      matrix,
    });

    const onDryRun = vi.fn(async () => ({
      success: true,
      result: {
        rows: dryRows,
        summary: { total: 65, valid: 65, duplicate: 0, error: 0 },
      },
    }));

    const onCommitChunk = vi.fn(
      async (payload: {
        chunkIndex: number;
        totalChunks: number;
        rows: Array<{ rowNumber: number; raw: Record<string, unknown> }>;
      }): Promise<{ success: boolean; result: BatchCommitChunkResult }> => {
        if (payload.chunkIndex === 1) {
          return {
            success: true,
            result: {
              inserted: 48,
              updated: 1,
              skipped: 0,
              failedRows: [
                {
                  rowNumber: 12,
                  identifier: '1000000011',
                  reason: 'Konflik unik database',
                  rawSnapshot: { nama: 'Siswa 11', nisn: '1000000011' },
                },
              ],
            },
          };
        }
        return {
          success: true,
          result: {
            inserted: 14,
            updated: 0,
            skipped: 1,
            failedRows: [],
          },
        };
      }
    );

    const onComplete = vi.fn();

    renderWizard({ onDryRun, onCommitChunk, onComplete });

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [makeXlsxFile('65-siswa.xlsx')] } });
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /lanjut ke pemetaan/i })).not.toBeDisabled();
    });
    fireEvent.click(screen.getByRole('button', { name: /lanjut ke pemetaan/i }));
    fireEvent.click(
      await screen.findByRole('button', { name: /jalankan pratinjau & validasi/i })
    );
    fireEvent.click(await screen.findByRole('button', { name: /mulai import/i }));

    await waitFor(() => {
      expect(onCommitChunk).toHaveBeenCalledTimes(2);
    });

    const firstChunk = onCommitChunk.mock.calls[0][0];
    const secondChunk = onCommitChunk.mock.calls[1][0];
    expect(firstChunk.chunkIndex).toBe(1);
    expect(firstChunk.rows).toHaveLength(50);
    expect(firstChunk.totalChunks).toBe(2);
    expect(secondChunk.chunkIndex).toBe(2);
    expect(secondChunk.rows).toHaveLength(15);
    expect(secondChunk.totalChunks).toBe(2);

    // Progress bar visible and completed
    const progressBar = await screen.findByRole('progressbar');
    expect(progressBar.getAttribute('aria-valuenow')).toBe('100');

    // Summary counts aggregated accurately: 48+14=62, 1+0=1, 0+1=1, failed=1
    const insertedCard = screen.getByTestId('summary-inserted');
    const updatedCard = screen.getByTestId('summary-updated');
    const skippedCard = screen.getByTestId('summary-skipped');
    const failedCard = screen.getByTestId('summary-failed');
    expect(within(insertedCard).getByText('62')).toBeDefined();
    expect(within(updatedCard).getByText('1')).toBeDefined();
    expect(within(skippedCard).getByText('1')).toBeDefined();
    expect(within(failedCard).getByText('1')).toBeDefined();

    // Failed row details visible and CSV export button triggers exportFailedRowsCsv
    expect(screen.getByText(/konflik unik database/i)).toBeDefined();
    const exportBtn = screen.getByRole('button', {
      name: /unduh laporan baris gagal \(\.csv\)/i,
    });
    fireEvent.click(exportBtn);
    expect(mockExportFailedRowsCsv).toHaveBeenCalledTimes(1);
    expect(mockExportFailedRowsCsv.mock.calls[0][1][0]).toEqual(
      expect.arrayContaining([12, '1000000011', 'Konflik unik database'])
    );

    // Complete button calls onComplete
    fireEvent.click(screen.getByRole('button', { name: /selesai & lihat data/i }));
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('Step 4: aborts cleanly on chunk 1 failure, skips chunk 2, and accounts for unsent rows', async () => {
    const matrix: Array<Array<string | null>> = [['Nama Lengkap', 'NISN', 'Kelas']];
    const dryRows: DryRunRowResult<MockStudentRow>[] = [];
    for (let i = 1; i <= 65; i += 1) {
      const nisn = String(2000000000 + i);
      matrix.push([`Siswa ${i}`, nisn, '2A']);
      dryRows.push({
        rowNumber: i + 1,
        status: 'valid',
        data: { nama: `Siswa ${i}`, nisn, kelas: '2A' },
        errors: [],
        warnings: [],
        rawSnapshot: { nama: `Siswa ${i}`, nisn },
      });
    }

    mockParseSpreadsheetFile.mockResolvedValueOnce({
      sheetNames: ['Data'],
      activeSheetName: 'Data',
      matrix,
    });

    const onDryRun = vi.fn(async () => ({
      success: true,
      result: {
        rows: dryRows,
        summary: { total: 65, valid: 65, duplicate: 0, error: 0 },
      },
    }));

    const onCommitChunk = vi.fn(async () => ({
      success: false,
      message: 'Koneksi database terputus',
    }));

    renderWizard({ onDryRun, onCommitChunk });

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [makeXlsxFile('65-abort.xlsx')] } });
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /lanjut ke pemetaan/i })).not.toBeDisabled();
    });
    fireEvent.click(screen.getByRole('button', { name: /lanjut ke pemetaan/i }));
    fireEvent.click(
      await screen.findByRole('button', { name: /jalankan pratinjau & validasi/i })
    );
    fireEvent.click(await screen.findByRole('button', { name: /mulai import/i }));

    await waitFor(() => {
      expect(onCommitChunk).toHaveBeenCalledTimes(1);
    });

    expect(
      await screen.findByText(/import terhenti pada chunk 1 dari 2/i)
    ).toBeDefined();
    expect(
      screen.queryByText(/seluruh batch import telah selesai diproses/i)
    ).toBeNull();

    // All 65 rows (50 failed in chunk 1 + 15 unsent in chunk 2) are accounted for
    const failedCard = screen.getByTestId('summary-failed');
    expect(within(failedCard).getByText('65')).toBeDefined();

    // CSV export includes unsent chunk 2 rows with abort reason
    fireEvent.click(
      screen.getByRole('button', { name: /unduh laporan baris gagal \(\.csv\)/i })
    );
    expect(mockExportFailedRowsCsv).toHaveBeenCalledTimes(1);
    const exportedRows = mockExportFailedRowsCsv.mock.calls[0][1];
    expect(exportedRows).toHaveLength(65);
    expect(exportedRows[50]).toEqual(
      expect.arrayContaining([
        52,
        'Baris 52',
        'Tidak diproses karena proses terhenti pada chunk 1 dari 2.',
      ])
    );
  });
});
