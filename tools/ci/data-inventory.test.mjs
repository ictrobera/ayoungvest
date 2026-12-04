// Tests for the data inventory generator (PP1.14-S06, PRIV-01, D-597).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { existingPurposes, parseSchema, personalGuess, render } from './data-inventory.mjs';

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

describe('render and existingPurposes', () => {
  it('keeps purposes written by people when the file is regenerated', () => {
    const first = render(parseSchema(schema));
    const edited = first.replace(
      '| `email` | `email` | String | likely | The address we write to. |  |',
      '| `email` | `email` | String | likely | The address we write to. | Sign-in and notices (ACC-01) |',
    );
    const purposes = existingPurposes(edited);
    assert.equal(purposes.get('User.email'), 'Sign-in and notices (ACC-01)');
    assert.equal(render(parseSchema(schema), purposes), edited);
  });
});

describe('data-inventory --check', () => {
  it('passes: the committed inventory matches the schema', () => {
    const run = spawnSync(process.execPath, [SCRIPT, '--check'], { encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
  });
});
