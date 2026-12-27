import { ForbiddenException } from '@nestjs/common';
import { Role } from '../../../common/enums/role.enum.js';
import { BaseRoleMapper } from '../../../common/security/privacy-wall.mapper.js';
import { isoDate } from '../../../common/time/ist-date.js';
import type {
  MaintenanceBillDomain,
  MaintenanceBillDto,
  NocDomain,
  NocDto,
  SocietyExpenseDomain,
  SocietyExpenseDto,
} from '../ledger.types.js';

function denyGuard(): never {
  throw new ForbiddenException('Insufficient role for this resource');
}

export class LedgerRoleMapper extends BaseRoleMapper<
  SocietyExpenseDomain,
  SocietyExpenseDto
> {
  override mapForRole(
    role: Role,
    domain: SocietyExpenseDomain,
  ): SocietyExpenseDto {
    if (role === Role.GUARD) {
      denyGuard();
    }
    return super.mapForRole(role, domain);
  }

  mapExpenseList(
    role: Role,
    items: SocietyExpenseDomain[],
  ): SocietyExpenseDto[] {
    return items.map((item) => this.mapForRole(role, item));
  }

  mapBill(role: Role, domain: MaintenanceBillDomain): MaintenanceBillDto {
    this.mapForRole(role, stubExpense());
    return projectBill(domain);
  }

  mapNoc(role: Role, domain: NocDomain): NocDto {
    this.mapForRole(role, stubExpense());
    return {
      id: domain.id,
      nocNumber: domain.nocNumber,
      flatId: domain.flatId,
      wing: domain.wing,
      flatNumber: domain.flatNumber,
      purpose: domain.purpose,
      issuedAt: domain.issuedAt.toISOString(),
    };
  }

  protected forCommittee(domain: SocietyExpenseDomain): SocietyExpenseDto {
    return projectExpense(domain);
  }

  protected forGuard(): SocietyExpenseDto {
    denyGuard();
  }

  protected forResident(domain: SocietyExpenseDomain): SocietyExpenseDto {
    return projectExpense(domain);
  }
}

function projectExpense(domain: SocietyExpenseDomain): SocietyExpenseDto {
  return {
    id: domain.id,
    title: domain.title,
    category: domain.category,
    vendorName: domain.vendorName,
    amountPaise: domain.amountPaise,
    expenseDate: isoDate(domain.expenseDate),
    paymentMode: domain.paymentMode,
    referenceNumber: domain.referenceNumber,
    hasReceipt: Boolean(domain.receiptStorageKey),
    createdAt: domain.createdAt.toISOString(),
  };
}

function projectBill(domain: MaintenanceBillDomain): MaintenanceBillDto {
  return {
    id: domain.id,
    flatId: domain.flatId,
    wing: domain.wing,
    flatNumber: domain.flatNumber,
    billingPeriod: domain.billingPeriod,
    amountPaise: domain.amountPaise,
    paidPaise: domain.paidPaise,
    dueDate: isoDate(domain.dueDate),
    status: domain.status,
    paymentRef: domain.paymentRef,
    paidAt: domain.paidAt?.toISOString() ?? null,
    notes: domain.notes,
    createdAt: domain.createdAt.toISOString(),
  };
}

function stubExpense(): SocietyExpenseDomain {
  return {
    id: '',
    title: '',
    category: 'OTHER' as SocietyExpenseDomain['category'],
    vendorName: '',
    amountPaise: 1,
    expenseDate: new Date(0),
    paymentMode: 'CASH' as SocietyExpenseDomain['paymentMode'],
    referenceNumber: null,
    receiptFileName: null,
    receiptMimeType: null,
    receiptStorageKey: null,
    loggedByUserId: '',
    createdAt: new Date(0),
  };
}
