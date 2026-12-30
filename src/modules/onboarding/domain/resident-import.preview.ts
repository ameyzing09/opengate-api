import { OccupancyStatus } from '../../../common/enums/occupancy-status.enum.js';
import { tryNormalizePhone } from '../../../common/domain/identifier-normalizer.js';
import type { CsvTable } from './csv-parser.js';

export type ResidentImportRow = {
  row: number;
  wing: string;
  flatNumber: string;
  occupancyStatus: OccupancyStatus;
  primaryName: string;
  phone: string | null;
  email: string | null;
  residentType: 'OWNER' | 'TENANT';
  vehiclePlates: string[];
};

export type ImportPreview<T> = {
  validCount: number;
  errorCount: number;
  warnings: string[];
  rowErrors: Array<{ row: number; message: string }>;
  validRows: T[];
};

const REQUIRED = [
  'wing',
  'flatNumber',
  'occupancyStatus',
  'primaryName',
  'phone',
  'email',
  'residentType',
  'vehiclePlates',
] as const;

export function previewResidentRows(table: CsvTable): ImportPreview<ResidentImportRow> {
  const missing = REQUIRED.filter((col) => !table.headers.includes(col));
  if (missing.length > 0) {
    return emptyPreview(`Missing columns: ${missing.join(', ')}`);
  }
  const validRows: ResidentImportRow[] = [];
  const rowErrors: Array<{ row: number; message: string }> = [];
  const warnings: string[] = [];
  table.rows.forEach((raw, index) => {
    const parsed = parseResidentRow(raw, index + 2);
    if ('error' in parsed) {
      rowErrors.push(parsed.error);
      return;
    }
    if (!parsed.row.email) {
      warnings.push(`Row ${parsed.row.row}: phone-only contact`);
    }
    validRows.push(parsed.row);
  });
  return {
    validCount: validRows.length,
    errorCount: rowErrors.length,
    warnings,
    rowErrors,
    validRows,
  };
}

function emptyPreview(message: string): ImportPreview<ResidentImportRow> {
  return {
    validCount: 0,
    errorCount: 1,
    warnings: [],
    rowErrors: [{ row: 1, message }],
    validRows: [],
  };
}

function parseResidentRow(
  raw: Record<string, string>,
  row: number,
): { row: ResidentImportRow } | { error: { row: number; message: string } } {
  const wing = (raw.wing ?? '').trim().toUpperCase();
  const flatNumber = (raw.flatNumber ?? '').trim();
  const primaryName = (raw.primaryName ?? '').trim();
  const occupancy = (raw.occupancyStatus ?? '').trim().toUpperCase();
  const residentType = (raw.residentType ?? '').trim().toUpperCase();
  if (!wing || !flatNumber || !primaryName) {
    return { error: { row, message: 'wing, flatNumber and primaryName are required' } };
  }
  if (occupancy !== 'OCCUPIED' && occupancy !== 'VACANT') {
    return { error: { row, message: 'occupancyStatus must be OCCUPIED or VACANT' } };
  }
  if (residentType !== 'OWNER' && residentType !== 'TENANT') {
    return { error: { row, message: 'residentType must be OWNER or TENANT' } };
  }
  const contact = parseContact(raw.phone ?? '', raw.email ?? '');
  if ('error' in contact) {
    return { error: { row, message: contact.error } };
  }
  return {
    row: toResidentRow(
      row,
      wing,
      flatNumber,
      occupancy,
      primaryName,
      residentType,
      contact,
      raw,
    ),
  };
}

function toResidentRow(
  row: number,
  wing: string,
  flatNumber: string,
  occupancy: string,
  primaryName: string,
  residentType: 'OWNER' | 'TENANT',
  contact: { phone: string | null; email: string | null },
  raw: Record<string, string>,
): ResidentImportRow {
  return {
    row,
    wing,
    flatNumber,
    occupancyStatus: occupancy as OccupancyStatus,
    primaryName,
    phone: contact.phone,
    email: contact.email,
    residentType,
    vehiclePlates: splitPlates(raw.vehiclePlates ?? ''),
  };
}

function parseContact(
  phoneRaw: string,
  emailRaw: string,
): { phone: string | null; email: string | null } | { error: string } {
  const phone = phoneRaw.trim() ? tryNormalizePhone(phoneRaw) : null;
  const email = emailRaw.trim() ? emailRaw.trim().toLowerCase() : null;
  if (phoneRaw.trim() && !phone) {
    return { error: 'Invalid phone' };
  }
  if (email && !email.includes('@')) {
    return { error: 'Invalid email' };
  }
  if (!phone && !email) {
    return { error: 'phone or email is required' };
  }
  return { phone, email };
}

function splitPlates(raw: string): string[] {
  return raw
    .split(/[;,]/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}
