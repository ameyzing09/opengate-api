import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { NoticeCategory } from '../../common/enums/notice-category.enum.js';
import { Role } from '../../common/enums/role.enum.js';
import {
  AUDIT_LOGGER,
  type IAuditLogger,
} from '../../common/interfaces/audit-logger.interface.js';
import type { Paginated } from '../../common/pagination/paginated.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { GatePushNotifier } from '../notifications/gate-push.notifier.js';
import { CreateNoticeDto } from './dto/create-notice.dto.js';
import { NoticeRoleMapper } from './mappers/notice-role.mapper.js';
import { NoticesRepository } from './notices.repository.js';
import type {
  NoticeDomain,
  NoticeDto,
  NoticeReadDto,
  NoticeRecord,
} from './notices.types.js';

const BREAKDOWN_ROLES: readonly Role[] = [
  Role.CHAIRMAN,
  Role.SECRETARY,
  Role.TREASURER,
];

@Injectable()
export class NoticesService {
  private readonly mapper = new NoticeRoleMapper();

  constructor(
    private readonly noticesRepository: NoticesRepository,
    @Inject(AUDIT_LOGGER) private readonly audit: IAuditLogger,
    @Optional() private readonly push?: GatePushNotifier,
  ) {}

  async create(
    user: AuthenticatedUser,
    dto: CreateNoticeDto,
  ): Promise<NoticeDto> {
    this.assertMayPublish(user.role, dto.category);
    const record = await this.noticesRepository.create({
      title: dto.title,
      body: dto.body,
      category: dto.category,
      isPinned: dto.isPinned ?? false,
      createdByUserId: user.id,
    });
    await this.audit.record({
      actorId: user.id,
      action: 'NOTICE_CREATED',
      resource: `notices/${record.id}`,
      metadata: { noticeId: record.id, category: record.category },
    });
    if (record.category === NoticeCategory.EMERGENCY) {
      void this.push?.notifyEmergency();
    }
    const totalFlats = await this.noticesRepository.countFlats();
    const domain: NoticeDomain = {
      ...record,
      hasRead: false,
      readCount: 0,
      totalFlats,
    };
    return this.mapper.mapForRole(user.role, domain);
  }

  async list(
    user: AuthenticatedUser,
    page: number,
    limit: number,
  ): Promise<Paginated<NoticeDto>> {
    const { rows, total } = await this.noticesRepository.listPage(page, limit);
    const domains = await this.enrich(user, rows);
    return {
      items: this.mapper.mapList(user.role, domains),
      page,
      limit,
      total,
    };
  }

  async markRead(user: AuthenticatedUser, id: string): Promise<NoticeReadDto> {
    if (!(await this.noticesRepository.exists(id))) {
      throw new NotFoundException('Notice not found');
    }
    const readAt = await this.noticesRepository.upsertReceipt(
      id,
      user.id,
      user.flatId,
    );
    return { noticeId: id, hasRead: true, readAt: readAt.toISOString() };
  }

  private assertMayPublish(role: Role, category: NoticeCategory): void {
    if (role !== Role.CHAIRMAN && role !== Role.SECRETARY) {
      throw new ForbiddenException('Only committee may publish notices');
    }
    if (category === NoticeCategory.EMERGENCY && role !== Role.CHAIRMAN) {
      throw new ForbiddenException(
        'Only the Chairman may post emergency notices',
      );
    }
  }

  private async enrich(
    user: AuthenticatedUser,
    rows: NoticeRecord[],
  ): Promise<NoticeDomain[]> {
    const ids = rows.map((row) => row.id);
    const withBreakdown = BREAKDOWN_ROLES.includes(user.role);
    const [readIds, readCounts, totalFlats] = await Promise.all([
      this.noticesRepository.readNoticeIds(user.id, ids),
      withBreakdown
        ? this.noticesRepository.readFlatCounts(ids)
        : Promise.resolve(null),
      withBreakdown
        ? this.noticesRepository.countFlats()
        : Promise.resolve(null),
    ]);
    return rows.map((row) => ({
      ...row,
      hasRead: readIds.has(row.id),
      readCount: readCounts ? (readCounts.get(row.id) ?? 0) : null,
      totalFlats,
    }));
  }
}
