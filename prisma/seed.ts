import { PrismaClient, Role } from '@prisma/client';
import bcrypt from 'bcrypt';

const prisma = new PrismaClient();

const SEED_PASSWORD = 'Test@1234';

async function main(): Promise<void> {
  const passwordHash = await bcrypt.hash(SEED_PASSWORD, 10);

  const flats = await Promise.all(
    [
      { wing: 'A', flatNumber: '101' },
      { wing: 'B', flatNumber: '304' },
      { wing: 'C', flatNumber: '202' },
    ].map((flat) =>
      prisma.flat.upsert({
        where: {
          wing_flatNumber: { wing: flat.wing, flatNumber: flat.flatNumber },
        },
        create: flat,
        update: {},
      }),
    ),
  );

  const flatByLabel = new Map(
    flats.map((f) => [`${f.wing}-${f.flatNumber}`, f.id]),
  );

  const users = [
    {
      email: 'chairman@opengate.local',
      displayName: 'Chairman Seed',
      role: Role.CHAIRMAN,
      flatId: flatByLabel.get('A-101'),
    },
    {
      email: 'secretary@opengate.local',
      displayName: 'Secretary Seed',
      role: Role.SECRETARY,
      flatId: flatByLabel.get('C-202'),
    },
    {
      email: 'treasurer@opengate.local',
      displayName: 'Treasurer Seed',
      role: Role.TREASURER,
      flatId: flatByLabel.get('A-101'),
    },
    {
      email: 'guard@opengate.local',
      displayName: 'Guard Seed',
      role: Role.GUARD,
      flatId: null,
    },
    {
      email: 'resident@opengate.local',
      displayName: 'Resident B-304',
      role: Role.RESIDENT,
      flatId: flatByLabel.get('B-304'),
    },
  ] as const;

  for (const user of users) {
    await prisma.user.upsert({
      where: { email: user.email },
      create: {
        email: user.email,
        displayName: user.displayName,
        passwordHash,
        role: user.role,
        flatId: user.flatId ?? null,
        preferredLocale: 'en',
      },
      update: {
        displayName: user.displayName,
        passwordHash,
        role: user.role,
        flatId: user.flatId ?? null,
      },
    });
  }
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error: unknown) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });