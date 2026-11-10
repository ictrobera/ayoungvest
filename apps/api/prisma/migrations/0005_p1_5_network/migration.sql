-- CreateEnum
CREATE TYPE "ConnectionStatus" AS ENUM ('pending', 'accepted', 'declined', 'withdrawn', 'removed');

-- CreateEnum
CREATE TYPE "FollowTarget" AS ENUM ('user', 'project', 'organization');

-- CreateEnum
CREATE TYPE "FollowSource" AS ENUM ('manual', 'connection');

-- CreateTable
CREATE TABLE "connections" (
    "id" TEXT NOT NULL,
    "requester_id" TEXT NOT NULL,
    "addressee_id" TEXT NOT NULL,
    "pair_key" TEXT NOT NULL,
    "note" TEXT,
    "status" "ConnectionStatus" NOT NULL,
    "held" BOOLEAN NOT NULL DEFAULT false,
    "requester_follow_opt_out" BOOLEAN NOT NULL DEFAULT false,
    "addressee_follow_opt_out" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL,
    "responded_at" TIMESTAMP(3),
    "declined_at" TIMESTAMP(3),

    CONSTRAINT "connections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "connection_request_log" (
    "id" TEXT NOT NULL,
    "requester_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "connection_request_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "follows" (
    "id" TEXT NOT NULL,
    "follower_id" TEXT NOT NULL,
    "target_type" "FollowTarget" NOT NULL,
    "target_id" TEXT NOT NULL,
    "source" "FollowSource" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "follows_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "blocks" (
    "blocker_id" TEXT NOT NULL,
    "blocked_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "blocks_pkey" PRIMARY KEY ("blocker_id","blocked_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "connections_pair_key_key" ON "connections"("pair_key");

-- CreateIndex
CREATE INDEX "connections_requester_id_status_created_at_idx" ON "connections"("requester_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "connections_addressee_id_status_created_at_idx" ON "connections"("addressee_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "connection_request_log_requester_id_created_at_idx" ON "connection_request_log"("requester_id", "created_at");

-- CreateIndex
CREATE INDEX "follows_target_type_target_id_created_at_idx" ON "follows"("target_type", "target_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "follows_follower_id_target_type_target_id_key" ON "follows"("follower_id", "target_type", "target_id");

-- CreateIndex
CREATE INDEX "blocks_blocked_id_idx" ON "blocks"("blocked_id");

-- AddForeignKey
ALTER TABLE "connections" ADD CONSTRAINT "connections_requester_id_fkey" FOREIGN KEY ("requester_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "connections" ADD CONSTRAINT "connections_addressee_id_fkey" FOREIGN KEY ("addressee_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "connection_request_log" ADD CONSTRAINT "connection_request_log_requester_id_fkey" FOREIGN KEY ("requester_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "follows" ADD CONSTRAINT "follows_follower_id_fkey" FOREIGN KEY ("follower_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "blocks" ADD CONSTRAINT "blocks_blocker_id_fkey" FOREIGN KEY ("blocker_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "blocks" ADD CONSTRAINT "blocks_blocked_id_fkey" FOREIGN KEY ("blocked_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

