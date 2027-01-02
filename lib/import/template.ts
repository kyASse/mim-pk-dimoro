import {
  writeSpreadsheetFile,
  type SpreadsheetCellInput,
  type SpreadsheetSheetData,
} from './spreadsheet';
import type { ImportModuleConfig } from './types';

function computeColumnWidth(values: string[], minWidth = 14, maxWidth = 48): number {
  const maxLength = values.reduce((max, val) => Math.max(max, val.length), 0);
  return Math.min(Math.max(maxLength + 4, minWidth), maxWidth);
}

/**
 * Membangun 2 sheet standar untuk file template impor (.xlsx):
 * 1) Sheet data dengan header tebal, 2 baris contoh bertipe String, dan lebar kolom otomatis.
 * 2) Sheet "Panduan Pengisian" berisi tabel definisi kolom dan catatan panduan.
 */
export function buildImportTemplateSheets(
  config: ImportModuleConfig
): SpreadsheetSheetData[] {
  const dataColumns = config.fields.map((field) => ({
    width: computeColumnWidth([
      field.label,
      field.exampleValues[0],
      field.exampleValues[1],
    ]),
  }));

  const headerRow: SpreadsheetCellInput[] = config.fields.map((field) => ({
    value: field.label,
    fontWeight: 'bold',
    type: String,
  }));

  const exampleRow1: SpreadsheetCellInput[] = config.fields.map((field) => ({
    value: field.exampleValues[0],
    type: String,
  }));

  const exampleRow2: SpreadsheetCellInput[] = config.fields.map((field) => ({
    value: field.exampleValues[1],
    type: String,
  }));

  const templateDataSheet: SpreadsheetSheetData = {
    name: config.sheetName || 'Template Data',
    columns: dataColumns,
    rows: [headerRow, exampleRow1, exampleRow2],
  };

  const guideHeaderRow: SpreadsheetCellInput[] = [
    { value: 'Kolom', fontWeight: 'bold', type: String },
    { value: 'Wajib', fontWeight: 'bold', type: String },
    { value: 'Format & Alias yang Dikenali', fontWeight: 'bold', type: String },
    { value: 'Keterangan', fontWeight: 'bold', type: String },
  ];

  const guideFieldRows: SpreadsheetCellInput[][] = config.fields.map((field) => {
    const formatAndAliases = [
      field.formatHint ?? '',
      field.aliases.length > 0 ? `Alias: ${field.aliases.join(', ')}` : '',
    ]
      .filter(Boolean)
      .join(' | ');

    return [
      { value: field.label, type: String },
      { value: field.required ? 'Wajib' : 'Opsional', type: String },
      { value: formatAndAliases || '-', type: String },
      { value: field.description, type: String },
    ];
  });

  const guideNotesRows: SpreadsheetCellInput[][] =
    config.guideNotes.length > 0
      ? [
          [{ value: null }, { value: null }, { value: null }, { value: null }],
          [
            {
              value: `Catatan Panduan — ${config.title}`,
              fontWeight: 'bold',
              type: String,
            },
          ],
          ...config.guideNotes.map((note, index) => [
            { value: `${index + 1}. ${note}`, type: String },
          ]),
        ]
      : [];

  const guideRows: SpreadsheetCellInput[][] = [
    guideHeaderRow,
    ...guideFieldRows,
    ...guideNotesRows,
  ];

  const guideSheet: SpreadsheetSheetData = {
    name: 'Panduan Pengisian',
    columns: [
      {
        width: computeColumnWidth(
          ['Kolom', ...config.fields.map((f) => f.label)],
          20,
          36
        ),
      },
      { width: 12 },
      {
        width: computeColumnWidth(
          [
            'Format & Alias yang Dikenali',
            ...guideFieldRows.map((row) => String(row[2]?.value ?? '')),
          ],
          28,
          56
        ),
      },
      {
        width: computeColumnWidth(
          ['Keterangan', ...config.fields.map((f) => f.description)],
          28,
          56
        ),
      },
    ],
    rows: guideRows,
  };

  return [templateDataSheet, guideSheet];
}

/**
 * Menghasilkan dan mengunduh file template .xlsx ke browser pengguna.
 */
export async function downloadImportTemplate(
  config: ImportModuleConfig
): Promise<void> {
  const sheets = buildImportTemplateSheets(config);
  await writeSpreadsheetFile(sheets, config.templateFilename);
}
