-- CreateTable
CREATE TABLE "audit_events" (
    "id" TEXT NOT NULL,
    "seq" BIGINT NOT NULL,
    "actor_id" TEXT,
    "actor_role" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "target_type" TEXT NOT NULL,
    "target_id" TEXT NOT NULL,
    "reason" TEXT,
    "metadata" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL,
    "prev_hash" TEXT NOT NULL,
    "hash" TEXT NOT NULL,

    CONSTRAINT "audit_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_chain_head" (
    "id" INTEGER NOT NULL,
    "last_seq" BIGINT NOT NULL,
    "last_hash" TEXT NOT NULL,
    "locked_at" TIMESTAMP(3),

    CONSTRAINT "audit_chain_head_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "audit_events_seq_key" ON "audit_events"("seq");

-- CreateIndex
CREATE INDEX "audit_events_target_type_target_id_idx" ON "audit_events"("target_type", "target_id");

-- CreateIndex
CREATE INDEX "audit_events_actor_id_created_at_idx" ON "audit_events"("actor_id", "created_at");

-- Hand-written (PP1.2-S01, D-251) -------------------------------------------------------------

-- The chain starts empty: seq 0 and the genesis hash (64 zeros).
INSERT INTO "audit_chain_head" ("id", "last_seq", "last_hash", "locked_at")
VALUES (1, 0, '0000000000000000000000000000000000000000000000000000000000000000', NULL);

-- Append-only: the application's role may read and insert audit rows but never change them.
-- Applied only where the restricted role exists (local, CI; production once Render is checked,
-- R-1). `npm run db:roles` re-applies the same revoke, so the order of the two steps doesn't matter.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user') THEN
    REVOKE UPDATE, DELETE, TRUNCATE ON "audit_events" FROM app_user;
    GRANT SELECT, INSERT ON "audit_events" TO app_user;
    REVOKE INSERT, DELETE, TRUNCATE ON "audit_chain_head" FROM app_user;
    GRANT SELECT, UPDATE ON "audit_chain_head" TO app_user;
  END IF;
END
$$;
