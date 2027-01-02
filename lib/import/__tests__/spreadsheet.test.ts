import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { mockReadXlsxFile, mockToFile, mockWriteXlsxFile } = vi.hoisted(() => {
  const toFile = vi.fn().mockResolvedValue(undefined);
  const writeXlsx = vi.fn().mockReturnValue({
    toFile,
    toBlob: vi.fn().mockResolvedValue(new Blob()),
    toArrayBuffer: vi.fn().mockResolvedValue(new ArrayBuffer(0)),
  });
  return {
    mockReadXlsxFile: vi.fn(),
    mockToFile: toFile,
    mockWriteXlsxFile: writeXlsx,
  };
});

vi.mock('read-excel-file/browser', () => ({
  default: mockReadXlsxFile,
}));

vi.mock('write-excel-file/browser', () => ({
  default: mockWriteXlsxFile,
}));

import {
  ALLOWED_IMPORT_EXTENSIONS,
  MAX_IMPORT_FILE_BYTES,
  MAX_IMPORT_ROWS,
  downloadCsvFile,
  exportFailedRowsCsv,
  parseCsvText,
  parseSpreadsheetFile,
  sanitizeSpreadsheetFormulaForExport,
  serializeCsvForExport,
  validateImportFile,
  writeSpreadsheetFile,
} from '../spreadsheet';

