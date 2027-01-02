import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { ImportModuleConfig } from '../types';

const { mockWriteSpreadsheetFile } = vi.hoisted(() => ({
  mockWriteSpreadsheetFile: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('../spreadsheet', () => ({
  writeSpreadsheetFile: mockWriteSpreadsheetFile,
}));

import { buildImportTemplateSheets, downloadImportTemplate } from '../template';

const SAMPLE_CONFIG: ImportModuleConfig<'nama_lengkap' | 'nisn' | 'status_siswa'> = {
  moduleId: 'siswa',
  title: 'Import Data Siswa',
  templateFilename: 'template-import-siswa.xlsx',
  sheetName: 'Template Data',
  guideNotes: [
    'Jangan mengubah nama kolom pada baris pertama sheet Template Data.',
    'Format kolom NISN dan NIK sebagai Text agar angka nol di depan tidak hilang.',
  ],
  fields: [
    {
      key: 'nama_lengkap',
      label: 'Nama Lengkap',
      required: true,
      description: 'Nama lengkap sesuai akta kelahiran',
      aliases: ['Nama Siswa', 'Nama'],
      exampleValues: ['Ahmad Faiz', 'Fatimah Zahra'],
      formatHint: 'Teks maks 160 karakter',
    },
    {
      key: 'nisn',
      label: 'NISN',
      required: false,
      description: 'Nomor Induk Siswa Nasional',
      aliases: ['No NISN'],
      exampleValues: ['0012345678', '0012345679'],
      formatHint: '10 digit angka',
    },
    {
      key: 'status_siswa',
      label: 'Status Siswa',
      required: false,
      description: 'Status keaktifan siswa',
      aliases: ['Status'],
      exampleValues: ['aktif', 'lulus'],
    },
  ],
};

describe('lib/import/template', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('buildImportTemplateSheets', () => {
    it('builds two sheets: Template Data and Panduan Pengisian', () => {
      const sheets = buildImportTemplateSheets(SAMPLE_CONFIG);

      expect(sheets).toHaveLength(2);
      expect(sheets[0].name).toBe('Template Data');
      expect(sheets[1].name).toBe('Panduan Pengisian');
    });

    it('creates bold headers, 2 string-typed example rows, and auto column widths on Template Data', () => {
      const [dataSheet] = buildImportTemplateSheets(SAMPLE_CONFIG);

      expect(dataSheet.columns).toHaveLength(3);
      for (const col of dataSheet.columns) {
        expect(col.width).toBeGreaterThanOrEqual(12);
      }

      expect(dataSheet.rows).toHaveLength(3);
      expect(dataSheet.rows[0]).toEqual([
        { value: 'Nama Lengkap', fontWeight: 'bold', type: String },
        { value: 'NISN', fontWeight: 'bold', type: String },
        { value: 'Status Siswa', fontWeight: 'bold', type: String },
      ]);
      expect(dataSheet.rows[1]).toEqual([
        { value: 'Ahmad Faiz', type: String },
        { value: '0012345678', type: String },
        { value: 'aktif', type: String },
      ]);
      expect(dataSheet.rows[2]).toEqual([
        { value: 'Fatimah Zahra', type: String },
        { value: '0012345679', type: String },
        { value: 'lulus', type: String },
      ]);
    });

    it('creates field guide table and guideNotes on Panduan Pengisian', () => {
      const [, guideSheet] = buildImportTemplateSheets(SAMPLE_CONFIG);

      expect(guideSheet.columns).toHaveLength(4);
      expect(guideSheet.rows[0].map((c) => c.value)).toEqual([
        'Kolom',
        'Wajib',
        'Format & Alias yang Dikenali',
        'Keterangan',
      ]);
      expect(guideSheet.rows[0].every((c) => c.fontWeight === 'bold')).toBe(true);

      expect(guideSheet.rows[1].map((c) => c.value)).toEqual([
        'Nama Lengkap',
        'Wajib',
        'Teks maks 160 karakter | Alias: Nama Siswa, Nama',
        'Nama lengkap sesuai akta kelahiran',
      ]);
      expect(guideSheet.rows[2].map((c) => c.value)).toEqual([
        'NISN',
        'Opsional',
        '10 digit angka | Alias: No NISN',
        'Nomor Induk Siswa Nasional',
      ]);
      expect(guideSheet.rows[3].map((c) => c.value)).toEqual([
        'Status Siswa',
        'Opsional',
        'Alias: Status',
        'Status keaktifan siswa',
      ]);

      const flattenedText = guideSheet.rows
        .flat()
        .map((cell) => (cell.value === null ? '' : String(cell.value)))
        .join('\n');

      expect(flattenedText).toContain(SAMPLE_CONFIG.guideNotes[0]);
      expect(flattenedText).toContain(SAMPLE_CONFIG.guideNotes[1]);
    });
  });

  describe('downloadImportTemplate', () => {
    it('calls writeSpreadsheetFile with built sheets and templateFilename', async () => {
      await downloadImportTemplate(SAMPLE_CONFIG);

      expect(mockWriteSpreadsheetFile).toHaveBeenCalledTimes(1);
      const [sheetsArg, filenameArg] = mockWriteSpreadsheetFile.mock.calls[0];
      expect(sheetsArg).toHaveLength(2);
      expect(filenameArg).toBe('template-import-siswa.xlsx');
    });
  });
});
