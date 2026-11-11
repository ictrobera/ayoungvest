-- CreateEnum
CREATE TYPE "JoinRequestStatus" AS ENUM ('pending', 'accepted', 'declined', 'withdrawn', 'closed');

-- CreateEnum
CREATE TYPE "JoinRequestCloseReason" AS ENUM ('no_longer_accepting', 'blocked');

-- CreateEnum
CREATE TYPE "InvitationStatus" AS ENUM ('pending', 'accepted', 'declined', 'revoked');

-- CreateEnum
CREATE TYPE "OwnershipOfferStatus" AS ENUM ('pending', 'accepted', 'cancelled', 'expired');

-- AlterTable
ALTER TABLE "project_members" ADD COLUMN     "hidden_on_profile" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "projects" ADD COLUMN     "accepting_join_requests" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "team_cap_override" INTEGER;

-- CreateTable
CREATE TABLE "project_join_requests" (
    "id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "role_title" TEXT NOT NULL,
    "message" TEXT,
    "status" "JoinRequestStatus" NOT NULL DEFAULT 'pending',
    "decline_note" TEXT,
    "close_reason" "JoinRequestCloseReason",
    "active_key" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL,
    "responded_at" TIMESTAMP(3),
    "responded_by" TEXT,
    "reminder_sent_at" TIMESTAMP(3),
    "expiry_notified_at" TIMESTAMP(3),

    CONSTRAINT "project_join_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_invitations" (
    "id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "invitee_id" TEXT NOT NULL,
    "invited_by" TEXT NOT NULL,
    "permission" "ProjectPermission" NOT NULL,
    "role_title" TEXT,
    "status" "InvitationStatus" NOT NULL DEFAULT 'pending',
    "active_key" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL,
    "responded_at" TIMESTAMP(3),
    "expiry_notified_at" TIMESTAMP(3),

    CONSTRAINT "project_invitations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_ownership_offers" (
    "id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "from_user_id" TEXT NOT NULL,
    "to_user_id" TEXT NOT NULL,
    "status" "OwnershipOfferStatus" NOT NULL DEFAULT 'pending',
    "active_key" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL,
    "responded_at" TIMESTAMP(3),

    CONSTRAINT "project_ownership_offers_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "project_join_requests_active_key_key" ON "project_join_requests"("active_key");

-- CreateIndex
CREATE INDEX "project_join_requests_project_id_status_created_at_idx" ON "project_join_requests"("project_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "project_join_requests_user_id_created_at_idx" ON "project_join_requests"("user_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "project_invitations_active_key_key" ON "project_invitations"("active_key");

-- CreateIndex
CREATE INDEX "project_invitations_invitee_id_status_idx" ON "project_invitations"("invitee_id", "status");

-- CreateIndex
CREATE INDEX "project_invitations_project_id_status_idx" ON "project_invitations"("project_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "project_ownership_offers_active_key_key" ON "project_ownership_offers"("active_key");

-- CreateIndex
CREATE INDEX "project_ownership_offers_to_user_id_status_idx" ON "project_ownership_offers"("to_user_id", "status");

-- AddForeignKey
ALTER TABLE "project_join_requests" ADD CONSTRAINT "project_join_requests_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_join_requests" ADD CONSTRAINT "project_join_requests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_invitations" ADD CONSTRAINT "project_invitations_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_invitations" ADD CONSTRAINT "project_invitations_invitee_id_fkey" FOREIGN KEY ("invitee_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_ownership_offers" ADD CONSTRAINT "project_ownership_offers_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_ownership_offers" ADD CONSTRAINT "project_ownership_offers_to_user_id_fkey" FOREIGN KEY ("to_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

