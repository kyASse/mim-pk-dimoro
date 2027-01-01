import type { RawSpreadsheetCell } from './spreadsheet';
import type { ImportFieldDefinition } from './types';

type MatchStage = 'exact_label' | 'exact_alias' | 'token';

interface HeaderMatchCandidate {
  fieldKey: string;
  fieldIndex: number;
  required: boolean;
  colIdx: number;
  stage: MatchStage;
  score: number;
}

/**
 * Menormalkan teks header kolom untuk pencocokan fleksibel antar format spreadsheet.
 */
export function normalizeHeaderToken(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const GENERIC_HEADER_TOKENS = new Set([
  'nama',
  'nomor',
  'tanggal',
  'tgl',
  'tahun',
  'thn',
  'status',
  'tempat',
  'alamat',
  'masuk',
  'lahir',
  'siswa',
  'peserta',
  'orang',
  'tua',
  'ortu',
  'kelas',
  'kode',
  'data',
  'keterangan',
  'pendaftaran',
]);

function hasNonGenericToken(tokens: string[]): boolean {
  return tokens.some((token) => !GENERIC_HEADER_TOKENS.has(token));
}

function scoreTokenMatch(normalizedHeader: string, normalizedTarget: string): number {
  if (!normalizedHeader || !normalizedTarget) {
    return 0;
  }

  const joinedHeader = normalizedHeader.replace(/\s+/g, '');
  const joinedTarget = normalizedTarget.replace(/\s+/g, '');
  if (
    joinedHeader.length >= 3 &&
    joinedTarget.length >= 3 &&
    joinedHeader === joinedTarget
  ) {
    return 320;
  }

  const headerTokens = normalizedHeader.split(' ').filter((t) => t.length >= 3);
  const targetTokens = normalizedTarget.split(' ').filter((t) => t.length >= 3);

  if (headerTokens.length > 0 && targetTokens.length > 0) {
    const headerSet = new Set(headerTokens);
    const sharedTokens = targetTokens.filter((token) => headerSet.has(token));

    if (sharedTokens.length > 0 && hasNonGenericToken(sharedTokens)) {
      const unionSize = new Set([...headerTokens, ...targetTokens]).size;
      const allTargetMatched = sharedTokens.length === targetTokens.length;
      const base = allTargetMatched ? 200 : 100;
      return base + (sharedTokens.length / unionSize) * 100;
    }
  }

  if (
    normalizedTarget.length >= 4 &&
    normalizedHeader.length >= 4 &&
    (normalizedHeader.includes(normalizedTarget) ||
      normalizedTarget.includes(normalizedHeader))
  ) {
    const shorter =
      normalizedHeader.length <= normalizedTarget.length
        ? normalizedHeader
        : normalizedTarget;
    const shorterTokens = shorter.split(' ').filter((t) => t.length >= 3);
    if (!hasNonGenericToken(shorterTokens)) {
      return 0;
    }

    const ratio =
      Math.min(normalizedHeader.length, normalizedTarget.length) /
      Math.max(normalizedHeader.length, normalizedTarget.length);
    return 80 + ratio * 60;
  }

  return 0;
}

function evaluateFieldHeaderMatch(
  normalizedHeader: string,
  field: ImportFieldDefinition,
  fieldIndex: number,
  colIdx: number
): HeaderMatchCandidate | null {
  if (!normalizedHeader) {
    return null;
  }

  const requiredBonus = field.required ? 25 : 0;
  const normalizedLabel = normalizeHeaderToken(field.label);

  if (normalizedLabel && normalizedHeader === normalizedLabel) {
    return {
      fieldKey: field.key,
      fieldIndex,
      required: field.required,
      colIdx,
      stage: 'exact_label',
      score: 1000 + requiredBonus,
    };
  }

  for (const alias of field.aliases) {
    const normalizedAlias = normalizeHeaderToken(alias);
    if (normalizedAlias && normalizedHeader === normalizedAlias) {
      return {
        fieldKey: field.key,
        fieldIndex,
        required: field.required,
        colIdx,
        stage: 'exact_alias',
        score: 500 + requiredBonus,
      };
    }
  }

  let bestTokenScore = scoreTokenMatch(normalizedHeader, normalizedLabel);
  for (const alias of field.aliases) {
    const candidateScore = scoreTokenMatch(
      normalizedHeader,
      normalizeHeaderToken(alias)
    );
    if (candidateScore > bestTokenScore) {
      bestTokenScore = candidateScore;
    }
  }

  if (bestTokenScore > 0) {
    return {
      fieldKey: field.key,
      fieldIndex,
      required: field.required,
      colIdx,
      stage: 'token',
      score: bestTokenScore + requiredBonus,
    };
  }

  return null;
}

function computeBestAssignments(
  headers: string[],
  fields: ImportFieldDefinition[]
): Map<string, HeaderMatchCandidate> {
  const normalizedHeaders = headers.map((h) => normalizeHeaderToken(h));
  const candidates: HeaderMatchCandidate[] = [];

  for (let fieldIndex = 0; fieldIndex < fields.length; fieldIndex += 1) {
    const field = fields[fieldIndex];
    for (let colIdx = 0; colIdx < normalizedHeaders.length; colIdx += 1) {
      const match = evaluateFieldHeaderMatch(
        normalizedHeaders[colIdx],
        field,
        fieldIndex,
        colIdx
      );
      if (match) {
        candidates.push(match);
      }
    }
  }

  candidates.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.required !== b.required) return a.required ? -1 : 1;
    if (a.fieldIndex !== b.fieldIndex) return a.fieldIndex - b.fieldIndex;
    return a.colIdx - b.colIdx;
  });

  const assignments = new Map<string, HeaderMatchCandidate>();
  const usedCols = new Set<number>();

  for (const candidate of candidates) {
    if (assignments.has(candidate.fieldKey) || usedCols.has(candidate.colIdx)) {
      continue;
    }
    assignments.set(candidate.fieldKey, candidate);
    usedCols.add(candidate.colIdx);
  }

  return assignments;
}

