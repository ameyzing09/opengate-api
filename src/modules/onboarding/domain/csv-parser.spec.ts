import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { neutralizeCsvFormula, parseCsvTable } from './csv-parser.js';
import { previewResidentRows } from './resident-import.preview.js';

describe('CSV parser and formula neutralization', () => {
  it('prefixes leading formula characters so stored cells cannot execute', () => {
    expect(neutralizeCsvFormula('=CMD()')).toBe("'=CMD()");
    expect(neutralizeCsvFormula('+1234')).toBe("'+1234");
    expect(neutralizeCsvFormula('-2+3')).toBe("'-2+3");
    expect(neutralizeCsvFormula('@SUM(A1)')).toBe("'@SUM(A1)");
    expect(neutralizeCsvFormula('Ravi')).toBe('Ravi');
  });

  it('parses UTF-8 CSV headers and quoted commas', () => {
    const table = parseCsvTable(
      'wing,flatNumber,primaryName\nB,304,"Ravi, Kumar"\n',
    );
    expect(table.headers).toEqual(['wing', 'flatNumber', 'primaryName']);
    expect(table.rows[0]?.primaryName).toBe('Ravi, Kumar');
  });

  it('rejects more than 2000 data rows', () => {
    const lines = ['wing,flatNumber,primaryName,phone,email,residentType,occupancyStatus,vehiclePlates'];
    for (let i = 0; i < 2001; i += 1) {
      lines.push(`A,${i},Name,9876543210,,OWNER,OCCUPIED,`);
    }
    expect(() => parseCsvTable(lines.join('\n'))).toThrow(BadRequestException);
  });
});

describe('resident import dry-run', () => {
  const header =
    'wing,flatNumber,occupancyStatus,primaryName,phone,email,residentType,vehiclePlates';

  it('writes nothing conceptually: preview reports row errors without throwing', () => {
    const csv = `${header}\nB,304,OCCUPIED,Ravi,,,OWNER,\nA,,VACANT,X,9876543210,,OWNER,`;
    const preview = previewResidentRows(parseCsvTable(csv));
    expect(preview.validCount).toBe(0);
    expect(preview.errorCount).toBe(2);
    expect(preview.rowErrors[0]?.message).toMatch(/phone or email/i);
    expect(preview.rowErrors[1]?.row).toBe(3);
  });

  it('accepts a valid owner row and neutralizes formula names', () => {
    const csv = `${header}\nB,304,OCCUPIED,=HACK,9876543210,,OWNER,MH12AB1234`;
    const preview = previewResidentRows(parseCsvTable(csv));
    expect(preview.validCount).toBe(1);
    expect(preview.errorCount).toBe(0);
    expect(preview.validRows[0]?.primaryName).toBe("'=HACK");
  });
});
