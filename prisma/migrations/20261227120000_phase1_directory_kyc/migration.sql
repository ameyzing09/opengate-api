-- CreateEnum
CREATE TYPE "FlatMemberRelation" AS ENUM ('OWNER', 'CO_OWNER', 'SPOUSE', 'CHILD', 'PARENT', 'TENANT', 'OTHER');

-- CreateEnum
CREATE TYPE "PetSpecies" AS ENUM ('DOG', 'CAT', 'BIRD', 'OTHER');

-- CreateEnum
CREATE TYPE "KycVerificationStatus" AS ENUM ('PENDING', 'VERIFIED', 'REJECTED');

-- CreateEnum
CREATE TYPE "KycDocType" AS ENUM ('RENT_AGREEMENT', 'POLICE_VERIFICATION', 'OWNER_ID_PROOF', 'TENANT_ID_PROOF', 'OTHER');

-- CreateTable
CREATE TABLE "flat_members" (
    "id" UUID NOT NULL,
    "flat_id" UUID NOT NULL,
    "full_name" VARCHAR(100) NOT NULL,
    "relation" "FlatMemberRelation" NOT NULL,
    "phone" VARCHAR(20),
    "is_primary_contact" BOOLEAN NOT NULL DEFAULT false,
    "is_emergency_contact" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "flat_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "flat_pets" (
    "id" UUID NOT NULL,
    "flat_id" UUID NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "species" "PetSpecies" NOT NULL,
    "breed" VARCHAR(60),
    "vaccination_valid_until" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "flat_pets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "flat_emergency_contacts" (
    "id" UUID NOT NULL,
    "flat_id" UUID NOT NULL,
    "contact_name" VARCHAR(100) NOT NULL,
    "relation" VARCHAR(50) NOT NULL,
    "phone" VARCHAR(20) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "flat_emergency_contacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant_leases" (
    "id" UUID NOT NULL,
    "flat_id" UUID NOT NULL,
    "tenant_full_name" VARCHAR(120) NOT NULL,
    "tenant_phone" VARCHAR(20) NOT NULL,
    "tenant_email" VARCHAR(120),
    "lease_start_date" DATE NOT NULL,
    "lease_end_date" DATE NOT NULL,
    "verification_status" "KycVerificationStatus" NOT NULL DEFAULT 'PENDING',
    "rejection_reason" VARCHAR(300),
    "verified_by_user_id" UUID,
    "verified_at" TIMESTAMP(3),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tenant_leases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "kyc_documents" (
    "id" UUID NOT NULL,
    "flat_id" UUID NOT NULL,
    "tenant_lease_id" UUID,
    "doc_type" "KycDocType" NOT NULL,
    "file_name" VARCHAR(140) NOT NULL,
    "mime_type" VARCHAR(60) NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "storage_key" TEXT NOT NULL,
    "verification_status" "KycVerificationStatus" NOT NULL DEFAULT 'PENDING',
    "review_note" VARCHAR(300),
    "uploaded_by_user_id" UUID NOT NULL,
    "reviewed_by_user_id" UUID,
    "reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "kyc_documents_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "flat_members_flat_id_idx" ON "flat_members"("flat_id");

-- CreateIndex
CREATE INDEX "flat_pets_flat_id_idx" ON "flat_pets"("flat_id");

-- CreateIndex
CREATE INDEX "flat_emergency_contacts_flat_id_idx" ON "flat_emergency_contacts"("flat_id");

-- CreateIndex
CREATE INDEX "tenant_leases_flat_id_is_active_idx" ON "tenant_leases"("flat_id", "is_active");

-- CreateIndex
CREATE INDEX "tenant_leases_lease_end_date_idx" ON "tenant_leases"("lease_end_date");

-- CreateIndex
CREATE INDEX "tenant_leases_verification_status_idx" ON "tenant_leases"("verification_status");

-- CreateIndex
CREATE INDEX "kyc_documents_flat_id_idx" ON "kyc_documents"("flat_id");

-- CreateIndex
CREATE INDEX "kyc_documents_tenant_lease_id_idx" ON "kyc_documents"("tenant_lease_id");

-- CreateIndex
CREATE INDEX "kyc_documents_verification_status_idx" ON "kyc_documents"("verification_status");

-- AddForeignKey
ALTER TABLE "flat_members" ADD CONSTRAINT "flat_members_flat_id_fkey" FOREIGN KEY ("flat_id") REFERENCES "flats"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "flat_pets" ADD CONSTRAINT "flat_pets_flat_id_fkey" FOREIGN KEY ("flat_id") REFERENCES "flats"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "flat_emergency_contacts" ADD CONSTRAINT "flat_emergency_contacts_flat_id_fkey" FOREIGN KEY ("flat_id") REFERENCES "flats"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_leases" ADD CONSTRAINT "tenant_leases_flat_id_fkey" FOREIGN KEY ("flat_id") REFERENCES "flats"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_leases" ADD CONSTRAINT "tenant_leases_verified_by_user_id_fkey" FOREIGN KEY ("verified_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_leases" ADD CONSTRAINT "tenant_leases_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kyc_documents" ADD CONSTRAINT "kyc_documents_flat_id_fkey" FOREIGN KEY ("flat_id") REFERENCES "flats"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kyc_documents" ADD CONSTRAINT "kyc_documents_tenant_lease_id_fkey" FOREIGN KEY ("tenant_lease_id") REFERENCES "tenant_leases"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kyc_documents" ADD CONSTRAINT "kyc_documents_uploaded_by_user_id_fkey" FOREIGN KEY ("uploaded_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kyc_documents" ADD CONSTRAINT "kyc_documents_reviewed_by_user_id_fkey" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- DB-level invariant (not expressible in Prisma schema)
ALTER TABLE "tenant_leases" ADD CONSTRAINT "tenant_leases_end_after_start_chk" CHECK ("lease_end_date" > "lease_start_date");
