export enum MaintenanceBillStatus {
  PENDING = 'PENDING',
  PARTIAL = 'PARTIAL',
  PAID = 'PAID',
  OVERDUE = 'OVERDUE',
}

export enum SocietyExpenseCategory {
  MAINTENANCE = 'MAINTENANCE',
  UTILITIES = 'UTILITIES',
  STAFF_SALARY = 'STAFF_SALARY',
  VENDOR_AMC = 'VENDOR_AMC',
  REPAIRS = 'REPAIRS',
  ADMIN = 'ADMIN',
  OTHER = 'OTHER',
}

export enum ExpensePaymentMode {
  BANK_TRANSFER = 'BANK_TRANSFER',
  UPI = 'UPI',
  CHEQUE = 'CHEQUE',
  CASH = 'CASH',
}
