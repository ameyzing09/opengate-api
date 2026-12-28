import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Role } from '../../common/enums/role.enum.js';
import { BaseRepository } from '../../infrastructure/database/base.repository.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { toHandover } from './handover-row.mapper.js';
import type {
  CommitteeHandoverDomain,
  TransferOfficeInput,
} from './handover.types.js';

@Injectable()
export class HandoverTransferRepository extends BaseRepository {
  constructor(prisma: PrismaService) {
    super(prisma);
  }

  async list(): Promise<CommitteeHandoverDomain[]> {
    const rows = await this.prisma.committeeHandover.findMany({
      orderBy: { effectiveAt: 'desc' },
      take: 200,
    });
    return rows.map(toHandover);
  }

  async transfer(input: TransferOfficeInput): Promise<CommitteeHandoverDomain> {
    return this.prisma.$transaction((tx) => applyTransfer(tx, input));
  }
}

type Tx = Parameters<Parameters<PrismaService['$transaction']>[0]>[0];

async function applyTransfer(
  tx: Tx,
  input: TransferOfficeInput,
): Promise<CommitteeHandoverDomain> {
  const fromUser = await tx.user.findUnique({ where: { id: input.fromUserId } });
  const toUser = await tx.user.findUnique({ where: { id: input.toUserId } });
  assertTransferUsers(input, fromUser, toUser);
  await tx.user.update({
    where: { id: input.toUserId },
    data: { role: input.roleTransferred },
  });
  await tx.user.update({
    where: { id: input.fromUserId },
    data: { role: Role.RESIDENT },
  });
  await tx.refreshToken.updateMany({
    where: { userId: input.fromUserId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return toHandover(
    await tx.committeeHandover.create({
      data: {
        roleTransferred: input.roleTransferred,
        fromUserId: input.fromUserId,
        toUserId: input.toUserId,
        initiatedByUserId: input.initiatedByUserId,
        handoverNote: input.handoverNote,
      },
    }),
  );
}

function assertTransferUsers(
  input: TransferOfficeInput,
  fromUser: { id: string; role: string } | null,
  toUser: { id: string; role: string } | null,
): void {
  if (!fromUser || !toUser) {
    throw new NotFoundException('User not found');
  }
  if (String(fromUser.role) !== String(input.roleTransferred)) {
    throw new BadRequestException({
      code: 'ROLE_MISMATCH',
      message: 'fromUser does not currently hold roleTransferred',
    });
  }
  if (toUser.role === String(Role.GUARD)) {
    throw new BadRequestException({
      code: 'INVALID_SUCCESSOR',
      message: 'Cannot transfer a committee office to a GUARD',
    });
  }
}
