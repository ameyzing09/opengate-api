-- CreateEnum
CREATE TYPE "HelpdeskCategory" AS ENUM ('PLUMBING', 'ELECTRICAL', 'LIFT', 'HOUSEKEEPING', 'SECURITY', 'OTHER');

-- CreateEnum
CREATE TYPE "HelpdeskPriority" AS ENUM ('LOW', 'MEDIUM', 'HIGH');

-- CreateEnum
CREATE TYPE "HelpdeskStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'ESCALATED', 'RESOLVED', 'CLOSED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "AmenityBookingStatus" AS ENUM ('CONFIRMED', 'CANCELLED');

-- CreateTable
CREATE TABLE "helpdesk_tickets" (
    "id" UUID NOT NULL,
    "ticket_number" TEXT NOT NULL,
    "flat_id" UUID NOT NULL,
    "raised_by_user_id" UUID NOT NULL,
    "category" "HelpdeskCategory" NOT NULL,
    "priority" "HelpdeskPriority" NOT NULL,
    "status" "HelpdeskStatus" NOT NULL DEFAULT 'OPEN',
    "title" VARCHAR(120) NOT NULL,
    "description" VARCHAR(1500) NOT NULL,
    "issue_photo_key" TEXT,
    "assigned_to_name" TEXT,
    "assigned_by_user_id" UUID,
    "resolution_note" TEXT,
    "resolution_photo_key" TEXT,
    "resolved_at" TIMESTAMP(3),
    "rating" INTEGER,
    "rating_comment" VARCHAR(500),
    "rated_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "helpdesk_tickets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "amenities" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "location" TEXT,
    "open_minute" INTEGER NOT NULL,
    "close_minute" INTEGER NOT NULL,
    "slot_duration_minutes" INTEGER NOT NULL DEFAULT 60,
    "max_booking_hours" INTEGER NOT NULL DEFAULT 4,
    "max_advance_days" INTEGER NOT NULL DEFAULT 30,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "amenities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "amenity_bookings" (
    "id" UUID NOT NULL,
    "amenity_id" UUID NOT NULL,
    "flat_id" UUID NOT NULL,
    "booked_by_user_id" UUID NOT NULL,
    "starts_at" TIMESTAMPTZ NOT NULL,
    "ends_at" TIMESTAMPTZ NOT NULL,
    "purpose" VARCHAR(200),
    "status" "AmenityBookingStatus" NOT NULL DEFAULT 'CONFIRMED',
    "cancelled_by_user_id" UUID,
    "cancel_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "amenity_bookings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "helpdesk_tickets_ticket_number_key" ON "helpdesk_tickets"("ticket_number");

-- CreateIndex
CREATE INDEX "helpdesk_tickets_flat_id_status_idx" ON "helpdesk_tickets"("flat_id", "status");

-- CreateIndex
CREATE INDEX "helpdesk_tickets_status_category_idx" ON "helpdesk_tickets"("status", "category");

-- CreateIndex
CREATE INDEX "helpdesk_tickets_created_at_idx" ON "helpdesk_tickets"("created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "amenities_name_key" ON "amenities"("name");

-- CreateIndex
CREATE INDEX "amenities_is_active_idx" ON "amenities"("is_active");

-- CreateIndex
CREATE INDEX "amenity_bookings_amenity_id_starts_at_idx" ON "amenity_bookings"("amenity_id", "starts_at");

-- CreateIndex
CREATE INDEX "amenity_bookings_flat_id_starts_at_idx" ON "amenity_bookings"("flat_id", "starts_at");

-- CreateIndex
CREATE INDEX "amenity_bookings_status_idx" ON "amenity_bookings"("status");

-- AddForeignKey
ALTER TABLE "helpdesk_tickets" ADD CONSTRAINT "helpdesk_tickets_flat_id_fkey" FOREIGN KEY ("flat_id") REFERENCES "flats"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "helpdesk_tickets" ADD CONSTRAINT "helpdesk_tickets_raised_by_user_id_fkey" FOREIGN KEY ("raised_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "helpdesk_tickets" ADD CONSTRAINT "helpdesk_tickets_assigned_by_user_id_fkey" FOREIGN KEY ("assigned_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "amenity_bookings" ADD CONSTRAINT "amenity_bookings_amenity_id_fkey" FOREIGN KEY ("amenity_id") REFERENCES "amenities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "amenity_bookings" ADD CONSTRAINT "amenity_bookings_flat_id_fkey" FOREIGN KEY ("flat_id") REFERENCES "flats"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "amenity_bookings" ADD CONSTRAINT "amenity_bookings_booked_by_user_id_fkey" FOREIGN KEY ("booked_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "amenity_bookings" ADD CONSTRAINT "amenity_bookings_cancelled_by_user_id_fkey" FOREIGN KEY ("cancelled_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- DB-level invariants (not expressible in Prisma schema)

ALTER TABLE "helpdesk_tickets" ADD CONSTRAINT "helpdesk_tickets_rating_chk" CHECK ("rating" IS NULL OR ("rating" >= 1 AND "rating" <= 5));
ALTER TABLE "amenities" ADD CONSTRAINT "amenities_hours_chk" CHECK ("open_minute" >= 0 AND "close_minute" <= 1440 AND "close_minute" > "open_minute");
ALTER TABLE "amenities" ADD CONSTRAINT "amenities_slot_chk" CHECK ("slot_duration_minutes" > 0 AND "max_booking_hours" > 0 AND "max_advance_days" > 0);

-- Atomic double-booking lock: overlapping CONFIRMED ranges on the same amenity fail.
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE "amenity_bookings" ADD CONSTRAINT "amenity_bookings_ends_after_starts_chk" CHECK ("ends_at" > "starts_at");
ALTER TABLE "amenity_bookings" ADD CONSTRAINT "amenity_bookings_no_overlap_excl"
  EXCLUDE USING gist (
    "amenity_id" WITH =,
    tstzrange("starts_at", "ends_at", '[)') WITH &&
  ) WHERE ("status" = 'CONFIRMED');
