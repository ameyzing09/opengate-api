import { Role } from '../../../common/enums/role.enum.js';
import { BaseRoleMapper } from '../../../common/security/privacy-wall.mapper.js';
import type { NoticeDomain, NoticeDto } from '../notices.types.js';

export class NoticeRoleMapper extends BaseRoleMapper<NoticeDomain, NoticeDto> {
  mapList(role: Role, notices: NoticeDomain[]): NoticeDto[] {
    return notices.map((notice) => this.mapForRole(role, notice));
  }

  /** CHAIRMAN | SECRETARY | TREASURER: includes the read breakdown. */
  protected forCommittee(domain: NoticeDomain): NoticeDto {
    const dto = this.base(domain);
    if (domain.readCount !== null) {
      dto.readCount = domain.readCount;
    }
    if (domain.totalFlats !== null) {
      dto.totalFlats = domain.totalFlats;
    }
    return dto;
  }

  protected forGuard(domain: NoticeDomain): NoticeDto {
    return this.base(domain);
  }

  protected forResident(domain: NoticeDomain): NoticeDto {
    return this.base(domain);
  }

  private base(domain: NoticeDomain): NoticeDto {
    return {
      id: domain.id,
      title: domain.title,
      body: domain.body,
      category: domain.category,
      isPinned: domain.isPinned,
      createdAt: domain.createdAt.toISOString(),
      hasRead: domain.hasRead,
    };
  }
}
