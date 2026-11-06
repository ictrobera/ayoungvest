// Ports of the profiles module (PP1.3-S02). Repositories arrive with the profile API (S03).

/** Whether either user blocks the other (NET-04). P1.5 implements it; until then nobody blocks. */
export interface BlockQuery {
  blockedEither(userA: string, userB: string): Promise<boolean>;
}

export const noBlocks: BlockQuery = { blockedEither: () => Promise.resolve(false) };
