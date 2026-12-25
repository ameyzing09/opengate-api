import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { REFRESH_COOKIE_NAME } from '../../common/auth/auth.constants.js';
import { JwtAuthGuard } from '../../common/security/jwt-auth.guard.js';
import { CurrentUser } from '../../common/security/current-user.decorator.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { LoginDto } from './dto/login.dto.js';
import { AuthService } from './auth.service.js';
import type { LoginResponseDto, MeResponseDto } from './auth.types.js';

type CookieRequest = FastifyRequest & {
  cookies: Record<string, string | undefined>;
};

@ApiTags('auth')
@Controller('api/v1/auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @ApiOkResponse({ description: 'JWT access token; refresh token in HttpOnly cookie' })
  login(
    @Body() body: LoginDto,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<LoginResponseDto> {
    return this.authService.login(body, reply);
  }

  @Post('refresh')
  refresh(
    @Req() req: CookieRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<LoginResponseDto> {
    return this.authService.refresh(req.cookies[REFRESH_COOKIE_NAME], reply);
  }

  @Post('logout')
  logout(
    @Req() req: CookieRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<{ ok: true }> {
    return this.authService
      .logout(req.cookies[REFRESH_COOKIE_NAME], reply)
      .then(() => ({ ok: true }));
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOkResponse({ description: 'Current user profile (no secrets)' })
  me(@CurrentUser() user: AuthenticatedUser): Promise<MeResponseDto> {
    return this.authService.getMe(user.id);
  }
}