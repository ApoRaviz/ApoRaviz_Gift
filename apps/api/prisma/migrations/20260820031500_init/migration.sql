CREATE TYPE "GiftStatus" AS ENUM ('DRAFT', 'PAYMENT_PENDING', 'PAID', 'DELETION_PENDING');
CREATE TYPE "MediaStatus" AS ENUM ('RESERVED', 'READY');
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'SUCCEEDED', 'FAILED');
CREATE TYPE "PaymentPurpose" AS ENUM ('PURCHASE', 'RENEWAL');

CREATE TABLE "gifts" (
  "id" UUID NOT NULL,
  "status" "GiftStatus" NOT NULL DEFAULT 'DRAFT',
  "edit_token_hash" TEXT NOT NULL,
  "occasion_key" TEXT NOT NULL,
  "template_key" TEXT,
  "package_key" TEXT,
  "template_snapshot" JSONB,
  "package_snapshot" JSONB,
  "title" VARCHAR(120) NOT NULL DEFAULT '',
  "message" TEXT NOT NULL DEFAULT '',
  "event_date" DATE,
  "finale_message" VARCHAR(500) NOT NULL DEFAULT '',
  "draft_expires_at" TIMESTAMPTZ(3) NOT NULL,
  "published_at" TIMESTAMPTZ(3),
  "gift_expires_at" TIMESTAMPTZ(3),
  "public_slug" VARCHAR(64),
  "cleanup_attempts" INTEGER NOT NULL DEFAULT 0,
  "last_cleanup_error" TEXT,
  "next_cleanup_attempt_at" TIMESTAMPTZ(3),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "gifts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "gift_media" (
  "id" UUID NOT NULL,
  "gift_id" UUID NOT NULL,
  "status" "MediaStatus" NOT NULL DEFAULT 'RESERVED',
  "file_name" VARCHAR(255) NOT NULL,
  "mime_type" VARCHAR(64) NOT NULL,
  "bytes" INTEGER NOT NULL,
  "cloudinary_asset_id" TEXT,
  "cloudinary_public_id" TEXT NOT NULL,
  "format" VARCHAR(16),
  "width" INTEGER,
  "height" INTEGER,
  "display_order" INTEGER NOT NULL,
  "reservation_expires_at" TIMESTAMPTZ(3) NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "gift_media_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "payments" (
  "id" UUID NOT NULL,
  "gift_id" UUID NOT NULL,
  "provider" VARCHAR(16) NOT NULL,
  "purpose" "PaymentPurpose" NOT NULL,
  "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
  "package_key" VARCHAR(64) NOT NULL,
  "amount_satang" INTEGER NOT NULL,
  "currency" VARCHAR(3) NOT NULL DEFAULT 'THB',
  "idempotency_key" VARCHAR(128) NOT NULL,
  "provider_reference" VARCHAR(128),
  "qr_code_url" TEXT,
  "failure_reason" TEXT,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  "completed_at" TIMESTAMPTZ(3),
  CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "payment_events" (
  "id" UUID NOT NULL,
  "provider" VARCHAR(16) NOT NULL,
  "provider_event_id" VARCHAR(128) NOT NULL,
  "event_key" VARCHAR(128) NOT NULL,
  "payload" JSONB NOT NULL,
  "processed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "payment_events_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "packages" (
  "key" VARCHAR(64) NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "price_satang" INTEGER NOT NULL,
  "renewal_price_satang" INTEGER NOT NULL,
  "max_images" INTEGER NOT NULL,
  "validity_days" INTEGER NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "packages_pkey" PRIMARY KEY ("key")
);

CREATE UNIQUE INDEX "gifts_edit_token_hash_key" ON "gifts"("edit_token_hash");
CREATE UNIQUE INDEX "gifts_public_slug_key" ON "gifts"("public_slug");
CREATE INDEX "gifts_status_draft_expires_at_idx" ON "gifts"("status", "draft_expires_at");
CREATE INDEX "gifts_status_gift_expires_at_idx" ON "gifts"("status", "gift_expires_at");
CREATE INDEX "gifts_status_next_cleanup_attempt_at_idx" ON "gifts"("status", "next_cleanup_attempt_at");
CREATE UNIQUE INDEX "gift_media_cloudinary_asset_id_key" ON "gift_media"("cloudinary_asset_id");
CREATE UNIQUE INDEX "gift_media_cloudinary_public_id_key" ON "gift_media"("cloudinary_public_id");
CREATE INDEX "gift_media_gift_id_display_order_idx" ON "gift_media"("gift_id", "display_order");
CREATE INDEX "gift_media_status_reservation_expires_at_idx" ON "gift_media"("status", "reservation_expires_at");
CREATE UNIQUE INDEX "payments_idempotency_key_key" ON "payments"("idempotency_key");
CREATE UNIQUE INDEX "payments_provider_reference_key" ON "payments"("provider_reference");
CREATE INDEX "payments_gift_id_created_at_idx" ON "payments"("gift_id", "created_at");
CREATE INDEX "payments_provider_status_created_at_idx" ON "payments"("provider", "status", "created_at");
CREATE UNIQUE INDEX "payment_events_provider_event_id_key" ON "payment_events"("provider_event_id");

ALTER TABLE "gift_media" ADD CONSTRAINT "gift_media_gift_id_fkey" FOREIGN KEY ("gift_id") REFERENCES "gifts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "payments" ADD CONSTRAINT "payments_gift_id_fkey" FOREIGN KEY ("gift_id") REFERENCES "gifts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
