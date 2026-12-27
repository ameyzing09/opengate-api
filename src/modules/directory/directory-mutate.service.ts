import {
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AUDIT_LOGGER,
  type IAuditLogger,
} from '../../common/interfaces/audit-logger.interface.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { resolveManagedFlatId } from './directory-access.js';
import { DirectoryRepository } from './directory.repository.js';
import type {
  CreateEmergencyContactDto,
  CreateFlatMemberDto,
  CreateFlatPetDto,
  UpdateFlatMemberDto,
} from './dto/directory.dto.js';
import { FlatDirectoryRoleMapper } from './mappers/flat-directory-role.mapper.js';
import type {
  FlatEmergencyContactDto,
  FlatMemberDto,
  FlatPetDto,
} from './directory.types.js';

@Injectable()
export class DirectoryMutateService {
  private readonly mapper = new FlatDirectoryRoleMapper();

  constructor(
    private readonly repository: DirectoryRepository,
    @Inject(AUDIT_LOGGER) private readonly audit: IAuditLogger,
  ) {}

  async addMember(
    user: AuthenticatedUser,
    flatId: string,
    dto: CreateFlatMemberDto,
  ): Promise<FlatMemberDto> {
    const scoped = await this.requireFlat(user, flatId);
    const member = await this.repository.createMember({
      flatId: scoped,
      fullName: dto.fullName,
      relation: dto.relation,
      phone: dto.phone ?? null,
      isPrimaryContact: dto.isPrimaryContact ?? false,
      isEmergencyContact: dto.isEmergencyContact ?? false,
    });
    await this.auditChange(user, scoped, 'member', 'CREATE');
    return this.mapper.mapMember(user.role, member);
  }

  async patchMember(
    user: AuthenticatedUser,
    flatId: string,
    memberId: string,
    dto: UpdateFlatMemberDto,
  ): Promise<FlatMemberDto> {
    const scoped = await this.requireFlat(user, flatId);
    const existing = await this.repository.findMember(scoped, memberId);
    if (!existing) {
      throw new NotFoundException('Member not found');
    }
    const member = await this.repository.updateMember(memberId, dto);
    await this.auditChange(user, scoped, 'member', 'UPDATE');
    return this.mapper.mapMember(user.role, member);
  }

  async removeMember(
    user: AuthenticatedUser,
    flatId: string,
    memberId: string,
  ): Promise<void> {
    const scoped = await this.requireFlat(user, flatId);
    const existing = await this.repository.findMember(scoped, memberId);
    if (!existing) {
      throw new NotFoundException('Member not found');
    }
    await this.repository.deleteMember(memberId);
    await this.auditChange(user, scoped, 'member', 'DELETE');
  }

  async addPet(
    user: AuthenticatedUser,
    flatId: string,
    dto: CreateFlatPetDto,
  ): Promise<FlatPetDto> {
    const scoped = await this.requireFlat(user, flatId);
    const pet = await this.repository.createPet({
      flatId: scoped,
      name: dto.name,
      species: dto.species,
      breed: dto.breed ?? null,
      vaccinationValidUntil: dto.vaccinationValidUntil
        ? new Date(dto.vaccinationValidUntil)
        : null,
    });
    await this.auditChange(user, scoped, 'pet', 'CREATE');
    return this.mapper.mapPet(user.role, pet);
  }

  async removePet(
    user: AuthenticatedUser,
    flatId: string,
    petId: string,
  ): Promise<void> {
    const scoped = await this.requireFlat(user, flatId);
    const existing = await this.repository.findPet(scoped, petId);
    if (!existing) {
      throw new NotFoundException('Pet not found');
    }
    await this.repository.deletePet(petId);
    await this.auditChange(user, scoped, 'pet', 'DELETE');
  }

  async addContact(
    user: AuthenticatedUser,
    flatId: string,
    dto: CreateEmergencyContactDto,
  ): Promise<FlatEmergencyContactDto> {
    const scoped = await this.requireFlat(user, flatId);
    const contact = await this.repository.createContact({
      flatId: scoped,
      contactName: dto.contactName,
      relation: dto.relation,
      phone: dto.phone,
    });
    await this.auditChange(user, scoped, 'emergencyContact', 'CREATE');
    return this.mapper.mapContact(user.role, contact);
  }

  async removeContact(
    user: AuthenticatedUser,
    flatId: string,
    contactId: string,
  ): Promise<void> {
    const scoped = await this.requireFlat(user, flatId);
    const existing = await this.repository.findContact(scoped, contactId);
    if (!existing) {
      throw new NotFoundException('Emergency contact not found');
    }
    await this.repository.deleteContact(contactId);
    await this.auditChange(user, scoped, 'emergencyContact', 'DELETE');
  }

  private async requireFlat(
    user: AuthenticatedUser,
    flatId: string,
  ): Promise<string> {
    const scoped = resolveManagedFlatId(user, flatId);
    const detail = await this.repository.findDetail(scoped);
    if (!detail) {
      throw new NotFoundException('Flat not found');
    }
    return scoped;
  }

  private async auditChange(
    user: AuthenticatedUser,
    flatId: string,
    entityType: string,
    action: string,
  ): Promise<void> {
    await this.audit.record({
      actorId: user.id,
      action: 'DIRECTORY_UPDATED',
      resource: `directory/flats/${flatId}`,
      metadata: { flatId, entityType, action },
    });
  }
}
