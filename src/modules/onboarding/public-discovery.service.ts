import {
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { minMobileVersion } from './onboarding.constants.js';
import { OnboardingFlatRepository } from './onboarding-flat.repository.js';
import { SocietyConfigRepository } from './society-config.repository.js';
import type {
  FlatStructureWingDto,
  SocietyInfoDto,
} from './onboarding.types.js';

@Injectable()
export class PublicDiscoveryService {
  constructor(
    private readonly config: SocietyConfigRepository,
    private readonly flats: OnboardingFlatRepository,
  ) {}

  async societyInfo(): Promise<SocietyInfoDto> {
    const row = await this.config.find();
    const userCount = await this.config.countUsers();
    const seededWithoutConfig = !row && userCount > 0;
    const isBootstrapped = Boolean(row?.isBootstrapped) || seededWithoutConfig;
    const dto: SocietyInfoDto = {
      isBootstrapped,
      defaultLocale: row?.defaultLocale ?? 'en',
      minMobileVersion: minMobileVersion(),
      selfRegistrationEnabled: row?.selfRegistrationEnabled ?? true,
    };
    if (isBootstrapped && row) {
      dto.societyName = row.societyName;
      dto.societyCode = row.societyCode;
    }
    return dto;
  }

  async flatsStructure(societyCode: string): Promise<FlatStructureWingDto[]> {
    const row = await this.config.find();
    const info = await this.societyInfo();
    if (
      !info.isBootstrapped ||
      !info.selfRegistrationEnabled ||
      !row ||
      row.societyCode !== societyCode
    ) {
      throw new ForbiddenException({
        code: 'SELF_REGISTRATION_DISABLED',
        message: 'Flat structure is not available',
      });
    }
    return groupWings(await this.flats.listStructure());
  }
}

function groupWings(
  rows: Array<{ wing: string; flatNumber: string }>,
): FlatStructureWingDto[] {
  const map = new Map<string, string[]>();
  for (const row of rows) {
    const list = map.get(row.wing) ?? [];
    list.push(row.flatNumber);
    map.set(row.wing, list);
  }
  return [...map.entries()].map(([wing, flatNumbers]) => ({
    wing,
    flatNumbers,
  }));
}
