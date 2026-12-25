-- CreateEnum
CREATE TYPE "OccupancyStatus" AS ENUM ('OCCUPIED', 'VACANT');

-- CreateEnum
CREATE TYPE "GateEntryType" AS ENUM ('VISITOR', 'DELIVERY', 'DAILY_HELP', 'CHILD_EXIT');

-- CreateEnum
CREATE TYPE "GateEntryStatus" AS ENUM ('PENDING', 'APPROVED', 'DENIED', 'LEAVE_AT_GATE', 'EXPIRED');

-- CreateEnum
CREATE TYPE "DeliveryPartner" AS ENUM ('SWIGGY', 'AMAZON', 'BLINKIT', 'ZOMATO', 'OTHER');

-- AlterTable flats
ALTER TABLE "flats" ADD COLUMN "occupancy_status" "OccupancyStatus" NOT NULL DEFAULT 'OCCUPIED',
ADD COLUMN "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable users
ALTER TABLE "users" ADD COLUMN "display_name" TEXT,
ADD COLUMN "password_hash" TEXT,
ADD COLUMN "preferred_locale" TEXT NOT NULL DEFAULT 'en';

UPDATE "users" SET "display_name" = split_part("email", '@', 1), "password_hash" = '$2b$10$unusedplaceholderhash000000000000000000000000000' WHERE "display_name" IS NULL;

ALTER TABLE "users" ALTER COLUMN "display_name" SET NOT NULL;
ALTER TABLE "users" ALTER COLUMN "password_hash" SET NOT NULL;

-- CreateTable refresh_tokens
CREATE TABLE "refresh_tokens" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "device_label" TEXT,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable gate_entries
CREATE TABLE "gate_entries" (
    "id" UUID NOT NULL,
    "client_idempotency_key" UUID NOT NULL,
    "flat_id" UUID NOT NULL,
    "logged_by_guard_id" UUID NOT NULL,
    "decided_by_resident_id" UUID,
    "entry_type" "GateEntryType" NOT NULL,
    "status" "GateEntryStatus" NOT NULL DEFAULT 'PENDING',
    "visitor_name" TEXT,
    "delivery_partner" "DeliveryPartner",
    "vehicle_number" TEXT,
    "note" TEXT,
    "photo_object_key" TEXT,
    "is_offline_captured" BOOLEAN NOT NULL DEFAULT false,
    "client_captured_at" TIMESTAMP(3) NOT NULL,
    "decided_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gate_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable guest_passes
CREATE TABLE "guest_passes" (
    "id" UUID NOT NULL,
    "flat_id" UUID NOT NULL,
    "created_by_user_id" UUID NOT NULL,
    "guest_name" TEXT NOT NULL,
    "otp_code" TEXT NOT NULL,
    "valid_from" TIMESTAMP(3) NOT NULL,
    "valid_until" TIMESTAMP(3) NOT NULL,
    "used_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "guest_passes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_token_hash_key" ON "refresh_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "refresh_tokens_user_id_idx" ON "refresh_tokens"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "gate_entries_client_idempotency_key_key" ON "gate_entries"("client_idempotency_key");

-- CreateIndex
CREATE INDEX "gate_entries_flat_id_status_idx" ON "gate_entries"("flat_id", "status");

-- CreateIndex
CREATE INDEX "gate_entries_created_at_idx" ON "gate_entries"("created_at");

-- CreateIndex
CREATE INDEX "guest_passes_flat_id_otp_code_idx" ON "guest_passes"("flat_id", "otp_code");

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gate_entries" ADD CONSTRAINT "gate_entries_flat_id_fkey" FOREIGN KEY ("flat_id") REFERENCES "flats"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gate_entries" ADD CONSTRAINT "gate_entries_logged_by_guard_id_fkey" FOREIGN KEY ("logged_by_guard_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gate_entries" ADD CONSTRAINT "gate_entries_decided_by_resident_id_fkey" FOREIGN KEY ("decided_by_resident_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guest_passes" ADD CONSTRAINT "guest_passes_flat_id_fkey" FOREIGN KEY ("flat_id") REFERENCES "flats"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guest_passes" ADD CONSTRAINT "guest_passes_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;