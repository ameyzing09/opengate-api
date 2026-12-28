import type { CommunityHarness } from '../community/community-app.helper.js';
import { USERS } from '../community/community-app.helper.js';
import {
  BILL_A101, BILL_B304, DOC_PUBLIC, DOC_SECRET, EXPENSE_TITLE, NOC_PURPOSE,
  PASSWORD, PDF, SUCCESSOR_EMAIL, type SeedIds,
} from './feature5b-security.helpers.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const VENDOR_ID = '5e2e5b11-0000-4000-8000-000000000001';

export async function seedFeature5b(
  h: CommunityHarness, a101: string, b304: string,
): Promise<SeedIds> {
  const treasurer = await h.prisma.user.findUniqueOrThrow({
    where: { email: USERS.treasurer.email },
  });
  await h.prisma.maintenanceBill.deleteMany({
    where: { flatId: { in: [a101, b304] }, billingPeriod: '2026-11' },
  });
  await upsertBill(h, BILL_A101, a101, treasurer.id, false);
  await upsertBill(h, BILL_B304, b304, treasurer.id, true);
  await payRemaining(h, b304);
  const expenseId = await createReceiptExpense(h);
  const publicDocId = await uploadDoc(h, DOC_PUBLIC, 'BYLAWS', 'PUBLIC');
  const secretDocId = await uploadDoc(h, DOC_SECRET, 'BLUEPRINT', 'COMMITTEE_ONLY');
  const vendorId = await upsertVendor(h);
  return { expenseId, vendorId, publicDocId, secretDocId };
}

async function createReceiptExpense(h: CommunityHarness): Promise<string> {
  const expense = await h.http().post('/api/v1/ledger/expenses').set(h.auth('treasurer'))
    .attach('file', PDF, 'receipt.pdf').field('title', EXPENSE_TITLE)
    .field('category', 'UTILITIES').field('vendorName', 'MSEDCL')
    .field('amountPaise', '820000').field('expenseDate', '2026-12-05')
    .field('paymentMode', 'UPI');
  return (expense.body as { id: string }).id;
}

async function uploadDoc(
  h: CommunityHarness, title: string, category: string, visibility: string,
): Promise<string> {
  const res = await h.http().post('/api/v1/handover/documents').set(h.auth('secretary'))
    .attach('file', PDF, 'doc.pdf').field('title', title)
    .field('category', category).field('visibility', visibility);
  return (res.body as { id: string }).id;
}

async function upsertVendor(h: CommunityHarness): Promise<string> {
  const vendor = await h.prisma.vendor.upsert({
    where: { id: VENDOR_ID },
    create: { id: VENDOR_ID, name: 'F5B Apex Lift', serviceCategory: 'LIFT',
      contactPerson: 'Ravi', phone: '+919800000101' },
    update: {},
  });
  return vendor.id;
}

async function payRemaining(h: CommunityHarness, flatId: string): Promise<void> {
  const unpaid = await h.prisma.maintenanceBill.findMany({ where: { flatId } });
  for (const bill of unpaid) {
    if (bill.paidPaise < bill.amountPaise) {
      await h.prisma.maintenanceBill.update({
        where: { id: bill.id },
        data: { paidPaise: bill.amountPaise, status: 'PAID' },
      });
    }
  }
}

async function upsertBill(
  h: CommunityHarness, id: string, flatId: string, treasurerId: string, paid: boolean,
): Promise<void> {
  const dueDate = new Date(Date.now() - (paid ? 40 : 20) * DAY_MS);
  await h.prisma.maintenanceBill.upsert({
    where: { id },
    create: {
      id, flatId, billingPeriod: '2026-11', amountPaise: 450000,
      paidPaise: paid ? 450000 : 0, dueDate, status: paid ? 'PAID' : 'OVERDUE',
      paymentRef: paid ? 'F5B-B304' : null, paidAt: paid ? dueDate : null,
      createdByUserId: treasurerId,
    },
    update: { paidPaise: paid ? 450000 : 0, status: paid ? 'PAID' : 'OVERDUE' },
  });
}

export async function ensureSuccessor(h: CommunityHarness, flatId: string): Promise<string> {
  const bcrypt = await import('bcrypt');
  const passwordHash = await bcrypt.hash(PASSWORD, 10);
  const user = await h.prisma.user.upsert({
    where: { email: SUCCESSOR_EMAIL },
    create: { email: SUCCESSOR_EMAIL, displayName: SUCCESSOR_EMAIL,
      passwordHash, role: 'RESIDENT', flatId },
    update: { passwordHash, role: 'RESIDENT', flatId },
  });
  return user.id;
}

export async function restoreSeededRoles(h: CommunityHarness): Promise<void> {
  for (const u of Object.values(USERS)) {
    await h.prisma.user.updateMany({ where: { email: u.email }, data: { role: u.role } });
  }
  await h.prisma.user.updateMany({
    where: { email: SUCCESSOR_EMAIL }, data: { role: 'RESIDENT' },
  });
}

export async function cleanupFeature5b(h: CommunityHarness): Promise<void> {
  await restoreSeededRoles(h);
  await h.prisma.nocCertificate.deleteMany({ where: { purpose: NOC_PURPOSE } });
  await h.prisma.societyExpense.deleteMany({
    where: { title: { in: [EXPENSE_TITLE, 'F5B Forbidden Expense'] } },
  });
  await h.prisma.governanceDocument.deleteMany({
    where: { title: { in: [DOC_PUBLIC, DOC_SECRET] } },
  });
  await h.prisma.maintenanceBill.deleteMany({ where: { id: { in: [BILL_A101, BILL_B304] } } });
}
