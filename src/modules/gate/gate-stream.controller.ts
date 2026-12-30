import { Controller, Get, Req, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { Role } from '../../common/enums/role.enum.js';
import { CurrentUser } from '../../common/security/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/security/jwt-auth.guard.js';
import { RbacGuard } from '../../common/security/rbac.guard.js';
import { Roles } from '../../common/security/roles.decorator.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { GateStreamService } from './gate-stream.service.js';
import type { GateEntryDomain } from './gate.types.js';

const HEARTBEAT_MS = 25_000;

@ApiTags('gate')
@ApiBearerAuth()
@Controller('api/v1/gate')
@UseGuards(JwtAuthGuard, RbacGuard)
export class GateStreamController {
  constructor(private readonly streamService: GateStreamService) {}

  @Get('entries/stream')
  @Roles(Role.GUARD, Role.RESIDENT)
  @ApiProduces('text/event-stream')
  stream(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: FastifyRequest,
    @Res() reply: FastifyReply,
  ): void {
    this.openStream(user, req, reply);
  }

  private openStream(
    user: AuthenticatedUser,
    req: FastifyRequest,
    reply: FastifyReply,
  ): void {
    reply.hijack();
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    });
    const writeEvent = (name: string, entry: GateEntryDomain): void => {
      const dto = this.streamService.project(user, entry);
      if (dto) {
        reply.raw.write(`event: ${name}\ndata: ${JSON.stringify(dto)}\n\n`);
      }
    };
    this.bindStream(req, reply, writeEvent);
  }

  private bindStream(
    req: FastifyRequest,
    reply: FastifyReply,
    writeEvent: (name: string, entry: GateEntryDomain) => void,
  ): void {
    const offCreated = this.streamService.subscribe('entry.created', (entry) => {
      writeEvent('entry.created', entry);
    });
    const offDecided = this.streamService.subscribe('entry.decided', (entry) => {
      writeEvent('entry.decided', entry);
    });
    const heartbeat = setInterval(() => {
      reply.raw.write(': heartbeat\n\n');
    }, HEARTBEAT_MS);
    let closed = false;
    const cleanup = (): void => {
      if (closed) {
        return;
      }
      closed = true;
      clearInterval(heartbeat);
      offCreated();
      offDecided();
    };
    req.raw.on('close', cleanup);
    reply.raw.on('close', cleanup);
  }
}
