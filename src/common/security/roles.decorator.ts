import { SetMetadata } from '@nestjs/common';
import { Role } from '../enums/role.enum.js';

export const ROLES_KEY = 'roles';

export const ALL_ROLES: readonly Role[] = Object.values(Role);

export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);