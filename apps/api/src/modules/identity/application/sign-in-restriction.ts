// What a suspended or banned person's sign-in error adds (PP1.11-S05a, D-485): the reason code and
// a signed-out appeal link. Moderation provides it at start (modules/moderation-hooks.ts), so
// identity never imports moderation.

export type SignInRestriction = { reasonCode: string | null; appealUrl: string | null };

let provider: ((userId: string) => Promise<SignInRestriction | null>) | null = null;

export function setSignInRestriction(
  provide: (userId: string) => Promise<SignInRestriction | null>,
): void {
  provider = provide;
}

export const signInRestriction = (userId: string): Promise<SignInRestriction | null> =>
  provider ? provider(userId) : Promise.resolve(null);
