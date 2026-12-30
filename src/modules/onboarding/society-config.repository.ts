import { Injectable } from '@nestjs/common';
import type { SocietyConfig } from '@prisma/client';
import { BaseRepository } from '../../infrastructure/database/base.repository.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { SOCIETY_CONFIG_ID } from './onboarding.constants.js';
import type { OnboardingDb } from './onboarding-db.js';
import type { SocietyConfigRecord } from './onboarding.types.js';

function toRecord(row: SocietyConfig): SocietyConfigRecord {
  return {
    id: row.id,
    societyName: row.societyName,
    societyCode: row.societyCode,
    registrationNumber: row.registrationNumber,
    address: row.address,
    publicBaseUrl: row.publicBaseUrl,
    defaultLocale: row.defaultLocale,
    gateNames: row.gateNames,
    selfRegistrationEnabled: row.selfRegistrationEnabled,
    isBootstrapped: row.isBootstrapped,
    bootstrappedAt: row.bootstrappedAt,
    bootstrappedByUserId: row.bootstrappedByUserId,
  };
}

@Injectable()
export class SocietyConfigRepository extends BaseRepository {
  constructor(prisma: PrismaService) {
    super(prisma);
  }

  db(): PrismaService {
    return this.prisma;
  }

  async find(client: OnboardingDb = this.prisma): Promise<SocietyConfigRecord | null> {
    const row = await client.societyConfig.findUnique({
      where: { id: SOCIETY_CONFIG_ID },
    });
    return row ? toRecord(row) : null;
  }

  async countUsers(client: OnboardingDb = this.prisma): Promise<number> {
    return client.user.count();
  }

  async create(
    data: Omit<SocietyConfigRecord, 'id' | 'bootstrappedAt'> & {
      bootstrappedAt: Date;
    },
    client: OnboardingDb,
  ): Promise<SocietyConfigRecord> {
    const row = await client.societyConfig.create({
      data: {
        id: SOCIETY_CONFIG_ID,
        societyName: data.societyName,
        societyCode: data.societyCode,
        registrationNumber: data.registrationNumber,
        address: data.address,
        publicBaseUrl: data.publicBaseUrl,
        defaultLocale: data.defaultLocale,
        gateNames: data.gateNames,
        selfRegistrationEnabled: data.selfRegistrationEnabled,
        isBootstrapped: true,
        bootstrappedAt: data.bootstrappedAt,
        bootstrappedByUserId: data.bootstrappedByUserId,
      },
    });
    return toRecord(row);
  }
}
