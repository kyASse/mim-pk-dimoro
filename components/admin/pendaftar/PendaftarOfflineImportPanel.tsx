'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { Info } from 'lucide-react';
import { TableCell } from '@/components/ui/table';
import BulkImportWizard from '@/components/admin/import/BulkImportWizard';
import {
  PENDAFTAR_OFFLINE_IMPORT_CONFIG,
  type PendaftarOfflineNormalizedRow,
} from '@/lib/import/adapters/pendaftar-offline';
import type { DryRunRowResult, DuplicateStrategy } from '@/lib/import/types';
import {
  commitImportPendaftarBatchAction,
  dryRunImportPendaftarAction,
} from '@/app/admin/pendaftar/import-actions';

const PREVIEW_COLUMNS = [
  'Nama Siswa',
  'NIK',
  'JK / Tgl Lahir',
  'Orang Tua / HP',
  'Jalur / Status',
];

export default function PendaftarOfflineImportPanel() {
  const router = useRouter();

  const handleDryRun = async (
    rows: Array<{ rowNumber: number; raw: Record<string, unknown> }>,
  ) => {
    return dryRunImportPendaftarAction({ rows });
  };

  const handleCommitChunk = async (payload: {
    duplicateStrategy: DuplicateStrategy;
    importSessionId: string;
    chunkIndex: number;
    totalChunks: number;
    rows: Array<{ rowNumber: number; raw: Record<string, unknown> }>;
  }) => {
    return commitImportPendaftarBatchAction({
      duplicateStrategy: payload.duplicateStrategy,
      importSessionId: payload.importSessionId,
      chunkIndex: payload.chunkIndex,
      totalChunks: payload.totalChunks,
      rows: payload.rows,
    });
  };

  const renderUploadContext = () => (
    <div className="space-y-1.5">
      <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
        <Info className="h-4 w-4 shrink-0 text-primary" />
        Catatan Format &amp; Nilai Default
      </p>
      <p className="text-xs leading-relaxed text-muted-foreground">
        Saat menambah data baru tanpa kolom jalur/status, sistem otomatis
        mengisi jalur <span className="font-medium text-foreground">Offline</span>{' '}
        dan status{' '}
        <span className="font-medium text-foreground">Menunggu Konfirmasi</span>.
        Berkas hasil{' '}
        <span className="font-medium text-foreground">Export Excel</span>{' '}
        (format{' '}
        <code className="rounded bg-muted px-1 py-0.5 font-mono text-[11px] text-foreground">
          EMIS_DAPODIK_HEADERS
        </code>
        ) dapat langsung diunggah ulang tanpa mengubah nama kolom.
      </p>
    </div>
  );

  const renderPreviewRowCells = (
    row: DryRunRowResult<PendaftarOfflineNormalizedRow>,
  ) => {
    const parentNames = [
      row.data.nama_ayah_kandung,
      row.data.nama_ibu_kandung,
    ]
      .filter(Boolean)
      .join(' / ');

    const isDefaultJalur = !row.data.hasExplicitJalur || !row.data.jalur_pendaftaran;
    const jalurLabel = isDefaultJalur ? 'Offline' : row.data.jalur_pendaftaran;

    const isDefaultStatus =
      !row.data.hasExplicitStatus || !row.data.status_pendaftaran;
    const statusLabel = isDefaultStatus
      ? 'Menunggu Konfirmasi'
      : row.data.status_pendaftaran;

    return (
      <>
        <TableCell className="min-w-[170px]">
          <p className="font-medium text-foreground">
            {row.data.nama_lengkap || '-'}
          </p>
          {row.data.tk_asal ? (
            <p className="line-clamp-1 text-[11px] text-muted-foreground">
              {row.data.tk_asal}
            </p>
          ) : null}
        </TableCell>
        <TableCell className="whitespace-nowrap font-mono text-xs text-foreground">
          {row.data.nomor_induk || '-'}
        </TableCell>
        <TableCell className="whitespace-nowrap text-xs">
          <p className="text-foreground">{row.data.jenis_kelamin || '-'}</p>
          <p className="text-[11px] text-muted-foreground">
            {row.data.tanggal_lahir || '-'}
          </p>
        </TableCell>
        <TableCell className="min-w-[160px] text-xs">
          <p className="text-foreground">{parentNames || '-'}</p>
          {row.data.nomor_telepon ? (
            <p className="font-mono text-[11px] text-muted-foreground">
              {row.data.nomor_telepon}
            </p>
          ) : null}
        </TableCell>
        <TableCell className="whitespace-nowrap text-xs">
          <p className="text-foreground">
            {jalurLabel}
            {isDefaultJalur ? (
              <span className="ml-1 text-[11px] text-muted-foreground">
                (default)
              </span>
            ) : null}
          </p>
          <p className="text-[11px] text-muted-foreground">
            {statusLabel}
            {isDefaultStatus ? ' (default)' : ''}
          </p>
        </TableCell>
      </>
    );
  };

  const handleComplete = () => {
    router.push('/admin/pendaftar');
    router.refresh();
  };

  return (
    <BulkImportWizard<PendaftarOfflineNormalizedRow>
      config={PENDAFTAR_OFFLINE_IMPORT_CONFIG}
      previewColumns={PREVIEW_COLUMNS}
      renderUploadContext={renderUploadContext}
      onDryRun={handleDryRun}
      onCommitChunk={handleCommitChunk}
      renderPreviewRowCells={renderPreviewRowCells}
      onComplete={handleComplete}
    />
  );
}
