-- PP1.12-S03c: the modules a purge has finished (it resumes after a failure).
ALTER TABLE "account_deletions" ADD COLUMN "purged_modules" TEXT[] DEFAULT ARRAY[]::TEXT[];
