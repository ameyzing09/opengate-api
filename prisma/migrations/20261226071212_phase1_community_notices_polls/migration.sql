-- CreateEnum
CREATE TYPE "NoticeCategory" AS ENUM ('GENERAL', 'MAINTENANCE', 'EMERGENCY', 'EVENT');

-- AlterTable
ALTER TABLE "flats" ALTER COLUMN "updated_at" DROP DEFAULT;

-- AlterTable
ALTER TABLE "guest_passes" ADD COLUMN     "revoked_at" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "notices" (
    "id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "category" "NoticeCategory" NOT NULL DEFAULT 'GENERAL',
    "is_pinned" BOOLEAN NOT NULL DEFAULT false,
    "created_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notice_read_receipts" (
    "id" UUID NOT NULL,
    "notice_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "flat_id" UUID,
    "read_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notice_read_receipts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "polls" (
    "id" UUID NOT NULL,
    "question" TEXT NOT NULL,
    "description" TEXT,
    "closes_at" TIMESTAMP(3) NOT NULL,
    "created_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "polls_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "poll_options" (
    "id" UUID NOT NULL,
    "poll_id" UUID NOT NULL,
    "label" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL,

    CONSTRAINT "poll_options_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "poll_votes" (
    "id" UUID NOT NULL,
    "poll_id" UUID NOT NULL,
    "option_id" UUID NOT NULL,
    "flat_id" UUID NOT NULL,
    "voted_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "poll_votes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "notices_is_pinned_created_at_idx" ON "notices"("is_pinned" DESC, "created_at" DESC);

-- CreateIndex
CREATE INDEX "notice_read_receipts_notice_id_flat_id_idx" ON "notice_read_receipts"("notice_id", "flat_id");

-- CreateIndex
CREATE INDEX "notice_read_receipts_user_id_idx" ON "notice_read_receipts"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "notice_read_receipts_notice_id_user_id_key" ON "notice_read_receipts"("notice_id", "user_id");

-- CreateIndex
CREATE INDEX "polls_closes_at_idx" ON "polls"("closes_at");

-- CreateIndex
CREATE INDEX "polls_created_at_idx" ON "polls"("created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "poll_options_id_poll_id_key" ON "poll_options"("id", "poll_id");

-- CreateIndex
CREATE UNIQUE INDEX "poll_options_poll_id_sort_order_key" ON "poll_options"("poll_id", "sort_order");

-- CreateIndex
CREATE INDEX "poll_votes_option_id_idx" ON "poll_votes"("option_id");

-- CreateIndex
CREATE UNIQUE INDEX "poll_votes_poll_id_flat_id_key" ON "poll_votes"("poll_id", "flat_id");

-- AddForeignKey
ALTER TABLE "notices" ADD CONSTRAINT "notices_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notice_read_receipts" ADD CONSTRAINT "notice_read_receipts_notice_id_fkey" FOREIGN KEY ("notice_id") REFERENCES "notices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notice_read_receipts" ADD CONSTRAINT "notice_read_receipts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notice_read_receipts" ADD CONSTRAINT "notice_read_receipts_flat_id_fkey" FOREIGN KEY ("flat_id") REFERENCES "flats"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "polls" ADD CONSTRAINT "polls_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "poll_options" ADD CONSTRAINT "poll_options_poll_id_fkey" FOREIGN KEY ("poll_id") REFERENCES "polls"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "poll_votes" ADD CONSTRAINT "poll_votes_poll_id_fkey" FOREIGN KEY ("poll_id") REFERENCES "polls"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "poll_votes" ADD CONSTRAINT "poll_votes_option_id_poll_id_fkey" FOREIGN KEY ("option_id", "poll_id") REFERENCES "poll_options"("id", "poll_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "poll_votes" ADD CONSTRAINT "poll_votes_flat_id_fkey" FOREIGN KEY ("flat_id") REFERENCES "flats"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "poll_votes" ADD CONSTRAINT "poll_votes_voted_by_user_id_fkey" FOREIGN KEY ("voted_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- DB-level invariants (not expressible in Prisma schema)

-- Poll must close after it is created; option order is non-negative.
ALTER TABLE "polls" ADD CONSTRAINT "polls_closes_after_created_chk" CHECK ("closes_at" > "created_at");
ALTER TABLE "poll_options" ADD CONSTRAINT "poll_options_sort_order_chk" CHECK ("sort_order" >= 0);

-- Guest pass: 6-digit OTP, window must be positive and at most 72 hours.
-- NOT VALID: legacy rows are not re-checked, every new/updated row is.
ALTER TABLE "guest_passes" ADD CONSTRAINT "guest_passes_otp_format_chk" CHECK ("otp_code" ~ '^[0-9]{6}$') NOT VALID;
ALTER TABLE "guest_passes" ADD CONSTRAINT "guest_passes_window_chk" CHECK ("valid_until" > "valid_from" AND "valid_until" - "valid_from" <= INTERVAL '72 hours') NOT VALID;

-- An OTP is unique per flat while the pass is still redeemable.
CREATE UNIQUE INDEX "guest_passes_flat_id_otp_code_active_key"
  ON "guest_passes" ("flat_id", "otp_code")
  WHERE "used_at" IS NULL AND "revoked_at" IS NULL;
