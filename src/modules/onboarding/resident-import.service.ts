import { Inject, Injectable } from '@nestjs/common';
import { InviteResidentType } from '../../common/enums/onboarding.enum.js';
import { VehicleType } from '../../common/enums/vehicle-type.enum.js';
import {
  AUDIT_LOGGER,
  type IAuditLogger,
} from '../../common/interfaces/audit-logger.interface.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { parseCsvTable } from './domain/csv-parser.js';
import {
  generateCrockfordCode,
  hashOnboardingSecret,
} from './domain/onboarding-code.js';
import { encodeActivateQr } from './domain/onboarding-qr.js';
import {
  previewResidentRows,
  type ImportPreview,
  type ResidentImportRow,
} from './domain/resident-import.preview.js';
import { ImportRepository } from './import.repository.js';
import { InviteRepository } from './invite.repository.js';
import { FLAT_INVITE_TTL_MS } from './onboarding.constants.js';
import { OnboardingFlatRepository } from './onboarding-flat.repository.js';
import { SocietyConfigRepository } from './society-config.repository.js';
import { normalizePlate } from '../vehicles/plate.util.js';

export type ResidentSlip = {
  wing: string;
  flatNumber: string;
  targetName: string;
  rawCode: string;
  activateQrPayload: string;
};

@Injectable()
export class ResidentImportService {
  constructor(
    private readonly flats: OnboardingFlatRepository,
    private readonly invites: InviteRepository,
    private readonly imports: ImportRepository,
    private readonly config: SocietyConfigRepository,
    @Inject(AUDIT_LOGGER) private readonly audit: IAuditLogger,
  ) {}

  preview(csv: string): Omit<ImportPreview<ResidentImportRow>, 'validRows'> {
    const preview = previewResidentRows(parseCsvTable(csv));
    return {
      validCount: preview.validCount,
      errorCount: preview.errorCount,
      warnings: preview.warnings,
      rowErrors: preview.rowErrors,
    };
  }

  async commit(
    user: AuthenticatedUser,
    csv: string,
  ): Promise<{ createdInvitesCount: number; slips: ResidentSlip[] }> {
    const preview = previewResidentRows(parseCsvTable(csv));
    const society = await this.config.find();
    const slips: ResidentSlip[] = [];
    for (const row of preview.validRows) {
      const slip = await this.commitRow(user, row, society);
      if (slip) {
        slips.push(slip);
      }
    }
    await this.audit.record({
      actorId: user.id,
      action: 'ROSTER_IMPORT_COMMITTED',
      resource: 'onboarding/import/residents',
      metadata: { createdInvitesCount: slips.length },
    });
    return { createdInvitesCount: slips.length, slips };
  }

  private async commitRow(
    user: AuthenticatedUser,
    row: ResidentImportRow,
    society: { publicBaseUrl: string; societyCode: string } | null,
  ): Promise<ResidentSlip | null> {
    const flat = await this.flats.findByWingNumber(row.wing, row.flatNumber);
    if (!flat || !society) {
      return null;
    }
    await this.flats.setOccupancy(flat.id, row.occupancyStatus);
    await this.createVehicles(flat.id, row.vehiclePlates);
    return this.issueSlip(user.id, row, society, flat.id);
  }

  private async issueSlip(
    createdByUserId: string,
    row: ResidentImportRow,
    society: { publicBaseUrl: string; societyCode: string },
    flatId: string,
  ): Promise<ResidentSlip> {
    const rawCode = generateCrockfordCode();
    await this.invites.createFlatInvite({
      flatId,
      targetName: row.primaryName,
      targetPhone: row.phone,
      targetEmail: row.email,
      residentType: row.residentType as InviteResidentType,
      codeHash: hashOnboardingSecret(rawCode),
      expiresAt: new Date(Date.now() + FLAT_INVITE_TTL_MS),
      createdByUserId,
    });
    return {
      wing: row.wing,
      flatNumber: row.flatNumber,
      targetName: row.primaryName,
      rawCode,
      activateQrPayload: encodeActivateQr({
        publicBaseUrl: society.publicBaseUrl,
        societyCode: society.societyCode,
        wing: row.wing,
        flatNumber: row.flatNumber,
        rawCode,
      }),
    };
  }

  private async createVehicles(flatId: string, plates: string[]): Promise<void> {
    for (const plate of plates) {
      await this.imports.createVehicle({
        flatId,
        plateNumber: normalizePlate(plate),
        vehicleType: VehicleType.FOUR_WHEELER,
        makeModel: null,
        stickerNumber: null,
      });
    }
  }
}
