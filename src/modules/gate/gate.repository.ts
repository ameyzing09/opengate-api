import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  GateEntryStatus as PrismaGateEntryStatus,
  GateEntryType as PrismaGateEntryType,
} from '@prisma/client';
import { DeliveryPartner } from '../../common/enums/delivery-partner.enum.js';
import { GateEntryStatus } from '../../common/enums/gate-entry-status.enum.js';
import { GateEntryType } from '../../common/enums/gate-entry-type.enum.js';
import { OccupancyStatus } from '../../common/enums/occupancy-status.enum.js';
import { BaseRepository } from '../../infrastructure/database/base.repository.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import type {
  CreateGateEntryInput,
  FlatDirectoryDomain,
  GateEntryDomain,
} from './gate.types.js';

@Injectable()
export class GateRepository extends BaseRepository {
  constructor(prisma: PrismaService) {
    super(prisma);
  }

  async listFlatsDirectory(): Promise<FlatDirectoryDomain[]> {
    const rows = await this.prisma.flat.findMany({
      orderBy: [{ wing: 'asc' }, { flatNumber: 'asc' }],
    });
    return rows.map((row) => ({
      flatId: row.id,
      wing: row.wing,
      flatNumber: row.flatNumber,
      occupancyStatus: row.occupancyStatus as OccupancyStatus,
      updatedAt: row.updatedAt,
    }));
  }

  async directoryWatermark(): Promise<Date> {
    const agg = await this.prisma.flat.aggregate({ _max: { updatedAt: true } });
    return agg._max.updatedAt ?? new Date(0);
  }

  async findEntryByIdempotencyKey(
    key: string,
  ): Promise<GateEntryDomain | null> {
    const row = await this.prisma.gateEntry.findUnique({
      where: { clientIdempotencyKey: key },
      include: { flat: true },
    });
    return row ? this.toDomain(row) : null;
  }

  async findEntryById(id: string): Promise<GateEntryDomain | null> {
    const row = await this.prisma.gateEntry.findUnique({
      where: { id },
      include: { flat: true },
    });
    return row ? this.toDomain(row) : null;
  }

  async createEntry(input: CreateGateEntryInput): Promise<GateEntryDomain> {
    const row = await this.prisma.gateEntry.create({
      data: {
        clientIdempotencyKey: input.clientIdempotencyKey,
        flatId: input.flatId,
        loggedByGuardId: input.loggedByGuardId,
        entryType: input.entryType,
        visitorName: input.visitorName ?? null,
        deliveryPartner: input.deliveryPartner ?? null,
        vehicleNumber: input.vehicleNumber ?? null,
        note: input.note ?? null,
        photoObjectKey: input.photoObjectKey ?? null,
        isOfflineCaptured: input.isOfflineCaptured,
        clientCapturedAt: input.clientCapturedAt,
      },
      include: { flat: true },
    });
    return this.toDomain(row);
  }

  async updateEntryStatus(input: {
    id: string;
    status: GateEntryStatus;
    decidedByResidentId: string;
    decidedAt: Date;
  }): Promise<GateEntryDomain | null> {
    const updated = await this.prisma.gateEntry.updateMany({
      where: { id: input.id, status: PrismaGateEntryStatus.PENDING },
      data: {
        status: input.status,
        decidedByResidentId: input.decidedByResidentId,
        decidedAt: input.decidedAt,
      },
    });
    if (updated.count === 0) {
      return null;
    }
    return this.findEntryById(input.id);
  }

  async listPendingForFlat(flatId: string): Promise<GateEntryDomain[]> {
    const rows = await this.prisma.gateEntry.findMany({
      where: { flatId, status: PrismaGateEntryStatus.PENDING },
      include: { flat: true },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((row) => this.toDomain(row));
  }

  async listTodayForGuards(since: Date): Promise<GateEntryDomain[]> {
    const rows = await this.prisma.gateEntry.findMany({
      where: { createdAt: { gte: since } },
      include: { flat: true },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((row) => this.toDomain(row));
  }

  async verifyGuestPassTx(input: {
    flatId: string;
    otpCode: string;
    guardId: string;
    now: Date;
  }): Promise<GateEntryDomain | null> {
    return this.prisma.$transaction(async (tx) => {
      const pass = await tx.guestPass.findFirst({
        where: {
          flatId: input.flatId,
          otpCode: input.otpCode,
          usedAt: null,
          revokedAt: null,
          validFrom: { lte: input.now },
          validUntil: { gte: input.now },
        },
      });
      if (!pass) {
        return null;
      }
      await tx.guestPass.update({
        where: { id: pass.id },
        data: { usedAt: input.now },
      });
      const entry = await tx.gateEntry.create({
        data: {
          clientIdempotencyKey: randomUUID(),
          flatId: input.flatId,
          loggedByGuardId: input.guardId,
          entryType: PrismaGateEntryType.VISITOR,
          status: PrismaGateEntryStatus.APPROVED,
          visitorName: pass.guestName,
          clientCapturedAt: input.now,
          decidedAt: input.now,
        },
        include: { flat: true },
      });
      return this.toDomain(entry);
    });
  }

  private toDomain(row: {
    id: string;
    clientIdempotencyKey: string;
    flatId: string;
    loggedByGuardId: string;
    decidedByResidentId: string | null;
    entryType: string;
    status: string;
    visitorName: string | null;
    deliveryPartner: string | null;
    vehicleNumber: string | null;
    note: string | null;
    photoObjectKey: string | null;
    isOfflineCaptured: boolean;
    clientCapturedAt: Date;
    decidedAt: Date | null;
    createdAt: Date;
    flat: { wing: string; flatNumber: string };
  }): GateEntryDomain {
    return {
      id: row.id,
      clientIdempotencyKey: row.clientIdempotencyKey,
      flatId: row.flatId,
      wing: row.flat.wing,
      flatNumber: row.flat.flatNumber,
      loggedByGuardId: row.loggedByGuardId,
      decidedByResidentId: row.decidedByResidentId,
      entryType: row.entryType as GateEntryType,
      status: row.status as GateEntryStatus,
      visitorName: row.visitorName,
      deliveryPartner: (row.deliveryPartner as DeliveryPartner | null) ?? null,
      vehicleNumber: row.vehicleNumber,
      note: row.note,
      photoObjectKey: row.photoObjectKey,
      isOfflineCaptured: row.isOfflineCaptured,
      clientCapturedAt: row.clientCapturedAt,
      decidedAt: row.decidedAt,
      createdAt: row.createdAt,
    };
  }
}