import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import React from 'react';
import type { ParsedSpreadsheetResult } from '@/lib/import/spreadsheet';
import type { SiswaEmisNormalizedRow, SiswaImportDryRunMeta } from '@/lib/import/adapters/siswa-emis';
import type { DryRunResponse } from '@/lib/import/types';

const mockDryRunImportSiswaAction = vi.fn();
const mockPrepareImportRombelsAction = vi.fn();
const mockCommitImportSiswaBatchAction = vi.fn();
const mockParseSpreadsheetFile = vi.fn<
  (file: File, options?: { sheetName?: string }) => Promise<ParsedSpreadsheetResult>
>();
const mockRefresh = vi.fn();
const mockToastError = vi.fn();
const mockToastSuccess = vi.fn();

vi.mock('@/app/admin/siswa/import-actions', () => ({
  dryRunImportSiswaAction: (...args: unknown[]) => mockDryRunImportSiswaAction(...args),
  prepareImportRombelsAction: (...args: unknown[]) => mockPrepareImportRombelsAction(...args),
  commitImportSiswaBatchAction: (...args: unknown[]) => mockCommitImportSiswaBatchAction(...args),
}));

vi.mock('@/lib/import/spreadsheet', async () => {
  const actual = await vi.importActual<typeof import('@/lib/import/spreadsheet')>(
    '@/lib/import/spreadsheet'
  );
  return {
    ...actual,
    parseSpreadsheetFile: (...args: Parameters<typeof actual.parseSpreadsheetFile>) =>
      mockParseSpreadsheetFile(...args),
  };
});

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: mockRefresh }),
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...args: unknown[]) => mockToastError(...args),
    success: (...args: unknown[]) => mockToastSuccess(...args),
  },
}));

import SiswaEmisImportPanel from '../SiswaEmisImportPanel';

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

const mockRombels = [
  { id: 'rombel-1a', nama: 'Kelas 1A', tingkat: 1, tahun_ajaran: '2026/2027', is_active: true },
  { id: 'rombel-2a', nama: 'Kelas 2A', tingkat: 2, tahun_ajaran: '2026/2027', is_active: true },
  { id: 'rombel-old', nama: 'Kelas 1A', tingkat: 1, tahun_ajaran: '2025/2026', is_active: false },
];

