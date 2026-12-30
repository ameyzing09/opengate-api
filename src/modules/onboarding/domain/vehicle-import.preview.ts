import { VehicleType } from '../../../common/enums/vehicle-type.enum.js';
import { normalizePlate } from '../../vehicles/plate.util.js';
import type { CsvTable } from './csv-parser.js';
import type { ImportPreview } from './resident-import.preview.js';

export type VehicleImportRow = {
  row: number;
  wing: string;
  flatNumber: string;
  plateNumber: string;
  vehicleType: VehicleType;
  makeModel: string | null;
  stickerNumber: string | null;
};

const REQUIRED = [
  'wing',
  'flatNumber',
  'plateNumber',
  'vehicleType',
  'makeModel',
  'stickerNumber',
] as const;
const TYPES = new Set<string>(Object.values(VehicleType));

export function previewVehicleRows(
  table: CsvTable,
): ImportPreview<VehicleImportRow> {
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
  const validRows: VehicleImportRow[] = [];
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
): { row: VehicleImportRow } | { error: { row: number; message: string } } {
  const wing = (raw.wing ?? '').trim().toUpperCase();
  const flatNumber = (raw.flatNumber ?? '').trim();
  const plate = normalizePlate(raw.plateNumber ?? '');
  const vehicleType = (raw.vehicleType ?? '').trim().toUpperCase();
  if (!wing || !flatNumber || plate.length < 4) {
    return { error: { row, message: 'wing, flatNumber and plateNumber are required' } };
  }
  if (!TYPES.has(vehicleType)) {
    return { error: { row, message: 'vehicleType is invalid' } };
  }
  const sticker = (raw.stickerNumber ?? '').trim();
  const makeModel = (raw.makeModel ?? '').trim();
  return {
    row: {
      row,
      wing,
      flatNumber,
      plateNumber: plate,
      vehicleType: vehicleType as VehicleType,
      makeModel: makeModel.length > 0 ? makeModel : null,
      stickerNumber: sticker.length > 0 ? sticker : null,
    },
  };
}
