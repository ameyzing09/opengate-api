import {
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcrypt';
import { FastifyReply } from 'fastify';
import {
  ACCESS_TOKEN_TTL_SEC,
  REFRESH_COOKIE_NAME,
  REFRESH_TOKEN_TTL_MS,
  JWT_ACCESS_PAYLOAD_KEY,
} from '../../common/auth/auth.constants.js';
import {
  generateRefreshToken,
  hashToken,
} from '../../common/auth/token-hash.util.js';
import {
  AUDIT_LOGGER,
  type IAuditLogger,
} from '../../common/interfaces/audit-logger.interface.js';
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
    private readonly jwtService: JwtService,
    @Inject(AUDIT_LOGGER) private readonly audit: IAuditLogger,
  ) {}

  async login(
    dto: LoginDto,
    reply: FastifyReply,
  ): Promise<LoginResponseDto> {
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
    const tokens = await this.issueSession(user, dto.deviceLabel, reply);
    await this.audit.record({
      actorId: user.id,
      action: 'AUTH_LOGIN',
      resource: 'auth/login',
    });
    return tokens;
  }

  async refresh(
    rawRefresh: string | undefined,
    reply: FastifyReply,
  ): Promise<LoginResponseDto> {
    if (!rawRefresh) {
      throw new UnauthorizedException('Missing refresh token');
    }
    const tokenHash = hashToken(rawRefresh);
    const stored = await this.authRepository.findRefreshByHash(tokenHash);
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
    return this.issueSession(user, undefined, reply);
  }

  async logout(rawRefresh: string | undefined, reply: FastifyReply): Promise<void> {
    if (rawRefresh) {
      const stored = await this.authRepository.findRefreshByHash(
        hashToken(rawRefresh),
      );
      if (stored && !stored.revokedAt) {
        await this.authRepository.revokeRefreshToken(stored.id);
      }
    }
    this.clearRefreshCookie(reply);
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

  private async issueSession(
    user: AuthUserRecord,
    deviceLabel: string | undefined,
    reply: FastifyReply,
  ): Promise<LoginResponseDto> {
    const accessToken = await this.jwtService.signAsync({
      [JWT_ACCESS_PAYLOAD_KEY]: user.id,
      role: user.role,
      flatId: user.flatId,
      displayName: user.displayName,
      preferredLocale: user.preferredLocale,
    });
    const rawRefresh = generateRefreshToken();
    const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_MS);
    await this.authRepository.createRefreshToken({
      userId: user.id,
      tokenHash: hashToken(rawRefresh),
      deviceLabel,
      expiresAt,
    });
    this.setRefreshCookie(reply, rawRefresh, expiresAt);
    return { accessToken, expiresIn: ACCESS_TOKEN_TTL_SEC };
  }

  private setRefreshCookie(
    reply: FastifyReply,
    token: string,
    expiresAt: Date,
  ): void {
    void reply.setCookie(REFRESH_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'strict',
      secure: process.env.NODE_ENV === 'production',
      path: '/api/v1/auth',
      expires: expiresAt,
    });
  }

  private clearRefreshCookie(reply: FastifyReply): void {
    void reply.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/v1/auth' });
  }
}
