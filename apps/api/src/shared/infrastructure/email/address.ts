import { MailDeliveryError } from './errors.js';

// Strict recipient check (PM0.2-S10, D-185), applied before any mail library sees an address.
// Accepts bare `local@domain` addresses as people really use them (plus-addressing, dots,
// hyphens, subdomains) and rejects everything an address parser could read two ways: display
// names, quotes, comments, angle brackets, semicolons, commas, whitespace and control characters
// (GHSA-8c8m-p3m8-cjg8, GHSA-m943-m63m-w62w, GHSA-85x2-q946-cp5h).

const LOCAL = /^[A-Za-z0-9_%+-]+(?:\.[A-Za-z0-9_%+-]+)*$/;
const LABEL = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/;
const TLD = /^[A-Za-z]{2,63}$/;

export function isDeliverableAddress(address: string): boolean {
  if (address.length > 254) return false;
  const at = address.indexOf('@');
  if (at < 1 || at !== address.lastIndexOf('@')) return false;
  const local = address.slice(0, at);
  const labels = address.slice(at + 1).split('.');
  return (
    local.length <= 64 &&
    LOCAL.test(local) &&
    labels.length >= 2 &&
    labels.every((label) => LABEL.test(label)) &&
    TLD.test(labels.at(-1) ?? '')
  );
}

/** Throws a permanent delivery error (without the address) unless the address is a bare one. */
export function assertDeliverableAddress(address: string): void {
  if (!isDeliverableAddress(address)) {
    throw new MailDeliveryError('permanent', 'invalid recipient address');
  }
}
