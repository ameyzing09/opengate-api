import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import {
  RATE_LIMIT_MAX,
  RATE_LIMIT_WINDOW_MS,
} from './onboarding.constants.js';

@Injectable()
export class IpRateLimitGuard implements CanActivate {
  private readonly hits = new Map<string, number[]>();

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<FastifyRequest>();
    const ip = req.ip || 'unknown';
    const now = Date.now();
    const recent = (this.hits.get(ip) ?? []).filter(
      (stamp) => now - stamp < RATE_LIMIT_WINDOW_MS,
    );
    if (recent.length >= RATE_LIMIT_MAX) {
      throw new HttpException(
        {
          code: 'RATE_LIMITED',
          message: 'Too many onboarding attempts from this address',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    recent.push(now);
    this.hits.set(ip, recent);
    return true;
  }
}
