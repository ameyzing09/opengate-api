import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Role } from '../../common/enums/role.enum.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { CreateGateEntryDto } from './dto/create-gate-entry.dto.js';
import { GateEntryDecisionDto } from './dto/decision.dto.js';
import { VerifyGuestPassDto } from './dto/verify-pass.dto.js';
import { GateDecisionService } from './gate-decision.service.js';
import { GateRepository } from './gate.repository.js';
import type { FlatDirectoryDto, GateEntryDto } from './gate.types.js';
import { GateEntryRoleMapper } from './mappers/gate-entry-role.mapper.js';
import { GuardFlatLookupMapper } from './mappers/guard-flat-lookup.mapper.js';
import { startOfToday } from './gate-date.util.js';

@Injectable()
export class GateService {
  private readonly flatMapper = new GuardFlatLookupMapper();
  private readonly entryMapper = new GateEntryRoleMapper();

  constructor(
    private readonly gateRepository: GateRepository,
    private readonly gateDecisionService: GateDecisionService,
  ) {}

  async getFlatsDirectory(
    role: Role,
  ): Promise<{ items: FlatDirectoryDto[]; etag: string; updatedAt: string }> {
    const [items, watermark] = await Promise.all([
      this.gateRepository.listFlatsDirectory(),
      this.gateRepository.directoryWatermark(),
    ]);
    const etag = `"${watermark.getTime()}"`;
    return {
      items: this.flatMapper.mapList(role, items),
      etag,
      updatedAt: watermark.toISOString(),
    };
  }

  async createEntry(
    guard: AuthenticatedUser,
    dto: CreateGateEntryDto,
  ): Promise<{ entry: GateEntryDto; created: boolean }> {
    const existing = await this.gateRepository.findEntryByIdempotencyKey(
      dto.clientIdempotencyKey,
    );
    if (existing) {
      return {
        entry: this.entryMapper.mapForRole(Role.GUARD, existing),
        created: false,
      };
    }
    try {
      const saved = await this.gateRepository.createEntry({
        clientIdempotencyKey: dto.clientIdempotencyKey,
        flatId: dto.flatId,
        loggedByGuardId: guard.id,
        entryType: dto.entryType,
        visitorName: dto.visitorName,
        deliveryPartner: dto.deliveryPartner,
        vehicleNumber: dto.vehicleNumber,
        note: dto.note,
        photoObjectKey: dto.photoObjectKey,
        isOfflineCaptured: dto.isOfflineCaptured,
        clientCapturedAt: new Date(dto.clientCapturedAt),
      });
      return {
        entry: this.entryMapper.mapForRole(Role.GUARD, saved),
        created: true,
      };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const replay = await this.gateRepository.findEntryByIdempotencyKey(
          dto.clientIdempotencyKey,
        );
        if (replay) {
          return {
            entry: this.entryMapper.mapForRole(Role.GUARD, replay),
            created: false,
          };
        }
      }
      throw error;
    }
  }

  async syncBatch(
    guard: AuthenticatedUser,
    entries: CreateGateEntryDto[],
  ): Promise<{
    synced: GateEntryDto[];
    alreadyExisted: GateEntryDto[];
    failed: { clientIdempotencyKey: string; reason: string }[];
  }> {
    const synced: GateEntryDto[] = [];
    const alreadyExisted: GateEntryDto[] = [];
    const failed: { clientIdempotencyKey: string; reason: string }[] = [];
    for (const item of entries) {
      try {
        const result = await this.createEntry(guard, item);
        if (result.created) {
          synced.push(result.entry);
        } else {
          alreadyExisted.push(result.entry);
        }
      } catch {
        const reason = 'SYNC_REJECTED';
        failed.push({ clientIdempotencyKey: item.clientIdempotencyKey, reason });
      }
    }
    return { synced, alreadyExisted, failed };
  }

  async verifyGuestPass(
    guard: AuthenticatedUser,
    dto: VerifyGuestPassDto,
  ): Promise<GateEntryDto> {
    const entry = await this.gateRepository.verifyGuestPassTx({
      flatId: dto.flatId,
      otpCode: dto.otpCode,
      guardId: guard.id,
      now: new Date(),
    });
    if (!entry) {
      throw new NotFoundException('Invalid or expired guest pass');
    }
    return this.entryMapper.mapForRole(Role.GUARD, entry);
  }

  async listPending(user: AuthenticatedUser): Promise<GateEntryDto[]> {
    let domains;
    if (user.role === Role.RESIDENT) {
      if (!user.flatId) {
        throw new ForbiddenException('Resident has no assigned flat');
      }
      domains = await this.gateRepository.listPendingForFlat(user.flatId);
    } else if (user.role === Role.GUARD) {
      const start = startOfToday();
      domains = await this.gateRepository.listTodayForGuards(start);
    } else {
      throw new ForbiddenException('Insufficient role for pending feed');
    }
    return this.entryMapper.mapList(user.role, domains);
  }

  decide(
    resident: AuthenticatedUser,
    entryId: string,
    dto: GateEntryDecisionDto,
  ): Promise<GateEntryDto> {
    return this.gateDecisionService.decide(resident, entryId, dto);
  }
}
