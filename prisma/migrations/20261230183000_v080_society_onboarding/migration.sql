-- CreateEnum
CREATE TYPE "InviteResidentType" AS ENUM ('OWNER', 'TENANT');

-- CreateEnum
CREATE TYPE "RegistrationResidentType" AS ENUM ('OWNER', 'TENANT', 'FAMILY_MEMBER');

-- CreateEnum
CREATE TYPE "RegistrationRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "society_config" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "society_name" VARCHAR(120) NOT NULL,
    "society_code" VARCHAR(12) NOT NULL,
    "registration_number" VARCHAR(80),
    "address" VARCHAR(300),
    "public_base_url" VARCHAR(200) NOT NULL,
    "default_locale" TEXT NOT NULL DEFAULT 'en',
    "gate_names" TEXT[],
    "self_registration_enabled" BOOLEAN NOT NULL DEFAULT true,
    "is_bootstrapped" BOOLEAN NOT NULL DEFAULT false,
    "bootstrapped_at" TIMESTAMP(3),
    "bootstrapped_by_user_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "society_config_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "flat_activation_invites" (
    "id" UUID NOT NULL,
    "flat_id" UUID NOT NULL,
    "target_name" VARCHAR(120) NOT NULL,
    "target_phone" VARCHAR(20),
    "target_email" VARCHAR(120),
    "resident_type" "InviteResidentType" NOT NULL,
    "code_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "used_at" TIMESTAMP(3),
    "used_by_user_id" UUID,
    "revoked_at" TIMESTAMP(3),
    "created_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "flat_activation_invites_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "resident_registration_requests" (
    "id" UUID NOT NULL,
    "flat_id" UUID NOT NULL,
    "display_name" VARCHAR(120) NOT NULL,
    "phone" VARCHAR(20),
    "email" VARCHAR(120),
    "password_hash" TEXT NOT NULL,
    "resident_type" "RegistrationResidentType" NOT NULL,
    "status" "RegistrationRequestStatus" NOT NULL DEFAULT 'PENDING',
    "rejection_reason" VARCHAR(300),
    "reviewed_by_user_id" UUID,
    "reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "resident_registration_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "family_join_invites" (
    "id" UUID NOT NULL,
    "flat_id" UUID NOT NULL,
    "created_by_user_id" UUID NOT NULL,
    "code_hash" TEXT NOT NULL,
    "max_uses" INTEGER NOT NULL DEFAULT 4,
    "uses_count" INTEGER NOT NULL DEFAULT 0,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "family_join_invites_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "guard_provision_tokens" (
    "id" UUID NOT NULL,
    "guard_user_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "used_at" TIMESTAMP(3),
    "created_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "guard_provision_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "society_config_society_code_key" ON "society_config"("society_code");

-- CreateIndex
CREATE UNIQUE INDEX "flat_activation_invites_code_hash_key" ON "flat_activation_invites"("code_hash");

-- CreateIndex
CREATE INDEX "flat_activation_invites_flat_id_used_at_revoked_at_idx" ON "flat_activation_invites"("flat_id", "used_at", "revoked_at");

-- CreateIndex
CREATE INDEX "resident_registration_requests_status_created_at_idx" ON "resident_registration_requests"("status", "created_at");

-- CreateIndex
CREATE INDEX "resident_registration_requests_flat_id_idx" ON "resident_registration_requests"("flat_id");

-- CreateIndex
CREATE UNIQUE INDEX "family_join_invites_code_hash_key" ON "family_join_invites"("code_hash");

-- CreateIndex
CREATE INDEX "family_join_invites_flat_id_idx" ON "family_join_invites"("flat_id");

-- CreateIndex
CREATE UNIQUE INDEX "guard_provision_tokens_token_hash_key" ON "guard_provision_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "guard_provision_tokens_guard_user_id_idx" ON "guard_provision_tokens"("guard_user_id");

-- AddForeignKey
ALTER TABLE "flat_activation_invites" ADD CONSTRAINT "flat_activation_invites_flat_id_fkey" FOREIGN KEY ("flat_id") REFERENCES "flats"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "flat_activation_invites" ADD CONSTRAINT "flat_activation_invites_used_by_user_id_fkey" FOREIGN KEY ("used_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "flat_activation_invites" ADD CONSTRAINT "flat_activation_invites_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resident_registration_requests" ADD CONSTRAINT "resident_registration_requests_flat_id_fkey" FOREIGN KEY ("flat_id") REFERENCES "flats"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resident_registration_requests" ADD CONSTRAINT "resident_registration_requests_reviewed_by_user_id_fkey" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "family_join_invites" ADD CONSTRAINT "family_join_invites_flat_id_fkey" FOREIGN KEY ("flat_id") REFERENCES "flats"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "family_join_invites" ADD CONSTRAINT "family_join_invites_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guard_provision_tokens" ADD CONSTRAINT "guard_provision_tokens_guard_user_id_fkey" FOREIGN KEY ("guard_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guard_provision_tokens" ADD CONSTRAINT "guard_provision_tokens_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Custom CHECKs (not expressible in Prisma schema)
ALTER TABLE "society_config" ADD CONSTRAINT "society_config_code_chk" CHECK ("society_code" ~ '^[A-Z0-9]{6,12}$');
ALTER TABLE "resident_registration_requests" ADD CONSTRAINT "resident_registration_requests_contact_chk" CHECK (email IS NOT NULL OR phone IS NOT NULL);
ALTER TABLE "family_join_invites" ADD CONSTRAINT "family_join_invites_uses_chk" CHECK (uses_count >= 0 AND uses_count <= max_uses);
