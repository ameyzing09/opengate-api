import { Injectable } from '@nestjs/common';
import { NoticeCategory } from '../../common/enums/notice-category.enum.js';
import { skipFor } from '../../common/pagination/paginated.js';
import { BaseRepository } from '../../infrastructure/database/base.repository.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import type { CreateNoticeInput, NoticeRecord } from './notices.types.js';

type NoticeRow = Omit<NoticeRecord, 'category'> & { category: string };

function toRecord(row: NoticeRow): NoticeRecord {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    category: row.category as NoticeCategory,
    isPinned: row.isPinned,
    createdAt: row.createdAt,
  };
}

@Injectable()
export class NoticesRepository extends BaseRepository {
  constructor(prisma: PrismaService) {
    super(prisma);
  }

  async create(input: CreateNoticeInput): Promise<NoticeRecord> {
    return toRecord(await this.prisma.notice.create({ data: input }));
  }

  async listPage(
    page: number,
    limit: number,
  ): Promise<{ rows: NoticeRecord[]; total: number }> {
    const [rows, total] = await Promise.all([
      this.prisma.notice.findMany({
        orderBy: [{ isPinned: 'desc' }, { createdAt: 'desc' }, { id: 'asc' }],
        skip: skipFor(page, limit),
        take: limit,
      }),
      this.prisma.notice.count(),
    ]);
    return { rows: rows.map(toRecord), total };
  }

  async countFlats(): Promise<number> {
    return this.prisma.flat.count();
  }

  async readNoticeIds(
    userId: string,
    noticeIds: string[],
  ): Promise<Set<string>> {
    const receipts = await this.prisma.noticeReadReceipt.findMany({
      where: { userId, noticeId: { in: noticeIds } },
      select: { noticeId: true },
    });
    return new Set(receipts.map((r) => r.noticeId));
  }

  /** Distinct flats that have read each notice. */
  async readFlatCounts(noticeIds: string[]): Promise<Map<string, number>> {
    const groups = await this.prisma.noticeReadReceipt.groupBy({
      by: ['noticeId', 'flatId'],
      where: { noticeId: { in: noticeIds }, flatId: { not: null } },
    });
    const counts = new Map<string, number>();
    for (const group of groups) {
      counts.set(group.noticeId, (counts.get(group.noticeId) ?? 0) + 1);
    }
    return counts;
  }

  async exists(id: string): Promise<boolean> {
    const count = await this.prisma.notice.count({ where: { id } });
    return count > 0;
  }

  /** Idempotent: repeated reads keep the original readAt. */
  async upsertReceipt(
    noticeId: string,
    userId: string,
    flatId: string | null,
  ): Promise<Date> {
    const receipt = await this.prisma.noticeReadReceipt.upsert({
      where: { noticeId_userId: { noticeId, userId } },
      create: { noticeId, userId, flatId },
      update: {},
    });
    return receipt.readAt;
  }
}