function makeXlsxFile(name = 'emis-2026.xlsx'): File {
  return new File([new Uint8Array(1024)], name, {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

function makeUnresolvedDryRun(): DryRunResponse<SiswaEmisNormalizedRow, SiswaImportDryRunMeta> {
  return {
    rows: [
      {
        rowNumber: 2,
        status: 'valid',
        data: {
          nama_lengkap: 'Ahmad Satu',
          nisn: '0011223344',
          nik: '3309011201180001',
          nis_lokal: null,
          jenis_kelamin: 'L',
          tempat_lahir: 'Boyolali',
          tanggal_lahir: '2018-01-12',
          rombel_raw: 'Kelas 1C',
          rombel_id: null,
          rombel_nama: null,
          nama_ayah: 'Budi',
          nama_ibu: 'Siti',
          nomor_telepon_ortu: '081234567890',
          alamat: null,
          status_siswa: 'aktif',
          tahun_masuk: 2026,
        },
        errors: [],
        warnings: ['Rombel "Kelas 1C" belum terdaftar aktif pada tahun ajaran 2026/2027.'],
        rawSnapshot: { nama_lengkap: 'Ahmad Satu', rombel: 'Kelas 1C' },
      },
      {
        rowNumber: 3,
        status: 'valid',
        data: {
          nama_lengkap: 'Budi Dua',
          nisn: '0011223345',
          nik: null,
          nis_lokal: null,
          jenis_kelamin: 'L',
          tempat_lahir: null,
          tanggal_lahir: '2017-05-05',
          rombel_raw: 'Kelas 2B',
          rombel_id: null,
          rombel_nama: null,
          nama_ayah: 'Hendra',
          nama_ibu: null,
          nomor_telepon_ortu: null,
          alamat: null,
          status_siswa: 'aktif',
          tahun_masuk: 2026,
        },
        errors: [],
        warnings: ['Rombel "Kelas 2B" belum terdaftar aktif pada tahun ajaran 2026/2027.'],
        rawSnapshot: { nama_lengkap: 'Budi Dua', rombel: 'Kelas 2B' },
      },
      {
        rowNumber: 4,
        status: 'valid',
        data: {
          nama_lengkap: 'Citra Tiga',
          nisn: '0011223346',
          nik: null,
          nis_lokal: null,
          jenis_kelamin: 'P',
          tempat_lahir: null,
          tanggal_lahir: '2016-09-09',
          rombel_raw: 'Kelas Ekstra',
          rombel_id: null,
          rombel_nama: null,
          nama_ayah: null,
          nama_ibu: 'Dewi',
          nomor_telepon_ortu: null,
          alamat: null,
          status_siswa: 'aktif',
          tahun_masuk: 2026,
        },
        errors: [],
        warnings: ['Rombel "Kelas Ekstra" belum terdaftar aktif pada tahun ajaran 2026/2027.'],
        rawSnapshot: { nama_lengkap: 'Citra Tiga', rombel: 'Kelas Ekstra' },
      },
    ],
    summary: {
      total: 3,
      valid: 3,
      duplicate: 0,
      error: 0,
    },
    meta: {
      tahunAjaran: '2026/2027',
      activeRombels: [
        { id: 'rombel-1a', nama: 'Kelas 1A', tingkat: 1, tahun_ajaran: '2026/2027' },
        { id: 'rombel-2a', nama: 'Kelas 2A', tingkat: 2, tahun_ajaran: '2026/2027' },
      ],
      unresolvedRombels: [
        { rawName: 'Kelas 1C', normalizedKey: '1c', rowCount: 1, inferredTingkat: 1 },
        { rawName: 'Kelas 2B', normalizedKey: '2b', rowCount: 1, inferredTingkat: 2 },
        { rawName: 'Kelas Ekstra', normalizedKey: 'ekstra', rowCount: 1, inferredTingkat: 0 },
      ],
    },
  };
}

async function advanceToPreviewWithUnresolved() {
  mockParseSpreadsheetFile.mockResolvedValueOnce({
    sheetNames: ['EMIS'],
    activeSheetName: 'EMIS',
    matrix: [
      ['Nama Lengkap', 'NISN', 'Rombel'],
      ['Ahmad Satu', '0011223344', 'Kelas 1C'],
      ['Budi Dua', '0011223345', 'Kelas 2B'],
      ['Citra Tiga', '0011223346', 'Kelas Ekstra'],
    ],
  });
  mockDryRunImportSiswaAction.mockResolvedValueOnce({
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
    await screen.findByRole('button', { name: /jalankan pratinjau & validasi/i })
  );
  await screen.findByText(/resolusi rombel belum terdaftar/i);
}

describe('SiswaEmisImportPanel', () => {
  it('renders Tahun Ajaran selector defaulting to active year and passes it to dryRun', async () => {
    mockParseSpreadsheetFile.mockResolvedValueOnce({
      sheetNames: ['EMIS'],
      activeSheetName: 'EMIS',
      matrix: [
        ['Nama Lengkap', 'NISN'],
        ['Ahmad Satu', '0011223344'],
      ],
    });
    mockDryRunImportSiswaAction.mockResolvedValueOnce({
      success: true,
      result: {
        ...makeUnresolvedDryRun(),
        meta: {
          tahunAjaran: '2026/2027',
          activeRombels: [],
          unresolvedRombels: [],
        },
      },
    });

    render(<SiswaEmisImportPanel rombels={mockRombels} />);

    const tahunAjaranTrigger = screen.getByRole('combobox', { name: /tahun ajaran/i });
    expect(tahunAjaranTrigger.textContent).toContain('2026/2027');

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [makeXlsxFile()] } });
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /lanjut ke pemetaan/i })).not.toBeDisabled();
    });
    fireEvent.click(screen.getByRole('button', { name: /lanjut ke pemetaan/i }));
    fireEvent.click(
      await screen.findByRole('button', { name: /jalankan pratinjau & validasi/i })
    );

    await waitFor(() => {
      expect(mockDryRunImportSiswaAction).toHaveBeenCalledWith(
        expect.objectContaining({ tahunAjaran: '2026/2027' })
      );
    });

    // Preview column headers match contract
    for (const col of ['Nama Siswa', 'NISN / NIK', 'JK / Tgl Lahir', 'Rombel', 'Orang Tua']) {
      expect(screen.getByRole('columnheader', { name: col })).toBeInTheDocument();
    }
  });

  it('defaults Tahun Ajaran to 2026/2027 when rombels list is empty', () => {
    render(<SiswaEmisImportPanel rombels={[]} />);
    const tahunAjaranInput = screen.getByLabelText(/tahun ajaran/i) as HTMLInputElement;
    expect(tahunAjaranInput.value).toBe('2026/2027');
  });

  it('requires resolving all unresolved rombels (create/map/empty), calls prepareImportRombelsAction before commit, and passes rombelMapping', async () => {
    const callOrder: string[] = [];
    mockPrepareImportRombelsAction.mockImplementationOnce(async () => {
      callOrder.push('prepare');
      return {
        success: true,
        resolvedMap: {
          'Kelas 1C': { id: 'rombel-new-1c', nama: 'Kelas 1C' },
        },
      };
    });
    mockCommitImportSiswaBatchAction.mockImplementationOnce(async () => {
      callOrder.push('commit');
      return {
        success: true,
        result: { inserted: 3, updated: 0, skipped: 0, failedRows: [] },
      };
    });
    const onComplete = vi.fn();

    render(<SiswaEmisImportPanel rombels={mockRombels} onComplete={onComplete} />);
    await advanceToPreviewWithUnresolved();

    const startBtn = screen.getByRole('button', { name: /mulai import/i });
    expect(startBtn).toBeDisabled();

    // 1) Resolve "Kelas 1C" -> create (tingkat pre-filled 1)
    const row1C = screen.getByTestId('unresolved-rombel-1c');
    fireEvent.click(within(row1C).getByRole('button', { name: /buat rombel baru/i }));
    expect(within(row1C).getByRole('combobox', { name: /tingkat/i }).textContent).toContain('1');
    expect(startBtn).toBeDisabled();

    // 2) Resolve "Kelas 2B" -> map to rombel-2a
    const row2B = screen.getByTestId('unresolved-rombel-2b');
    fireEvent.click(within(row2B).getByRole('button', { name: /petakan ke rombel aktif/i }));
    fireEvent.click(within(row2B).getByRole('combobox', { name: /pilih rombel tujuan/i }));
    fireEvent.click(await screen.findByRole('option', { name: /Kelas 2A/i }));
    expect(startBtn).toBeDisabled();

    // 3) Resolve "Kelas Ekstra" -> empty
    const rowEkstra = screen.getByTestId('unresolved-rombel-ekstra');
    fireEvent.click(within(rowEkstra).getByRole('button', { name: /biarkan kosong/i }));

    // Now all unresolved rombels are resolved!
    await waitFor(() => {
      expect(startBtn).not.toBeDisabled();
    });

    fireEvent.click(startBtn);

    await waitFor(() => {
      expect(mockPrepareImportRombelsAction).toHaveBeenCalledTimes(1);
      expect(mockCommitImportSiswaBatchAction).toHaveBeenCalledTimes(1);
    });

    expect(callOrder).toEqual(['prepare', 'commit']);
    expect(mockPrepareImportRombelsAction).toHaveBeenCalledWith({
      tahunAjaran: '2026/2027',
      rombelsToCreate: [{ rawName: 'Kelas 1C', nama: 'Kelas 1C', tingkat: 1 }],
    });

    const commitPayload = mockCommitImportSiswaBatchAction.mock.calls[0][0];
    expect(commitPayload.tahunAjaran).toBe('2026/2027');
    expect(commitPayload.chunkIndex).toBe(1); // BulkImportWizard emits 1-based; must not double +1 to 2.
    expect(commitPayload.totalChunks).toBe(1);
    expect(commitPayload.rombelMapping).toMatchObject({
      'Kelas 1C': { rombelId: 'rombel-new-1c', rombelNama: 'Kelas 1C' },
      'Kelas 2B': { rombelId: 'rombel-2a', rombelNama: 'Kelas 2A' },
      'Kelas Ekstra': { rombelId: null, rombelNama: null },
    });

    // Complete triggers router.refresh() and onComplete callback
    const doneBtn = await screen.findByRole('button', { name: /selesai & lihat data/i });
    fireEvent.click(doneBtn);
    expect(mockRefresh).toHaveBeenCalledTimes(1);
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('aborts commit if prepareImportRombelsAction fails', async () => {
    mockPrepareImportRombelsAction.mockResolvedValueOnce({
      success: false,
      message: 'Rombel berstatus arsip.',
    });

    render(<SiswaEmisImportPanel rombels={mockRombels} />);
    await advanceToPreviewWithUnresolved();

    fireEvent.click(
      within(screen.getByTestId('unresolved-rombel-1c')).getByRole('button', { name: /buat rombel baru/i })
    );
    fireEvent.click(
      within(screen.getByTestId('unresolved-rombel-2b')).getByRole('button', { name: /biarkan kosong/i })
    );
    fireEvent.click(
      within(screen.getByTestId('unresolved-rombel-ekstra')).getByRole('button', { name: /biarkan kosong/i })
    );

    const startBtn = screen.getByRole('button', { name: /mulai import/i });
    await waitFor(() => expect(startBtn).not.toBeDisabled());
    fireEvent.click(startBtn);

    await waitFor(() => {
      expect(mockPrepareImportRombelsAction).toHaveBeenCalledTimes(1);
    });
    expect(mockCommitImportSiswaBatchAction).not.toHaveBeenCalled();
    expect(mockToastError).toHaveBeenCalledWith('Rombel berstatus arsip.');
  });
});