/**
 * Memindai hingga maxScanRows baris pertama untuk menemukan baris header tabel
 * di bawah baris kop/judul/kosong (seperti ekspor EMIS).
 */
export function detectHeaderRow(
  matrix: RawSpreadsheetCell[][],
  fields: ImportFieldDefinition[],
  maxScanRows = 15
): { headerRowIndex: number; confidence: number; headers: string[] } {
  if (matrix.length === 0 || maxScanRows <= 0) {
    return { headerRowIndex: 0, confidence: 0, headers: [] };
  }

  const scanLimit = Math.min(matrix.length, maxScanRows);
  const requiredFieldsCount = fields.filter((f) => f.required).length;

  let bestRowIndex = 0;
  let bestRowScore = -1;
  let bestConfidence = 0;
  let bestHeaders: string[] = [];
  let firstNonEmptyRowIndex: number | null = null;
  let firstNonEmptyHeaders: string[] = [];

  for (let rowIdx = 0; rowIdx < scanLimit; rowIdx += 1) {
    const rawRow = matrix[rowIdx] ?? [];
    const headers = rawRow.map((cell) =>
      cell === null || cell === undefined ? '' : String(cell).trim()
    );
    const nonEmptyCount = headers.filter((h) => h !== '').length;

    if (nonEmptyCount > 0 && firstNonEmptyRowIndex === null) {
      firstNonEmptyRowIndex = rowIdx;
      firstNonEmptyHeaders = headers;
    }

    if (nonEmptyCount < 2 && fields.length > 1) {
      continue;
    }

    const assignments = computeBestAssignments(headers, fields);
    if (assignments.size === 0) {
      continue;
    }

    let rowScore = 0;
    let matchedRequired = 0;

    for (const match of assignments.values()) {
      if (match.required) {
        matchedRequired += 1;
      }

      if (match.stage === 'exact_label') {
        rowScore += match.required ? 4 : 2;
      } else if (match.stage === 'exact_alias') {
        rowScore += match.required ? 3 : 1.5;
      } else {
        rowScore += match.required ? 1.5 : 0.75;
      }
    }

    if (rowScore > bestRowScore) {
      bestRowScore = rowScore;
      bestRowIndex = rowIdx;
      bestHeaders = headers;

      const columnPrecision = assignments.size / Math.max(nonEmptyCount, 1);
      const fieldRecall = assignments.size / Math.max(fields.length, 1);
      const requiredCoverage =
        requiredFieldsCount > 0 ? matchedRequired / requiredFieldsCount : 1;

      bestConfidence = Math.min(
        1,
        Number(
          (
            0.45 * columnPrecision +
            0.3 * requiredCoverage +
            0.25 * Math.min(1, fieldRecall * 1.5)
          ).toFixed(2)
        )
      );
    }
  }

  if (bestRowScore <= 0) {
    return {
      headerRowIndex: firstNonEmptyRowIndex ?? 0,
      confidence: 0,
      headers: firstNonEmptyHeaders,
    };
  }

  return {
    headerRowIndex: bestRowIndex,
    confidence: bestConfidence,
    headers: bestHeaders,
  };
}

/**
 * Memetakan indeks kolom sumber ke field target melalui 3 tahap:
 * exact normalized label -> exact normalized alias -> safe token/substring (panjang >= 3).
 * Satu kolom sumber tidak pernah dipetakan ke lebih dari satu field target.
 */
export function autoMapHeaders(
  headers: string[],
  fields: ImportFieldDefinition[]
): Record<string, number | null> {
  const assignments = computeBestAssignments(headers, fields);
  const result: Record<string, number | null> = {};

  for (const field of fields) {
    result[field.key] = assignments.get(field.key)?.colIdx ?? null;
  }

  return result;
}
