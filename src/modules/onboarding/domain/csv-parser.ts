import { BadRequestException } from '@nestjs/common';

export const MAX_CSV_ROWS = 2000;

export type CsvTable = {
  headers: string[];
  rows: Array<Record<string, string>>;
};

const FORMULA_PREFIX = /^[=+\-@]/;

export function neutralizeCsvFormula(value: string): string {
  const trimmed = value.trim();
  if (FORMULA_PREFIX.test(trimmed)) {
    return `'${trimmed}`;
  }
  return trimmed;
}

export function parseCsvTable(text: string): CsvTable {
  const records = splitCsvRecords(text.replace(/^\uFEFF/, ''));
  if (records.length === 0) {
    throw new BadRequestException({
      code: 'CSV_EMPTY',
      message: 'CSV is empty',
    });
  }
  const headers = records[0].map((cell) => cell.trim());
  const data = records.slice(1).filter((row) => row.some((cell) => cell.trim()));
  if (data.length > MAX_CSV_ROWS) {
    throw new BadRequestException({
      code: 'CSV_TOO_MANY_ROWS',
      message: `CSV exceeds ${MAX_CSV_ROWS} rows`,
    });
  }
  return {
    headers,
    rows: data.map((cells) => toRow(headers, cells)),
  };
}

function toRow(headers: string[], cells: string[]): Record<string, string> {
  const row: Record<string, string> = {};
  for (let i = 0; i < headers.length; i += 1) {
    const key = headers[i];
    if (!key) {
      continue;
    }
    row[key] = neutralizeCsvFormula(cells[i] ?? '');
  }
  return row;
}

function splitCsvRecords(text: string): string[][] {
  const records: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i] ?? '';
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }
    const next = consumeCsvChar(ch, cell, row, records);
    cell = next.cell;
    row = next.row;
    if (ch === '"') {
      inQuotes = true;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    records.push(row);
  }
  return records;
}

function consumeCsvChar(
  ch: string,
  cell: string,
  row: string[],
  records: string[][],
): { cell: string; row: string[] } {
  if (ch === '"') {
    return { cell, row };
  }
  if (ch === ',') {
    row.push(cell);
    return { cell: '', row };
  }
  if (ch === '\n') {
    row.push(cell);
    records.push(row);
    return { cell: '', row: [] };
  }
  if (ch !== '\r') {
    return { cell: cell + ch, row };
  }
  return { cell, row };
}
