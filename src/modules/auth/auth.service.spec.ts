import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcrypt';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { REFRESH_COOKIE_NAME } from '../../common/auth/auth.constants.js';
import { hashToken } from '../../common/auth/token-hash.util.js';
import { Role } from '../../common/enums/role.enum.js';
import { AuthSessionService } from './auth-session.service.js';
import { AuthService } from './auth.service.js';
import type { AuthRepository } from './auth.repository.js';

describe('AuthService', () => {
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  const jwt = {
    signAsync: vi.fn().mockResolvedValue('access-token'),
  } as unknown as JwtService;

  const reply = {
    setCookie: vi.fn(),
    clearCookie: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  const baseUser = {
    id: 'u1',
    email: 'guard@opengate.local',
    displayName: 'Guard',
    role: Role.GUARD,
    flatId: null,
    preferredLocale: 'en',
  };

  function serviceWith(authRepository: AuthRepository): AuthService {
    const sessions = new AuthSessionService(authRepository, jwt);
    return new AuthService(authRepository, sessions, audit);
  }

  it('rejects unknown identifier with AUTH_FAILED audit', async () => {
    const authRepository = {
      findByIdentifier: vi.fn().mockResolvedValue(null),
    } as unknown as AuthRepository;
    const service = serviceWith(authRepository);
    await expect(
      service.login(
        { identifier: 'x@y.z', secret: 'Test@1234' },
        reply as never,
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'AUTH_FAILED' }),
    );
  });

  it('returns access token and refresh cookie on successful login', async () => {
    const hash = await bcrypt.hash('Test@1234', 10);
    const createRefreshToken = vi.fn().mockResolvedValue(undefined);
    const authRepository = {
      findByIdentifier: vi.fn().mockResolvedValue({
        ...baseUser,
        passwordHash: hash,
      }),
      createRefreshToken,
    } as unknown as AuthRepository;
    const service = serviceWith(authRepository);
    const result = await service.login(
      { identifier: 'guard@opengate.local', secret: 'Test@1234' },
      reply as never,
    );
    expect(result.accessToken).toBe('access-token');
    expect(result.expiresIn).toBeGreaterThan(0);
    expect(result.refreshToken).toBeUndefined();
    expect(createRefreshToken).toHaveBeenCalledOnce();
    expect(reply.setCookie).toHaveBeenCalledWith(
      REFRESH_COOKIE_NAME,
      expect.any(String),
      expect.objectContaining({ httpOnly: true }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'AUTH_LOGIN', actorId: 'u1' }),
    );
  });

  it('returns 401 on bad password and audits without credentials', async () => {
    const hash = await bcrypt.hash('Test@1234', 10);
    const authRepository = {
      findByIdentifier: vi.fn().mockResolvedValue({
        ...baseUser,
        passwordHash: hash,
      }),
    } as unknown as AuthRepository;
    const service = serviceWith(authRepository);
    const wrongSecret = 'WrongSecret99!';
    await expect(
      service.login(
        { identifier: 'guard@opengate.local', secret: wrongSecret },
        reply as never,
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(audit.record).toHaveBeenCalledWith({
      actorId: 'u1',
      action: 'AUTH_FAILED',
      resource: 'auth/login',
      metadata: { reason: 'bad_secret' },
    });
    const auditPayload = JSON.stringify(audit.record.mock.calls);
    expect(auditPayload).not.toContain(wrongSecret);
    expect(auditPayload).not.toContain('Test@1234');
  });

  it('rotates refresh token and rejects reuse', async () => {
    const rawRefresh = 'refresh-token-raw-value';
    const tokenHash = hashToken(rawRefresh);
    const expiresAt = new Date(Date.now() + 60_000);
    const activeStored = {
      id: 'rt1',
      userId: 'u1',
      revokedAt: null as Date | null,
      expiresAt,
    };
    const revokeRefreshToken = vi.fn().mockResolvedValue(undefined);
    const findRefreshByHash = vi
      .fn()
      .mockResolvedValueOnce(activeStored)
      .mockResolvedValueOnce({
        ...activeStored,
        revokedAt: new Date(),
      });
    const revokeAllForUser = vi.fn().mockResolvedValue(undefined);
    const authRepository = {
      findRefreshByHash,
      revokeRefreshToken,
      revokeAllForUser,
      findAuthUserById: vi.fn().mockResolvedValue({
        ...baseUser,
        passwordHash: 'hash',
      }),
      createRefreshToken: vi.fn().mockResolvedValue(undefined),
    } as unknown as AuthRepository;
    const service = serviceWith(authRepository);

    const first = await service.refresh(rawRefresh, reply as never);
    expect(first.accessToken).toBe('access-token');
    expect(revokeRefreshToken).toHaveBeenCalledWith('rt1');
    expect(findRefreshByHash).toHaveBeenCalledWith(tokenHash);

    await expect(
      service.refresh(rawRefresh, reply as never),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(revokeAllForUser).toHaveBeenCalledWith('u1');
  });
});
