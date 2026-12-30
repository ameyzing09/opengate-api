import { DailyHelpRole } from '../../../common/enums/daily-help.enum.js';
import { tryNormalizePhone } from '../../../common/domain/identifier-normalizer.js';
import type { CsvTable } from './csv-parser.js';
import type { ImportPreview } from './resident-import.preview.js';

export type DailyHelpImportRow = {
  row: number;
  fullName: string;
  role: DailyHelpRole;
  phone: string | null;
  wing: string;
  flatNumber: string;
};

const REQUIRED = ['fullName', 'role', 'phone', 'wing', 'flatNumber'] as const;
const ROLES = new Set<string>(Object.values(DailyHelpRole));

export function previewDailyHelpRows(
  table: CsvTable,
): ImportPreview<DailyHelpImportRow> {
  const missing = REQUIRED.filter((col) => !table.headers.includes(col));
  if (missing.length > 0) {
    return {
      validCount: 0,
      errorCount: 1,
      warnings: [],
      rowErrors: [{ row: 1, message: `Missing columns: ${missing.join(', ')}` }],
      validRows: [],
    };
  }
  const validRows: DailyHelpImportRow[] = [];
  const rowErrors: Array<{ row: number; message: string }> = [];
  table.rows.forEach((raw, index) => {
    const parsed = parseRow(raw, index + 2);
    if ('error' in parsed) {
      rowErrors.push(parsed.error);
      return;
    }
    validRows.push(parsed.row);
  });
  return {
    validCount: validRows.length,
    errorCount: rowErrors.length,
    warnings: [],
    rowErrors,
    validRows,
  };
}

function parseRow(
  raw: Record<string, string>,
  row: number,
): { row: DailyHelpImportRow } | { error: { row: number; message: string } } {
  const fullName = (raw.fullName ?? '').trim();
  const role = (raw.role ?? '').trim().toUpperCase();
  const wing = (raw.wing ?? '').trim().toUpperCase();
  const flatNumber = (raw.flatNumber ?? '').trim();
  if (!fullName || !wing || !flatNumber) {
    return { error: { row, message: 'fullName, wing and flatNumber are required' } };
  }
  if (!ROLES.has(role)) {
    return { error: { row, message: 'role is invalid' } };
  }
  const phoneRaw = (raw.phone ?? '').trim();
  const phone = phoneRaw ? tryNormalizePhone(phoneRaw) : null;
  if (phoneRaw && !phone) {
    return { error: { row, message: 'Invalid phone' } };
  }
  return {
    row: {
      row,
      fullName,
      role: role as DailyHelpRole,
      phone,
      wing,
      flatNumber,
    },
  };
}
