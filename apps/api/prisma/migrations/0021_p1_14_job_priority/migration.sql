-- AlterTable (PP1.14-Y4, D-663): account-security emails run before the other jobs of a tick.
ALTER TABLE "jobs" ADD COLUMN "priority" INTEGER NOT NULL DEFAULT 0;
