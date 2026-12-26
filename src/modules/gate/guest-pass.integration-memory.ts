/* eslint-disable @typescript-eslint/require-await -- in-memory test double */
import { randomUUID } from 'node:crypto';
import { GateEntryStatus } from '../../common/enums/gate-entry-status.enum.js';
import { GateEntryType } from '../../common/enums/gate-entry-type.enum.js';
import type { GatePassRepository } from './gate-pass.repository.js';
import type { GuestPassDomain } from './gate-pass.types.js';
import type { GateRepository } from './gate.repository.js';
import type { GateEntryDomain } from './gate.types.js';

export type GuestPassMemory = {
  passRepository: GatePassRepository;
  gateRepository: Pick<GateRepository, 'verifyGuestPassTx'>;
};

export function createGuestPassMemory(): GuestPassMemory {
  const passes: GuestPassDomain[] = [];

  const passRepository = {
    async create(
      input: Omit<GuestPassDomain, 'id' | 'usedAt' | 'revokedAt' | 'createdAt'>,
    ): Promise<GuestPassDomain> {
      const row: GuestPassDomain = {
        ...input,
        id: randomUUID(),
        usedAt: null,
        revokedAt: null,
        createdAt: new Date(),
      };
      passes.push(row);
      return row;
    },
    async listForFlat(flatId: string, now: Date): Promise<GuestPassDomain[]> {
      void now;
      return passes
        .filter((p) => p.flatId === flatId)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    },
    async findByIdForFlat(
      id: string,
      flatId: string,
    ): Promise<GuestPassDomain | null> {
      return (
        passes.find((p) => p.id === id && p.flatId === flatId) ?? null
      );
    },
    async revokeUnused(
      id: string,
      flatId: string,
      now: Date,
    ): Promise<GuestPassDomain | null> {
      const pass = passes.find(
        (p) => p.id === id && p.flatId === flatId && !p.usedAt && !p.revokedAt,
      );
      if (!pass) {
        return null;
      }
      pass.revokedAt = now;
      return pass;
    },
  } as unknown as GatePassRepository;

  const gateRepository = {
    async verifyGuestPassTx(input: {
      flatId: string;
      otpCode: string;
      guardId: string;
      now: Date;
    }): Promise<GateEntryDomain | null> {
      const pass = passes.find(
        (p) =>
          p.flatId === input.flatId &&
          p.otpCode === input.otpCode &&
          p.usedAt === null &&
          p.revokedAt === null &&
          p.validFrom <= input.now &&
          p.validUntil >= input.now,
      );
      if (!pass) {
        return null;
      }
      pass.usedAt = input.now;
      return {
        id: randomUUID(),
        clientIdempotencyKey: `verify-${pass.id}`,
        flatId: pass.flatId,
        wing: 'A',
        flatNumber: '101',
        loggedByGuardId: input.guardId,
        decidedByResidentId: null,
        entryType: GateEntryType.VISITOR,
        status: GateEntryStatus.APPROVED,
        visitorName: pass.guestName,
        deliveryPartner: null,
        vehicleNumber: null,
        note: null,
        photoObjectKey: null,
        isOfflineCaptured: false,
        clientCapturedAt: input.now,
        decidedAt: input.now,
        createdAt: input.now,
      };
    },
  };

  return { passRepository, gateRepository };
}