describe('lib/import/spreadsheet', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('constants', () => {
    it('exports the expected security limits and allowed extensions', () => {
      expect(MAX_IMPORT_FILE_BYTES).toBe(5 * 1024 * 1024);
      expect(MAX_IMPORT_ROWS).toBe(2000);
      expect(ALLOWED_IMPORT_EXTENSIONS).toEqual(['.xlsx', '.csv']);
    });
  });

  describe('sanitizeSpreadsheetFormulaForExport', () => {
    it('prefixes formula injection trigger characters with single quote', () => {
      expect(sanitizeSpreadsheetFormulaForExport('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
      expect(sanitizeSpreadsheetFormulaForExport('+1+1')).toBe("'+1+1");
      expect(sanitizeSpreadsheetFormulaForExport('-cmd')).toBe("'-cmd");
      expect(sanitizeSpreadsheetFormulaForExport('@SUM(1)')).toBe("'@SUM(1)");
      expect(sanitizeSpreadsheetFormulaForExport('\t=1')).toBe("'\t=1");
      expect(sanitizeSpreadsheetFormulaForExport('\r=1')).toBe("'\r=1");
    });

    it('prefixes leading whitespace followed by formula trigger character', () => {
      expect(sanitizeSpreadsheetFormulaForExport('  =TRIM(A1)')).toBe("'  =TRIM(A1)");
      expect(sanitizeSpreadsheetFormulaForExport(' +cmd')).toBe("' +cmd");
      expect(sanitizeSpreadsheetFormulaForExport('   -1')).toBe("'   -1");
      expect(sanitizeSpreadsheetFormulaForExport('  @test')).toBe("'  @test");
    });

    it('returns empty string for null, undefined, or empty string and leaves safe text untouched', () => {
      expect(sanitizeSpreadsheetFormulaForExport(null)).toBe('');
      expect(sanitizeSpreadsheetFormulaForExport(undefined)).toBe('');
      expect(sanitizeSpreadsheetFormulaForExport('')).toBe('');
      expect(sanitizeSpreadsheetFormulaForExport('Ahmad Faiz')).toBe('Ahmad Faiz');
      expect(sanitizeSpreadsheetFormulaForExport('MIM PK Dimoro')).toBe('MIM PK Dimoro');
    });
  });

  describe('validateImportFile', () => {
    it('accepts .xlsx and .csv files case-insensitively within 5 MB', () => {
      const xlsxFile = new File(['abc'], 'siswa.XLSX', {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const csvFile = new File(['a,b'], 'siswa.csv', { type: 'text/csv' });

      expect(validateImportFile(xlsxFile)).toEqual({ ok: true, extension: '.xlsx' });
      expect(validateImportFile(csvFile)).toEqual({ ok: true, extension: '.csv' });
    });

    it('rejects legacy .xls files with friendly Indonesian guidance', () => {
      const xlsFile = new File(['old'], 'data-siswa.xls', {
        type: 'application/vnd.ms-excel',
      });
      const result = validateImportFile(xlsFile);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toContain('Format .xls lama tidak didukung');
        expect(result.error).toContain('.xlsx');
        expect(result.error).toContain('.csv');
      }
    });

    it('rejects unsupported extensions', () => {
      const pdfFile = new File(['pdf'], 'data.pdf', { type: 'application/pdf' });
      const result = validateImportFile(pdfFile);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toMatch(/\.xlsx.*\.csv/i);
      }
    });

    it('rejects files larger than 5 MB', () => {
      const bigBytes = new Uint8Array(MAX_IMPORT_FILE_BYTES + 1);
      const bigFile = new File([bigBytes], 'big.xlsx');
      const result = validateImportFile(bigFile);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toMatch(/5\s*MB/i);
      }
    });
  });

  describe('parseCsvText', () => {
    it('strips UTF-8 BOM and parses comma-delimited CSV', () => {
      const csv = '\uFEFFNama,NISN,Kelas\r\nAhmad Faiz,0012345678,1A\r\nFatimah Zahra,0012345679,1B\r\n';
      expect(parseCsvText(csv)).toEqual([
        ['Nama', 'NISN', 'Kelas'],
        ['Ahmad Faiz', '0012345678', '1A'],
        ['Fatimah Zahra', '0012345679', '1B'],
      ]);
    });

    it('auto-detects regional semicolon delimiter', () => {
      const csv = '\uFEFFNama;Alamat;No HP\nBudi;Dimoro RT 01;08123456789\n';
      expect(parseCsvText(csv)).toEqual([
        ['Nama', 'Alamat', 'No HP'],
        ['Budi', 'Dimoro RT 01', '08123456789'],
      ]);
    });

    it('handles quoted multiline fields and escaped double quotes', () => {
      const csv = [
        'Nama;Alamat;Catatan',
        '"Ahmad ""Faiz""";"Jl. Mawar No. 1',
        'RT 02 / RW 03";"Anak; aktif"',
        '"Siti";"Dimoro";"Normal"',
      ].join('\n');

      expect(parseCsvText(csv)).toEqual([
        ['Nama', 'Alamat', 'Catatan'],
        ['Ahmad "Faiz"', 'Jl. Mawar No. 1\nRT 02 / RW 03', 'Anak; aktif'],
        ['Siti', 'Dimoro', 'Normal'],
      ]);
    });

    it('returns empty array for empty or whitespace-only CSV', () => {
      expect(parseCsvText('')).toEqual([]);
      expect(parseCsvText('\uFEFF\r\n\n')).toEqual([]);
    });
  });

  describe('parseSpreadsheetFile', () => {
    it('parses .csv files without calling read-excel-file', async () => {
      const csvFile = new File(['\uFEFFNama;NISN\nZaid;1234567890'], 'siswa.csv', {
        type: 'text/csv',
      });

      const result = await parseSpreadsheetFile(csvFile);
      expect(mockReadXlsxFile).not.toHaveBeenCalled();
      expect(result).toEqual({
        sheetNames: ['CSV'],
        activeSheetName: 'CSV',
        matrix: [
          ['Nama', 'NISN'],
          ['Zaid', '1234567890'],
        ],
      });
    });

    it('parses .xlsx files and respects options.sheetName', async () => {
      mockReadXlsxFile.mockResolvedValue([
        {
          sheet: 'Petunjuk',
          data: [['Kolom', 'Keterangan']],
        },
        {
          sheet: 'Data Siswa',
          data: [
            ['Nama', 'L/P'],
            ['Ahmad', 'L'],
          ],
        },
      ]);

      const xlsxFile = new File(['xlsx-bytes'], 'siswa.xlsx', {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });

      const defaultResult = await parseSpreadsheetFile(xlsxFile);
      expect(defaultResult.sheetNames).toEqual(['Petunjuk', 'Data Siswa']);
      expect(defaultResult.activeSheetName).toBe('Petunjuk');
      expect(defaultResult.matrix).toEqual([['Kolom', 'Keterangan']]);

      const namedResult = await parseSpreadsheetFile(xlsxFile, { sheetName: 'Data Siswa' });
      expect(namedResult.activeSheetName).toBe('Data Siswa');
      expect(namedResult.matrix).toEqual([
        ['Nama', 'L/P'],
        ['Ahmad', 'L'],
      ]);
    });

    it('throws when requested sheetName does not exist in workbook', async () => {
      mockReadXlsxFile.mockResolvedValue([
        { sheet: 'Sheet1', data: [['A']] },
      ]);
      const xlsxFile = new File(['xlsx-bytes'], 'siswa.xlsx');

      await expect(
        parseSpreadsheetFile(xlsxFile, { sheetName: 'Tidak Ada' })
      ).rejects.toThrow(/Tidak Ada/);
    });

    it('throws validation error for .xls file before parsing', async () => {
      const xlsFile = new File(['old'], 'legacy.xls');
      await expect(parseSpreadsheetFile(xlsFile)).rejects.toThrow(
        /Format \.xls lama tidak didukung/
      );
      expect(mockReadXlsxFile).not.toHaveBeenCalled();
    });
  });

  describe('writeSpreadsheetFile', () => {
    it('passes multi-sheet payload to write-excel-file/browser and calls toFile', async () => {
      await writeSpreadsheetFile(
        [
          {
            name: 'Data Siswa',
            columns: [{ width: 20 }, { width: 10 }],
            rows: [
              [
                { value: 'Nama', fontWeight: 'bold', type: String },
                { value: 'Umur', fontWeight: 'bold', type: String },
              ],
              [
                { value: 'Ahmad', type: String },
                { value: 8, type: Number },
              ],
              [
                { value: null },
                { value: true, type: Boolean },
              ],
            ],
          },
        ],
        'hasil-export.xlsx'
      );

      expect(mockWriteXlsxFile).toHaveBeenCalledTimes(1);
      const [sheetsArg, optionsArg] = mockWriteXlsxFile.mock.calls[0];
      expect(optionsArg).toEqual({ worker: false });
      expect(sheetsArg).toEqual([
        {
          sheet: 'Data Siswa',
          columns: [{ width: 20 }, { width: 10 }],
          data: [
            [
              { value: 'Nama', fontWeight: 'bold', type: String },
              { value: 'Umur', fontWeight: 'bold', type: String },
            ],
            [
              { value: 'Ahmad', type: String },
              { value: 8, type: Number },
            ],
            [null, { value: true, type: Boolean }],
          ],
        },
      ]);
      expect(mockToFile).toHaveBeenCalledWith('hasil-export.xlsx');
    });
    it('honors explicit cell.type overrides when value is non-null', async () => {
      await writeSpreadsheetFile(
        [
          {
            name: 'Template',
            columns: [{ width: 20 }, { width: 10 }],
            rows: [
              [
                { value: 12345, type: String },
                { value: '42', type: Number },
              ],
            ],
          },
        ],
        'template.xlsx'
      );

      const [sheetsArg] = mockWriteXlsxFile.mock.calls[0];
      expect(sheetsArg[0].data).toEqual([
        [
          { value: '12345', type: String },
          { value: 42, type: Number },
        ],
      ]);
    });
  });

  describe('exportFailedRowsCsv', () => {
    it('exports UTF-8 BOM RFC 4180 CSV with formula injection neutralized', () => {
      global.URL.createObjectURL = vi.fn().mockReturnValue('blob:http://localhost/failed');
      global.URL.revokeObjectURL = vi.fn();

      const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
      const originalBlob = global.Blob;
      const blobChunks: string[] = [];

      global.Blob = class MockBlob extends originalBlob {
        constructor(parts?: BlobPart[], options?: BlobPropertyBag) {
          super(parts, options);
          if (parts) {
            blobChunks.push(parts.map(String).join(''));
          }
        }
      } as unknown as typeof Blob;

      exportFailedRowsCsv(
        ['Baris', 'Nama', 'Alasan Gagal'],
        [
          [2, '=EVIL()', 'NISN tidak valid, harus 10 digit'],
          [3, 'Ahmad "Faiz"', '+Formula\nBaris kedua'],
        ],
        'gagal-import'
      );

      expect(clickSpy).toHaveBeenCalledTimes(1);
      const anchor = clickSpy.mock.instances[0] as HTMLAnchorElement;
      expect(anchor.getAttribute('download')).toBe('gagal-import.csv');

      const csv = blobChunks[0] || '';
      expect(csv.startsWith('\uFEFF')).toBe(true);
      expect(csv).toBe(
        '\uFEFFBaris,Nama,Alasan Gagal\r\n' +
          '2,\'=EVIL(),"NISN tidak valid, harus 10 digit"\r\n' +
          '3,"Ahmad ""Faiz""","\'+Formula\nBaris kedua"'
      );
      expect(global.URL.revokeObjectURL).toHaveBeenCalledWith('blob:http://localhost/failed');

      global.Blob = originalBlob;
    });
  });

  describe('serializeCsvForExport', () => {
    it('prepends UTF-8 BOM, joins rows with CRLF, applies RFC 4180 quoting, neutralizes formula triggers, and keeps numbers unquoted', () => {
      const csv = serializeCsvForExport(
        ['No', 'Formula', 'Catatan', 'Fallback'],
        [
          [1, '=CMD("calc")', 'Jl. Mawar, RT 01\nRW 02', '-'],
          [12, '+628123', 'Baris\rdengan CR & "kutip"', '  -1'],
          [13, '@SUM(1)', 'Teks biasa', 'Aman'],
        ]
      );

      expect(csv.startsWith('\uFEFF')).toBe(true);
      expect(csv).toBe(
        '\uFEFFNo,Formula,Catatan,Fallback\r\n' +
          '1,"\'=CMD(""calc"")","Jl. Mawar, RT 01\nRW 02",-\r\n' +
          '12,\'+628123,"Baris\rdengan CR & ""kutip""",\'  -1\r\n' +
          '13,\'@SUM(1),Teks biasa,Aman'
      );
    });
  });

  describe('downloadCsvFile', () => {
    it('creates UTF-8 CSV Blob, enforces .csv suffix, clicks and removes link, and revokes object URL', () => {
      global.URL.createObjectURL = vi.fn().mockReturnValue('blob:http://localhost/export');
      global.URL.revokeObjectURL = vi.fn();

      const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
      const appendSpy = vi.spyOn(document.body, 'appendChild');
      const removeSpy = vi.spyOn(document.body, 'removeChild');
      const originalBlob = global.Blob;
      const capturedOptions: Array<BlobPropertyBag | undefined> = [];
      const capturedContent: string[] = [];

      global.Blob = class MockBlob extends originalBlob {
        constructor(parts?: BlobPart[], options?: BlobPropertyBag) {
          super(parts, options);
          capturedOptions.push(options);
          if (parts) {
            capturedContent.push(parts.map(String).join(''));
          }
        }
      } as unknown as typeof Blob;

      downloadCsvFile(['No', 'Nama'], [[1, '=EVIL()']], 'laporan-pendaftar');

      expect(capturedOptions[0]).toEqual({ type: 'text/csv;charset=utf-8;' });
      expect(capturedContent[0]).toBe("\uFEFFNo,Nama\r\n1,'=EVIL()");

      expect(appendSpy).toHaveBeenCalledTimes(1);
      expect(clickSpy).toHaveBeenCalledTimes(1);
      expect(removeSpy).toHaveBeenCalledTimes(1);
      const anchor = clickSpy.mock.instances[0] as HTMLAnchorElement;
      expect(anchor.getAttribute('download')).toBe('laporan-pendaftar.csv');
      expect(removeSpy).toHaveBeenCalledWith(anchor);
      expect(global.URL.revokeObjectURL).toHaveBeenCalledWith('blob:http://localhost/export');

      global.Blob = originalBlob;
    });

    it('does not duplicate .csv suffix when filename already ends with .csv', () => {
      global.URL.createObjectURL = vi.fn().mockReturnValue('blob:http://localhost/export-2');
      global.URL.revokeObjectURL = vi.fn();
      const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

      downloadCsvFile(['No'], [[1]], 'sudah-ada.csv');

      const anchor = clickSpy.mock.instances[0] as HTMLAnchorElement;
      expect(anchor.getAttribute('download')).toBe('sudah-ada.csv');
    });
  });
});
