import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcrypt';
import { describe, expect, it, vi } from 'vitest';
import { Role } from '../../common/enums/role.enum.js';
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

  it('rejects unknown identifier', async () => {
    const authRepository = {
      findByIdentifier: vi.fn().mockResolvedValue(null),
    } as unknown as AuthRepository;
    const service = new AuthService(authRepository, jwt, audit);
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

  it('returns access token on successful login', async () => {
    const hash = await bcrypt.hash('Test@1234', 10);
    const authRepository = {
      findByIdentifier: vi.fn().mockResolvedValue({
        id: 'u1',
        email: 'guard@opengate.local',
        displayName: 'Guard',
        passwordHash: hash,
        role: Role.GUARD,
        flatId: null,
        preferredLocale: 'en',
      }),
      createRefreshToken: vi.fn().mockResolvedValue(undefined),
    } as unknown as AuthRepository;
    const service = new AuthService(authRepository, jwt, audit);
    const result = await service.login(
      { identifier: 'guard@opengate.local', secret: 'Test@1234' },
      reply as never,
    );
    expect(result.accessToken).toBe('access-token');
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'AUTH_LOGIN' }),
    );
  });
});
