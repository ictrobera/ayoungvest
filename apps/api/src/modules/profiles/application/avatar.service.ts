import type {
  EventPublisher,
  Storage,
  Tx,
  TransactionRunner,
} from '../../../shared/application/ports.js';

import './events.js';

import type { AvatarStore, ImageProcessor } from './ports.js';

// Profile photos (PP1.3-S06, PRF-07): only the processed WebP is stored, under a new random key
// in the public bucket. The old object is deleted after the database change commits; if the
// database change fails, the new object is deleted instead. Clean-up failures are reported, never
// shown to the user.

export const AVATAR_MAX_BYTES = 300 * 1024;

export class AvatarService {
  constructor(
    private readonly deps: {
      images: ImageProcessor;
      avatars: AvatarStore;
      storage: Storage;
      tx: TransactionRunner;
      events: EventPublisher;
      newId: () => string;
      publicUrl: (key: string) => string;
      onCleanupError: (error: unknown, key: string) => void;
    },
  ) {}

  async set(userId: string, input: Buffer): Promise<{ avatarUrl: string }> {
    const processed = await this.deps.images.processAvatar(input, AVATAR_MAX_BYTES);
    const key = `avatars/${this.deps.newId()}.webp`;
    await this.deps.storage.put({
      bucket: 'public',
      key,
      body: processed,
      contentType: 'image/webp',
    });
    let previous: string | null;
    try {
      previous = await this.deps.tx.run((tx) => this.setKey(tx, userId, key));
    } catch (error) {
      await this.cleanUp(key);
      throw error;
    }
    if (previous) await this.cleanUp(previous);
    return { avatarUrl: this.deps.publicUrl(key) };
  }

  async remove(userId: string): Promise<void> {
    const previous = await this.deps.tx.run((tx) => this.setKey(tx, userId, null));
    if (previous) await this.cleanUp(previous);
  }

  /** Saves the key and announces the change in the same transaction (share previews, S07). */
  private async setKey(tx: Tx, userId: string, key: string | null): Promise<string | null> {
    const previous = await this.deps.avatars.setAvatarKey(tx, userId, key);
    await this.deps.events.publish(tx, { type: 'ProfileUpdated', payload: { userId } });
    return previous;
  }

  private async cleanUp(key: string): Promise<void> {
    try {
      await this.deps.storage.delete({ bucket: 'public', key });
    } catch (error) {
      this.deps.onCleanupError(error, key);
    }
  }
}
