import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { FastifyReply } from 'fastify';
import {
  ACCESS_TOKEN_TTL_SEC,
  JWT_ACCESS_PAYLOAD_KEY,
  REFRESH_COOKIE_NAME,
  REFRESH_TOKEN_TTL_MS,
} from '../../common/auth/auth.constants.js';
import {
  generateRefreshToken,
  hashToken,
} from '../../common/auth/token-hash.util.js';
import type { AuthClientMode } from './auth-client.js';
import { AuthRepository } from './auth.repository.js';
import type { AuthUserRecord, LoginResponseDto } from './auth.types.js';

@Injectable()
export class AuthSessionService {
  constructor(
    private readonly authRepository: AuthRepository,
    private readonly jwtService: JwtService,
  ) {}

  async issueSession(
    user: AuthUserRecord,
    deviceLabel: string | undefined,
    reply: FastifyReply,
    mode: AuthClientMode,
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
    if (mode === 'native') {
      return {
        accessToken,
        expiresIn: ACCESS_TOKEN_TTL_SEC,
        refreshToken: rawRefresh,
      };
    }
    this.setRefreshCookie(reply, rawRefresh, expiresAt);
    return { accessToken, expiresIn: ACCESS_TOKEN_TTL_SEC };
  }

  clearRefreshCookie(reply: FastifyReply): void {
    void reply.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/v1/auth' });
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
}
