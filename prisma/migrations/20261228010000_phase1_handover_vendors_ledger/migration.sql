-- CreateEnum
CREATE TYPE "GovernanceDocCategory" AS ENUM ('REGISTRATION_CERT', 'BYLAWS', 'BLUEPRINT', 'AGM_MINUTES', 'SGM_MINUTES', 'AMC_CONTRACT', 'BANK_STATEMENT', 'OTHER');

-- CreateEnum
CREATE TYPE "GovernanceDocVisibility" AS ENUM ('PUBLIC', 'COMMITTEE_ONLY');

-- CreateEnum
CREATE TYPE "CommitteeOfficeRole" AS ENUM ('CHAIRMAN', 'SECRETARY', 'TREASURER');

-- CreateEnum
CREATE TYPE "VendorServiceCategory" AS ENUM ('LIFT', 'GENERATOR', 'CCTV', 'WATER_TANK', 'SECURITY', 'HOUSEKEEPING', 'PLUMBING', 'ELECTRICAL', 'OTHER');

-- CreateEnum
CREATE TYPE "MaintenanceBillStatus" AS ENUM ('PENDING', 'PARTIAL', 'PAID', 'OVERDUE');

-- CreateEnum
CREATE TYPE "SocietyExpenseCategory" AS ENUM ('MAINTENANCE', 'UTILITIES', 'STAFF_SALARY', 'VENDOR_AMC', 'REPAIRS', 'ADMIN', 'OTHER');

-- CreateEnum
CREATE TYPE "ExpensePaymentMode" AS ENUM ('BANK_TRANSFER', 'UPI', 'CHEQUE', 'CASH');

