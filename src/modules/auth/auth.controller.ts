import {
  Body,
  Controller,
  Get,
  Headers,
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
import { resolveAuthClientMode } from './auth-client.js';
import { LoginDto } from './dto/login.dto.js';
import { LogoutDto } from './dto/logout.dto.js';
import { RefreshTokenDto } from './dto/refresh-token.dto.js';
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
  @ApiOkResponse({
    description:
      'JWT access token; web refresh in HttpOnly cookie, native refresh in JSON',
  })
  login(
    @Body() body: LoginDto,
    @Headers('x-opengate-client') client: string | undefined,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<LoginResponseDto> {
    return this.authService.login(body, reply, resolveAuthClientMode(client));
  }

  @Post('refresh')
  refresh(
    @Req() req: CookieRequest,
    @Body() body: RefreshTokenDto | undefined,
    @Headers('x-opengate-client') client: string | undefined,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<LoginResponseDto> {
    const mode = resolveAuthClientMode(client);
    const raw =
      mode === 'native'
        ? body?.refreshToken
        : req.cookies[REFRESH_COOKIE_NAME];
    return this.authService.refresh(raw, reply, mode);
  }

  @Post('logout')
  logout(
    @Req() req: CookieRequest,
    @Body() body: LogoutDto | undefined,
    @Headers('x-opengate-client') client: string | undefined,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<{ ok: true }> {
    const mode = resolveAuthClientMode(client);
    const raw =
      mode === 'native'
        ? body?.refreshToken
        : req.cookies[REFRESH_COOKIE_NAME];
    return this.authService.logout(raw, reply, mode).then(() => ({ ok: true }));
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOkResponse({ description: 'Current user profile (no secrets)' })
  me(@CurrentUser() user: AuthenticatedUser): Promise<MeResponseDto> {
    return this.authService.getMe(user.id);
  }
}
