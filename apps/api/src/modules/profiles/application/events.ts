// Profile events (PP1.3-S07): published in the transaction that changes the profile. Consumers:
// the share-preview cache (S07 handlers); search indexing (P1.9).
declare module '../../../shared/application/events.js' {
  interface DomainEventMap {
    /** Name, headline, photo or other profile fields changed. */
    ProfileUpdated: { userId: string };
    ProfileVisibilityChanged: { userId: string; visibility: 'public' | 'members' };
  }
}

export {};
