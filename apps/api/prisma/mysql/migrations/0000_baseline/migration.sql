-- MySQL baseline (PP1.14-Y2, D-650): the whole schema of the 21 PostgreSQL migrations, as one
-- migration for MySQL 8 (they can't be replayed there). Generated with
-- `prisma migrate diff --from-empty --to-schema prisma/mysql/schema.prisma --script`, then edited:
-- the collation utf8mb4_0900_ai_ci (case- and accent-insensitive, as `mode: 'insensitive'` was),
-- the JSON defaults Prisma leaves out, the ngram parser on the full-text indexes (search in Y3),
-- and the hand-written part at the end.

-- CreateTable
CREATE TABLE `outbox_events` (
    `id` VARCHAR(191) NOT NULL,
    `type` TEXT NOT NULL,
    `payload` JSON NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `dispatched_at` DATETIME(3) NULL,
    `locked_until` DATETIME(3) NULL,
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `last_error` TEXT NULL,

    INDEX `outbox_events_dispatched_at_created_at_idx`(`dispatched_at`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `jobs` (
    `id` VARCHAR(191) NOT NULL,
    `scope` VARCHAR(191) NOT NULL DEFAULT 'default',
    `name` TEXT NOT NULL,
    `payload` JSON NOT NULL,
    `dedupe_key` VARCHAR(191) NULL,
    `run_at` DATETIME(3) NOT NULL,
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `max_attempts` INTEGER NOT NULL,
    `backoff_ms` INTEGER NOT NULL,
    `locked_until` DATETIME(3) NULL,
    `last_error` TEXT NULL,
    `done_at` DATETIME(3) NULL,
    `failed_at` DATETIME(3) NULL,
    `remove_on_complete` BOOLEAN NOT NULL DEFAULT false,
    `keep_failed_sec` INTEGER NULL,
    `purge_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `jobs_dedupe_key_key`(`dedupe_key`),
    INDEX `jobs_scope_done_at_failed_at_run_at_idx`(`scope`, `done_at`, `failed_at`, `run_at`),
    INDEX `jobs_purge_at_idx`(`purge_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `job_schedules` (
    `scope` VARCHAR(191) NOT NULL DEFAULT 'default',
    `name` VARCHAR(191) NOT NULL,
    `next_run_at` DATETIME(3) NOT NULL,
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`scope`, `name`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `counters` (
    `key` VARCHAR(191) NOT NULL,
    `count` INTEGER NOT NULL,
    `expires_at` DATETIME(3) NOT NULL,

    INDEX `counters_expires_at_idx`(`expires_at`),
    PRIMARY KEY (`key`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `cache_entries` (
    `key` VARCHAR(191) NOT NULL,
    `value` JSON NOT NULL,
    `expires_at` DATETIME(3) NOT NULL,

    INDEX `cache_entries_expires_at_idx`(`expires_at`),
    PRIMARY KEY (`key`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `users` (
    `id` VARCHAR(191) NOT NULL,
    `email` TEXT NOT NULL,
    `email_normalized` VARCHAR(254) NOT NULL,
    `password_hash` TEXT NULL,
    `email_verified_at` DATETIME(3) NULL,
    `status` ENUM('active', 'suspended', 'banned', 'pending_deletion', 'deleted') NOT NULL DEFAULT 'active',
    `suspended_until` DATETIME(3) NULL,
    `locale` VARCHAR(191) NOT NULL DEFAULT 'en',
    `calendar` ENUM('gregorian', 'ethiopian') NOT NULL DEFAULT 'gregorian',
    `theme` ENUM('light', 'dark', 'system') NOT NULL DEFAULT 'system',
    `last_active_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `users_email_normalized_key`(`email_normalized`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `user_roles` (
    `user_id` VARCHAR(191) NOT NULL,
    `role` ENUM('member', 'curator', 'moderator', 'admin') NOT NULL,

    PRIMARY KEY (`user_id`, `role`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `sessions` (
    `id` VARCHAR(191) NOT NULL,
    `token_hash` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NOT NULL,
    `csrf_token` TEXT NOT NULL,
    `last_seen_at` DATETIME(3) NOT NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `reauth_at` DATETIME(3) NULL,
    `ip_hash` TEXT NULL,
    `user_agent` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `sessions_token_hash_key`(`token_hash`),
    INDEX `sessions_user_id_idx`(`user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `auth_tokens` (
    `id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NOT NULL,
    `purpose` ENUM('email_verify', 'password_reset', 'account_delete', 'email_change') NOT NULL,
    `token_hash` VARCHAR(191) NOT NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `used_at` DATETIME(3) NULL,
    `payload` JSON NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `auth_tokens_token_hash_key`(`token_hash`),
    INDEX `auth_tokens_user_id_purpose_idx`(`user_id`, `purpose`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `legal_documents` (
    `id` VARCHAR(191) NOT NULL,
    `type` ENUM('terms', 'privacy', 'code_of_conduct', 'ip_notice') NOT NULL,
    `version` VARCHAR(191) NOT NULL,
    `locale` VARCHAR(191) NOT NULL,
    `url` TEXT NOT NULL,
    `published_at` DATETIME(3) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `legal_documents_type_version_locale_key`(`type`, `version`, `locale`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `consents` (
    `id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(191) NOT NULL,
    `document_version` TEXT NULL,
    `granted_at` DATETIME(3) NOT NULL,
    `withdrawn_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `consents_user_id_kind_idx`(`user_id`, `kind`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `profiles` (
    `user_id` VARCHAR(191) NOT NULL,
    `display_name` TEXT NOT NULL,
    `headline` TEXT NULL,
    `bio` TEXT NULL,
    `status_line` TEXT NULL,
    `country_code` TEXT NULL,
    `city` TEXT NULL,
    `avatar_key` TEXT NULL,
    `visibility` ENUM('public', 'members') NOT NULL DEFAULT 'members',
    `onboarding_completed_at` DATETIME(3) NULL,
    `deleted_at` DATETIME(3) NULL,
    `moderation_status` ENUM('visible', 'hidden', 'removed') NOT NULL DEFAULT 'visible',
    `hidden_by` ENUM('moderation', 'account_restriction', 'account_deletion') NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`user_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `profile_tags` (
    `profile_id` VARCHAR(191) NOT NULL,
    `kind` ENUM('role', 'interest', 'sector', 'looking_for', 'can_help_with') NOT NULL,
    `code` VARCHAR(191) NOT NULL,

    INDEX `profile_tags_kind_code_idx`(`kind`, `code`),
    PRIMARY KEY (`profile_id`, `kind`, `code`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `profile_languages` (
    `profile_id` VARCHAR(191) NOT NULL,
    `code` VARCHAR(35) NOT NULL,
    `proficiency` ENUM('basic', 'conversational', 'fluent', 'native') NULL,
    `position` INTEGER NOT NULL,

    INDEX `profile_languages_code_idx`(`code`),
    PRIMARY KEY (`profile_id`, `code`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `skills` (
    `id` VARCHAR(191) NOT NULL,
    `name` TEXT NOT NULL,
    `name_normalized` VARCHAR(191) NOT NULL,

    UNIQUE INDEX `skills_name_normalized_key`(`name_normalized`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `profile_skills` (
    `profile_id` VARCHAR(191) NOT NULL,
    `skill_id` VARCHAR(191) NOT NULL,
    `position` INTEGER NOT NULL,

    PRIMARY KEY (`profile_id`, `skill_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `profile_links` (
    `id` VARCHAR(191) NOT NULL,
    `profile_id` VARCHAR(191) NOT NULL,
    `label` TEXT NOT NULL,
    `url` TEXT NOT NULL,
    `position` INTEGER NOT NULL,

    INDEX `profile_links_profile_id_idx`(`profile_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `experiences` (
    `id` VARCHAR(191) NOT NULL,
    `profile_id` VARCHAR(191) NOT NULL,
    `title` TEXT NOT NULL,
    `organization` TEXT NOT NULL,
    `country_code` TEXT NULL,
    `start_date` TEXT NOT NULL,
    `end_date` TEXT NULL,
    `is_current` BOOLEAN NOT NULL DEFAULT false,
    `description` TEXT NULL,
    `position` INTEGER NOT NULL,

    INDEX `experiences_profile_id_idx`(`profile_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `educations` (
    `id` VARCHAR(191) NOT NULL,
    `profile_id` VARCHAR(191) NOT NULL,
    `kind` ENUM('education', 'training') NOT NULL,
    `institution` TEXT NOT NULL,
    `qualification` TEXT NOT NULL,
    `field` TEXT NULL,
    `start_date` TEXT NULL,
    `end_date` TEXT NULL,
    `description` TEXT NULL,
    `position` INTEGER NOT NULL,

    INDEX `educations_profile_id_idx`(`profile_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `publications` (
    `id` VARCHAR(191) NOT NULL,
    `profile_id` VARCHAR(191) NOT NULL,
    `kind` ENUM('research', 'publication') NOT NULL,
    `title` TEXT NOT NULL,
    `venue` TEXT NULL,
    `year` INTEGER NULL,
    `url` TEXT NULL,
    `description` TEXT NULL,
    `position` INTEGER NOT NULL,

    INDEX `publications_profile_id_idx`(`profile_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `user_activity_days` (
    `user_id` VARCHAR(191) NOT NULL,
    `day` VARCHAR(191) NOT NULL,
    `first_seen_at` DATETIME(3) NULL,
    `reporting_tz` TEXT NULL,

    PRIMARY KEY (`user_id`, `day`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `audit_events` (
    `id` VARCHAR(191) NOT NULL,
    `seq` BIGINT NOT NULL,
    `actor_id` VARCHAR(191) NULL,
    `actor_role` TEXT NOT NULL,
    `action` TEXT NOT NULL,
    `target_type` VARCHAR(191) NOT NULL,
    `target_id` VARCHAR(191) NOT NULL,
    `reason` TEXT NULL,
    `metadata` JSON NOT NULL,
    `created_at` DATETIME(3) NOT NULL,
    `prev_hash` TEXT NOT NULL,
    `hash` TEXT NOT NULL,

    UNIQUE INDEX `audit_events_seq_key`(`seq`),
    INDEX `audit_events_target_type_target_id_idx`(`target_type`, `target_id`),
    INDEX `audit_events_actor_id_created_at_idx`(`actor_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `audit_chain_head` (
    `id` INTEGER NOT NULL,
    `last_seq` BIGINT NOT NULL,
    `last_hash` TEXT NOT NULL,
    `locked_at` DATETIME(3) NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `notifications` (
    `id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NOT NULL,
    `type` VARCHAR(191) NOT NULL,
    `actor_id` TEXT NULL,
    `target_type` VARCHAR(191) NULL,
    `target_id` VARCHAR(191) NULL,
    `group_key` VARCHAR(191) NULL,
    `actor_count` INTEGER NOT NULL DEFAULT 1,
    `urgent` BOOLEAN NOT NULL DEFAULT false,
    `data` JSON NOT NULL DEFAULT (json_object()),
    `source_event_id` VARCHAR(191) NULL,
    `read_at` DATETIME(3) NULL,
    `read_batch_id` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL,
    `last_activity_at` DATETIME(3) NOT NULL,

    INDEX `notifications_user_id_last_activity_at_idx`(`user_id`, `last_activity_at`),
    INDEX `notifications_user_id_read_at_idx`(`user_id`, `read_at`),
    INDEX `notifications_target_type_target_id_idx`(`target_type`, `target_id`),
    INDEX `notifications_created_at_idx`(`created_at`),
    UNIQUE INDEX `notifications_source_event_id_user_id_type_key`(`source_event_id`, `user_id`, `type`),
    UNIQUE INDEX `notifications_user_id_group_key_key`(`user_id`, `group_key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `notification_actors` (
    `notification_id` VARCHAR(191) NOT NULL,
    `actor_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`notification_id`, `actor_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `user_preferences` (
    `user_id` VARCHAR(191) NOT NULL,
    `settings` JSON NOT NULL DEFAULT (json_object()),
    `notifications_seen_at` DATETIME(3) NULL,
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`user_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `connections` (
    `id` VARCHAR(191) NOT NULL,
    `requester_id` VARCHAR(191) NOT NULL,
    `addressee_id` VARCHAR(191) NOT NULL,
    `pair_key` VARCHAR(191) NOT NULL,
    `note` TEXT NULL,
    `note_status` ENUM('visible', 'hidden', 'removed') NOT NULL DEFAULT 'visible',
    `status` ENUM('pending', 'accepted', 'declined', 'withdrawn', 'removed') NOT NULL,
    `held` BOOLEAN NOT NULL DEFAULT false,
    `requester_follow_opt_out` BOOLEAN NOT NULL DEFAULT false,
    `addressee_follow_opt_out` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NOT NULL,
    `responded_at` DATETIME(3) NULL,
    `declined_at` DATETIME(3) NULL,

    UNIQUE INDEX `connections_pair_key_key`(`pair_key`),
    INDEX `connections_requester_id_status_created_at_idx`(`requester_id`, `status`, `created_at`),
    INDEX `connections_addressee_id_status_created_at_idx`(`addressee_id`, `status`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `connection_request_log` (
    `id` VARCHAR(191) NOT NULL,
    `requester_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL,

    INDEX `connection_request_log_requester_id_created_at_idx`(`requester_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `follows` (
    `id` VARCHAR(191) NOT NULL,
    `follower_id` VARCHAR(191) NOT NULL,
    `target_type` ENUM('user', 'project', 'organization') NOT NULL,
    `target_id` VARCHAR(191) NOT NULL,
    `source` ENUM('manual', 'connection') NOT NULL,
    `created_at` DATETIME(3) NOT NULL,

    INDEX `follows_target_type_target_id_created_at_idx`(`target_type`, `target_id`, `created_at`),
    UNIQUE INDEX `follows_follower_id_target_type_target_id_key`(`follower_id`, `target_type`, `target_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `blocks` (
    `blocker_id` VARCHAR(191) NOT NULL,
    `blocked_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL,

    INDEX `blocks_blocked_id_idx`(`blocked_id`),
    PRIMARY KEY (`blocker_id`, `blocked_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `projects` (
    `id` VARCHAR(191) NOT NULL,
    `owner_id` VARCHAR(191) NOT NULL,
    `title` TEXT NOT NULL,
    `summary` TEXT NOT NULL,
    `type` TEXT NOT NULL,
    `stage` TEXT NOT NULL,
    `primary_sector` TEXT NOT NULL,
    `status` ENUM('draft', 'published', 'archived') NOT NULL DEFAULT 'draft',
    `visibility` ENUM('public_summary', 'members', 'invited', 'private') NOT NULL DEFAULT 'private',
    `visibility_set_at` DATETIME(3) NULL,
    `problem` TEXT NULL,
    `solution` TEXT NULL,
    `target_users` TEXT NULL,
    `evidence` TEXT NULL,
    `country_code` TEXT NULL,
    `city` TEXT NULL,
    `cover_media_id` TEXT NULL,
    `published_at` DATETIME(3) NULL,
    `last_activity_at` DATETIME(3) NOT NULL,
    `followers_count` INTEGER NOT NULL DEFAULT 0,
    `moderation_status` ENUM('visible', 'hidden', 'removed') NOT NULL DEFAULT 'visible',
    `hidden_by` ENUM('moderation', 'account_restriction', 'account_deletion') NULL,
    `section_versions` JSON NOT NULL DEFAULT (json_object()),
    `accepting_join_requests` BOOLEAN NOT NULL DEFAULT true,
    `team_cap_override` INTEGER NULL,
    `created_at` DATETIME(3) NOT NULL,
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,
    `feature_opt_out` BOOLEAN NOT NULL DEFAULT false,

    INDEX `projects_status_visibility_published_at_idx`(`status`, `visibility`, `published_at`),
    INDEX `projects_owner_id_idx`(`owner_id`),
    INDEX `projects_deleted_at_idx`(`deleted_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `project_tags` (
    `project_id` VARCHAR(191) NOT NULL,
    `kind` ENUM('support_needed', 'impact', 'sector') NOT NULL,
    `code` VARCHAR(191) NOT NULL,

    INDEX `project_tags_kind_code_idx`(`kind`, `code`),
    PRIMARY KEY (`project_id`, `kind`, `code`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `project_skills` (
    `project_id` VARCHAR(191) NOT NULL,
    `skill_id` VARCHAR(191) NOT NULL,
    `position` INTEGER NOT NULL,

    PRIMARY KEY (`project_id`, `skill_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `project_links` (
    `id` VARCHAR(191) NOT NULL,
    `project_id` VARCHAR(191) NOT NULL,
    `label` TEXT NOT NULL,
    `url` TEXT NOT NULL,
    `position` INTEGER NOT NULL,

    INDEX `project_links_project_id_idx`(`project_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `project_media` (
    `id` VARCHAR(191) NOT NULL,
    `project_id` VARCHAR(191) NOT NULL,
    `kind` ENUM('image', 'document') NOT NULL,
    `storage_key` TEXT NOT NULL,
    `filename` TEXT NOT NULL,
    `mime` TEXT NOT NULL,
    `size_bytes` INTEGER NOT NULL,
    `width` INTEGER NULL,
    `height` INTEGER NULL,
    `position` INTEGER NOT NULL,
    `uploaded_by` TEXT NOT NULL,
    `created_at` DATETIME(3) NOT NULL,

    INDEX `project_media_project_id_kind_position_idx`(`project_id`, `kind`, `position`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `project_members` (
    `project_id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NOT NULL,
    `permission` ENUM('owner', 'admin', 'editor', 'member') NOT NULL,
    `role_title` TEXT NULL,
    `contribution` TEXT NULL,
    `joined_at` DATETIME(3) NOT NULL,
    `hidden_on_profile` BOOLEAN NOT NULL DEFAULT false,

    INDEX `project_members_user_id_idx`(`user_id`),
    PRIMARY KEY (`project_id`, `user_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `project_ip_acks` (
    `id` VARCHAR(191) NOT NULL,
    `project_id` VARCHAR(191) NOT NULL,
    `user_id` TEXT NOT NULL,
    `visibility` ENUM('public_summary', 'members', 'invited', 'private') NOT NULL,
    `notice_version` TEXT NOT NULL,
    `created_at` DATETIME(3) NOT NULL,

    INDEX `project_ip_acks_project_id_created_at_idx`(`project_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `project_revisions` (
    `id` VARCHAR(191) NOT NULL,
    `project_id` VARCHAR(191) NOT NULL,
    `editor_id` TEXT NOT NULL,
    `section` TEXT NOT NULL,
    `changed_fields` JSON NOT NULL,
    `created_at` DATETIME(3) NOT NULL,

    INDEX `project_revisions_project_id_created_at_idx`(`project_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `project_join_requests` (
    `id` VARCHAR(191) NOT NULL,
    `project_id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NOT NULL,
    `role_title` TEXT NOT NULL,
    `message` TEXT NULL,
    `message_status` ENUM('visible', 'hidden', 'removed') NOT NULL DEFAULT 'visible',
    `status` ENUM('pending', 'accepted', 'declined', 'withdrawn', 'closed') NOT NULL DEFAULT 'pending',
    `decline_note` TEXT NULL,
    `decline_note_status` ENUM('visible', 'hidden', 'removed') NOT NULL DEFAULT 'visible',
    `close_reason` ENUM('no_longer_accepting', 'blocked') NULL,
    `active_key` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL,
    `responded_at` DATETIME(3) NULL,
    `responded_by` TEXT NULL,
    `reminder_sent_at` DATETIME(3) NULL,
    `expiry_notified_at` DATETIME(3) NULL,

    UNIQUE INDEX `project_join_requests_active_key_key`(`active_key`),
    INDEX `project_join_requests_project_id_status_created_at_idx`(`project_id`, `status`, `created_at`),
    INDEX `project_join_requests_user_id_created_at_idx`(`user_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `project_invitations` (
    `id` VARCHAR(191) NOT NULL,
    `project_id` VARCHAR(191) NOT NULL,
    `invitee_id` VARCHAR(191) NOT NULL,
    `invited_by` TEXT NOT NULL,
    `permission` ENUM('owner', 'admin', 'editor', 'member') NOT NULL,
    `role_title` TEXT NULL,
    `status` ENUM('pending', 'accepted', 'declined', 'revoked') NOT NULL DEFAULT 'pending',
    `active_key` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL,
    `responded_at` DATETIME(3) NULL,
    `expiry_notified_at` DATETIME(3) NULL,

    UNIQUE INDEX `project_invitations_active_key_key`(`active_key`),
    INDEX `project_invitations_invitee_id_status_idx`(`invitee_id`, `status`),
    INDEX `project_invitations_project_id_status_idx`(`project_id`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `project_ownership_offers` (
    `id` VARCHAR(191) NOT NULL,
    `project_id` VARCHAR(191) NOT NULL,
    `from_user_id` TEXT NOT NULL,
    `to_user_id` VARCHAR(191) NOT NULL,
    `status` ENUM('pending', 'accepted', 'cancelled', 'expired') NOT NULL DEFAULT 'pending',
    `active_key` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL,
    `responded_at` DATETIME(3) NULL,

    UNIQUE INDEX `project_ownership_offers_active_key_key`(`active_key`),
    INDEX `project_ownership_offers_to_user_id_status_idx`(`to_user_id`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `posts` (
    `id` VARCHAR(191) NOT NULL,
    `author_id` VARCHAR(191) NOT NULL,
    `body` TEXT NOT NULL,
    `category` TEXT NOT NULL,
    `moderation_status` ENUM('visible', 'hidden', 'removed') NOT NULL DEFAULT 'visible',
    `hidden_by` ENUM('moderation', 'account_restriction', 'account_deletion') NULL,
    `like_count` INTEGER NOT NULL DEFAULT 0,
    `comment_count` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL,
    `edited_at` DATETIME(3) NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `posts_author_id_created_at_idx`(`author_id`, `created_at`),
    INDEX `posts_created_at_id_idx`(`created_at`, `id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `post_media` (
    `id` VARCHAR(191) NOT NULL,
    `post_id` VARCHAR(191) NULL,
    `project_update_id` VARCHAR(191) NULL,
    `uploader_id` VARCHAR(191) NOT NULL,
    `storage_key` TEXT NOT NULL,
    `width` INTEGER NOT NULL,
    `height` INTEGER NOT NULL,
    `position` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL,

    INDEX `post_media_post_id_idx`(`post_id`),
    INDEX `post_media_project_update_id_idx`(`project_update_id`),
    INDEX `post_media_uploader_id_created_at_idx`(`uploader_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `post_links` (
    `id` VARCHAR(191) NOT NULL,
    `post_id` VARCHAR(191) NOT NULL,
    `url` TEXT NOT NULL,
    `position` INTEGER NOT NULL,

    INDEX `post_links_post_id_idx`(`post_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `project_updates` (
    `id` VARCHAR(191) NOT NULL,
    `project_id` VARCHAR(191) NOT NULL,
    `author_id` VARCHAR(191) NOT NULL,
    `body` TEXT NOT NULL,
    `moderation_status` ENUM('visible', 'hidden', 'removed') NOT NULL DEFAULT 'visible',
    `hidden_by` ENUM('moderation', 'account_restriction', 'account_deletion') NULL,
    `like_count` INTEGER NOT NULL DEFAULT 0,
    `comment_count` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL,
    `edited_at` DATETIME(3) NULL,
    `deleted_at` DATETIME(3) NULL,
    `removed_by` ENUM('post_author', 'project_team') NULL,
    `removed_at` DATETIME(3) NULL,

    INDEX `project_updates_project_id_created_at_idx`(`project_id`, `created_at`),
    INDEX `project_updates_author_id_created_at_idx`(`author_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `comments` (
    `id` VARCHAR(191) NOT NULL,
    `author_id` VARCHAR(191) NOT NULL,
    `target_type` ENUM('post', 'project_update') NOT NULL,
    `target_id` VARCHAR(191) NOT NULL,
    `parent_id` VARCHAR(191) NULL,
    `body` TEXT NOT NULL,
    `moderation_status` ENUM('visible', 'hidden', 'removed') NOT NULL DEFAULT 'visible',
    `hidden_by` ENUM('moderation', 'account_restriction', 'account_deletion') NULL,
    `reply_count` INTEGER NOT NULL DEFAULT 0,
    `like_count` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL,
    `edited_at` DATETIME(3) NULL,
    `deleted_at` DATETIME(3) NULL,
    `removed_by` ENUM('post_author', 'project_team') NULL,
    `removed_at` DATETIME(3) NULL,

    INDEX `comments_target_type_target_id_parent_id_created_at_idx`(`target_type`, `target_id`, `parent_id`, `created_at`),
    INDEX `comments_author_id_created_at_idx`(`author_id`, `created_at`),
    INDEX `comments_parent_id_created_at_idx`(`parent_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `likes` (
    `user_id` VARCHAR(191) NOT NULL,
    `target_type` ENUM('post', 'project_update', 'comment') NOT NULL,
    `target_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL,

    INDEX `likes_target_type_target_id_created_at_idx`(`target_type`, `target_id`, `created_at`),
    PRIMARY KEY (`user_id`, `target_type`, `target_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `mentions` (
    `id` VARCHAR(191) NOT NULL,
    `source_type` ENUM('post', 'comment', 'project_update') NOT NULL,
    `source_id` VARCHAR(191) NOT NULL,
    `mentioned_user_id` VARCHAR(191) NOT NULL,
    `author_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL,

    INDEX `mentions_source_type_source_id_idx`(`source_type`, `source_id`),
    INDEX `mentions_author_id_created_at_idx`(`author_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `content_revisions` (
    `id` VARCHAR(191) NOT NULL,
    `target_type` ENUM('post', 'project_update', 'comment') NOT NULL,
    `target_id` VARCHAR(191) NOT NULL,
    `body` TEXT NOT NULL,
    `meta` JSON NOT NULL DEFAULT (json_object()),
    `frozen_for_case_id` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL,

    INDEX `content_revisions_target_type_target_id_created_at_idx`(`target_type`, `target_id`, `created_at`),
    INDEX `content_revisions_created_at_idx`(`created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `featured_projects` (
    `project_id` VARCHAR(191) NOT NULL,
    `pinned_by` TEXT NOT NULL,
    `pinned_at` DATETIME(3) NOT NULL,
    `review_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`project_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `search_documents` (
    `entity_type` ENUM('profile', 'project', 'opportunity') NOT NULL,
    `entity_id` VARCHAR(191) NOT NULL,
    `audience` ENUM('public', 'members') NOT NULL,
    `public_text` VARCHAR(191) NOT NULL DEFAULT '',
    `member_text` VARCHAR(191) NOT NULL DEFAULT '',
    `sort_newest` DATETIME(3) NULL,
    `sort_active` DATETIME(3) NULL,
    `sort_followed` INTEGER NOT NULL DEFAULT 0,
    `archived` BOOLEAN NOT NULL DEFAULT false,
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `search_documents_entity_type_sort_newest_idx`(`entity_type`, `sort_newest`),
    INDEX `search_documents_entity_type_sort_active_idx`(`entity_type`, `sort_active`),
    INDEX `search_documents_entity_type_sort_followed_idx`(`entity_type`, `sort_followed`),
    FULLTEXT INDEX `search_documents_public_text_idx`(`public_text`) WITH PARSER ngram,
    FULLTEXT INDEX `search_documents_member_text_idx`(`member_text`) WITH PARSER ngram,
    PRIMARY KEY (`entity_type`, `entity_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `search_abuse_events` (
    `id` VARCHAR(191) NOT NULL,
    `subject_key` VARCHAR(191) NOT NULL,
    `user_id` TEXT NULL,
    `ip_hash` TEXT NULL,
    `tier` TEXT NOT NULL,
    `hits` INTEGER NOT NULL DEFAULT 1,
    `window_start` DATETIME(3) NOT NULL,
    `last_hit_at` DATETIME(3) NOT NULL,

    INDEX `search_abuse_events_last_hit_at_id_idx`(`last_hit_at`, `id`),
    INDEX `search_abuse_events_window_start_idx`(`window_start`),
    UNIQUE INDEX `search_abuse_events_subject_key_window_start_key`(`subject_key`, `window_start`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `email_invite_attempts` (
    `id` VARCHAR(191) NOT NULL,
    `inviter_id` VARCHAR(191) NOT NULL,
    `project_id` TEXT NOT NULL,
    `email_hash` TEXT NOT NULL,
    `matched` BOOLEAN NOT NULL,
    `created_at` DATETIME(3) NOT NULL,

    INDEX `email_invite_attempts_inviter_id_created_at_idx`(`inviter_id`, `created_at`),
    INDEX `email_invite_attempts_created_at_idx`(`created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `opportunity_sources` (
    `id` VARCHAR(191) NOT NULL,
    `name` TEXT NOT NULL,
    `permitted_use` ENUM('link_and_summary', 'full_text_permitted', 'unknown', 'not_permitted') NOT NULL DEFAULT 'unknown',
    `terms_url` TEXT NULL,
    `terms_note` TEXT NULL,
    `terms_checked_at` DATE NULL,
    `created_by` TEXT NOT NULL,
    `created_at` DATETIME(3) NOT NULL,
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `opportunity_source_domains` (
    `domain` VARCHAR(191) NOT NULL,
    `source_id` VARCHAR(191) NOT NULL,

    INDEX `opportunity_source_domains_source_id_idx`(`source_id`),
    PRIMARY KEY (`domain`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `opportunities` (
    `id` VARCHAR(191) NOT NULL,
    `title` TEXT NOT NULL,
    `organization_name` TEXT NOT NULL,
    `organization_id` TEXT NULL,
    `type` VARCHAR(191) NOT NULL,
    `source_id` VARCHAR(191) NULL,
    `source_url` TEXT NOT NULL,
    `source_url_normalized` VARCHAR(2048) NOT NULL,
    `application_url` TEXT NULL,
    `description` TEXT NULL,
    `eligibility` TEXT NULL,
    `benefits` TEXT NULL,
    `requirements` TEXT NULL,
    `deadline_at` DATETIME(3) NULL,
    `deadline_timezone` TEXT NULL,
    `deadline_date_only` BOOLEAN NOT NULL DEFAULT false,
    `is_rolling` BOOLEAN NOT NULL DEFAULT false,
    `publication_date` DATE NULL,
    `verification_status` ENUM('verified', 'unverified') NOT NULL DEFAULT 'unverified',
    `verified_at` DATETIME(3) NULL,
    `verified_by` TEXT NULL,
    `status` ENUM('draft', 'open', 'closed', 'archived') NOT NULL DEFAULT 'draft',
    `review_state` ENUM('normal', 'under_review') NOT NULL DEFAULT 'normal',
    `hidden` BOOLEAN NOT NULL DEFAULT false,
    `hidden_reason` TEXT NULL,
    `hidden_at` DATETIME(3) NULL,
    `hidden_by` TEXT NULL,
    `unconfirmed_fields` JSON NOT NULL DEFAULT (json_array()),
    `last_checked_at` DATETIME(3) NOT NULL,
    `last_checked_by` TEXT NOT NULL,
    `closed_at` DATETIME(3) NULL,
    `created_by` TEXT NOT NULL,
    `updated_by` TEXT NOT NULL,
    `created_at` DATETIME(3) NOT NULL,
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `opportunities_status_deadline_at_idx`(`status`, `deadline_at`),
    INDEX `opportunities_type_idx`(`type`),
    INDEX `opportunities_source_url_normalized_status_idx`(`source_url_normalized`(700), `status`),
    INDEX `opportunities_hidden_review_state_idx`(`hidden`, `review_state`),
    INDEX `opportunities_source_id_idx`(`source_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `opportunity_verifications` (
    `id` VARCHAR(191) NOT NULL,
    `opportunity_id` VARCHAR(191) NOT NULL,
    `curator_id` VARCHAR(191) NOT NULL,
    `method` TEXT NOT NULL,
    `note` TEXT NOT NULL,
    `created_at` DATETIME(3) NOT NULL,
    `spot_check_result` ENUM('pass', 'fail') NULL,
    `spot_checked_by` TEXT NULL,
    `spot_checked_at` DATETIME(3) NULL,

    INDEX `opportunity_verifications_opportunity_id_created_at_idx`(`opportunity_id`, `created_at`),
    INDEX `opportunity_verifications_curator_id_created_at_idx`(`curator_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `opportunity_tags` (
    `opportunity_id` VARCHAR(191) NOT NULL,
    `kind` ENUM('geography', 'sector', 'stage') NOT NULL,
    `code` VARCHAR(191) NOT NULL,

    INDEX `opportunity_tags_kind_code_idx`(`kind`, `code`),
    PRIMARY KEY (`opportunity_id`, `kind`, `code`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `saved_opportunities` (
    `user_id` VARCHAR(191) NOT NULL,
    `opportunity_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL,

    INDEX `saved_opportunities_user_id_created_at_idx`(`user_id`, `created_at`),
    PRIMARY KEY (`user_id`, `opportunity_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `moderation_cases` (
    `id` VARCHAR(191) NOT NULL,
    `target_type` VARCHAR(191) NOT NULL,
    `target_id` VARCHAR(191) NOT NULL,
    `target_owner_id` VARCHAR(191) NULL,
    `queue` ENUM('moderation', 'curation', 'admin') NOT NULL,
    `status` ENUM('open', 'resolved') NOT NULL DEFAULT 'open',
    `urgent` BOOLEAN NOT NULL DEFAULT false,
    `report_count` INTEGER NOT NULL DEFAULT 0,
    `distinct_reporter_count` INTEGER NOT NULL DEFAULT 0,
    `review_due_at` DATETIME(3) NULL,
    `opened_at` DATETIME(3) NOT NULL,
    `resolved_at` DATETIME(3) NULL,
    `resolved_by` TEXT NULL,
    `active_key` VARCHAR(191) NULL,

    UNIQUE INDEX `moderation_cases_active_key_key`(`active_key`),
    INDEX `moderation_cases_queue_status_urgent_opened_at_idx`(`queue`, `status`, `urgent`, `opened_at`),
    INDEX `moderation_cases_target_type_target_id_idx`(`target_type`, `target_id`),
    INDEX `moderation_cases_target_owner_id_idx`(`target_owner_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `case_snapshots` (
    `id` VARCHAR(191) NOT NULL,
    `case_id` VARCHAR(191) NOT NULL,
    `title` TEXT NULL,
    `text` TEXT NOT NULL,
    `links` JSON NOT NULL DEFAULT (json_array()),
    `images` JSON NOT NULL DEFAULT (json_array()),
    `content_hash` TEXT NOT NULL,
    `created_at` DATETIME(3) NOT NULL,

    INDEX `case_snapshots_case_id_created_at_idx`(`case_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `reports` (
    `id` VARCHAR(191) NOT NULL,
    `case_id` VARCHAR(191) NOT NULL,
    `reporter_id` VARCHAR(191) NOT NULL,
    `target_type` VARCHAR(191) NOT NULL,
    `target_id` VARCHAR(191) NOT NULL,
    `reason` TEXT NOT NULL,
    `details` TEXT NULL,
    `status` ENUM('pending', 'actioned', 'no_violation', 'rejected_abusive') NOT NULL DEFAULT 'pending',
    `created_at` DATETIME(3) NOT NULL,
    `resolved_at` DATETIME(3) NULL,

    INDEX `reports_reporter_id_created_at_idx`(`reporter_id`, `created_at`),
    INDEX `reports_case_id_idx`(`case_id`),
    UNIQUE INDEX `reports_reporter_id_target_type_target_id_key`(`reporter_id`, `target_type`, `target_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `moderation_actions` (
    `id` VARCHAR(191) NOT NULL,
    `case_id` VARCHAR(191) NULL,
    `actor_id` TEXT NOT NULL,
    `actor_role` TEXT NOT NULL,
    `action` TEXT NOT NULL,
    `target_type` VARCHAR(191) NOT NULL,
    `target_id` VARCHAR(191) NOT NULL,
    `subject_user_id` VARCHAR(191) NULL,
    `subject_role` TEXT NULL,
    `reason` TEXT NOT NULL,
    `reason_code` TEXT NULL,
    `reason_category` TEXT NULL,
    `expires_at` DATETIME(3) NULL,
    `suggestion_override_reason` TEXT NULL,
    `reversed_by_appeal_id` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL,

    INDEX `moderation_actions_subject_user_id_created_at_idx`(`subject_user_id`, `created_at`),
    INDEX `moderation_actions_target_type_target_id_idx`(`target_type`, `target_id`),
    INDEX `moderation_actions_case_id_idx`(`case_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `appeals` (
    `id` VARCHAR(191) NOT NULL,
    `action_id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NOT NULL,
    `message` TEXT NOT NULL,
    `status` ENUM('open', 'upheld', 'overturned') NOT NULL DEFAULT 'open',
    `decided_by` TEXT NULL,
    `decision_reason` TEXT NULL,
    `self_review` BOOLEAN NOT NULL DEFAULT false,
    `review_due_at` DATETIME(3) NOT NULL,
    `created_at` DATETIME(3) NOT NULL,
    `decided_at` DATETIME(3) NULL,

    UNIQUE INDEX `appeals_action_id_key`(`action_id`),
    INDEX `appeals_status_review_due_at_idx`(`status`, `review_due_at`),
    INDEX `appeals_user_id_idx`(`user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `appeal_tokens` (
    `id` VARCHAR(191) NOT NULL,
    `action_id` VARCHAR(191) NOT NULL,
    `token_hash` VARCHAR(191) NOT NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `used_at` DATETIME(3) NULL,

    UNIQUE INDEX `appeal_tokens_token_hash_key`(`token_hash`),
    INDEX `appeal_tokens_action_id_idx`(`action_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `user_search_restrictions` (
    `user_id` VARCHAR(191) NOT NULL,
    `until` DATETIME(3) NOT NULL,
    `reason` TEXT NOT NULL,
    `created_by` TEXT NOT NULL,
    `created_at` DATETIME(3) NOT NULL,

    INDEX `user_search_restrictions_until_idx`(`until`),
    PRIMARY KEY (`user_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `ip_blocks` (
    `ip_hash` VARCHAR(191) NOT NULL,
    `scope` ENUM('search') NOT NULL,
    `until` DATETIME(3) NOT NULL,
    `reason` TEXT NOT NULL,
    `created_by` TEXT NOT NULL,
    `created_at` DATETIME(3) NOT NULL,

    INDEX `ip_blocks_until_idx`(`until`),
    PRIMARY KEY (`ip_hash`, `scope`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `data_exports` (
    `id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NOT NULL,
    `status` ENUM('queued', 'running', 'ready', 'failed', 'expired') NOT NULL DEFAULT 'queued',
    `storage_key` TEXT NULL,
    `requested_at` DATETIME(3) NOT NULL,
    `ready_at` DATETIME(3) NULL,
    `expires_at` DATETIME(3) NULL,

    INDEX `data_exports_user_id_requested_at_idx`(`user_id`, `requested_at`),
    INDEX `data_exports_status_expires_at_idx`(`status`, `expires_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `data_export_downloads` (
    `id` VARCHAR(191) NOT NULL,
    `export_id` VARCHAR(191) NOT NULL,
    `user_id` TEXT NOT NULL,
    `created_at` DATETIME(3) NOT NULL,

    INDEX `data_export_downloads_export_id_idx`(`export_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `data_subject_requests` (
    `id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NULL,
    `type` ENUM('restrict', 'object', 'correct', 'access', 'erase', 'other') NOT NULL,
    `details` TEXT NOT NULL,
    `status` ENUM('open', 'in_progress', 'completed', 'rejected') NOT NULL DEFAULT 'open',
    `due_at` DATETIME(3) NOT NULL,
    `handled_by` TEXT NULL,
    `resolution` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL,
    `closed_at` DATETIME(3) NULL,

    INDEX `data_subject_requests_status_due_at_idx`(`status`, `due_at`),
    INDEX `data_subject_requests_user_id_idx`(`user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `account_deletions` (
    `id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NOT NULL,
    `status` ENUM('requested', 'scheduled', 'cancelled', 'purged') NOT NULL DEFAULT 'requested',
    `requested_at` DATETIME(3) NOT NULL,
    `confirmed_at` DATETIME(3) NULL,
    `purge_after` DATETIME(3) NULL,
    `cancel_token_hash` VARCHAR(191) NULL,
    `cancelled_at` DATETIME(3) NULL,
    `reminder_sent_at` DATETIME(3) NULL,
    `purged_at` DATETIME(3) NULL,
    `purged_modules` JSON NOT NULL DEFAULT (json_array()),
    `selection` JSON NOT NULL DEFAULT (json_array()),

    UNIQUE INDEX `account_deletions_cancel_token_hash_key`(`cancel_token_hash`),
    INDEX `account_deletions_user_id_idx`(`user_id`),
    INDEX `account_deletions_status_purge_after_idx`(`status`, `purge_after`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `user_processing_restrictions` (
    `user_id` VARCHAR(191) NOT NULL,
    `reason` TEXT NOT NULL,
    `applied_by` TEXT NOT NULL,
    `applied_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`user_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `retention_review_runs` (
    `id` VARCHAR(191) NOT NULL,
    `ran_at` DATETIME(3) NOT NULL,
    `moderation_count` INTEGER NOT NULL,
    `audit_count` INTEGER NOT NULL,

    INDEX `retention_review_runs_ran_at_idx`(`ran_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `platform_settings` (
    `key` VARCHAR(191) NOT NULL,
    `value` JSON NOT NULL,
    `updated_by` TEXT NOT NULL,
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`key`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `metrics_daily` (
    `day` VARCHAR(191) NOT NULL,
    `metric` VARCHAR(191) NOT NULL,
    `dimension` VARCHAR(191) NOT NULL,
    `dimension_value` VARCHAR(191) NOT NULL,
    `value` INTEGER NOT NULL,
    `reporting_tz` TEXT NOT NULL,

    PRIMARY KEY (`day`, `metric`, `dimension`, `dimension_value`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `user_activation_events` (
    `user_id` VARCHAR(191) NOT NULL,
    `action` ENUM('project_published', 'connection_accepted', 'post_created', 'team_joined', 'opportunity_saved') NOT NULL,
    `occurred_at` DATETIME(3) NOT NULL,

    INDEX `user_activation_events_occurred_at_idx`(`occurred_at`),
    PRIMARY KEY (`user_id`, `action`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `banner_dismissals` (
    `user_id` VARCHAR(191) NOT NULL,
    `banner_id` VARCHAR(191) NOT NULL,
    `dismissed_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`user_id`, `banner_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- AddForeignKey
ALTER TABLE `user_roles` ADD CONSTRAINT `user_roles_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sessions` ADD CONSTRAINT `sessions_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `auth_tokens` ADD CONSTRAINT `auth_tokens_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `consents` ADD CONSTRAINT `consents_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `profiles` ADD CONSTRAINT `profiles_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `profile_tags` ADD CONSTRAINT `profile_tags_profile_id_fkey` FOREIGN KEY (`profile_id`) REFERENCES `profiles`(`user_id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `profile_languages` ADD CONSTRAINT `profile_languages_profile_id_fkey` FOREIGN KEY (`profile_id`) REFERENCES `profiles`(`user_id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `profile_skills` ADD CONSTRAINT `profile_skills_profile_id_fkey` FOREIGN KEY (`profile_id`) REFERENCES `profiles`(`user_id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `profile_skills` ADD CONSTRAINT `profile_skills_skill_id_fkey` FOREIGN KEY (`skill_id`) REFERENCES `skills`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `profile_links` ADD CONSTRAINT `profile_links_profile_id_fkey` FOREIGN KEY (`profile_id`) REFERENCES `profiles`(`user_id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `experiences` ADD CONSTRAINT `experiences_profile_id_fkey` FOREIGN KEY (`profile_id`) REFERENCES `profiles`(`user_id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `educations` ADD CONSTRAINT `educations_profile_id_fkey` FOREIGN KEY (`profile_id`) REFERENCES `profiles`(`user_id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `publications` ADD CONSTRAINT `publications_profile_id_fkey` FOREIGN KEY (`profile_id`) REFERENCES `profiles`(`user_id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_activity_days` ADD CONSTRAINT `user_activity_days_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `notifications` ADD CONSTRAINT `notifications_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `notification_actors` ADD CONSTRAINT `notification_actors_notification_id_fkey` FOREIGN KEY (`notification_id`) REFERENCES `notifications`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_preferences` ADD CONSTRAINT `user_preferences_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `connections` ADD CONSTRAINT `connections_requester_id_fkey` FOREIGN KEY (`requester_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `connections` ADD CONSTRAINT `connections_addressee_id_fkey` FOREIGN KEY (`addressee_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `connection_request_log` ADD CONSTRAINT `connection_request_log_requester_id_fkey` FOREIGN KEY (`requester_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `follows` ADD CONSTRAINT `follows_follower_id_fkey` FOREIGN KEY (`follower_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `blocks` ADD CONSTRAINT `blocks_blocker_id_fkey` FOREIGN KEY (`blocker_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `blocks` ADD CONSTRAINT `blocks_blocked_id_fkey` FOREIGN KEY (`blocked_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `projects` ADD CONSTRAINT `projects_owner_id_fkey` FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `project_tags` ADD CONSTRAINT `project_tags_project_id_fkey` FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `project_skills` ADD CONSTRAINT `project_skills_project_id_fkey` FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `project_skills` ADD CONSTRAINT `project_skills_skill_id_fkey` FOREIGN KEY (`skill_id`) REFERENCES `skills`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `project_links` ADD CONSTRAINT `project_links_project_id_fkey` FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `project_media` ADD CONSTRAINT `project_media_project_id_fkey` FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `project_members` ADD CONSTRAINT `project_members_project_id_fkey` FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `project_members` ADD CONSTRAINT `project_members_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `project_ip_acks` ADD CONSTRAINT `project_ip_acks_project_id_fkey` FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `project_revisions` ADD CONSTRAINT `project_revisions_project_id_fkey` FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `project_join_requests` ADD CONSTRAINT `project_join_requests_project_id_fkey` FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `project_join_requests` ADD CONSTRAINT `project_join_requests_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `project_invitations` ADD CONSTRAINT `project_invitations_project_id_fkey` FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `project_invitations` ADD CONSTRAINT `project_invitations_invitee_id_fkey` FOREIGN KEY (`invitee_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `project_ownership_offers` ADD CONSTRAINT `project_ownership_offers_project_id_fkey` FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `project_ownership_offers` ADD CONSTRAINT `project_ownership_offers_to_user_id_fkey` FOREIGN KEY (`to_user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `posts` ADD CONSTRAINT `posts_author_id_fkey` FOREIGN KEY (`author_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `post_media` ADD CONSTRAINT `post_media_post_id_fkey` FOREIGN KEY (`post_id`) REFERENCES `posts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `post_media` ADD CONSTRAINT `post_media_project_update_id_fkey` FOREIGN KEY (`project_update_id`) REFERENCES `project_updates`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `post_links` ADD CONSTRAINT `post_links_post_id_fkey` FOREIGN KEY (`post_id`) REFERENCES `posts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `project_updates` ADD CONSTRAINT `project_updates_project_id_fkey` FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `project_updates` ADD CONSTRAINT `project_updates_author_id_fkey` FOREIGN KEY (`author_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `comments` ADD CONSTRAINT `comments_author_id_fkey` FOREIGN KEY (`author_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `comments` ADD CONSTRAINT `comments_parent_id_fkey` FOREIGN KEY (`parent_id`) REFERENCES `comments`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `likes` ADD CONSTRAINT `likes_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `mentions` ADD CONSTRAINT `mentions_mentioned_user_id_fkey` FOREIGN KEY (`mentioned_user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `featured_projects` ADD CONSTRAINT `featured_projects_project_id_fkey` FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `opportunity_source_domains` ADD CONSTRAINT `opportunity_source_domains_source_id_fkey` FOREIGN KEY (`source_id`) REFERENCES `opportunity_sources`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `opportunities` ADD CONSTRAINT `opportunities_source_id_fkey` FOREIGN KEY (`source_id`) REFERENCES `opportunity_sources`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `opportunity_verifications` ADD CONSTRAINT `opportunity_verifications_opportunity_id_fkey` FOREIGN KEY (`opportunity_id`) REFERENCES `opportunities`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `opportunity_tags` ADD CONSTRAINT `opportunity_tags_opportunity_id_fkey` FOREIGN KEY (`opportunity_id`) REFERENCES `opportunities`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `saved_opportunities` ADD CONSTRAINT `saved_opportunities_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `saved_opportunities` ADD CONSTRAINT `saved_opportunities_opportunity_id_fkey` FOREIGN KEY (`opportunity_id`) REFERENCES `opportunities`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `case_snapshots` ADD CONSTRAINT `case_snapshots_case_id_fkey` FOREIGN KEY (`case_id`) REFERENCES `moderation_cases`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reports` ADD CONSTRAINT `reports_case_id_fkey` FOREIGN KEY (`case_id`) REFERENCES `moderation_cases`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `moderation_actions` ADD CONSTRAINT `moderation_actions_case_id_fkey` FOREIGN KEY (`case_id`) REFERENCES `moderation_cases`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `appeals` ADD CONSTRAINT `appeals_action_id_fkey` FOREIGN KEY (`action_id`) REFERENCES `moderation_actions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `appeal_tokens` ADD CONSTRAINT `appeal_tokens_action_id_fkey` FOREIGN KEY (`action_id`) REFERENCES `moderation_actions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand-written (PP1.2-S01, D-251; Y2, D-651) ----------------------------------------------------

-- The chain starts empty: seq 0 and the genesis hash (64 zeros).
INSERT INTO `audit_chain_head` (`id`, `last_seq`, `last_hash`, `locked_at`)
VALUES (1, 0, '0000000000000000000000000000000000000000000000000000000000000000', NULL);

-- Append-only audit log. cPanel grants privileges per database, and MySQL can't take one table
-- out of a database-wide grant, so triggers refuse the changes for every user: audit rows are
-- never updated or deleted, and the chain head is never added to or removed (only updated).
-- TRUNCATE (the tests' cleanup, as the owner) doesn't fire triggers; the app user can't TRUNCATE.
CREATE TRIGGER `audit_events_no_update` BEFORE UPDATE ON `audit_events` FOR EACH ROW
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'audit_events is append-only';
CREATE TRIGGER `audit_events_no_delete` BEFORE DELETE ON `audit_events` FOR EACH ROW
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'audit_events is append-only';
CREATE TRIGGER `audit_chain_head_no_insert` BEFORE INSERT ON `audit_chain_head` FOR EACH ROW
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'audit_chain_head has one row';
CREATE TRIGGER `audit_chain_head_no_delete` BEFORE DELETE ON `audit_chain_head` FOR EACH ROW
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'audit_chain_head has one row';
