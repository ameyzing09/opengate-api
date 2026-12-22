import { PrismaService } from './prisma.service.js';

export abstract class BaseRepository {
  protected constructor(protected readonly prisma: PrismaService) {}
}