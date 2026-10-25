import { describe, expect, it } from 'vitest';

import { assertDeliverableAddress, isDeliverableAddress } from './address.js';
import { MailDeliveryError } from './errors.js';

describe('isDeliverableAddress (D-185)', () => {
  it.each([
    'abebe@example.com',
    'abebe.kebede@example.com',
    'abebe+newsletter@example.com',
    'a-b_c%d@sub.mail.example.org',
    'first.last+tag-1@mail.example.co.uk',
    'x@e-x.io',
    'UPPER.case@Example.COM',
    '1234567890@example.et',
  ])('accepts %s', (address) => {
    expect(isDeliverableAddress(address)).toBe(true);
  });

  it.each([
    // The three nodemailer advisory patterns (GHSA-8c8m-p3m8-cjg8, GHSA-m943-m63m-w62w,
    // GHSA-85x2-q946-cp5h): nested comments, ";" in quoted text, ">" in a quoted local part.
    'victim@example.com (a (b) attacker@evil.example)',
    '"Group; attacker@evil.example" <victim@example.com>',
    '"user>evil"@evil.example',
    // Display names, quotes, comments, angle brackets, separators, whitespace, controls.
    'Abebe <abebe@example.com>',
    '"abebe"@example.com',
    'abebe(comment)@example.com',
    '<abebe@example.com>',
    'a@example.com;b@example.com',
    'a@example.com,b@example.com',
    'abebe @example.com',
    'abebe@example.com\n',
    'abebe\u0000@example.com',
    // Structure.
    'abebe',
    '@example.com',
    'abebe@',
    'a@b@example.com',
    'abebe@localhost',
    '.abebe@example.com',
    'abe..be@example.com',
    'abebe@-example.com',
    'abebe@example.c',
    `${'a'.repeat(65)}@example.com`,
  ])('rejects %j', (address) => {
    expect(isDeliverableAddress(address)).toBe(false);
  });

  it('throws a permanent error that does not contain the address', () => {
    try {
      assertDeliverableAddress('Abebe <abebe@example.com>');
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(MailDeliveryError);
      expect((error as MailDeliveryError).kind).toBe('permanent');
      expect((error as Error).message).not.toContain('abebe');
    }
  });
});
