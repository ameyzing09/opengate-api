import { Injectable, NotFoundException } from '@nestjs/common';
import { encodeSocietyQr } from './domain/onboarding-qr.js';
import { ImportRepository } from './import.repository.js';
import { OnboardingFlatRepository } from './onboarding-flat.repository.js';
import { OnboardingUserRepository } from './onboarding-user.repository.js';
import { RegistrationRepository } from './registration.repository.js';
import { SocietyConfigRepository } from './society-config.repository.js';

export type ReadinessDto = {
  totalFlats: number;
  activatedFlats: number;
  pendingRequests: number;
  activeGuards: number;
  dailyHelpCount: number;
  societyQrPayload: string;
  societyName: string;
  societyCode: string;
};

@Injectable()
export class ReadinessService {
  constructor(
    private readonly config: SocietyConfigRepository,
    private readonly flats: OnboardingFlatRepository,
    private readonly users: OnboardingUserRepository,
    private readonly requests: RegistrationRepository,
    private readonly imports: ImportRepository,
  ) {}

  async get(): Promise<ReadinessDto> {
    const society = await this.config.find();
    if (!society) {
      throw new NotFoundException('Society is not bootstrapped');
    }
    return {
      totalFlats: await this.flats.count(),
      activatedFlats: await this.flats.countActivated(),
      pendingRequests: await this.requests.countPending(),
      activeGuards: await this.users.countActiveGuards(),
      dailyHelpCount: await this.imports.countDailyHelp(),
      societyQrPayload: encodeSocietyQr({
        publicBaseUrl: society.publicBaseUrl,
        societyCode: society.societyCode,
        societyName: society.societyName,
      }),
      societyName: society.societyName,
      societyCode: society.societyCode,
    };
  }
}
