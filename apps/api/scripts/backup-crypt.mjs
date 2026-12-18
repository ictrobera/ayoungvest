// Backup encryption (PP1.14-Y6b, D-672): each file gets a new AES-256-GCM key, which is encrypted
// with the backup public key (RSA-OAEP, SHA-256). The server holds only the public key, so a
// break-in there can't read the backups; the private key is kept off the server (Bitwarden),
// protected by its own passphrase. Node's crypto only: nothing to install on Yegara.
//
// File: "AVB1" | key length (2 bytes) | encrypted key | IV (12 bytes) | ciphertext | tag (16 bytes)
import {
  createCipheriv,
  createDecipheriv,
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  privateDecrypt,
  publicEncrypt,
  randomBytes,
  constants,
} from 'node:crypto';
import { Transform } from 'node:stream';

const MAGIC = Buffer.from('AVB1');
const TAG = 16;
const OAEP = { padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' };

/** The public key as one line for .env (SPKI DER, base64) from a PEM or that line itself. */
export function publicKeyFrom(text) {
  const trimmed = text.trim();
  const key = trimmed.startsWith('-----')
    ? createPublicKey(trimmed)
    : createPublicKey({ key: Buffer.from(trimmed, 'base64'), format: 'der', type: 'spki' });
  if (key.asymmetricKeyType !== 'rsa' || key.asymmetricKeyDetails.modulusLength < 3072) {
    throw new Error('the backup key must be an RSA key of at least 3072 bits');
  }
  return key;
}

/** A new key pair: the public key as one .env line, the private key as PEM under `passphrase`. */
export function generateBackupKeys(passphrase) {
  if (!passphrase || passphrase.length < 16) {
    throw new Error('the private key passphrase needs at least 16 characters');
  }
  const { publicKey, privateKey } = generateKeyPairSync('rsa', {
    modulusLength: 4096,
    publicKeyEncoding: { type: 'spki', format: 'der' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem', cipher: 'aes-256-cbc', passphrase },
  });
  return { publicLine: publicKey.toString('base64'), privatePem: privateKey };
}

/** A stream that encrypts what passes through it for the holder of the private key. */
export function encryptStream(publicKey) {
  const dataKey = randomBytes(32);
  const iv = randomBytes(12);
  const wrapped = publicEncrypt({ key: publicKey, ...OAEP }, dataKey);
  const cipher = createCipheriv('aes-256-gcm', dataKey, iv);
  const length = Buffer.alloc(2);
  length.writeUInt16BE(wrapped.length);
  let started = false;
  return new Transform({
    transform(chunk, _encoding, done) {
      const head = started ? [] : [MAGIC, length, wrapped, iv];
      started = true;
      done(null, Buffer.concat([...head, cipher.update(chunk)]));
    },
    flush(done) {
      const head = started ? [] : [MAGIC, length, wrapped, iv];
      done(null, Buffer.concat([...head, cipher.final(), cipher.getAuthTag()]));
    },
  });
}

/**
 * A stream that decrypts a backup file. It fails at the end when the file was changed or cut
 * short, so the output is to be used only when the stream finished without an error.
 */
export function decryptStream(privatePem, passphrase) {
  const privateKey = createPrivateKey({ key: privatePem, passphrase });
  let pending = Buffer.alloc(0);
  let decipher = null;
  return new Transform({
    transform(chunk, _encoding, done) {
      pending = Buffer.concat([pending, chunk]);
      try {
        if (!decipher) {
          if (pending.length < 6) return done();
          if (!pending.subarray(0, 4).equals(MAGIC)) throw new Error('not a backup file (AVB1)');
          const keyLength = pending.readUInt16BE(4);
          const headLength = 6 + keyLength + 12;
          if (pending.length < headLength) return done();
          const dataKey = privateDecrypt(
            { key: privateKey, ...OAEP },
            pending.subarray(6, 6 + keyLength),
          );
          decipher = createDecipheriv(
            'aes-256-gcm',
            dataKey,
            pending.subarray(6 + keyLength, headLength),
          );
          pending = pending.subarray(headLength);
        }
        // The last 16 bytes may be the tag, so they wait for the next chunk or the end.
        if (pending.length <= TAG) return done();
        const ready = pending.subarray(0, pending.length - TAG);
        pending = pending.subarray(pending.length - TAG);
        done(null, decipher.update(ready));
      } catch (error) {
        done(error);
      }
    },
    flush(done) {
      try {
        if (!decipher || pending.length !== TAG) throw new Error('the backup file is cut short');
        decipher.setAuthTag(pending);
        done(null, decipher.final());
      } catch (error) {
        done(
          error?.message?.includes('authenticate')
            ? new Error('the backup file was changed or damaged')
            : error,
        );
      }
    },
  });
}
