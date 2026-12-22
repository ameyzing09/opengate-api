import { Injectable } from '@nestjs/common';
import { BaseRepository } from '../../infrastructure/database/base.repository.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';

@Injectable()
export class HealthRepository extends BaseRepository {
  constructor(prisma: PrismaService) {
    super(prisma);
  }

  async isDatabaseHealthy(): Promise<boolean> {
    return this.prisma.ping();
  }
}