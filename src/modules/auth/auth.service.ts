import {
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import bcrypt from 'bcrypt';
import { FastifyReply } from 'fastify';
import { hashToken } from '../../common/auth/token-hash.util.js';
import {
  AUDIT_LOGGER,
  type IAuditLogger,
} from '../../common/interfaces/audit-logger.interface.js';
import type { AuthClientMode } from './auth-client.js';
import { AuthSessionService } from './auth-session.service.js';
import { LoginDto } from './dto/login.dto.js';
import { AuthRepository } from './auth.repository.js';
import type {
  AuthUserRecord,
  LoginResponseDto,
  MeResponseDto,
} from './auth.types.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly authRepository: AuthRepository,
    private readonly sessions: AuthSessionService,
    @Inject(AUDIT_LOGGER) private readonly audit: IAuditLogger,
  ) {}

  async login(
    dto: LoginDto,
    reply: FastifyReply,
    mode: AuthClientMode = 'web',
  ): Promise<LoginResponseDto> {
    const user = await this.authenticate(dto);
    const tokens = await this.sessions.issueSession(
      user,
      dto.deviceLabel,
      reply,
      mode,
    );
    await this.audit.record({
      actorId: user.id,
      action: 'AUTH_LOGIN',
      resource: 'auth/login',
    });
    return tokens;
  }

  private async authenticate(dto: LoginDto): Promise<AuthUserRecord> {
    const user = await this.authRepository.findByIdentifier(dto.identifier);
    if (!user) {
      await this.audit.record({
        action: 'AUTH_FAILED',
        resource: 'auth/login',
        metadata: { reason: 'unknown_identifier' },
      });
      throw new UnauthorizedException('Invalid credentials');
    }
    const ok = await bcrypt.compare(dto.secret, user.passwordHash);
    if (!ok) {
      await this.audit.record({
        actorId: user.id,
        action: 'AUTH_FAILED',
        resource: 'auth/login',
        metadata: { reason: 'bad_secret' },
      });
      throw new UnauthorizedException('Invalid credentials');
    }
    return user;
  }

  async refresh(
    rawRefresh: string | undefined,
    reply: FastifyReply,
    mode: AuthClientMode = 'web',
  ): Promise<LoginResponseDto> {
    if (!rawRefresh) {
      throw new UnauthorizedException('Missing refresh token');
    }
    const stored = await this.authRepository.findRefreshByHash(
      hashToken(rawRefresh),
    );
    if (!stored) {
      throw new UnauthorizedException('Invalid refresh token');
    }
    if (stored.revokedAt) {
      await this.authRepository.revokeAllForUser(stored.userId);
      throw new UnauthorizedException('Refresh token reuse detected');
    }
    if (stored.expiresAt.getTime() < Date.now()) {
      throw new UnauthorizedException('Refresh token expired');
    }
    await this.authRepository.revokeRefreshToken(stored.id);
    const user = await this.authRepository.findAuthUserById(stored.userId);
    if (!user) {
      throw new UnauthorizedException('User not found');
    }
    return this.sessions.issueSession(user, undefined, reply, mode);
  }

  async logout(
    rawRefresh: string | undefined,
    reply: FastifyReply,
    mode: AuthClientMode = 'web',
  ): Promise<void> {
    if (rawRefresh) {
      const stored = await this.authRepository.findRefreshByHash(
        hashToken(rawRefresh),
      );
      if (stored && !stored.revokedAt) {
        await this.authRepository.revokeRefreshToken(stored.id);
      }
    }
    if (mode === 'web') {
      this.sessions.clearRefreshCookie(reply);
    }
  }

  async getMe(userId: string): Promise<MeResponseDto> {
    const user = await this.authRepository.findAuthUserById(userId);
    if (!user) {
      throw new UnauthorizedException('User not found');
    }
    return this.toMeResponse(user);
  }

  toMeResponse(user: AuthUserRecord): MeResponseDto {
    return {
      id: user.id,
      displayName: user.displayName,
      role: user.role,
      flatId: user.flatId,
      preferredLocale: user.preferredLocale,
    };
  }
}
