import { Injectable, NotFoundException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import {
  assertCommittee,
  requireResidentFlat,
} from './directory-access.js';
import { DirectoryRepository } from './directory.repository.js';
import type { ListDirectoryFlatsQueryDto } from './dto/directory.dto.js';
import { FlatDirectoryRoleMapper } from './mappers/flat-directory-role.mapper.js';
import type {
  FlatDirectoryDetailDto,
  FlatDirectoryListItemDto,
} from './directory.types.js';

@Injectable()
export class DirectoryService {
  private readonly mapper = new FlatDirectoryRoleMapper();

  constructor(private readonly repository: DirectoryRepository) {}

  async myFlat(user: AuthenticatedUser): Promise<FlatDirectoryDetailDto> {
    const flatId = requireResidentFlat(user);
    return this.loadDetail(user, flatId);
  }

  async listFlats(
    user: AuthenticatedUser,
    query: ListDirectoryFlatsQueryDto,
  ): Promise<FlatDirectoryListItemDto[]> {
    assertCommittee(user);
    const rows = await this.repository.listFlats(query);
    return this.mapper.mapList(user.role, rows);
  }

  async getFlat(
    user: AuthenticatedUser,
    flatId: string,
  ): Promise<FlatDirectoryDetailDto> {
    assertCommittee(user);
    return this.loadDetail(user, flatId);
  }

  private async loadDetail(
    user: AuthenticatedUser,
    flatId: string,
  ): Promise<FlatDirectoryDetailDto> {
    const detail = await this.repository.findDetail(flatId);
    if (!detail) {
      throw new NotFoundException('Flat not found');
    }
    return this.mapper.mapForRole(user.role, detail);
  }
}
