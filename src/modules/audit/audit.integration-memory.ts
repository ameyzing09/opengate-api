/* eslint-disable @typescript-eslint/require-await -- in-memory test double */
import { Role } from '../../common/enums/role.enum.js';
import type { AuditLogsRepository } from './audit-logs.repository.js';
import type { AuditLogFilter, AuditLogRecord } from './audit-logs.types.js';

const ACTOR_ROLES = new Map<string, Role>([
  ['u-chair', Role.CHAIRMAN],
  ['u-sec', Role.SECRETARY],
  ['u-res', Role.RESIDENT],
]);

export function createAuditMemory(): {
  repository: AuditLogsRepository;
  seed: (rows: AuditLogRecord[]) => void;
} {
  let rows: AuditLogRecord[] = [];

  const repository = {
    async userIdsWithRole(role: Role) {
      return [...ACTOR_ROLES.entries()]
        .filter(([, r]) => r === role)
        .map(([id]) => id);
    },
    async rolesForActors(actorIds: string[]) {
      const map = new Map<string, Role>();
      for (const id of actorIds) {
        const role = ACTOR_ROLES.get(id);
        if (role) {
          map.set(id, role);
        }
      }
      return map;
    },
    async listPage(filter: AuditLogFilter, page: number, limit: number) {
      let filtered = [...rows];
      if (filter.action) {
        filtered = filtered.filter((r) => r.action === filter.action);
      }
      if (filter.actorIds?.length) {
        const allowed = new Set(filter.actorIds);
        filtered = filtered.filter(
          (r) => r.actorId && allowed.has(r.actorId),
        );
      }
      if (filter.from) {
        filtered = filtered.filter((r) => r.createdAt >= filter.from!);
      }
      if (filter.to) {
        filtered = filtered.filter((r) => r.createdAt <= filter.to!);
      }
      filtered.sort((a, b) => {
        const diff = b.createdAt.getTime() - a.createdAt.getTime();
        return diff !== 0 ? diff : a.id.localeCompare(b.id);
      });
      const start = (page - 1) * limit;
      return {
        rows: filtered.slice(start, start + limit),
        total: filtered.length,
      };
    },
  } as unknown as AuditLogsRepository;

  return {
    repository,
    seed(next: AuditLogRecord[]) {
      rows = next;
    },
  };
}

export function sampleAuditRows(): AuditLogRecord[] {
  return [
    {
      id: 'a-new',
      actorId: 'u-sec',
      action: 'NOTICE_CREATED',
      resource: 'notices/n1',
      metadata: { noticeId: 'n1' },
      createdAt: new Date('2026-02-02T00:00:00.000Z'),
    },
    {
      id: 'a-old',
      actorId: 'u-res',
      action: 'POLL_VOTED',
      resource: 'polls/p1',
      metadata: { pollId: 'p1', flatId: 'flat' },
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    },
    {
      id: 'a-mid',
      actorId: 'u-sec',
      action: 'POLL_VOTED',
      resource: 'polls/p2',
      metadata: null,
      createdAt: new Date('2026-01-15T00:00:00.000Z'),
    },
  ];
}