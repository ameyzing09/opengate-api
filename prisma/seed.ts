import { NoticeCategory, PrismaClient, Role } from '@prisma/client';
import bcrypt from 'bcrypt';
import { seedDailyHelpAndVehicles } from './seed-daily-help.js';
import { seedDirectoryAndKyc } from './seed-directory-kyc.js';
import { seedGovernanceVendorsLedger } from './seed-governance-ledger.js';
import { seedHelpdeskAndAmenities } from './seed-helpdesk-amenities.js';

const prisma = new PrismaClient();

const SEED_PASSWORD = 'Test@1234';
const DAY_MS = 24 * 60 * 60 * 1000;

// Fixed ids keep the seed idempotent.
const NOTICE_WELCOME_ID = '5eed0001-0000-4000-8000-000000000001';
const NOTICE_WATER_ID = '5eed0001-0000-4000-8000-000000000002';
const POLL_ID = '5eed0002-0000-4000-8000-000000000001';
const POLL_OPTIONS = [
  { id: '5eed0003-0000-4000-8000-000000000001', label: 'Yes' },
  { id: '5eed0003-0000-4000-8000-000000000002', label: 'No' },
  { id: '5eed0003-0000-4000-8000-000000000003', label: 'Need more information' },
] as const;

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
    {
      email: 'resident-b304@opengate.local',
      displayName: 'Resident B-304',
      role: Role.RESIDENT,
      flatId: flatByLabel.get('B-304'),
    },
    {
      email: 'resident-a101@opengate.local',
      displayName: 'Resident A-101',
      role: Role.RESIDENT,
      flatId: flatByLabel.get('A-101'),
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

  await prisma.societyConfig.upsert({
    where: { id: 'default' },
    create: {
      id: 'default',
      societyName: 'OpenGate Demo Residency',
      societyCode: 'OPENGATE1',
      publicBaseUrl: 'http://localhost:8080',
      defaultLocale: 'en',
      gateNames: ['Main Gate'],
      selfRegistrationEnabled: true,
      isBootstrapped: true,
      bootstrappedAt: new Date(),
    },
    update: {
      societyName: 'OpenGate Demo Residency',
      societyCode: 'OPENGATE1',
      publicBaseUrl: 'http://localhost:8080',
      isBootstrapped: true,
    },
  });
  await seedCommunity();
  await seedDailyHelpAndVehicles(prisma, flatByLabel);
  await seedHelpdeskAndAmenities(prisma, flatByLabel);
  await seedDirectoryAndKyc(prisma, flatByLabel);
  await seedGovernanceVendorsLedger(prisma, flatByLabel);
}

async function seedCommunity(): Promise<void> {
  const chairman = await prisma.user.findUniqueOrThrow({
    where: { email: 'chairman@opengate.local' },
  });
  const notices = [
    {
      id: NOTICE_WELCOME_ID,
      title: 'Welcome to OpenGate',
      body: 'Use the app to approve visitors, create guest passes and follow society updates.',
      category: NoticeCategory.GENERAL,
      isPinned: true,
    },
    {
      id: NOTICE_WATER_ID,
      title: 'Water tank cleaning on Sunday',
      body: 'Water supply will be paused from 10:00 to 14:00 for tank cleaning.',
      category: NoticeCategory.MAINTENANCE,
      isPinned: false,
    },
  ];
  for (const notice of notices) {
    await prisma.notice.upsert({
      where: { id: notice.id },
      create: { ...notice, createdByUserId: chairman.id },
      update: {},
    });
  }

  await prisma.poll.upsert({
    where: { id: POLL_ID },
    create: {
      id: POLL_ID,
      question: 'Install solar panels on the clubhouse roof?',
      description: 'One vote per flat. Voting closes in one year (seed data).',
      closesAt: new Date(Date.now() + 365 * DAY_MS),
      createdByUserId: chairman.id,
    },
    update: {},
  });
  for (const [sortOrder, option] of POLL_OPTIONS.entries()) {
    await prisma.pollOption.upsert({
      where: { id: option.id },
      create: { id: option.id, pollId: POLL_ID, label: option.label, sortOrder },
      update: {},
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