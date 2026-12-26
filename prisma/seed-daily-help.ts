import { DailyHelpRole, VehicleType, type PrismaClient } from '@prisma/client';

// Fixed ids / tokens keep the seed idempotent.
const STAFF = [
  {
    id: '5eed0004-0000-4000-8000-000000000001',
    qrCodeToken: '5eed0005-0000-4000-8000-000000000001',
    fullName: 'Sunita',
    role: DailyHelpRole.MAID,
    pinCode: '482910',
    phone: '+919800000001',
  },
  {
    id: '5eed0004-0000-4000-8000-000000000002',
    qrCodeToken: '5eed0005-0000-4000-8000-000000000002',
    fullName: 'Ramesh',
    role: DailyHelpRole.COOK,
    pinCode: '193746',
    phone: '+919800000002',
  },
] as const;

const VEHICLES = [
  {
    flat: 'B-304',
    plateNumber: 'MH12AB1234',
    displayPlate: 'MH 12 AB 1234',
    vehicleType: VehicleType.FOUR_WHEELER,
    makeModel: 'Maruti Swift',
    stickerNumber: 'STK-0001',
  },
  {
    flat: 'A-101',
    plateNumber: 'MH12CD5678',
    displayPlate: 'MH 12 CD 5678',
    vehicleType: VehicleType.TWO_WHEELER,
    makeModel: 'Honda Activa',
    stickerNumber: 'STK-0002',
  },
] as const;

export async function seedDailyHelpAndVehicles(
  prisma: PrismaClient,
  flatByLabel: Map<string, string>,
): Promise<void> {
  const b304 = flatByLabel.get('B-304');
  if (!b304) {
    throw new Error('Seed flat B-304 missing');
  }
  for (const staff of STAFF) {
    await prisma.dailyHelpStaff.upsert({
      where: { id: staff.id },
      create: { ...staff },
      update: {},
    });
    await prisma.dailyHelpFlatLink.upsert({
      where: { staffId_flatId: { staffId: staff.id, flatId: b304 } },
      create: { staffId: staff.id, flatId: b304 },
      update: {},
    });
  }
  for (const { flat, ...vehicle } of VEHICLES) {
    const flatId = flatByLabel.get(flat);
    if (!flatId) {
      throw new Error(`Seed flat ${flat} missing`);
    }
    await prisma.vehicle.upsert({
      where: { plateNumber: vehicle.plateNumber },
      create: { ...vehicle, flatId },
      update: {},
    });
  }
}
