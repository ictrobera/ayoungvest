-- PP1.12-S03a (D-535): content hidden while an account waits for its purge.
ALTER TYPE "ModerationHiddenBy" ADD VALUE 'account_deletion';
