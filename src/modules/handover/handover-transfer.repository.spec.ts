import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { CommitteeOfficeRole } from '../../common/enums/governance.enum.js';
import { Role } from '../../common/enums/role.enum.js';
import type { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { HandoverTransferRepository } from './handover-transfer.repository.js';

function transferRepo(users: Record<string, { id: string; role: string }>) {
  const roleUpdates: Array<{ id: string; role: string }> = [];
  const revoked: string[] = [];
  const tx = {
    user: {
      findUnique: ({ where }: { where: { id: string } }) =>
        users[where.id] ?? null,
      update: ({
        where,
        data,
      }: {
        where: { id: string };
        data: { role: string };
      }) => {
        const current = users[where.id];
        if (!current) {
          throw new Error('missing user');
        }
        roleUpdates.push({ id: where.id, role: data.role });
        current.role = data.role;
        return current;
      },
    },
    refreshToken: {
      updateMany: ({ where }: { where: { userId: string } }) => {
        revoked.push(where.userId);
        return { count: 1 };
      },
    },
    committeeHandover: {
      create: ({ data }: { data: Record<string, string> }) => ({
        id: 'h1',
        effectiveAt: new Date('2026-12-01T00:00:00Z'),
        ...data,
      }),
    },
  };
  return {
    repo: new HandoverTransferRepository({
      $transaction: (fn: (inner: typeof tx) => Promise<unknown>) => fn(tx),
    } as unknown as PrismaService),
    roleUpdates,
    revoked,
  };
}

describe('HandoverTransferRepository', () => {
  it('updates roles, revokes tokens, and blocks GUARD successors', async () => {
    const ok = transferRepo({
      from: { id: 'from', role: Role.SECRETARY },
      to: { id: 'to', role: Role.RESIDENT },
    });
    await ok.repo.transfer({
      roleTransferred: CommitteeOfficeRole.SECRETARY,
      fromUserId: 'from',
      toUserId: 'to',
      initiatedByUserId: 'u-chair',
      handoverNote: 'note',
    });
    expect(ok.roleUpdates).toEqual([
      { id: 'to', role: CommitteeOfficeRole.SECRETARY },
      { id: 'from', role: Role.RESIDENT },
    ]);
    expect(ok.revoked).toEqual(['from']);
    const bad = transferRepo({
      from: { id: 'from', role: Role.TREASURER },
      to: { id: 'to', role: Role.GUARD },
    });
    await expect(
      bad.repo.transfer({
        roleTransferred: CommitteeOfficeRole.TREASURER,
        fromUserId: 'from',
        toUserId: 'to',
        initiatedByUserId: 'u-chair',
        handoverNote: 'nope',
      }),
    ).rejects.toThrow(BadRequestException);
  });
});
