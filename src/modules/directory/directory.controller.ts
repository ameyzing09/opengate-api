import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '../../common/enums/role.enum.js';
import { CurrentUser } from '../../common/security/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/security/jwt-auth.guard.js';
import { RbacGuard } from '../../common/security/rbac.guard.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { Roles } from '../../common/security/roles.decorator.js';
import { DirectoryMutateService } from './directory-mutate.service.js';
import { DirectoryService } from './directory.service.js';
import type {
  FlatDirectoryDetailDto,
  FlatDirectoryListItemDto,
  FlatEmergencyContactDto,
  FlatMemberDto,
  FlatPetDto,
} from './directory.types.js';
import {
  CreateEmergencyContactDto,
  CreateFlatMemberDto,
  CreateFlatPetDto,
  ListDirectoryFlatsQueryDto,
  UpdateFlatMemberDto,
} from './dto/directory.dto.js';

const MANAGERS: Role[] = [Role.RESIDENT, Role.SECRETARY, Role.CHAIRMAN];

@ApiTags('directory')
@ApiBearerAuth()
@Controller('api/v1/directory')
@UseGuards(JwtAuthGuard, RbacGuard)
export class DirectoryController {
  constructor(
    private readonly directory: DirectoryService,
    private readonly mutate: DirectoryMutateService,
  ) {}

  @Get('my-flat')
  @Roles(Role.RESIDENT)
  myFlat(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<FlatDirectoryDetailDto> {
    return this.directory.myFlat(user);
  }

  @Get('flats')
  @Roles(Role.SECRETARY, Role.CHAIRMAN)
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListDirectoryFlatsQueryDto,
  ): Promise<{ data: FlatDirectoryListItemDto[] }> {
    return { data: await this.directory.listFlats(user, query) };
  }

  @Get('flats/:flatId')
  @Roles(Role.SECRETARY, Role.CHAIRMAN)
  getFlat(
    @CurrentUser() user: AuthenticatedUser,
    @Param('flatId', ParseUUIDPipe) flatId: string,
  ): Promise<FlatDirectoryDetailDto> {
    return this.directory.getFlat(user, flatId);
  }

  @Post('flats/:flatId/members')
  @Roles(...MANAGERS)
  addMember(
    @CurrentUser() user: AuthenticatedUser,
    @Param('flatId', ParseUUIDPipe) flatId: string,
    @Body() body: CreateFlatMemberDto,
  ): Promise<FlatMemberDto> {
    return this.mutate.addMember(user, flatId, body);
  }

  @Patch('flats/:flatId/members/:memberId')
  @Roles(...MANAGERS)
  patchMember(
    @CurrentUser() user: AuthenticatedUser,
    @Param('flatId', ParseUUIDPipe) flatId: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
    @Body() body: UpdateFlatMemberDto,
  ): Promise<FlatMemberDto> {
    return this.mutate.patchMember(user, flatId, memberId, body);
  }

  @Delete('flats/:flatId/members/:memberId')
  @Roles(...MANAGERS)
  @HttpCode(204)
  async removeMember(
    @CurrentUser() user: AuthenticatedUser,
    @Param('flatId', ParseUUIDPipe) flatId: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
  ): Promise<void> {
    await this.mutate.removeMember(user, flatId, memberId);
  }

  @Post('flats/:flatId/pets')
  @Roles(...MANAGERS)
  addPet(
    @CurrentUser() user: AuthenticatedUser,
    @Param('flatId', ParseUUIDPipe) flatId: string,
    @Body() body: CreateFlatPetDto,
  ): Promise<FlatPetDto> {
    return this.mutate.addPet(user, flatId, body);
  }

  @Delete('flats/:flatId/pets/:petId')
  @Roles(...MANAGERS)
  @HttpCode(204)
  async removePet(
    @CurrentUser() user: AuthenticatedUser,
    @Param('flatId', ParseUUIDPipe) flatId: string,
    @Param('petId', ParseUUIDPipe) petId: string,
  ): Promise<void> {
    await this.mutate.removePet(user, flatId, petId);
  }

  @Post('flats/:flatId/emergency-contacts')
  @Roles(...MANAGERS)
  addContact(
    @CurrentUser() user: AuthenticatedUser,
    @Param('flatId', ParseUUIDPipe) flatId: string,
    @Body() body: CreateEmergencyContactDto,
  ): Promise<FlatEmergencyContactDto> {
    return this.mutate.addContact(user, flatId, body);
  }

  @Delete('flats/:flatId/emergency-contacts/:contactId')
  @Roles(...MANAGERS)
  @HttpCode(204)
  async removeContact(
    @CurrentUser() user: AuthenticatedUser,
    @Param('flatId', ParseUUIDPipe) flatId: string,
    @Param('contactId', ParseUUIDPipe) contactId: string,
  ): Promise<void> {
    await this.mutate.removeContact(user, flatId, contactId);
  }
}
