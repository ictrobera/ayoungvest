// What a person whose account is waiting for its purge sees at sign-in (PP1.12-S03b; D-537), only
// after the correct password: the purge date and a fresh cancel token (the newest link wins).
// The privacy module provides it at start, so identity never imports privacy.

export type SignInDeletion = { purgeAfter: string; cancelToken: string };

let provider: ((userId: string) => Promise<SignInDeletion | null>) | null = null;

export function setSignInDeletion(
  provide: (userId: string) => Promise<SignInDeletion | null>,
): void {
  provider = provide;
}

export const signInDeletion = (userId: string): Promise<SignInDeletion | null> =>
  provider ? provider(userId) : Promise.resolve(null);
