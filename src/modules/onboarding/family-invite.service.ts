import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Role } from '../../common/enums/role.enum.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { clampFamilyMaxUses } from './domain/activation-rules.js';
import {
  generateCrockfordCode,
  hashOnboardingSecret,
} from './domain/onboarding-code.js';
import { encodeFamilyQr } from './domain/onboarding-qr.js';
import { InviteRepository } from './invite.repository.js';
import { OnboardingRoleMapper } from './mappers/onboarding-role.mapper.js';
import { FAMILY_INVITE_TTL_MS } from './onboarding.constants.js';
import { OnboardingFlatRepository } from './onboarding-flat.repository.js';
import type { FamilyInviteDto } from './onboarding.types.js';
import { SocietyConfigRepository } from './society-config.repository.js';

@Injectable()
export class FamilyInviteService {
  private readonly mapper = new OnboardingRoleMapper();

  constructor(
    private readonly invites: InviteRepository,
    private readonly flats: OnboardingFlatRepository,
    private readonly config: SocietyConfigRepository,
  ) {}

  async create(
    user: AuthenticatedUser,
    maxUses?: number,
  ): Promise<{
    id: string;
    rawCode: string;
    familyQrPayload: string;
    maxUses: number;
    expiresAt: string;
  }> {
    const flatId = this.requireResidentFlat(user);
    const flat = await this.flats.findById(flatId);
    if (!flat) {
      throw new NotFoundException('Flat not found');
    }
    const society = await this.config.find();
    if (!society) {
      throw new NotFoundException('Society is not bootstrapped');
    }
    return this.persistInvite(user.id, flatId, flat, society, maxUses);
  }

  private async persistInvite(
    userId: string,
    flatId: string,
    flat: { wing: string; flatNumber: string },
    society: { publicBaseUrl: string; societyCode: string },
    maxUses?: number,
  ) {
    const rawCode = generateCrockfordCode();
    const clamped = clampFamilyMaxUses(maxUses);
    const expiresAt = new Date(Date.now() + FAMILY_INVITE_TTL_MS);
    const created = await this.invites.createFamilyInvite({
      flatId,
      createdByUserId: userId,
      codeHash: hashOnboardingSecret(rawCode),
      maxUses: clamped,
      expiresAt,
    });
    return {
      id: created.id,
      rawCode,
      familyQrPayload: encodeFamilyQr({
        publicBaseUrl: society.publicBaseUrl,
        societyCode: society.societyCode,
        wing: flat.wing,
        flatNumber: flat.flatNumber,
        rawCode,
      }),
      maxUses: clamped,
      expiresAt: expiresAt.toISOString(),
    };
  }

  async list(user: AuthenticatedUser): Promise<FamilyInviteDto[]> {
    const flatId = this.requireResidentFlat(user);
    const rows = await this.invites.listFamilyInvites(flatId);
    return this.mapper.mapFamilyList(user.role, rows);
  }

  async revoke(user: AuthenticatedUser, id: string): Promise<{ ok: true }> {
    const flatId = this.requireResidentFlat(user);
    const invite = await this.invites.findFamilyById(id);
    if (!invite || invite.flatId !== flatId) {
      throw new NotFoundException('Family invite not found');
    }
    await this.invites.revokeFamily(id);
    return { ok: true };
  }

  private requireResidentFlat(user: AuthenticatedUser): string {
    if (user.role !== Role.RESIDENT || !user.flatId) {
      throw new ForbiddenException('Resident flat is required');
    }
    return user.flatId;
  }
}
