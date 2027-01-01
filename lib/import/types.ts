export interface ImportFieldDefinition {
  key: string;
  label: string;
  required: boolean;
  description: string;
  aliases: string[];
  exampleValues: [string, string];
  formatHint?: string;
}

export type ImportRowStatus = 'valid' | 'duplicate' | 'error';

export type DuplicateStrategy = 'skip' | 'update';

export interface DryRunRowResult<T> {
  rowNumber: number;
  status: ImportRowStatus;
  data: T;
  duplicateKey?: string;
  duplicateReason?: string;
  existingId?: string;
  errors: string[];
  warnings: string[];
  rawSnapshot: Record<string, string>;
}

export interface DryRunResponse<T, TMeta = Record<string, unknown>> {
  rows: DryRunRowResult<T>[];
  summary: {
    total: number;
    valid: number;
    duplicate: number;
    error: number;
  };
  meta?: TMeta;
}

export interface BatchCommitRowFailure {
  rowNumber: number;
  identifier: string;
  reason: string;
  rawSnapshot?: Record<string, string>;
}

export interface BatchCommitChunkResult {
  inserted: number;
  updated: number;
  skipped: number;
  failedRows: BatchCommitRowFailure[];
}

export interface ImportModuleConfig<TFieldKey extends string = string> {
  moduleId: string;
  title: string;
  templateFilename: string;
  sheetName: string;
  guideNotes: string[];
  fields: Array<ImportFieldDefinition & { key: TFieldKey }>;
  maxRows?: number;
  chunkSize?: number;
}
