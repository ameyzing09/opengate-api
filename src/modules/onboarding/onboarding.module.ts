import { Module } from '@nestjs/common';
import { RbacGuard } from '../../common/security/rbac.guard.js';
import { AuditModule } from '../../infrastructure/audit/audit.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { ActivationService } from './activation.service.js';
import { BootstrapService } from './bootstrap.service.js';
import { FamilyInviteService } from './family-invite.service.js';
import { GuardProvisionService } from './guard-provision.service.js';
import { GuardTokenRepository } from './guard-token.repository.js';
import { ImportRepository } from './import.repository.js';
import { InviteRepository } from './invite.repository.js';
import { IpRateLimitGuard } from './ip-rate-limit.guard.js';
import { OnboardingCommitteeController } from './onboarding-committee.controller.js';
import { OnboardingFamilyController } from './onboarding-family.controller.js';
import { OnboardingFlatRepository } from './onboarding-flat.repository.js';
import { OnboardingImportController } from './onboarding-import.controller.js';
import { OnboardingPublicController } from './onboarding-public.controller.js';
import { OnboardingUserRepository } from './onboarding-user.repository.js';
import { PublicController } from './public.controller.js';
import { PublicDiscoveryService } from './public-discovery.service.js';
import { ReadinessService } from './readiness.service.js';
import { RegistrationRepository } from './registration.repository.js';
import { RegistrationReviewService } from './registration-review.service.js';
import { RegistrationService } from './registration.service.js';
import { ResidentImportService } from './resident-import.service.js';
import { SocietyConfigRepository } from './society-config.repository.js';
import { StaffImportService } from './staff-import.service.js';
import { StructureService } from './structure.service.js';

@Module({
  imports: [AuditModule, AuthModule, NotificationsModule],
  controllers: [
    PublicController,
    OnboardingPublicController,
    OnboardingCommitteeController,
    OnboardingImportController,
    OnboardingFamilyController,
  ],
  providers: [
    PublicDiscoveryService,
    BootstrapService,
    ActivationService,
    RegistrationService,
    RegistrationReviewService,
    StructureService,
    ResidentImportService,
    StaffImportService,
    FamilyInviteService,
    GuardProvisionService,
    ReadinessService,
    SocietyConfigRepository,
    OnboardingFlatRepository,
    OnboardingUserRepository,
    InviteRepository,
    RegistrationRepository,
    GuardTokenRepository,
    ImportRepository,
    IpRateLimitGuard,
    RbacGuard,
  ],
})
export class OnboardingModule {}
