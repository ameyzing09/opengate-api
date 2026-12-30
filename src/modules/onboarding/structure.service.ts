import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import {
  AUDIT_LOGGER,
  type IAuditLogger,
} from '../../common/interfaces/audit-logger.interface.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { generateFlatStructure } from './domain/structure-generator.js';
import type { StructurePlanDto } from './dto/onboarding-committee.dto.js';
import { OnboardingFlatRepository } from './onboarding-flat.repository.js';

@Injectable()
export class StructureService {
  constructor(
    private readonly flats: OnboardingFlatRepository,
    @Inject(AUDIT_LOGGER) private readonly audit: IAuditLogger,
  ) {}

  async preview(dto: StructurePlanDto): Promise<{
    totalCount: number;
    newCount: number;
    existingCount: number;
    sampleFlats: Array<{ wing: string; flatNumber: string }>;
  }> {
    const generated = this.generate(dto);
    const existing = await this.flats.existingKeys();
    const fresh = generated.filter(
      (flat) => !existing.has(`${flat.wing}|${flat.flatNumber}`),
    );
    return {
      totalCount: generated.length,
      newCount: fresh.length,
      existingCount: generated.length - fresh.length,
      sampleFlats: generated.slice(0, 12),
    };
  }

  async commit(
    user: AuthenticatedUser,
    dto: StructurePlanDto,
  ): Promise<{ createdCount: number; skippedCount: number }> {
    const generated = this.generate(dto);
    const createdCount = await this.flats.createMany(generated);
    const skippedCount = generated.length - createdCount;
    await this.audit.record({
      actorId: user.id,
      action: 'FLAT_STRUCTURE_GENERATED',
      resource: 'onboarding/structure',
      metadata: { createdCount, skippedCount },
    });
    return { createdCount, skippedCount };
  }

  private generate(dto: StructurePlanDto) {
    if (dto.endFloor < dto.startFloor) {
      throw new BadRequestException({
        code: 'INVALID_FLOOR_RANGE',
        message: 'endFloor must be greater than or equal to startFloor',
      });
    }
    return generateFlatStructure(dto);
  }
}
