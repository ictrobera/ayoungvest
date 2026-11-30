-- CreateEnum
CREATE TYPE "ActivationAction" AS ENUM ('project_published', 'connection_accepted', 'post_created', 'team_joined', 'opportunity_saved');

-- AlterTable
ALTER TABLE "user_activity_days" ADD COLUMN     "first_seen_at" TIMESTAMP(3),
ADD COLUMN     "reporting_tz" TEXT;

-- CreateTable
CREATE TABLE "platform_settings" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updated_by" TEXT NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "platform_settings_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "metrics_daily" (
    "day" TEXT NOT NULL,
    "metric" TEXT NOT NULL,
    "dimension" TEXT NOT NULL,
    "dimension_value" TEXT NOT NULL,
    "value" INTEGER NOT NULL,
    "reporting_tz" TEXT NOT NULL,

    CONSTRAINT "metrics_daily_pkey" PRIMARY KEY ("day","metric","dimension","dimension_value")
);

-- CreateTable
CREATE TABLE "user_activation_events" (
    "user_id" TEXT NOT NULL,
    "action" "ActivationAction" NOT NULL,
    "occurred_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_activation_events_pkey" PRIMARY KEY ("user_id","action")
);

-- CreateTable
CREATE TABLE "banner_dismissals" (
    "user_id" TEXT NOT NULL,
    "banner_id" TEXT NOT NULL,
    "dismissed_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "banner_dismissals_pkey" PRIMARY KEY ("user_id","banner_id")
);

-- CreateIndex
CREATE INDEX "user_activation_events_occurred_at_idx" ON "user_activation_events"("occurred_at");

