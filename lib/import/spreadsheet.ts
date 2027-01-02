import readXlsxFile from 'read-excel-file/browser';
import writeXlsxFile, { type Cell, type Sheet } from 'write-excel-file/browser';

export const MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_IMPORT_ROWS = 2000;
export const ALLOWED_IMPORT_EXTENSIONS = ['.xlsx', '.csv'] as const;

export type AllowedImportExtension = (typeof ALLOWED_IMPORT_EXTENSIONS)[number];

export type RawSpreadsheetCell = string | number | boolean | Date | null;

export interface ParsedSpreadsheetResult {
  sheetNames: string[];
  activeSheetName: string;
  matrix: RawSpreadsheetCell[][];
}

export interface SpreadsheetCellInput {
  value: string | number | boolean | Date | null;
  fontWeight?: 'bold';
  type?:
    | StringConstructor
    | NumberConstructor
    | BooleanConstructor
    | DateConstructor;
}

export interface SpreadsheetSheetData {
  name: string;
  columns: Array<{ width: number }>;
  rows: Array<Array<SpreadsheetCellInput>>;
}

const FORMULA_TRIGGER_REGEX = /^[=+\-@\t\r]/;

/**
 * Menetralkan potensi Spreadsheet Formula Injection khusus pada jalur ekspor .xlsx/.csv.
 * Menambahkan prefix apostrof (') bila nilai diawali karakter trigger (=, +, -, @, \t, \r)
 * atau diawali spasi/tab/CR yang diikuti karakter trigger tersebut.
 */
export function sanitizeSpreadsheetFormulaForExport(
  value: string | null | undefined
): string {
  if (value === null || value === undefined || value === '') {
    return '';
  }

  const trimmedLeft = value.replace(/^[\t\r ]+/, '');
  if (
    FORMULA_TRIGGER_REGEX.test(value) ||
    (trimmedLeft.length > 0 && FORMULA_TRIGGER_REGEX.test(trimmedLeft))
  ) {
    return `'${value}`;
  }

  return value;
}

/**
 * Memvalidasi ekstensi dan batas ukuran file unggahan import spreadsheet.
 * Menolak file .xls biner lawas dengan pesan panduan yang ramah.
 */
export function validateImportFile(
  file: File
): { ok: true; extension: AllowedImportExtension } | { ok: false; error: string } {
  const lowerName = file.name.trim().toLowerCase();

  if (lowerName.endsWith('.xls')) {
    return {
      ok: false,
      error:
        'Format .xls lama tidak didukung. Silakan buka di Excel lalu Save As sebagai .xlsx atau .csv.',
    };
  }

  const matchedExtension = ALLOWED_IMPORT_EXTENSIONS.find((ext) =>
    lowerName.endsWith(ext)
  );

  if (!matchedExtension) {
    return {
      ok: false,
      error: 'Format file tidak didukung. Gunakan file dengan ekstensi .xlsx atau .csv.',
    };
  }

  if (file.size > MAX_IMPORT_FILE_BYTES) {
    return {
      ok: false,
      error: 'Ukuran file melebihi batas maksimal 5 MB.',
    };
  }

  return { ok: true, extension: matchedExtension };
}

