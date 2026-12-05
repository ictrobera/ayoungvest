// Tests for the data inventory generator (PP1.14-S06, PRIV-01, D-597).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { parseSchema, personalGuess, problems, render } from './data-inventory.mjs';

const SCRIPT = join(import.meta.dirname, 'data-inventory.mjs');

const schema = `
model User {
  id      String  @id
  /// The address we write to.
  email   String  @unique
  profile Profile?
  posts   Post[]
  @@map("users")
}

model Profile {
  userId String @id @map("user_id")
  user   User   @relation(fields: [userId], references: [id])
  bio    String?
}

model Post {
  id       String @id
  authorId String @map("author_id")
  author   User   @relation(fields: [authorId], references: [id])
}
`;

describe('parseSchema', () => {
  it('lists columns with their table, column name, type and comment; relations are left out', () => {
    const [user, profile] = parseSchema(schema);
    assert.equal(user.table, 'users');
    assert.deepEqual(
      user.fields.map((f) => [f.name, f.column, f.type, f.doc]),
      [
        ['id', 'id', 'String', ''],
        ['email', 'email', 'String', 'The address we write to.'],
      ],
    );
    assert.deepEqual(
      profile.fields.map((f) => f.column),
      ['user_id', 'bio'],
    );
  });
});

describe('personalGuess', () => {
  it('flags names that usually hold personal data, not ids and timestamps', () => {
    assert.equal(personalGuess('email'), true);
    assert.equal(personalGuess('ipHash'), true);
    assert.equal(personalGuess('bio'), true);
    assert.equal(personalGuess('id'), false);
    assert.equal(personalGuess('createdAt'), false);
  });
});

const purposes = {
  User: {
    purpose: 'The account.',
    kept: 'Until deleted.',
    personal: { email: 'Signing in.' },
  },
  Profile: {
    purpose: 'The profile.',
    kept: 'Until deleted.',
    personal: { userId: 'The member.', bio: 'Shown.' },
  },
  Post: { purpose: 'Posts.', kept: 'Until deleted.', personal: { authorId: 'Who wrote it.' } },
};

describe('problems', () => {
  it('is empty when every table has a purpose and every flagged column is settled', () => {
    assert.deepEqual(problems(parseSchema(schema), purposes), []);
  });

  it('names a table without a purpose, an unsettled column, an empty purpose and a stale key', () => {
    const broken = {
      User: {
        purpose: 'The account.',
        kept: 'Until deleted.',
        personal: { email: ' ', gone: 'x' },
      },
      Profile: { purpose: 'The profile.', kept: 'Until deleted.' },
      Removed: { purpose: 'Old.', kept: 'Never.' },
    };
    assert.deepEqual(problems(parseSchema(schema), broken), [
      'Removed: in data-purposes.mjs but not in the schema',
      'User.gone: not a column of the schema',
      'User.email: personal with no purpose',
      'Profile.bio: looks personal; settle it in data-purposes.mjs',
      'Post: no purpose or retention ("kept") in data-purposes.mjs',
    ]);
  });

  it('accepts a flagged column settled as not personal', () => {
    const settled = {
      ...purposes,
      Profile: { ...purposes.Profile, personal: {}, notPersonal: ['bio'] },
    };
    assert.deepEqual(problems(parseSchema(schema), settled), []);
  });
});

describe('render', () => {
  it('writes the purpose, retention and personal columns of each table', () => {
    const out = render(parseSchema(schema), purposes);
    assert.match(out, /3 tables, 6 columns, 4 of them personal\./);
    assert.match(out, /Table `users`\. The account\.\n\nKept: Until deleted\./);
    assert.match(
      out,
      /\| `email` \| `email` \| String \| yes \| The address we write to\. \| Signing in\. \|/,
    );
    assert.ok(out.includes('| `id` | `id` | String |  |  |  |'));
  });
});

describe('the real purposes', () => {
  it('settle every table and column of the schema', () => {
    const real = readFileSync(
      join(import.meta.dirname, '../../apps/api/prisma/schema.prisma'),
      'utf8',
    );
    assert.deepEqual(problems(parseSchema(real)), []);
  });
});

describe('data-inventory --check', () => {
  it('passes: the committed inventory matches the schema', () => {
    const run = spawnSync(process.execPath, [SCRIPT, '--check'], { encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
  });
});
