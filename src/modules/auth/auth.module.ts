import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuditModule } from '../../infrastructure/audit/audit.module.js';
import { JwtAuthGuard } from '../../common/security/jwt-auth.guard.js';
import {
  ACCESS_TOKEN_TTL_SEC,
  resolveJwtSecret,
} from '../../common/auth/auth.constants.js';
import { AuthController } from './auth.controller.js';
import { AuthRepository } from './auth.repository.js';
import { AuthService } from './auth.service.js';
import { AuthSessionService } from './auth-session.service.js';

@Module({
  imports: [
    AuditModule,
    JwtModule.register({
      secret: resolveJwtSecret(),
      signOptions: { expiresIn: ACCESS_TOKEN_TTL_SEC },
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, AuthSessionService, AuthRepository, JwtAuthGuard],
  exports: [JwtModule, JwtAuthGuard, AuthService, AuthSessionService],
})
export class AuthModule {}
