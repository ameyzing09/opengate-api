import { AmcAlertSeverity } from '../../common/enums/vendor.enum.js';
import { isoDate, utcDaysBetween } from '../../common/time/ist-date.js';
import type { AmcAlertDto, VendorAmcContractDomain } from './vendors.types.js';

export function toAmcAlert(
  contract: VendorAmcContractDomain,
  today: Date,
): AmcAlertDto {
  const daysRemaining = utcDaysBetween(today, contract.endDate);
  return {
    id: contract.id,
    vendorId: contract.vendorId,
    vendorName: contract.vendorName,
    contractTitle: contract.contractTitle,
    endDate: isoDate(contract.endDate),
    daysRemaining,
    alertSeverity:
      daysRemaining < 0
        ? AmcAlertSeverity.EXPIRED
        : AmcAlertSeverity.EXPIRING_SOON,
  };
}
