/* eslint-disable @typescript-eslint/require-await -- in-memory test double */
import { randomUUID } from 'node:crypto';
import { NoticeCategory } from '../../common/enums/notice-category.enum.js';
import type { NoticesRepository } from './notices.repository.js';
import type { CreateNoticeInput, NoticeRecord } from './notices.types.js';

type Receipt = {
  noticeId: string;
  userId: string;
  flatId: string | null;
  readAt: Date;
};

export function createNoticesMemory(flatCount = 5): NoticesRepository {
  const notices: NoticeRecord[] = [];
  const receipts: Receipt[] = [];
  return {
    async create(input: CreateNoticeInput): Promise<NoticeRecord> {
      const row: NoticeRecord = {
        id: randomUUID(),
        title: input.title,
        body: input.body,
        category: input.category,
        isPinned: input.isPinned,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
      };
      notices.push(row);
      return row;
    },
    async listPage(page: number, limit: number) {
      const start = (page - 1) * limit;
      const rows = [...notices]
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .slice(start, start + limit);
      return { rows, total: notices.length };
    },
    async countFlats() {
      return flatCount;
    },
    async readNoticeIds(userId: string, noticeIds: string[]) {
      const ids = new Set<string>();
      for (const r of receipts) {
        if (r.userId === userId && noticeIds.includes(r.noticeId)) {
          ids.add(r.noticeId);
        }
      }
      return ids;
    },
    async readFlatCounts(noticeIds: string[]) {
      const distinct = new Map<string, Set<string>>();
      for (const r of receipts) {
        if (!noticeIds.includes(r.noticeId) || !r.flatId) {
          continue;
        }
        const set = distinct.get(r.noticeId) ?? new Set<string>();
        set.add(r.flatId);
        distinct.set(r.noticeId, set);
      }
      return new Map(
        [...distinct.entries()].map(([id, flats]) => [id, flats.size]),
      );
    },
    async exists(id: string) {
      return notices.some((n) => n.id === id);
    },
    async upsertReceipt(
      noticeId: string,
      userId: string,
      flatId: string | null,
    ) {
      const existing = receipts.find(
        (r) => r.noticeId === noticeId && r.userId === userId,
      );
      if (existing) {
        return existing.readAt;
      }
      const readAt = new Date('2026-01-02T00:00:00.000Z');
      receipts.push({ noticeId, userId, flatId, readAt });
      return readAt;
    },
  } as unknown as NoticesRepository;
}

export function emergencyDto() {
  return {
    title: 'Drill',
    body: 'Evacuate',
    category: NoticeCategory.EMERGENCY,
  };
}