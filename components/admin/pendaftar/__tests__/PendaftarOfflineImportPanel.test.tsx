import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import React from 'react';
import type { ParsedSpreadsheetResult } from '@/lib/import/spreadsheet';
import type { PendaftarOfflineNormalizedRow } from '@/lib/import/adapters/pendaftar-offline';
import type { DryRunResponse } from '@/lib/import/types';

const mockDryRunImportPendaftarAction = vi.fn();
const mockCommitImportPendaftarBatchAction = vi.fn();
const mockParseSpreadsheetFile = vi.fn<
  (file: File, options?: { sheetName?: string }) => Promise<ParsedSpreadsheetResult>
>();
const mockPush = vi.fn();
const mockRefresh = vi.fn();
const mockToastError = vi.fn();
const mockToastSuccess = vi.fn();

vi.mock('@/app/admin/pendaftar/import-actions', () => ({
  dryRunImportPendaftarAction: (...args: unknown[]) =>
    mockDryRunImportPendaftarAction(...args),
  commitImportPendaftarBatchAction: (...args: unknown[]) =>
    mockCommitImportPendaftarBatchAction(...args),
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

import PendaftarOfflineImportPanel from '../PendaftarOfflineImportPanel';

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

function makeXlsxFile(name = 'pendaftar-offline-2026.xlsx'): File {
  return new File([new Uint8Array(1024)], name, {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

function makeNormalizedRow(
  overrides: Partial<PendaftarOfflineNormalizedRow> = {},
): PendaftarOfflineNormalizedRow {
  return {
    nomor_induk: '3312010101190001',
    nama_lengkap: 'Aisyah Putri',
    nama_panggilan: null,
    jenis_kelamin: 'Perempuan',
    tempat_lahir: 'Boyolali',
    tanggal_lahir: '2019-05-10',
    agama: 'Islam',
    kewarganegaraan: 'WNI',
    anak_ke: null,
    jumlah_saudara_kandung: null,
    status_anak: null,
    bahasa_sehari_hari: null,
    berat_badan: null,
    tinggi_badan: null,
    golongan_darah: null,
    tk_asal: 'RA Al-Falah',
    memiliki_kebutuhan_khusus: false,
    jenis_kebutuhan_khusus: [],
    hasExplicitKebutuhanKhusus: false,
    deskripsi_kebutuhan_khusus: null,
    hobi: null,
    cita_cita: null,
    alamat_lengkap: null,
    jarak_tempat_tinggal: null,
    transportasi: null,
    nomor_telepon: '081234567890',
    email: null,
    nama_ayah_kandung: 'Ahmad Fauzi',
    pendidikan_ayah: null,
    pekerjaan_ayah: null,
    nama_ibu_kandung: 'Siti Aminah',
    pendidikan_ibu: null,
    pekerjaan_ibu: null,
    gaji_orang_tua: null,
    alamat_orang_tua: null,
    wali_nama: null,
    wali_hubungan: null,
    wali_pendidikan: null,
    wali_pekerjaan: null,
    wali_telepon: null,
    wali_alamat: null,
    jalur_pendaftaran: null,
    hasExplicitJalur: false,
    status_pendaftaran: null,
    hasExplicitStatus: false,
    diterima_di_kelas: null,
    diterima_pada_tanggal: null,
    ...overrides,
  };
}

function makeDryRunResult(
  count = 1,
): DryRunResponse<PendaftarOfflineNormalizedRow> {
  const rows = Array.from({ length: count }, (_, idx) => {
    const seq = idx + 1;
    const nik = `331201010119${String(seq).padStart(4, '0')}`;
    const nama = seq === 1 ? 'Aisyah Putri' : `Calon Siswa ${seq}`;
    return {
      rowNumber: seq + 1,
      status: 'valid' as const,
      data: makeNormalizedRow({
        nomor_induk: nik,
        nama_lengkap: nama,
      }),
      errors: [],
      warnings: [],
      rawSnapshot: {
        nama_lengkap: nama,
        nomor_induk: nik,
      },
    };
  });

  return {
    rows,
    summary: {
      total: count,
      valid: count,
      duplicate: 0,
      error: 0,
    },
  };
}

async function advanceToPreview(rowCount = 1) {
  const matrixRows: string[][] = [
    ['NIK / No. Induk', 'Nama Lengkap Siswa', 'Jenis Kelamin', 'Tanggal Lahir'],
    ...Array.from({ length: rowCount }, (_, idx) => {
      const seq = idx + 1;
      return [
        `331201010119${String(seq).padStart(4, '0')}`,
        seq === 1 ? 'Aisyah Putri' : `Calon Siswa ${seq}`,
        'Perempuan',
        '2019-05-10',
      ];
    }),
  ];

  mockParseSpreadsheetFile.mockResolvedValueOnce({
    sheetNames: ['Template Data'],
    activeSheetName: 'Template Data',
    matrix: matrixRows,
  });
  mockDryRunImportPendaftarAction.mockResolvedValueOnce({
    success: true,
    result: makeDryRunResult(rowCount),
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
  await screen.findByText('Aisyah Putri');
}

describe('PendaftarOfflineImportPanel', () => {
  it('renders BulkImportWizard with PENDAFTAR_OFFLINE_IMPORT_CONFIG and upload context note', () => {
    render(<PendaftarOfflineImportPanel />);

    // Wizard title from PENDAFTAR_OFFLINE_IMPORT_CONFIG
    expect(screen.getByText(/import pendaftar ppdb offline/i)).toBeInTheDocument();

    // Upload context note mentions defaults & Export Excel / EMIS_DAPODIK_HEADERS compatibility
    expect(screen.getByText(/Offline/)).toBeInTheDocument();
    expect(screen.getByText(/Menunggu Konfirmasi/)).toBeInTheDocument();
    expect(screen.getByText(/Export Excel/)).toBeInTheDocument();
    expect(screen.getByText(/EMIS_DAPODIK_HEADERS/)).toBeInTheDocument();
  });

  it('invokes dryRunImportPendaftarAction, renders preview columns without cell icons, commits with 1-based chunkIndex, and navigates back on complete', async () => {
    mockCommitImportPendaftarBatchAction.mockResolvedValueOnce({
      success: true,
      result: { inserted: 1, updated: 0, skipped: 0, failedRows: [] },
    });

    render(<PendaftarOfflineImportPanel />);
    await advanceToPreview(1);

    expect(mockDryRunImportPendaftarAction).toHaveBeenCalledTimes(1);
    expect(mockDryRunImportPendaftarAction).toHaveBeenCalledWith({
      rows: [
        expect.objectContaining({
          rowNumber: 2,
          raw: expect.objectContaining({
            nama_lengkap: 'Aisyah Putri',
            nomor_induk: '3312010101190001',
          }),
        }),
      ],
    });

    // Exact preview column headers
    for (const col of [
      'Nama Siswa',
      'NIK',
      'JK / Tgl Lahir',
      'Orang Tua / HP',
      'Jalur / Status',
    ]) {
      expect(screen.getByRole('columnheader', { name: col })).toBeInTheDocument();
    }

    // No icons inside individual key-value preview table cells
    const previewRow = screen.getByText('Aisyah Putri').closest('tr');
    expect(previewRow).not.toBeNull();
    const cells = within(previewRow as HTMLElement).getAllByRole('cell');
    const targetCells = [
      cells.find((c) => c.textContent?.includes('Aisyah Putri')),
      cells.find((c) => c.textContent?.includes('3312010101190001')),
      cells.find((c) => c.textContent?.includes('2019-05-10')),
      cells.find((c) => c.textContent?.includes('Ahmad Fauzi')),
      cells.find((c) => c.textContent?.includes('Menunggu Konfirmasi')),
    ];
    for (const cell of targetCells) {
      expect(cell).toBeDefined();
      expect(cell?.querySelector('svg')).toBeNull();
    }

    // Commit chunk forwards 1-based chunkIndex directly
    const startBtn = screen.getByRole('button', { name: /mulai import/i });
    expect(startBtn).not.toBeDisabled();
    fireEvent.click(startBtn);

    await waitFor(() => {
      expect(mockCommitImportPendaftarBatchAction).toHaveBeenCalledTimes(1);
    });

    const commitPayload = mockCommitImportPendaftarBatchAction.mock.calls[0][0];
    expect(commitPayload.chunkIndex).toBe(1);
    expect(commitPayload.totalChunks).toBe(1);
    expect(commitPayload.duplicateStrategy).toBe('skip');
    expect(commitPayload.importSessionId).toBeTruthy();

    // Completion navigates back to /admin/pendaftar and refreshes
    const doneBtn = await screen.findByRole('button', { name: /selesai & lihat data/i });
    fireEvent.click(doneBtn);
    expect(mockPush).toHaveBeenCalledWith('/admin/pendaftar');
    expect(mockRefresh).toHaveBeenCalledTimes(1);
  });

  it('forwards sequential 1-based chunkIndex across multiple chunks without adding + 1', async () => {
    mockCommitImportPendaftarBatchAction
      .mockResolvedValueOnce({
        success: true,
        result: { inserted: 50, updated: 0, skipped: 0, failedRows: [] },
      })
      .mockResolvedValueOnce({
        success: true,
        result: { inserted: 1, updated: 0, skipped: 0, failedRows: [] },
      });

    render(<PendaftarOfflineImportPanel />);
    await advanceToPreview(51);

    fireEvent.click(screen.getByRole('button', { name: /mulai import/i }));

    await waitFor(() => {
      expect(mockCommitImportPendaftarBatchAction).toHaveBeenCalledTimes(2);
    });

    expect(mockCommitImportPendaftarBatchAction.mock.calls[0][0]).toMatchObject({
      chunkIndex: 1,
      totalChunks: 2,
    });
    expect(mockCommitImportPendaftarBatchAction.mock.calls[1][0]).toMatchObject({
      chunkIndex: 2,
      totalChunks: 2,
    });
  });
});
