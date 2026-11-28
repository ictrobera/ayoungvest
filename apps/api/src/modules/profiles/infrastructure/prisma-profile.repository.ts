import type { Tx } from '../../../shared/application/ports.js';
import { asPrismaTx, type PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type {
  AvatarStore,
  ProfileRecord,
  ProfileRepository,
  TagKind,
} from '../application/ports.js';
import type { ProfileVisibility } from '../domain/profile.js';

// Profiles (PP1.3-S03 reads, S04 writes): the profile, its owner's status and every child list in
// saved order. A list in a patch replaces the stored one (delete, then insert in order).

const byPosition = { orderBy: { position: 'asc' as const } };

export class PrismaProfileRepository implements ProfileRepository {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly newId: () => string,
  ) {}

  async load(userId: string): Promise<ProfileRecord | null> {
    const row = await this.prisma.profile.findUnique({
      where: { userId },
      omit: { createdAt: true, updatedAt: true, hiddenBy: true },
      include: {
        user: { select: { status: true } },
        tags: { select: { kind: true, code: true }, orderBy: [{ kind: 'asc' }, { code: 'asc' }] },
        languages: { select: { code: true, proficiency: true }, ...byPosition },
        skills: { select: { skill: { select: { name: true } } }, ...byPosition },
        links: { select: { label: true, url: true }, ...byPosition },
        experiences: { omit: { profileId: true, position: true }, ...byPosition },
        educations: { omit: { profileId: true, position: true }, ...byPosition },
        publications: { omit: { profileId: true, position: true }, ...byPosition },
      },
    });
    if (!row) return null;
    const { user, skills, moderationStatus, ...rest } = row;
    return {
      ...rest,
      moderation: moderationStatus,
      ownerStatus: user.status,
      skills: skills.map((s) => s.skill.name),
    };
  }

  async markOnboardingComplete(userId: string, at: Date): Promise<void> {
    await this.prisma.profile.updateMany({
      where: { userId, onboardingCompletedAt: null },
      data: { onboardingCompletedAt: at },
    });
  }

  async searchSkills(prefix: string, limit: number): Promise<string[]> {
    const rows = await this.prisma.skill.findMany({
      where: { nameNormalized: { startsWith: prefix } },
      orderBy: { nameNormalized: 'asc' },
      take: limit,
      select: { name: true },
    });
    return rows.map((row) => row.name);
  }

  async visibilityOf(tx: Tx, userId: string): Promise<ProfileVisibility | null> {
    const row = await asPrismaTx(tx).profile.findUnique({
      where: { userId },
      select: { visibility: true },
    });
    return row?.visibility ?? null;
  }

  async save(...[tx, userId, patch]: Parameters<ProfileRepository['save']>): Promise<void> {
    const db = asPrismaTx(tx);
    const { tags, languages, skills, links, ...scalars } = patch;
    // Only the fields present: undefined means "leave it as it is".
    const data = Object.fromEntries(Object.entries(scalars).filter(([, v]) => v !== undefined));
    await db.profile.update({ where: { userId }, data });
    for (const [kind, codes] of Object.entries(tags ?? {}) as [
      keyof typeof TAG_KINDS,
      string[],
    ][]) {
      await db.profileTag.deleteMany({ where: { profileId: userId, kind: TAG_KINDS[kind] } });
      await db.profileTag.createMany({
        data: codes.map((code) => ({ profileId: userId, kind: TAG_KINDS[kind], code })),
      });
    }
    if (languages) {
      await db.profileLanguage.deleteMany({ where: { profileId: userId } });
      await db.profileLanguage.createMany({
        data: languages.map((l, position) => ({ profileId: userId, ...l, position })),
      });
    }
    if (skills) {
      const ids: string[] = [];
      for (const { name, normalized } of skills) {
        const skill = await db.skill.upsert({
          where: { nameNormalized: normalized },
          create: { id: this.newId(), name, nameNormalized: normalized },
          update: {},
          select: { id: true },
        });
        ids.push(skill.id);
      }
      await db.profileSkill.deleteMany({ where: { profileId: userId } });
      await db.profileSkill.createMany({
        data: ids.map((skillId, position) => ({ profileId: userId, skillId, position })),
      });
    }
    if (links) {
      await db.profileLink.deleteMany({ where: { profileId: userId } });
      await db.profileLink.createMany({
        data: links.map((l, position) => ({ id: this.newId(), profileId: userId, ...l, position })),
      });
    }
  }

  async recordVisibilityConsent(
    tx: Tx,
    userId: string,
    visibility: ProfileVisibility,
    at: Date,
  ): Promise<void> {
    const db = asPrismaTx(tx);
    await db.consent.updateMany({
      where: { userId, kind: CONSENT_KIND, withdrawnAt: null },
      data: { withdrawnAt: at },
    });
    await db.consent.create({
      data: {
        id: this.newId(),
        userId,
        kind: CONSENT_KIND,
        documentVersion: visibility,
        grantedAt: at,
      },
    });
  }
}

const CONSENT_KIND = 'profile_visibility';

const TAG_KINDS: Record<'role' | 'interest' | 'sector' | 'lookingFor' | 'canHelpWith', TagKind> = {
  role: 'role',
  interest: 'interest',
  sector: 'sector',
  lookingFor: 'looking_for',
  canHelpWith: 'can_help_with',
};

// Avatar keys (PP1.3-S06): read and replaced in one transaction, so the caller knows which old
// object to delete.
export class PrismaAvatarStore implements AvatarStore {
  async setAvatarKey(tx: Tx, userId: string, key: string | null): Promise<string | null> {
    const db = asPrismaTx(tx);
    const current = await db.profile.findUniqueOrThrow({
      where: { userId },
      select: { avatarKey: true },
    });
    await db.profile.update({ where: { userId }, data: { avatarKey: key } });
    return current.avatarKey;
  }
}
