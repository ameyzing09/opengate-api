import { describe, expect, it } from 'vitest';
import { generateFlatStructure } from './structure-generator.js';

describe('flat structure generator', () => {
  it('builds FLOOR_UNIT numbers and skips requested floors', () => {
    const flats = generateFlatStructure({
      wings: ['A', 'B'],
      startFloor: 1,
      endFloor: 3,
      flatsPerFloor: 2,
      pattern: 'FLOOR_UNIT',
      skipFloors: [2],
    });
    expect(flats).toEqual([
      { wing: 'A', flatNumber: '101' },
      { wing: 'A', flatNumber: '102' },
      { wing: 'A', flatNumber: '301' },
      { wing: 'A', flatNumber: '302' },
      { wing: 'B', flatNumber: '101' },
      { wing: 'B', flatNumber: '102' },
      { wing: 'B', flatNumber: '301' },
      { wing: 'B', flatNumber: '302' },
    ]);
  });

  it('builds SEQUENTIAL numbers and excludes named flats', () => {
    const flats = generateFlatStructure({
      wings: ['C'],
      startFloor: 1,
      endFloor: 2,
      flatsPerFloor: 2,
      pattern: 'SEQUENTIAL',
      excludeFlats: ['C-2', '3'],
    });
    expect(flats).toEqual([
      { wing: 'C', flatNumber: '1' },
      { wing: 'C', flatNumber: '4' },
    ]);
  });
});
