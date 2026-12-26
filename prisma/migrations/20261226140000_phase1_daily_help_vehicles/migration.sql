-- CreateEnum
CREATE TYPE "DailyHelpRole" AS ENUM ('MAID', 'COOK', 'DRIVER', 'NANNY', 'GARDENER', 'OTHER');

-- CreateEnum
CREATE TYPE "AttendanceDirection" AS ENUM ('IN', 'OUT');

-- CreateEnum
CREATE TYPE "VehicleType" AS ENUM ('TWO_WHEELER', 'FOUR_WHEELER', 'EV', 'OTHER');

-- CreateTable
CREATE TABLE "daily_help_staff" (
    "id" UUID NOT NULL,
    "full_name" TEXT NOT NULL,
    "role" "DailyHelpRole" NOT NULL,
    "phone" TEXT,
    "pin_code" VARCHAR(6) NOT NULL,
    "qr_code_token" UUID NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "daily_help_staff_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "daily_help_flat_links" (
    "id" UUID NOT NULL,
    "staff_id" UUID NOT NULL,
    "flat_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "daily_help_flat_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "daily_help_attendance" (
    "id" UUID NOT NULL,
    "staff_id" UUID NOT NULL,
    "direction" "AttendanceDirection" NOT NULL,
    "recorded_by_guard_id" UUID NOT NULL,
    "client_idempotency_key" UUID NOT NULL,
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "daily_help_attendance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vehicles" (
    "id" UUID NOT NULL,
    "flat_id" UUID NOT NULL,
    "plate_number" TEXT NOT NULL,
    "display_plate" TEXT NOT NULL,
    "vehicle_type" "VehicleType" NOT NULL,
    "make_model" TEXT,
    "sticker_number" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vehicles_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "daily_help_staff_pin_code_key" ON "daily_help_staff"("pin_code");

-- CreateIndex
CREATE UNIQUE INDEX "daily_help_staff_qr_code_token_key" ON "daily_help_staff"("qr_code_token");

-- CreateIndex
CREATE INDEX "daily_help_flat_links_flat_id_idx" ON "daily_help_flat_links"("flat_id");

-- CreateIndex
CREATE UNIQUE INDEX "daily_help_flat_links_staff_id_flat_id_key" ON "daily_help_flat_links"("staff_id", "flat_id");

-- CreateIndex
CREATE UNIQUE INDEX "daily_help_attendance_client_idempotency_key_key" ON "daily_help_attendance"("client_idempotency_key");

-- CreateIndex
CREATE INDEX "daily_help_attendance_staff_id_recorded_at_idx" ON "daily_help_attendance"("staff_id", "recorded_at" DESC);

-- CreateIndex
CREATE INDEX "daily_help_attendance_recorded_at_idx" ON "daily_help_attendance"("recorded_at");

-- CreateIndex
CREATE UNIQUE INDEX "vehicles_plate_number_key" ON "vehicles"("plate_number");

-- CreateIndex
CREATE UNIQUE INDEX "vehicles_sticker_number_key" ON "vehicles"("sticker_number");

-- CreateIndex
CREATE INDEX "vehicles_flat_id_idx" ON "vehicles"("flat_id");

-- AddForeignKey
ALTER TABLE "daily_help_flat_links" ADD CONSTRAINT "daily_help_flat_links_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "daily_help_staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "daily_help_flat_links" ADD CONSTRAINT "daily_help_flat_links_flat_id_fkey" FOREIGN KEY ("flat_id") REFERENCES "flats"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "daily_help_attendance" ADD CONSTRAINT "daily_help_attendance_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "daily_help_staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "daily_help_attendance" ADD CONSTRAINT "daily_help_attendance_recorded_by_guard_id_fkey" FOREIGN KEY ("recorded_by_guard_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_flat_id_fkey" FOREIGN KEY ("flat_id") REFERENCES "flats"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

