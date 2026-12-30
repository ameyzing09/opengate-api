export type StructurePattern = 'FLOOR_UNIT' | 'SEQUENTIAL';

export type StructureInput = {
  wings: string[];
  startFloor: number;
  endFloor: number;
  flatsPerFloor: number;
  pattern: StructurePattern;
  skipFloors?: number[];
  excludeFlats?: string[];
};

export type GeneratedFlat = { wing: string; flatNumber: string };

export function generateFlatStructure(input: StructureInput): GeneratedFlat[] {
  const skip = new Set(input.skipFloors ?? []);
  const excluded = new Set(
    (input.excludeFlats ?? []).map((value) => value.trim().toUpperCase()),
  );
  const flats: GeneratedFlat[] = [];
  let sequential = 1;
  for (const wing of input.wings) {
    const normalizedWing = wing.trim().toUpperCase();
    for (let floor = input.startFloor; floor <= input.endFloor; floor += 1) {
      if (skip.has(floor)) {
        sequential += input.pattern === 'SEQUENTIAL' ? input.flatsPerFloor : 0;
        continue;
      }
      for (let unit = 1; unit <= input.flatsPerFloor; unit += 1) {
        const flatNumber =
          input.pattern === 'FLOOR_UNIT'
            ? floorUnitNumber(floor, unit, input.flatsPerFloor)
            : String(sequential);
        sequential += 1;
        if (isExcluded(excluded, normalizedWing, flatNumber)) {
          continue;
        }
        flats.push({ wing: normalizedWing, flatNumber });
      }
    }
  }
  return flats;
}

function floorUnitNumber(
  floor: number,
  unit: number,
  flatsPerFloor: number,
): string {
  const width = Math.max(2, String(flatsPerFloor).length);
  return `${floor}${String(unit).padStart(width, '0')}`;
}

function isExcluded(
  excluded: Set<string>,
  wing: string,
  flatNumber: string,
): boolean {
  return (
    excluded.has(flatNumber.toUpperCase()) ||
    excluded.has(`${wing}-${flatNumber}`.toUpperCase())
  );
}
