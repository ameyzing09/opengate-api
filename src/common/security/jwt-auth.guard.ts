import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { FastifyRequest } from 'fastify';
import { JWT_ACCESS_PAYLOAD_KEY } from '../auth/auth.constants.js';
import { Role } from '../enums/role.enum.js';
import {
  type AuthenticatedUser,
  type RequestWithUser,
} from './rbac.guard.js';

type AccessJwtPayload = {
  [JWT_ACCESS_PAYLOAD_KEY]: string;
  role: Role;
  flatId: string | null;
  displayName: string;
  preferredLocale: string;
};

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwtService: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const token = this.extractBearer(request);
    if (!token) {
      throw new UnauthorizedException('Missing access token');
    }
    let payload: AccessJwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<AccessJwtPayload>(token);
    } catch {
      throw new UnauthorizedException('Invalid or expired access token');
    }
    request.user = {
      id: payload[JWT_ACCESS_PAYLOAD_KEY],
      role: payload.role,
      flatId: payload.flatId,
      displayName: payload.displayName,
      preferredLocale: payload.preferredLocale,
    } satisfies AuthenticatedUser;
    return true;
  }

  private extractBearer(request: FastifyRequest): string | undefined {
    const header = request.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      return undefined;
    }
    return header.slice('Bearer '.length).trim() || undefined;
  }
}