import { Role } from '../../../common/enums/role.enum.js';
import { BaseRoleMapper } from '../../../common/security/privacy-wall.mapper.js';
import type { PollDomain, PollDto } from '../polls.types.js';

/**
 * Ballots are per flat and anonymous: no voter identity (user id / name) is
 * ever part of the domain or the DTO.
 */
export class PollRoleMapper extends BaseRoleMapper<PollDomain, PollDto> {
  mapList(role: Role, polls: PollDomain[]): PollDto[] {
    return polls.map((poll) => this.mapForRole(role, poll));
  }

  protected forCommittee(domain: PollDomain): PollDto {
    return this.project(domain, domain.myFlatVotedOptionId);
  }

  protected forResident(domain: PollDomain): PollDto {
    return this.project(domain, domain.myFlatVotedOptionId);
  }

  protected forGuard(domain: PollDomain): PollDto {
    return this.project(domain, null);
  }

  private project(domain: PollDomain, myVote: string | null): PollDto {
    const dto: PollDto = {
      id: domain.id,
      question: domain.question,
      closesAt: domain.closesAt.toISOString(),
      createdAt: domain.createdAt.toISOString(),
      isClosed: domain.isClosed,
      totalVotes: domain.totalVotes,
      myFlatVotedOptionId: myVote,
      options: domain.options.map((option) => ({
        id: option.id,
        label: option.label,
        sortOrder: option.sortOrder,
        voteCount: option.voteCount,
      })),
    };
    if (domain.description) {
      dto.description = domain.description;
    }
    return dto;
  }
}
