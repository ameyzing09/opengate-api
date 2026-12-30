import { Inject, Injectable } from '@nestjs/common';
import {
  AUDIT_LOGGER,
  type IAuditLogger,
} from '../../common/interfaces/audit-logger.interface.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { buildHelpQrPayload } from '../daily-help/daily-help.types.js';
import { parseCsvTable } from './domain/csv-parser.js';
import { generateGuardPin } from './domain/onboarding-code.js';
import { previewDailyHelpRows } from './domain/daily-help-import.preview.js';
import type { ImportPreview } from './domain/resident-import.preview.js';
import { previewVehicleRows } from './domain/vehicle-import.preview.js';
import { ImportRepository } from './import.repository.js';
import { OnboardingFlatRepository } from './onboarding-flat.repository.js';

@Injectable()
export class StaffImportService {
  constructor(
    private readonly flats: OnboardingFlatRepository,
    private readonly imports: ImportRepository,
    @Inject(AUDIT_LOGGER) private readonly audit: IAuditLogger,
  ) {}

  previewDailyHelp(csv: string): Omit<ImportPreview<never>, 'validRows'> {
    return strip(previewDailyHelpRows(parseCsvTable(csv)));
  }

  previewVehicles(csv: string): Omit<ImportPreview<never>, 'validRows'> {
    return strip(previewVehicleRows(parseCsvTable(csv)));
  }

  async commitDailyHelp(
    user: AuthenticatedUser,
    csv: string,
  ): Promise<{
    createdCount: number;
    slips: Array<{ fullName: string; pinCode: string; qrPayload: string }>;
  }> {
    const preview = previewDailyHelpRows(parseCsvTable(csv));
    const slips: Array<{ fullName: string; pinCode: string; qrPayload: string }> =
      [];
    for (const row of preview.validRows) {
      const flat = await this.flats.findByWingNumber(row.wing, row.flatNumber);
      if (!flat) {
        continue;
      }
      const created = await this.createHelp(row.fullName, row.role, row.phone, flat.id);
      slips.push({
        fullName: row.fullName,
        pinCode: created.pinCode,
        qrPayload: buildHelpQrPayload(created.qrCodeToken),
      });
    }
    await this.audit.record({
      actorId: user.id,
      action: 'DAILY_HELP_IMPORT_COMMITTED',
      resource: 'onboarding/import/daily-help',
      metadata: { createdCount: slips.length },
    });
    return { createdCount: slips.length, slips };
  }

  async commitVehicles(
    user: AuthenticatedUser,
    csv: string,
  ): Promise<{ createdCount: number; skippedCount: number }> {
    const preview = previewVehicleRows(parseCsvTable(csv));
    let createdCount = 0;
    for (const row of preview.validRows) {
      const flat = await this.flats.findByWingNumber(row.wing, row.flatNumber);
      if (!flat) {
        continue;
      }
      const ok = await this.imports.createVehicle({
        flatId: flat.id,
        plateNumber: row.plateNumber,
        vehicleType: row.vehicleType,
        makeModel: row.makeModel,
        stickerNumber: row.stickerNumber,
      });
      if (ok) {
        createdCount += 1;
      }
    }
    const skippedCount = preview.validRows.length - createdCount;
    await this.audit.record({
      actorId: user.id,
      action: 'VEHICLES_IMPORT_COMMITTED',
      resource: 'onboarding/import/vehicles',
      metadata: { createdCount, skippedCount },
    });
    return { createdCount, skippedCount };
  }

  private async createHelp(
    fullName: string,
    role: Parameters<ImportRepository['createDailyHelp']>[0]['role'],
    phone: string | null,
    flatId: string,
  ) {
    for (let attempt = 0; attempt < 8; attempt += 1) {
      try {
        return await this.imports.createDailyHelp({
          fullName,
          role,
          phone,
          pinCode: generateGuardPin(),
          flatId,
        });
      } catch {
        if (attempt === 7) {
          throw new Error('Unable to allocate daily help PIN');
        }
      }
    }
    throw new Error('Unable to allocate daily help PIN');
  }
}

function strip<T>(preview: ImportPreview<T>): Omit<ImportPreview<T>, 'validRows'> {
  return {
    validCount: preview.validCount,
    errorCount: preview.errorCount,
    warnings: preview.warnings,
    rowErrors: preview.rowErrors,
  };
}