function detectCsvDelimiter(csvText: string): ',' | ';' {
  let inQuotes = false;
  let commaCount = 0;
  let semicolonCount = 0;

  for (let i = 0; i < csvText.length; i += 1) {
    const ch = csvText[i];

    if (ch === '"') {
      if (inQuotes && csvText[i + 1] === '"') {
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (!inQuotes) {
      if (ch === '\r' || ch === '\n') {
        break;
      }
      if (ch === ';') {
        semicolonCount += 1;
      } else if (ch === ',') {
        commaCount += 1;
      }
    }
  }

  return semicolonCount > commaCount ? ';' : ',';
}

/**
 * Mem-parse teks CSV sesuai standar RFC 4180:
 * - Menghapus UTF-8 BOM (\uFEFF) di awal teks
 * - Mendeteksi otomatis delimiter ',' atau ';' (format regional Indonesia)
 * - Mendukung field berkutip dengan baris baru (multiline) dan quote ganda ter-escape ("")
 */
export function parseCsvText(csvText: string): RawSpreadsheetCell[][] {
  const normalized = csvText.startsWith('\uFEFF') ? csvText.slice(1) : csvText;
  if (!normalized.trim()) {
    return [];
  }

  const delimiter = detectCsvDelimiter(normalized);
  const rows: RawSpreadsheetCell[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  const pushCurrentRow = () => {
    currentRow.push(currentField);
    const hasContent = currentRow.some((cell) => cell !== '');
    if (hasContent) {
      rows.push(currentRow);
    }
    currentRow = [];
    currentField = '';
  };

  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized[i];

    if (inQuotes) {
      if (ch === '"') {
        if (normalized[i + 1] === '"') {
          currentField += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
      continue;
    }

    if (ch === '"' && currentField.length === 0) {
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(currentField);
      currentField = '';
    } else if (ch === '\r') {
      if (normalized[i + 1] === '\n') {
        i += 1;
      }
      pushCurrentRow();
    } else if (ch === '\n') {
      pushCurrentRow();
    } else {
      currentField += ch;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    pushCurrentRow();
  }

  return rows;
}

/**
 * Membaca file spreadsheet (.xlsx atau .csv) di browser menjadi matriks 2D.
 * Untuk .xlsx, mendukung pemilihan sheet spesifik melalui options.sheetName.
 */
export async function parseSpreadsheetFile(
  file: File,
  options?: { sheetName?: string }
): Promise<ParsedSpreadsheetResult> {
  const validation = validateImportFile(file);
  if (!validation.ok) {
    throw new Error(validation.error);
  }

  if (validation.extension === '.csv') {
    const text = await file.text();
    const matrix = parseCsvText(text);
    return {
      sheetNames: ['CSV'],
      activeSheetName: 'CSV',
      matrix,
    };
  }

  const sheets = await readXlsxFile(file, { worker: false });
  const sheetNames = sheets.map((sheet) => sheet.sheet);

  if (sheets.length === 0) {
    return {
      sheetNames: [],
      activeSheetName: '',
      matrix: [],
    };
  }

  const activeSheet = options?.sheetName
    ? sheets.find((sheet) => sheet.sheet === options.sheetName)
    : sheets[0];

  if (!activeSheet) {
    throw new Error(`Sheet "${options?.sheetName}" tidak ditemukan di dalam file.`);
  }

  const matrix: RawSpreadsheetCell[][] = activeSheet.data.map((row) =>
    row.map((cell) => (cell === undefined ? null : cell))
  );

  return {
    sheetNames,
    activeSheetName: activeSheet.sheet,
    matrix,
  };
}

function toWriteExcelCell(cell: SpreadsheetCellInput): Cell {
  if (cell.value === null) {
    return null;
  }

  const styleProps = cell.fontWeight ? { fontWeight: cell.fontWeight } : {};

  if (cell.type === String) {
    return { value: String(cell.value), type: String, ...styleProps };
  }

  if (cell.type === Number) {
    const numericValue =
      typeof cell.value === 'number' ? cell.value : Number(cell.value);
    if (!Number.isNaN(numericValue)) {
      return { value: numericValue, type: Number, ...styleProps };
    }
  }

  if (cell.type === Boolean && typeof cell.value === 'boolean') {
    return { value: cell.value, type: Boolean, ...styleProps };
  }

  if (cell.type === Date && cell.value instanceof Date) {
    return { value: cell.value, type: Date, ...styleProps };
  }

  if (cell.value instanceof Date) {
    return { value: cell.value, type: Date, ...styleProps };
  }

  if (typeof cell.value === 'number') {
    return { value: cell.value, type: Number, ...styleProps };
  }

  if (typeof cell.value === 'boolean') {
    return { value: cell.value, type: Boolean, ...styleProps };
  }

  return { value: cell.value, type: String, ...styleProps };
}

/**
 * Menulis satu atau lebih sheet ke file .xlsx dan memicu unduhan di browser.
 */
export async function writeSpreadsheetFile(
  sheets: SpreadsheetSheetData[],
  filename: string
): Promise<void> {
  const payload: Sheet<Blob>[] = sheets.map((sheet) => ({
    sheet: sheet.name.replace(/[\\/?*[\]:]/g, '-').slice(0, 31),
    columns: sheet.columns,
    data: sheet.rows.map((row) => row.map(toWriteExcelCell)),
  }));

  await writeXlsxFile(payload, { worker: false }).toFile(filename);
}

function escapeCsvCellForExport(value: string | number): string {
  const str =
    typeof value === 'string'
      ? value === '-'
        ? '-' // Preserve literal empty-cell dash fallback without prefixing an apostrophe.
        : sanitizeSpreadsheetFormulaForExport(value)
      : String(value);

  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Menserialisasi header dan baris data ke teks CSV ber-UTF-8 BOM sesuai RFC 4180
 * dengan pemisah baris CRLF (\r\n) dan netralisasi formula injection pada nilai string.
 */
export function serializeCsvForExport(
  headers: string[],
  rows: Array<Array<string | number>>
): string {
  const lines = [
    headers.map(escapeCsvCellForExport).join(','),
    ...rows.map((row) => row.map(escapeCsvCellForExport).join(',')),
  ];
  return `\uFEFF${lines.join('\r\n')}`;
}

/**
 * Memicu unduhan file CSV ber-UTF-8 BOM di browser dengan ekstensi .csv.
 */
export function downloadCsvFile(
  headers: string[],
  rows: Array<Array<string | number>>,
  filename: string
): void {
  if (typeof window === 'undefined') return;

  const content = serializeCsvForExport(headers, rows);
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.setAttribute(
    'download',
    filename.endsWith('.csv') ? filename : `${filename}.csv`
  );
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Mengekspor baris gagal impor ke file CSV ber-UTF-8 BOM sesuai RFC 4180
 * dengan netralisasi formula injection pada nilai string.
 */
export function exportFailedRowsCsv(
  headers: string[],
  rows: Array<Array<string | number>>,
  filename: string
): void {
  downloadCsvFile(headers, rows, filename);
}
