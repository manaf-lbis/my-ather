import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import type { AtherAuthContext } from './endpoints';

const COOKIE_NAME = 'ather_session_override';
const ALGORITHM = 'aes-256-gcm';

function getEncryptionKey(): Buffer {
  const secret =
    process.env.ATHER_SESSION_SECRET ||
    process.env.ATHER_BEARER_TOKEN ||
    'ather-dev-local-session-secret-change-me';
  return crypto.createHash('sha256').update(secret).digest();
}

export interface SessionOverridePayload {
  bearerToken?: string;
  scooterId?: string;
  updatedAt: string;
}

export function encryptSessionPayload(payload: SessionOverridePayload): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const json = JSON.stringify(payload);
  const encrypted = Buffer.concat([cipher.update(json, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return Buffer.concat([iv, authTag, encrypted]).toString('base64url');
}

export function decryptSessionPayload(token: string): SessionOverridePayload | null {
  try {
    const raw = Buffer.from(token, 'base64url');
    if (raw.length < 28) return null;
    const iv = raw.subarray(0, 12);
    const authTag = raw.subarray(12, 28);
    const encrypted = raw.subarray(28);
    const key = getEncryptionKey();
    const decipher = crypto.createDecipheriv(ALGORITHM, key, authTag.length === 16 ? iv : iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
    return JSON.parse(decrypted) as SessionOverridePayload;
  } catch {
    return null;
  }
}

export async function getSessionOverride(): Promise<SessionOverridePayload | null> {
  try {
    const cookieStore = await cookies();
    const cookie = cookieStore.get(COOKIE_NAME);
    if (!cookie?.value) return null;
    return decryptSessionPayload(cookie.value);
  } catch {
    return null;
  }
}

export async function resolveAtherAuth(): Promise<
  AtherAuthContext & { hasEnvToken: boolean; hasSessionOverride: boolean }
> {
  const envToken = process.env.ATHER_BEARER_TOKEN?.trim() || null;
  const envScooterId = process.env.ATHER_SCOOTER_ID?.trim() || null;
  const override = await getSessionOverride();

  const bearerToken = override?.bearerToken?.trim() || envToken;
  const scooterId = override?.scooterId?.trim() || envScooterId;

  return {
    bearerToken,
    scooterId,
    hasEnvToken: Boolean(envToken && envScooterId),
    hasSessionOverride: Boolean(override?.bearerToken),
  };
}

export const SESSION_COOKIE_NAME = COOKIE_NAME;