-- CreateTable
CREATE TABLE "governance_documents" (
    "id" UUID NOT NULL,
    "title" VARCHAR(140) NOT NULL,
    "category" "GovernanceDocCategory" NOT NULL,
    "visibility" "GovernanceDocVisibility" NOT NULL,
    "file_name" VARCHAR(140) NOT NULL,
    "mime_type" VARCHAR(60) NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "storage_key" TEXT NOT NULL,
    "notes" VARCHAR(500),
    "document_date" DATE,
    "uploaded_by_user_id" UUID NOT NULL,
    "is_archived" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "governance_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "committee_handovers" (
    "id" UUID NOT NULL,
    "role_transferred" "CommitteeOfficeRole" NOT NULL,
    "from_user_id" UUID NOT NULL,
    "to_user_id" UUID NOT NULL,
    "initiated_by_user_id" UUID NOT NULL,
    "handover_note" VARCHAR(500) NOT NULL,
    "effective_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "committee_handovers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vendors" (
    "id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "service_category" "VendorServiceCategory" NOT NULL,
    "contact_person" VARCHAR(100) NOT NULL,
    "phone" VARCHAR(20) NOT NULL,
    "email" VARCHAR(120),
    "gst_number" VARCHAR(20),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vendors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vendor_amc_contracts" (
    "id" UUID NOT NULL,
    "vendor_id" UUID NOT NULL,
    "contract_title" VARCHAR(140) NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "annual_cost_paise" INTEGER NOT NULL,
    "service_frequency" VARCHAR(60) NOT NULL,
    "notes" VARCHAR(500),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vendor_amc_contracts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vendor_service_logs" (
    "id" UUID NOT NULL,
    "vendor_id" UUID NOT NULL,
    "contract_id" UUID,
    "serviced_at" DATE NOT NULL,
    "summary" VARCHAR(500) NOT NULL,
    "logged_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vendor_service_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "maintenance_bills" (
    "id" UUID NOT NULL,
    "flat_id" UUID NOT NULL,
    "billing_period" VARCHAR(7) NOT NULL,
    "amount_paise" INTEGER NOT NULL,
    "paid_paise" INTEGER NOT NULL DEFAULT 0,
    "due_date" DATE NOT NULL,
    "status" "MaintenanceBillStatus" NOT NULL DEFAULT 'PENDING',
    "payment_ref" VARCHAR(100),
    "paid_at" TIMESTAMP(3),
    "notes" VARCHAR(300),
    "created_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "maintenance_bills_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "society_expenses" (
    "id" UUID NOT NULL,
    "title" VARCHAR(140) NOT NULL,
    "category" "SocietyExpenseCategory" NOT NULL,
    "vendor_name" VARCHAR(120) NOT NULL,
    "amount_paise" INTEGER NOT NULL,
    "expense_date" DATE NOT NULL,
    "payment_mode" "ExpensePaymentMode" NOT NULL,
    "reference_number" VARCHAR(80),
    "receipt_file_name" VARCHAR(140),
    "receipt_mime_type" VARCHAR(60),
    "receipt_storage_key" TEXT,
    "logged_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "society_expenses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "noc_certificates" (
    "id" UUID NOT NULL,
    "noc_number" VARCHAR(20) NOT NULL,
    "flat_id" UUID NOT NULL,
    "purpose" VARCHAR(200) NOT NULL,
    "issued_by_user_id" UUID NOT NULL,
    "issued_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "noc_certificates_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "governance_documents_category_idx" ON "governance_documents"("category");

-- CreateIndex
CREATE INDEX "governance_documents_visibility_is_archived_idx" ON "governance_documents"("visibility", "is_archived");

-- CreateIndex
CREATE INDEX "governance_documents_uploaded_by_user_id_idx" ON "governance_documents"("uploaded_by_user_id");

-- CreateIndex
CREATE INDEX "committee_handovers_effective_at_idx" ON "committee_handovers"("effective_at" DESC);

-- CreateIndex
CREATE INDEX "committee_handovers_from_user_id_idx" ON "committee_handovers"("from_user_id");

-- CreateIndex
CREATE INDEX "committee_handovers_to_user_id_idx" ON "committee_handovers"("to_user_id");

-- CreateIndex
CREATE INDEX "vendors_service_category_idx" ON "vendors"("service_category");

-- CreateIndex
CREATE INDEX "vendors_is_active_idx" ON "vendors"("is_active");

-- CreateIndex
CREATE INDEX "vendor_amc_contracts_vendor_id_is_active_idx" ON "vendor_amc_contracts"("vendor_id", "is_active");

-- CreateIndex
CREATE INDEX "vendor_amc_contracts_end_date_idx" ON "vendor_amc_contracts"("end_date");

-- CreateIndex
CREATE INDEX "vendor_service_logs_vendor_id_serviced_at_idx" ON "vendor_service_logs"("vendor_id", "serviced_at" DESC);

-- CreateIndex
CREATE INDEX "vendor_service_logs_contract_id_idx" ON "vendor_service_logs"("contract_id");

-- CreateIndex
CREATE INDEX "maintenance_bills_status_idx" ON "maintenance_bills"("status");

-- CreateIndex
CREATE INDEX "maintenance_bills_due_date_idx" ON "maintenance_bills"("due_date");

-- CreateIndex
CREATE INDEX "maintenance_bills_billing_period_idx" ON "maintenance_bills"("billing_period");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_bills_flat_id_billing_period_key" ON "maintenance_bills"("flat_id", "billing_period");

-- CreateIndex
CREATE INDEX "society_expenses_category_idx" ON "society_expenses"("category");

-- CreateIndex
CREATE INDEX "society_expenses_expense_date_idx" ON "society_expenses"("expense_date");

-- CreateIndex
CREATE UNIQUE INDEX "noc_certificates_noc_number_key" ON "noc_certificates"("noc_number");

-- CreateIndex
CREATE INDEX "noc_certificates_flat_id_idx" ON "noc_certificates"("flat_id");

-- CreateIndex
CREATE INDEX "noc_certificates_issued_at_idx" ON "noc_certificates"("issued_at" DESC);

-- AddForeignKey
ALTER TABLE "governance_documents" ADD CONSTRAINT "governance_documents_uploaded_by_user_id_fkey" FOREIGN KEY ("uploaded_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "committee_handovers" ADD CONSTRAINT "committee_handovers_from_user_id_fkey" FOREIGN KEY ("from_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "committee_handovers" ADD CONSTRAINT "committee_handovers_to_user_id_fkey" FOREIGN KEY ("to_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "committee_handovers" ADD CONSTRAINT "committee_handovers_initiated_by_user_id_fkey" FOREIGN KEY ("initiated_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_amc_contracts" ADD CONSTRAINT "vendor_amc_contracts_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_service_logs" ADD CONSTRAINT "vendor_service_logs_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_service_logs" ADD CONSTRAINT "vendor_service_logs_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "vendor_amc_contracts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_service_logs" ADD CONSTRAINT "vendor_service_logs_logged_by_user_id_fkey" FOREIGN KEY ("logged_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_bills" ADD CONSTRAINT "maintenance_bills_flat_id_fkey" FOREIGN KEY ("flat_id") REFERENCES "flats"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_bills" ADD CONSTRAINT "maintenance_bills_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "society_expenses" ADD CONSTRAINT "society_expenses_logged_by_user_id_fkey" FOREIGN KEY ("logged_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "noc_certificates" ADD CONSTRAINT "noc_certificates_flat_id_fkey" FOREIGN KEY ("flat_id") REFERENCES "flats"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "noc_certificates" ADD CONSTRAINT "noc_certificates_issued_by_user_id_fkey" FOREIGN KEY ("issued_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- DB-level invariants (not expressible in Prisma schema)
ALTER TABLE "vendor_amc_contracts" ADD CONSTRAINT "vendor_amc_contracts_end_after_start_chk" CHECK ("end_date" > "start_date");
ALTER TABLE "vendor_amc_contracts" ADD CONSTRAINT "vendor_amc_contracts_annual_cost_chk" CHECK ("annual_cost_paise" >= 0);
ALTER TABLE "maintenance_bills" ADD CONSTRAINT "maintenance_bills_amount_chk" CHECK ("amount_paise" > 0);
ALTER TABLE "maintenance_bills" ADD CONSTRAINT "maintenance_bills_paid_chk" CHECK ("paid_paise" >= 0 AND "paid_paise" <= "amount_paise");
ALTER TABLE "maintenance_bills" ADD CONSTRAINT "maintenance_bills_period_chk" CHECK ("billing_period" ~ '^[0-9]{4}-[0-9]{2}$');
ALTER TABLE "society_expenses" ADD CONSTRAINT "society_expenses_amount_chk" CHECK ("amount_paise" > 0);
ALTER TABLE "committee_handovers" ADD CONSTRAINT "committee_handovers_distinct_users_chk" CHECK ("from_user_id" <> "to_user_id");
