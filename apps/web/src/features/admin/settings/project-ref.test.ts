import { describe, expect, it } from 'vitest';

import { projectIdFrom } from './project-ref';

// Finding a project by its link or ID (PP1.13-S05b, D-584 answer 9).

const ID = '0193a6b2-7c1d-7e00-8a00-00000000abcd';

describe('projectIdFrom', () => {
  it.each([
    [ID, ID],
    [`  ${ID.toUpperCase()} `, ID],
    [`https://ayoungvest.example/projects/${ID}`, ID],
    [`https://ayoungvest.example/projects/${ID}/team`, ID],
    [`http://localhost:5173/projects/${ID}/edit?tab=1`, ID],
    [`/projects/${ID}#updates`, ID],
  ])('reads %s', (input, id) => {
    expect(projectIdFrom(input)).toBe(id);
  });

  it.each([
    '',
    'Soil sensors',
    `https://ayoungvest.example/profiles/${ID}`,
    `https://ayoungvest.example/projects/${ID}x`,
    `${ID}0`,
    'https://ayoungvest.example/projects/new',
  ])('finds nothing in %s', (input) => {
    expect(projectIdFrom(input)).toBeNull();
  });
});
