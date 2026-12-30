import type { Prisma } from '@prisma/client';
import type { PrismaService } from '../../infrastructure/database/prisma.service.js';

export type OnboardingDb = PrismaService | Prisma.TransactionClient;
