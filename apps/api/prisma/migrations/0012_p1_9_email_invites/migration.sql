-- CreateTable
CREATE TABLE "email_invite_attempts" (
    "id" TEXT NOT NULL,
    "inviter_id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "email_hash" TEXT NOT NULL,
    "matched" BOOLEAN NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "email_invite_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "email_invite_attempts_inviter_id_created_at_idx" ON "email_invite_attempts"("inviter_id", "created_at");

-- CreateIndex
CREATE INDEX "email_invite_attempts_created_at_idx" ON "email_invite_attempts"("created_at");

