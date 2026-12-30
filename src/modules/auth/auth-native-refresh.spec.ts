import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcrypt';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { REFRESH_COOKIE_NAME } from '../../common/auth/auth.constants.js';
import { hashToken } from '../../common/auth/token-hash.util.js';
import { Role } from '../../common/enums/role.enum.js';
import { AuthSessionService } from './auth-session.service.js';
import { AuthService } from './auth.service.js';
import type { AuthRepository } from './auth.repository.js';

describe('Auth native refresh', () => {
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  const jwt = {
    signAsync: vi.fn().mockResolvedValue('access-token'),
  } as unknown as JwtService;
  const reply = { setCookie: vi.fn(), clearCookie: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  const phoneUser = {
    id: 'u-phone',
    email: null,
    displayName: 'Phone Resident',
    role: Role.RESIDENT,
    flatId: 'flat-1',
    preferredLocale: 'en',
  };

  function build(repo: Partial<AuthRepository>): AuthService {
    const sessions = new AuthSessionService(repo as AuthRepository, jwt);
    return new AuthService(repo as AuthRepository, sessions, audit);
  }

  it('keeps web login on HttpOnly cookie without JSON refreshToken', async () => {
    const hash = await bcrypt.hash('Test@1234', 10);
    const service = build({
      findByIdentifier: vi.fn().mockResolvedValue({
        ...phoneUser,
        email: 'resident@opengate.local',
        passwordHash: hash,
      }),
      createRefreshToken: vi.fn().mockResolvedValue(undefined),
    });
    const result = await service.login(
      { identifier: 'resident@opengate.local', secret: 'Test@1234' },
      reply as never,
      'web',
    );
    expect(result.refreshToken).toBeUndefined();
    expect(reply.setCookie).toHaveBeenCalledWith(
      REFRESH_COOKIE_NAME,
      expect.any(String),
      expect.objectContaining({ httpOnly: true }),
    );
  });

  it('returns JSON refreshToken for native login and skips the cookie', async () => {
    const hash = await bcrypt.hash('Test@1234', 10);
    const service = build({
      findByIdentifier: vi.fn().mockResolvedValue({
        ...phoneUser,
        passwordHash: hash,
      }),
      createRefreshToken: vi.fn().mockResolvedValue(undefined),
    });
    const result = await service.login(
      { identifier: '9876543210', secret: 'Test@1234' },
      reply as never,
      'native',
    );
    expect(result.refreshToken).toEqual(expect.any(String));
    expect(reply.setCookie).not.toHaveBeenCalled();
  });

  it('rotates native refresh tokens and revokes all on reuse', async () => {
    const rawRefresh = 'native-refresh-raw';
    const stored = {
      id: 'rt-n',
      userId: 'u-phone',
      revokedAt: null as Date | null,
      expiresAt: new Date(Date.now() + 60_000),
    };
    const findRefreshByHash = vi
      .fn()
      .mockResolvedValueOnce(stored)
      .mockResolvedValueOnce({ ...stored, revokedAt: new Date() });
    const revokeAllForUser = vi.fn().mockResolvedValue(undefined);
    const service = build({
      findRefreshByHash,
      revokeRefreshToken: vi.fn().mockResolvedValue(undefined),
      revokeAllForUser,
      findAuthUserById: vi.fn().mockResolvedValue({
        ...phoneUser,
        passwordHash: 'hash',
      }),
      createRefreshToken: vi.fn().mockResolvedValue(undefined),
    });
    const first = await service.refresh(rawRefresh, reply as never, 'native');
    expect(first.refreshToken).toEqual(expect.any(String));
    expect(reply.setCookie).not.toHaveBeenCalled();
    expect(findRefreshByHash).toHaveBeenCalledWith(hashToken(rawRefresh));
    await expect(
      service.refresh(rawRefresh, reply as never, 'native'),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(revokeAllForUser).toHaveBeenCalledWith('u-phone');
  });
});
