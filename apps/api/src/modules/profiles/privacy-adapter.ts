import { extname } from 'node:path';

import type { Container } from '../../container.js';
import { asPrismaTx } from '../../shared/infrastructure/prisma.js';
import { iso, registerEraser, registerExporter } from '../privacy/index.js';

// Profiles' part in account deletion and export (PP1.12-S02a; PRF-08, PRF-09; P1.3 commitment).
// The profile row goes with its tags, languages, skills, links and entries (database cascade), and
// the photo object after it. A failed photo delete fails the step, so the purge runs it again.
// Outside the profiles index to avoid a cycle with privacy.

export const PROFILE_MODELS = [
  'Profile',
  'ProfileTag',
  'ProfileLanguage',
  'ProfileSkill',
  'ProfileLink',
  'Experience',
  'Education',
  'Publication',
];

const entries = {
  tags: true,
  languages: { orderBy: { position: 'asc' } },
  skills: { orderBy: { position: 'asc' }, include: { skill: true } },
  links: { orderBy: { position: 'asc' } },
  experiences: { orderBy: { position: 'asc' } },
  educations: { orderBy: { position: 'asc' } },
  publications: { orderBy: { position: 'asc' } },
} as const;

export function registerProfilePrivacy(container: Container): void {
  const { prisma, storage } = container;

  registerEraser('profiles', {
    models: PROFILE_MODELS,
    order: 60,
    async plan(userId) {
      const profile = await prisma.profile.count({ where: { userId } });
      return { module: 'profiles', deleted: { profile }, kept: {} };
    },
    async erase(tx, userId) {
      const db = asPrismaTx(tx);
      const row = await db.profile.findUnique({ where: { userId }, select: { avatarKey: true } });
      if (!row) return;
      await db.profile.delete({ where: { userId } });
      if (row.avatarKey) await storage.delete({ bucket: 'public', key: row.avatarKey });
    },
  });

  registerExporter({
    module: 'profiles',
    async export(userId) {
      const p = await prisma.profile.findUnique({ where: { userId }, include: entries });
      if (!p) return { json: { profile: null }, csv: [], files: [] };
      const photoPath = p.avatarKey ? `files/profile-photo${extname(p.avatarKey)}` : null;
      const experiences = p.experiences.map((e) => ({
        title: e.title,
        organization: e.organization,
        countryCode: e.countryCode,
        startDate: e.startDate,
        endDate: e.endDate,
        isCurrent: e.isCurrent,
        description: e.description,
      }));
      const educations = p.educations.map((e) => ({
        kind: e.kind,
        institution: e.institution,
        qualification: e.qualification,
        field: e.field,
        startDate: e.startDate,
        endDate: e.endDate,
        description: e.description,
      }));
      const publications = p.publications.map((e) => ({
        kind: e.kind,
        title: e.title,
        venue: e.venue,
        year: e.year,
        url: e.url,
        description: e.description,
      }));
      return {
        json: {
          profile: {
            displayName: p.displayName,
            headline: p.headline,
            bio: p.bio,
            statusLine: p.statusLine,
            countryCode: p.countryCode,
            city: p.city,
            visibility: p.visibility,
            photo: photoPath,
            createdAt: iso(p.createdAt),
            updatedAt: iso(p.updatedAt),
          },
          tags: p.tags.map((t) => ({ kind: t.kind, code: t.code })),
          languages: p.languages.map((l) => ({ code: l.code, proficiency: l.proficiency })),
          skills: p.skills.map((s) => s.skill.name),
          links: p.links.map((l) => ({ label: l.label, url: l.url })),
          experiences,
          educations,
          publications,
        },
        csv: [
          { name: 'experiences', rows: experiences },
          { name: 'educations', rows: educations },
          { name: 'publications', rows: publications },
        ],
        files:
          p.avatarKey && photoPath
            ? [{ path: photoPath, bucket: 'public' as const, key: p.avatarKey }]
            : [],
      };
    },
  });
}
