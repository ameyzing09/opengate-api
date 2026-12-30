import {
  Body,
  Controller,
  Headers,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { FastifyReply } from 'fastify';
import { resolveAuthClientMode } from '../auth/auth-client.js';
import type { LoginResponseDto } from '../auth/auth.types.js';
import { ActivationService } from './activation.service.js';
import { BootstrapService } from './bootstrap.service.js';
import {
  ActivateAccountDto,
  GuardRedeemDto,
  RegisterRequestDto,
} from './dto/activate.dto.js';
import { BootstrapSocietyDto } from './dto/bootstrap.dto.js';
import { GuardProvisionService } from './guard-provision.service.js';
import { IpRateLimitGuard } from './ip-rate-limit.guard.js';
import { RegistrationService } from './registration.service.js';

@ApiTags('onboarding')
@Controller('api/v1/onboarding')
export class OnboardingPublicController {
  constructor(
    private readonly bootstrap: BootstrapService,
    private readonly activation: ActivationService,
    private readonly registration: RegistrationService,
    private readonly guards: GuardProvisionService,
  ) {}

  @Post('bootstrap')
  bootstrapSociety(
    @Body() body: BootstrapSocietyDto,
  ): Promise<{ societyCode: string }> {
    return this.bootstrap.bootstrap(body);
  }

  @Post('activate')
  @UseGuards(IpRateLimitGuard)
  activate(
    @Body() body: ActivateAccountDto,
    @Headers('x-opengate-client') client: string | undefined,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<LoginResponseDto> {
    return this.activation.activate(
      body,
      reply,
      resolveAuthClientMode(client),
    );
  }

  @Post('register-request')
  @UseGuards(IpRateLimitGuard)
  register(
    @Body() body: RegisterRequestDto,
  ): Promise<{ requestId: string; status: 'PENDING' }> {
    return this.registration.submit(body);
  }

  @Post('guard-provision/redeem')
  @UseGuards(IpRateLimitGuard)
  redeem(@Body() body: GuardRedeemDto): Promise<{
    societyName: string;
    guardDisplayName: string;
    loginIdentifierHint: string;
  }> {
    return this.guards.redeem(body.token);
  }
}
